/* Main.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

/**
 * Main class of the CometVisu file manager.
 * @author Tobias Bräutigam
 * @since 0.12.0
 *
 * @asset(manager/*)
 * @ignore(sessionStorage)
 */
qx.Class.define('cv.ui.manager.Main', {
  extend: qx.core.Object,
  type: 'singleton',
  include: [cv.ui.manager.control.MFileEventHandler],

  implement: [cv.ui.manager.IActionHandler, cv.ui.manager.control.IFileEventHandler],

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    cv.ui.manager.model.BackupFolder.getInstance();
    this._checkEnvironment();
    this.initOpenFiles(new qx.data.Array());
    this.__actionDispatcher = cv.ui.manager.control.ActionDispatcher.getInstance();
    this.__actionDispatcher.setMain(this);

    this.__initCommands();
    this._savedFiles = new Set();

    this._draw();
    qx.event.message.Bus.subscribe('cv.manager.*', this._onManagerEvent, this);
    qx.event.message.Bus.subscribe('cv.manager.fs.*', this._onFileChanged, this);

    this._initAuth();

    // Initialize tooltip manager
    qx.ui.tooltip.Manager.getInstance();

    //qx.event.Registration.addListener(window, 'beforeunload', this._onBeforeUnload, this);
    this.__beforeUnloadListener = event => this._onBeforeUnload(event);
    window.addEventListener('beforeunload', this.__beforeUnloadListener);
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    ROOT: null,

    // time in ms to wait until all files are saved
    SAVE_TIMEOUT: 5000,

    // content of new configs
    CONFIG_TEMPLATES: [
      {
        label: qx.locale.Manager.tr('Tile (can be edited in the visual editor)'),
        path: 'demo/templates/visu_config_tile.xml',
        handlerId: 'cv.ui.manager.editor.Visual'
      },
      {
        label: 'Pure',
        path: 'demo/templates/visu_config.xml'
      }
    ]
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    openFiles: {
      check: 'qx.data.Array',
      deferredInit: true
    },

    /**
     * Current selected folder (if a file is selected its parent folder) is writeable.
     */
    writeableFolder: {
      check: 'Boolean',
      init: false,
      event: 'changeWriteableFolder'
    },

    currentFolder: {
      check: 'cv.ui.manager.model.FileItem',
      nullable: true,
      apply: '_applyCurrentFolder',
      event: 'changeCurrentFolder'
    },

    currentSelection: {
      check: 'cv.ui.manager.model.FileItem',
      nullable: true,
      apply: '_applyCurrentSelection',
      event: 'changeCurrentSelection'
    },

    deleteableSelection: {
      check: 'Boolean',
      init: false,
      event: 'changeDeleteableSelection'
    },

    renameableSelection: {
      check: 'Boolean',
      init: false,
      event: 'changeRenameableSelection'
    },

    visible: {
      check: 'Boolean',
      init: true,
      event: 'changeVisible',
      apply: '_applyVisible'
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __previewFileIndex: null,
    __root: null,
    _pane: null,
    _tree: null,
    _stack: null,
    _oldCommandGroup: null,
    _managerCommands: null,
    _mainContent: null,
    _openFilesController: null,
    _hiddenConfigFakeFile: null,
    __actionDispatcher: null,
    // paths of the files that have been saved since the visu has been loaded
    _savedFiles: null,
    __beforeUnloadListener: null,
    // true while the manager is about to be left
    __leaving: false,

    _applyVisible(value) {
      const manager = qx.core.Init.getApplication().getCommandManager();
      if (value) {
        manager.setActive(this._managerCommands);
        qx.bom.element.Style.set(this.__getRoot(), 'display', 'block');
      } else {
        manager.setActive(this._oldCommandGroup);
        qx.bom.element.Style.set(this.__getRoot(), 'display', 'none');
        // the visu gets no key events as long as something in here has the focus, e.g. the iframe of a preview
        if (this.__getRoot().contains(document.activeElement)) {
          document.activeElement.blur();
        }
        window.focus();
      }
    },

    _checkEnvironment() {
      cv.io.rest.Client.getFsClient().checkEnvironmentSync(function (err, res) {
        if (err) {
          cv.ui.manager.snackbar.Controller.error(err);
        } else if (res) {
          res.forEach(function (env) {
            let refreshActions = false;
            switch (env.entity) {
              case '.':
                // config folder must be writeable
                if ((env.state & 1) === 0) {
                  cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('config folder does not exists'));
                } else if ((env.state & 2) === 0) {
                  cv.ui.manager.model.FileItem.ROOT.setReadable(false);
                  refreshActions = true;
                  cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('config folder is not readable'));
                } else if ((env.state & 4) === 0) {
                  cv.ui.manager.model.FileItem.ROOT.setWriteable(false);
                  refreshActions = true;
                  cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('config folder is not writeable'));
                }
                if (refreshActions) {
                  const widget = this.__actionDispatcher.getFocusedWidget();
                  this.__actionDispatcher.resetFocusedWidget();
                  this.__actionDispatcher.setFocusedWidget(widget);
                }
                break;

              case 'backup':
                if ((env.state & 4) === 0 && (env.state & 1) === 1) {
                  cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('backup folder is not writeable'));
                }
                break;

              case 'media':
                if ((env.state & 4) === 0 && (env.state & 1) === 1) {
                  cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('media folder is not writeable'));
                }
                break;

              case 'hidden.php':
                if ((env.state & 4) === 0 && (env.state & 1) === 1) {
                  cv.ui.manager.snackbar.Controller.error(
                    qx.locale.Manager.tr('Hidden configuration file (hidden.php) not writeable')
                  );
                }
                break;
            }
          }, this);
        }
      }, this);
    },

    canHandleAction(actionName) {
      if (actionName === 'delete' && this.getCurrentSelection() && !this.getCurrentSelection().isWriteable()) {
        // needs a writeable file
        return false;
      }
      let actions = ['close', 'quit', 'show-visu', 'about'];
      const currentFolder = this.getCurrentFolder();
      if (currentFolder && currentFolder.isWriteable()) {
        actions.push('new-file');
        actions.push('new-folder');
        actions.push('delete');
        actions.push('upload');
        actions.push('clone');
        actions.push('convertToTile');
      }
      if (cv.ui.manager.model.FileItem.ROOT.isWriteable()) {
        actions.push('new-config-file');
      }
      return actions.includes(actionName);
    },

    _doClose() {
      this.setVisible(false);
    },

    handleAction(actionName, data) {
      switch (actionName) {
        case 'close':
          if (!data) {
            this.closeCurrentFile();
          } else {
            this.closeFile(data);
          }
          break;

        case 'quit':
          this.quit();
          break;

        case 'show-visu':
          this.showVisu();
          break;

        case 'new-file':
          this._onCreate('file', null, data);
          break;

        case 'new-config-file':
          this._onCreate(
            'config',
            null,
            cv.ui.manager.model.FileItem.ROOT,
            null,
            null,
            cv.ui.manager.Main.CONFIG_TEMPLATES
          );
          break;

        case 'clone':
          cv.io.rest.Client.getFsClient().readSync(
            { path: data.file.getFullPath() },
            function (err, res) {
              if (err) {
                cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('Cannot load file content'));
              } else if (data.file.isConfigFile()) {
                // config files need to be cloned in the root folder
                this._onCreate('config', res, cv.ui.manager.model.FileItem.ROOT);
              } else {
                this._onCreate('file', res);
              }
            },
            this
          );

          break;

        case 'convertToTile':
          cv.io.rest.Client.getFsClient().readSync(
            { path: data.file.getFullPath() },
            function (err, res) {
              if (err) {
                cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('Cannot load file content'));
              } else if (data.file.isConfigFile()) {
                const converter = new cv.util.PureToTileConverter();
                const [err, convertedContent] = converter.convert(res);
                const report = converter.getReport();
                converter.dispose();
                if (err) {
                  cv.ui.manager.snackbar.Controller.error(err);
                } else {
                  let suggestedName = 'tile';
                  const match = /visu[_-]config[_-]([\w\d_-]+)(\.xml)?/.exec(data.file.getName());

                  if (match) {
                    suggestedName = 'tile-' + match[1];
                  }
                  // config files need to be cloned in the root folder
                  this._onCreate(
                    'config',
                    convertedContent,
                    cv.ui.manager.model.FileItem.ROOT,
                    'cv.ui.manager.editor.Visual',
                    suggestedName,
                    null,
                    () => this._showConversionReport(report)
                  );
                }
              }
            },
            this
          );

          break;

        case 'new-folder':
          this._onCreate('dir', null, data);
          break;

        case 'delete':
          this._onDelete(data);
          break;

        case 'upload':
          // nothing to to, this is handled in another way
          break;

        case 'about':
          this._showAbout();
          break;

        default:
          this.warn(actionName + ' handling is not implemented yet!');
          break;
      }
    },

    /**
     * Tell the user that the new config is only a starting point, and what could not be converted to the tile structure
     * @param report {Map[]} see {@link cv.util.PureToTileConverter#getReport}
     */
    _showConversionReport(report) {
      const dialog = new cv.ui.manager.dialog.ConversionReport(report);
      dialog.addListenerOnce('close', () => dialog.destroy());
      dialog.open();
    },

    /**
     * @param callback {Function} gets true to save the files, false to quit without saving them, or null if the user
     *        has canceled it
     * @param allowCancel {Boolean?}
     * @return {qxl.dialog.Confirm}
     */
    _confirmUnsavedFiles(callback, allowCancel) {
      const dialog = new qxl.dialog.Confirm({
        message: qx.locale.Manager.tr('You have files opened with unsaved changes, you should save them now.'),

        callback(confirmed) {
          dialog.dispose();
          callback.call(this, typeof confirmed === 'boolean' ? confirmed : null);
        },
        context: this,
        caption: qx.locale.Manager.tr('Unsaved changes'),
        yesButtonLabel: qx.locale.Manager.tr('Save & quit'),
        noButtonLabel: qx.locale.Manager.tr('Quit without saving'),
        useBlocker: true,
        allowCancel: !!allowCancel
      });

      dialog.show();
      return dialog;
    },

    /**
     * Open the config of the visu in the visual editor
     * @param configSuffix {String|null} name of the config, null for the default one
     * @param pageId {String?} page that should be shown
     */
    editConfig(configSuffix, pageId) {
      this.__loadConfigFile(this.__getConfigFilename(configSuffix), file => {
        const handlerId = 'cv.ui.manager.editor.Visual';
        this.openFile(file, false, handlerId);
        const { instance } = cv.ui.manager.control.FileHandlerRegistry.getInstance().getFileHandlerById(handlerId);
        if (pageId) {
          instance.showPage(pageId);
        }
      });
    },

    /**
     * Find a config by its name, the folders are loaded if that has not been done yet
     * @param name {String}
     * @param callback {Function} gets the file. It is not called if there is none, the user is informed about that.
     */
    __loadConfigFile(name, callback) {
      const { ROOT } = cv.ui.manager.model.FileItem;
      const open = file => {
        if (file) {
          callback(file);
        } else {
          cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('Cannot open file: "%1"', name));
        }
      };
      ROOT.load(() => {
        const file = this.__findConfigFile(name);
        const demoFolder = ROOT.getChildren().toArray().find(child => child.getName() === 'demo');
        if (file || !demoFolder) {
          open(file);
        } else {
          demoFolder.load(() => open(this.__findConfigFile(name)));
        }
      });
    },

    /**
     * Close the manager. It stays open if the user wants to save the changes, but that is not possible.
     * @return {Promise<Boolean>} true if it has been closed
     */
    async quit() {
      this.getOpenFiles().forEach(openFile => this.__commitInput(openFile));
      const unsavedFiles = this.getOpenFiles().filter(openFile => openFile.getFile().isModified());
      if (unsavedFiles.length > 0) {
        const save = await new Promise(resolve => this._confirmUnsavedFiles(resolve));
        if (save && !(await this._saveFiles(unsavedFiles))) {
          cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('Not all files could be saved.'));
          return false;
        }
      }
      this._doClose();
      return true;
    },

    /**
     * What is being typed is an unsaved change, too
     * @param openFile {cv.ui.manager.model.OpenFile}
     */
    __commitInput(openFile) {
      const editor = openFile.getEditor();
      if (editor instanceof cv.ui.manager.editor.AbstractEditor && editor.getFile() === openFile.getFile()) {
        editor.commitInput();
      }
    },

    /**
     * Leave the manager. The visu is loaded again if something has been saved that it uses.
     * @return {Promise<Boolean>} true if the visu is shown
     */
    async showVisu() {
      if (this.__leaving) {
        return false;
      }
      this.__leaving = true;
      try {
        const editor = cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget();
        // the last input might not be part of the file yet
        if (editor instanceof cv.ui.manager.editor.AbstractEditor && !(await editor.applyPendingInput())) {
          return false;
        }
        const unsavedFiles = this.getOpenFiles().filter(openFile => openFile.getFile().isModified());
        if (unsavedFiles.length > 0) {
          const save = await new Promise(resolve => this._confirmUnsavedFiles(resolve, true));
          if (save === null) {
            return false;
          }
          if (save && !(await this._saveFiles(unsavedFiles))) {
            cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('Not all files could be saved.'));
            return false;
          }
        }
        const changed = this._isVisuOutdated();
        if (changed) {
          // The page is loaded again, the user has already decided what to do with these changes
          unsavedFiles.forEach(openFile => openFile.getFile().resetModified());
          this._savedFiles.clear();
        }
        const isVisuFile = editor && editor.getFile && this.__isVisuFile(editor.getFile());
        const pageId = isVisuFile && editor.getCurrentPageId ? editor.getCurrentPageId() : null;
        qx.core.Init.getApplication().showVisu(pageId, changed);
        return true;
      } finally {
        this.__leaving = false;
      }
    },

    /**
     * @param openFiles {qx.data.Array|cv.ui.manager.model.OpenFile[]}
     * @return {Promise<Boolean>} true if all files have been saved
     */
    async _saveFiles(openFiles) {
      const files = [];
      openFiles.forEach(openFile => files.push(openFile));
      let success = true;
      // one after another, the same file might be opened in two editors
      for (const openFile of files) {
        if (!(await this._saveFile(openFile))) {
          success = false;
        }
      }
      return success;
    },

    /**
     * @param openFile {cv.ui.manager.model.OpenFile} it does not have to be the one that is shown
     * @return {Promise<Boolean>} true if there are no unsaved changes anymore
     */
    async _saveFile(openFile) {
      const file = openFile.getFile();
      const editor = openFile.getEditor();
      if (editor instanceof cv.ui.manager.editor.AbstractEditor && editor.hasPendingInput(file)) {
        if (editor.getFile() !== file) {
          // the user has to see what is wrong
          this._selectFile(openFile);
        }
        if (!(await editor.applyPendingInput())) {
          return false;
        }
      }
      if (!file.isModified()) {
        return true;
      }
      return new Promise(resolve => {
        let listenerId = null;
        let timer = null;
        const done = success => {
          clearTimeout(timer);
          file.removeListenerById(listenerId);
          resolve(success);
        };
        listenerId = file.addListener('changeModified', () => {
          if (!file.isModified()) {
            done(true);
          }
        });
        // not every editor tells that a file could not be saved
        timer = setTimeout(() => done(false), cv.ui.manager.Main.SAVE_TIMEOUT);
        const saved = openFile.save();
        if (saved) {
          saved.then(() => done(!file.isModified()));
        }
      });
    },

    _selectFile(openFile) {
      this._openFilesController.getTarget().setModelSelection([openFile]);
    },

    __getConfigFilename(configSuffix) {
      return `visu_config${configSuffix ? '_' + configSuffix : ''}.xml`;
    },

    /**
     * @param file {cv.ui.manager.model.FileItem|null}
     * @return {Boolean} true if this is the config of the visu
     */
    __isVisuFile(file) {
      return !!file && this.__isVisuPath(file.getFullPath());
    },

    __isVisuPath(path) {
      return path.replace(/^demo\//, '') === this.__getConfigFilename(cv.Config.configSuffix);
    },

    /**
     * @return {Boolean} true if a file has been saved that might be used by the visu: its config, or anything else that
     *         is not a config, e.g. an included file
     */
    _isVisuOutdated() {
      return Array.from(this._savedFiles).some(
        path => this.__isVisuPath(path) || !cv.ui.manager.model.FileItem.isConfigFile(path)
      );
    },

    _onFileChanged(ev) {
      const { file } = ev.getData() || {};
      if (file) {
        this._savedFiles.add(file.getFullPath());
      }
    },

    _onBeforeUnload(ev) {
      const unsavedFiles = this.getOpenFiles().filter(openFile => openFile.getFile().isModified());

      if (unsavedFiles.length > 0) {
        ev.preventDefault();
        ev.returnValue = '';
      } else {
        delete ev['returnValue'];
      }
    },

    configureButton(button) {},
    unConfigureButton(button) {},

    _handleFileEvent(ev) {
      const data = ev.getData();
      if (data.action === 'deleted') {
        // check if file is currently opened and close it
        const openFiles = this.getOpenFiles().copy();
        openFiles.some(function (openFile) {
          if (openFile.getFile().isRelated(data.path)) {
            this.closeFile(openFile);
          }
          return false;
        }, this);
        if (this.getCurrentFolder() && this.getCurrentFolder().getFullPath() === data.path) {
          this.resetCurrentFolder();
        }
        this._tree.reload();
        return;
      } else if (data.action === 'restored') {
        this._tree.reload();
        return;
      }
      this.warn('unhandled file event', data.action);
      this._tree.refresh();
    },

    _initAuth() {
      if (cv.io.rest.Client.AUTH_REQUIRED && qx.core.Init.getApplication().isServedByOpenhab()) {
        let backend = cv.io.BackendConnections.getClientByType('openhab');
        if (backend && backend.canAuthorize()) {
          // already logged in
          return;
        }
        const storedToken = sessionStorage.getItem('openhab.cv:token');
        if (storedToken) {
          if (!backend) {
            backend = cv.io.BackendConnections.addBackendClient('openhab', 'openhab', undefined, 'manager');
          }
          backend.login(true, { username: storedToken });
        } else {
          this._handleUnauthorized();
        }
      }
    },

    _handleUnauthorized() {
      if (cv.io.rest.Client.AUTH_REQUIRED && qx.core.Init.getApplication().isServedByOpenhab()) {
        const storedToken = sessionStorage.getItem('openhab.cv:token');
        if (storedToken) {
          // remove old token, because it does not work anymore
          sessionStorage.removeItem('openhab.cv:token');
        }
        let loginWidget = qxl.dialog.Dialog.prompt(qx.locale.Manager.tr('Please provide an openHAB API token. It can be generated in openHABs main UI.')).set({
          caption: qx.locale.Manager.tr('Provide API token')
        });
        loginWidget.promise().then(token => {
          if (token) {
            sessionStorage.setItem('openhab.cv:token', token);
            let backend = cv.io.BackendConnections.getClientByType('openhab');
            if (!backend) {
              backend = cv.io.BackendConnections.addBackendClient('openhab', 'openhab', undefined, 'manager');
            }
            backend.login(true, { username: token });
          }
        });
        loginWidget.show();
      }
    },

    __findConfigFile(name) {
      let file = null;
      let demoFolder = null;
      cv.ui.manager.model.FileItem.ROOT.getChildren().some(child => {
        if (child.getName() === 'demo') {
          demoFolder = child;
        } else if (child.getName() === name) {
          file = child;
          return true;
        }
        return false;
      });
      if (!file && demoFolder) {
        if (name.startsWith('demo/')) {
          name = name.substr(5);
        }
        // check demo configs
        demoFolder.getChildren().some(child => {
          if (child.getName() === name) {
            file = child;
            return true;
          }
          return false;
        });
      }
      return file;
    },

    _onManagerEvent(ev) {
      let data = ev.getData();
      switch (ev.getName()) {
        case 'cv.manager.compareFiles':
          this.openFile(data, false);
          break;

        case 'cv.manager.openWith':
          this.__openByEvent(data.file, data.handler, data.handlerOptions);
          break;

        case 'cv.manager.open':
          this.__openByEvent(data);
          break;
      }
    },

    /**
     * @param file {cv.ui.manager.model.FileItem|String|null} default is the selected file, a name can only be a file in
     *        the root folder (a config)
     * @param handlerId {String?}
     * @param handlerOptions {Map?}
     */
    __openByEvent(file, handlerId, handlerOptions) {
      if (typeof file === 'string') {
        this.__loadConfigFile(file, found => this.openFile(found, false, handlerId, null, handlerOptions));
        return;
      }
      file = file || this.getCurrentSelection();
      if (file) {
        this.openFile(file, false, handlerId, null, handlerOptions);
      }
    },

    /**
     * The editors know a file by its path, so it is closed while the path is changed.
     * @param file {cv.ui.manager.model.FileItem} without unsaved changes
     * @param change {Function} changes the path
     */
    reopenFile(file, change) {
      const openFiles = this.getOpenFiles()
        .toArray()
        .filter(openFile => openFile.getFile() === file && openFile.isCloseable());
      openFiles.forEach(openFile => this.closeFile(openFile, true));
      change();
      openFiles.forEach(openFile => this.openFile(file, false, openFile.getHandlerId()));
    },

    /**
     * open selected file in preview mode
     * @param ev
     * @private
     */
    _onChangeTreeSelection(ev) {
      const data = ev.getData();
      if (
        (cv.ui.manager.model.Preferences.getInstance().isQuickPreview() && data.mode === 'tap') ||
        data.mode === 'dbltap'
      ) {
        this.__openSelectedFile(data.node, data.mode);
      }
      const node = data.node;
      if (node) {
        if (data.node.getType() === 'file') {
          this.setCurrentFolder(data.node.getParent());
        } else {
          this.setCurrentFolder(node);
        }
        this.setCurrentSelection(node);
      } else {
        this.resetCurrentFolder();
        this.resetCurrentSelection();
      }
    },

    __openSelectedFile(node, mode) {
      if (node) {
        if (node.getType() === 'file') {
          this.openFile(node, mode === 'tap');
        } else if (mode === 'dbltap') {
          // edit folder name on dbltap
          node.setEditing(true);
        }
      }
    },

    _applyCurrentFolder(value, old) {
      if (old) {
        old.removeRelatedBindings(this);
      }
      if (value) {
        value.bind('writeable', this, 'writeableFolder');
      } else {
        this.resetWriteableFolder();
      }
    },

    _applyCurrentSelection(value, old) {
      if (old) {
        old.removeRelatedBindings(this);
      }
      if (value) {
        value.bind('writeable', this, 'deleteableSelection');
        value.bind('inTrash', this, 'renameableSelection', {
          converter(value) {
            return !value;
          }
        });
      } else {
        this.resetDeleteableSelection();
        this.resetRenameableSelection();
      }
    },

    _onChangeFileSelection() {
      const sel = this._openFilesController.getSelection();
      if (sel.length > 0) {
        const openFile = sel.getItem(0);
        const file = openFile.getFile();
        let editorConfig;
        const handlerId = openFile.getHandlerId();
        if (handlerId) {
          editorConfig = cv.ui.manager.control.FileHandlerRegistry.getInstance().getFileHandlerById(handlerId);
        } else {
          editorConfig = cv.ui.manager.control.FileHandlerRegistry.getInstance().getFileHandler(file);
        }
        if (!editorConfig.instance) {
          editorConfig.instance = new editorConfig.Clazz();
          if (editorConfig.instance instanceof cv.ui.manager.editor.AbstractEditor) {
            editorConfig.instance.addListener('unauthorized', this._handleUnauthorized, this);
          }
        }
        editorConfig.instance.setFile(file);
        if (this._stack.indexOf(editorConfig.instance) < 0) {
          this._stack.add(editorConfig.instance);
        }
        if (editorConfig.instance instanceof cv.ui.manager.editor.AbstractEditor) {
          editorConfig.instance.setHandlerOptions(openFile.getHandlerOptions());
        }
        this._stack.setSelection([editorConfig.instance]);
        this.__actionDispatcher.setFocusedWidget(editorConfig.instance);

        cv.ui.manager.core.GlobalState.getInstance().setOpenedFocusedFile(file);
      } else {
        cv.ui.manager.core.GlobalState.getInstance().resetOpenedFocusedFile();
      }
    },

    /**
     * @param file {cv.ui.manager.model.FileItem} the file to open
     * @param preview {Boolean} open the file in preview mode
     * @param handlerId {String} use this handler to open the file (classname as string)
     * @param handlerType {String} use a special handler type, e.g. 'edit' if you want to open the file with an editor and not a viewer
     * @param handlerOptions
     */
    openFile(file, preview, handlerId, handlerType, handlerOptions) {
      const openFiles = this.getOpenFiles();
      let openFile;
      let handlerConf;
      if (!handlerId) {
        handlerConf = cv.ui.manager.control.FileHandlerRegistry.getInstance().getFileHandler(file, handlerType);

        if (!handlerConf) {
          // no handler
          cv.ui.manager.snackbar.Controller.info(qx.locale.Manager.tr('Cannot open file: "%1"', file.getName()));

          return;
        }
        handlerId = handlerConf.Clazz.classname;
      } else {
        // check if this handler opens the file in a external frame that is not connected to the manager
        handlerConf = cv.ui.manager.control.FileHandlerRegistry.getInstance().getFileHandlerById(handlerId);

        if (!handlerConf.instance) {
          handlerConf.instance = new handlerConf.Clazz();
        }
        if (handlerConf.instance.isExternal()) {
          handlerConf.instance.setFile(file);
          return;
        }
      }
      const isOpen = openFiles.some(function (of) {
        if (of.getFile() === file && handlerId === of.getHandlerId()) {
          openFile = of;
          return true;
        }
        return false;
      });
      if (!openFile) {
        openFile = new cv.ui.manager.model.OpenFile(file, handlerId);
      }
      if (handlerOptions) {
        openFile.setHandlerOptions(handlerOptions);
      } else {
        openFile.resetHandlerOptions();
      }
      if (preview === true) {
        if (!openFile.isPermanent()) {
          if (
            this.__previewFileIndex !== null &&
            openFiles.getItem(this.__previewFileIndex) &&
            !openFiles.getItem(this.__previewFileIndex).isPermanent()
          ) {
            openFiles.setItem(this.__previewFileIndex, openFile);
          } else {
            this.__previewFileIndex = openFiles.length;
            openFiles.push(openFile);
          }
          // do not 'downgrade' the permanent state
          openFile.setPermanent(false);
        }
      } else {
        if (!isOpen && (this.__previewFileIndex === null || openFiles.indexOf(openFile) !== this.__previewFileIndex)) {
          openFiles.push(openFile);
        }
        openFile.setPermanent(true);
        this.__previewFileIndex = null;
      }
      this._selectFile(openFile);
    },

    /**
     * Opens a confirm dialog on how to treat the unsaved changes in the file if it has been modified and not saved.
     * @param openFile {cv.ui.manager.model.OpenFile|cv.ui.manager.model.FileItem} file to check
     * @return {boolean} true if the confirm dialog has been shown
     */
    checkUnsavedChanged(openFile) {
      if (openFile instanceof cv.ui.manager.model.FileItem) {
        // find the opened file
        const found = this.getOpenFiles().some(function (f) {
          if (f.getFile().getFullPath() === openFile.getFullPath()) {
            openFile = f;
            return true;
          }
          return false;
        });
        if (!found) {
          return false;
        }
      }
      const file = openFile.getFile();
      this.__commitInput(openFile);
      if (file.isModified()) {
        // check if temporary
        let message = qx.locale.Manager.tr(
          'This file has unsaved changes that will be lost when you close it without saving.'
        );

        if (file.isTemporary()) {
          message = qx.locale.Manager.tr(
            'This file has not been saved on the backend yet. It will be lost when you close it without saving.'
          );
        }
        const dialog = new qxl.dialog.Confirm({
          message: message,
          callback: confirmed => {
            if (confirmed === true) {
              this._saveFile(openFile).then(saved => {
                if (saved) {
                  this.closeFile(openFile, true);
                } else {
                  cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('Not all files could be saved.'));
                }
              });
            } else if (confirmed === false) {
              file.resetModified();
              if (file.isTemporary()) {
                qx.event.message.Bus.dispatchByName('cv.manager.file', {
                  action: 'deleted',
                  path: file.getFullPath()
                });
              }
              this.closeFile(openFile, true);
            } else {
              // cancel closing, do nothing
            }
            dialog.dispose();
          },
          context: this,
          caption: qx.locale.Manager.tr('Unsaved changes'),
          yesButtonLabel: qx.locale.Manager.tr('Save & close'),
          noButtonLabel: qx.locale.Manager.tr('Discard & close'),
          noButtonIcon: 'qxl.dialog.icon.delete',
          useBlocker: true,
          allowCancel: true
        });

        dialog.show();
        return true;
      }
      return false;
    },

    closeFile(openFile, force) {
      if (openFile instanceof cv.ui.manager.model.FileItem) {
        // find the opened file
        const found = this.getOpenFiles().some(function (f) {
          if (f.getFile().getFullPath() === openFile.getFullPath()) {
            openFile = f;
            return true;
          }
          return false;
        });
        if (!found) {
          return;
        }
      }
      if (!openFile || !openFile.isCloseable()) {
        return;
      }
      const file = openFile.getFile();

      // check if this file is modified
      if (!force && this.checkUnsavedChanged(openFile)) {
        return;
      }
      if (openFile instanceof cv.ui.manager.model.OpenFile) {
        openFile.resetPermanent();
      }
      const currentSelection = this._openFilesController.getSelection();
      let selectionIndex = -1;
      const openFiles = this.getOpenFiles();
      if (currentSelection.length > 0 && currentSelection.getItem(0) === openFile) {
        // we need to select another file after this one got closed
        selectionIndex = openFiles.indexOf(openFile);
      }
      const index = openFiles.indexOf(openFile);
      openFiles.remove(openFile);
      if (this.__previewFileIndex !== null && index >= 0 && index <= this.__previewFileIndex) {
        this.__previewFileIndex = index === this.__previewFileIndex ? null : this.__previewFileIndex - 1;
      }
      const currentHandler = this._stack.getSelection()[0];
      if (
        currentHandler &&
        qx.Class.hasInterface(currentHandler.constructor, cv.ui.manager.editor.IEditor) &&
        !(currentHandler instanceof cv.ui.manager.Start) &&
        currentHandler.getFile() === file
      ) {
        // reset the handlers file
        currentHandler.resetFile();
      }
      const editor = openFile.getEditor();
      if (editor instanceof cv.ui.manager.editor.AbstractEditor) {
        editor.forgetFile(file);
      }
      if (this.getOpenFiles().length === 0) {
        this._stack.resetSelection();
        this.__actionDispatcher.resetFocusedWidget();
        this.__previewFileIndex = null;
      }
      if (selectionIndex > 0) {
        this._openFilesController.getSelection().replace(openFiles.getItem(selectionIndex - 1));
      } else if (selectionIndex === 0 && openFiles.length > 0) {
        this._openFilesController.getSelection().replace(openFiles.getItem(0));
      }

      if (file instanceof cv.ui.manager.model.CompareFiles) {
        const fileHandlerConf = cv.ui.manager.control.FileHandlerRegistry.getInstance().getFileHandler(file);

        fileHandlerConf.instance.clear();
        if (
          openFiles.filter(function (openFile) {
            return openFile.getFile() instanceof cv.ui.manager.model.CompareFiles;
          }).length === 0
        ) {
          fileHandlerConf.instance.destroy();
          fileHandlerConf.instance = null;
        }
      } else if (window.monaco && openFile.getHandlerId() === 'cv.ui.manager.editor.Source') {
        // close textmodel in monaco editor if exists
        const oldModel = window.monaco.editor.getModel(file.getUri());
        if (oldModel) {
          oldModel.dispose();
        }
      }
    },

    closeCurrentFile() {
      const selected =
        this._openFilesController.getSelection().length > 0
          ? this._openFilesController.getSelection().getItem(0)
          : null;
      if (selected) {
        this.closeFile(selected);
      }
    },

    _onCloseFile(ev) {
      this.closeFile(ev.getData());
    },

    __getRoot() {
      if (!this.__root) {
        this.__root = qx.dom.Element.create('div', {
          id: 'manager',
          style: 'position: absolute; top: 0; left: 0; right: 0; bottom: 0;'
        });

        qx.dom.Element.insertEnd(this.__root, document.body);
        qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
      }
      return this.__root;
    },

    __initCommands() {
      const group = (this._managerCommands = new qx.ui.command.Group());
      group.add('save', new qx.ui.command.Command('Ctrl+S'));
      group.add('save-as', new qx.ui.command.Command('Ctrl+Shift+S'));
      // this command will close the browser window, thats not what we want
      // group.add('close', new qx.ui.command.Command('Ctrl+W'));
      group.add('new-file', new qx.ui.command.Command('Ctrl+N'));
      group.add('new-folder', new qx.ui.command.Command('Ctrl+Shift+N'));
      group.add('quit', new qx.ui.command.Command('Ctrl+Q'));
      // the same shortcut opens the visual editor in the visu
      group.add('show-visu', new qx.ui.command.Command('Ctrl+E'));
      // group.add('delete', new qx.ui.command.Command('Ctrl+Del'));

      const renameCommand = new qx.ui.command.Command('F2');
      group.add('rename', renameCommand);
      this.bind('renameableSelection', renameCommand, 'enabled');

      group.add('undo', new qx.ui.command.Command('Ctrl+Z'));
      group.add('redo', new qx.ui.command.Command('Ctrl+Y'));

      // edit commands (adding cut/copy/paste command will deactivate the native browser functions)
      // and as we cannot simulate pasting from clipboard, we do not use them here
      group.add('cut', new qx.ui.command.Command('Ctrl+X'));
      group.add('copy', new qx.ui.command.Command('Ctrl+C'));
      group.add('paste', new qx.ui.command.Command('Ctrl+V'));

      group.add('help', new qx.ui.command.Command('F1'));

      const manager = qx.core.Init.getApplication().getCommandManager();
      this._oldCommandGroup = manager.getActive();
      manager.add(group);
      manager.setActive(group);
    },

    _onDelete(file) {
      const item = file || this.getCurrentSelection();
      if (item) {
        cv.ui.manager.control.FileController.getInstance().delete(item);
      }
    },

    _onChangeStackSelection(ev) {
      const selection = ev.getData();
      const openFiles = [];
      // sync tab selection with currently visible page
      selection.forEach(function (page) {
        const openFile = this.getOpenFiles()
          .toArray()
          .find(function (openFile) {
            return openFile.getFile() === page.getFile() && openFile.getHandlerId() === page.classname;
          });
        if (openFile) {
          openFiles.push(openFile);
        }
      }, this);

      this._openFilesController.getSelection().replace(openFiles);
    },

    __getFileNamePrompt(message, callback, context, value, caption, options) {
      const prompt = new cv.ui.manager.dialog.Prompt({
        message: message,
        callback: callback || null,
        context: context || null,
        value: value || null,
        caption: caption || '',
        filter: /[\w\d_\-\.\s]/
      });

      if (options) {
        prompt.setOptions(options);
      }
      prompt.show();
      return prompt;
    },

    /**
     * Ask the user for a name and create a new file or folder
     * @param type {String} 'config', 'file' or 'dir'
     * @param content {String|null} content of the new file
     * @param folder {cv.ui.manager.model.FileItem?} default is the current one
     * @param handlerId {String?} classname of the editor
     * @param suggestedName {String?}
     * @param templates {Map[]?} the user can choose one of them as content, see {@link #CONFIG_TEMPLATES}
     * @param onCreated {Function?} called after the file has been created from the content
     */
    _onCreate(type, content, folder, handlerId, suggestedName, templates, onCreated) {
      const currentFolder = folder || this.getCurrentFolder();
      if (!currentFolder) {
        return;
      }
      let message;
      let existsMessage;
      if (type === 'config') {
        message = qx.locale.Manager.tr(
          'Please enter the name of the new configuration (without "visu_config_" at the beginning and ".xml" at the end)'
        );

        existsMessage = qx.locale.Manager.tr('A configuration with this name already exists.');
      } else if (type === 'file') {
        message = qx.locale.Manager.tr('Please enter the file name.');
        existsMessage = qx.locale.Manager.tr('A file with this name already exists.');
      } else {
        message = qx.locale.Manager.tr('Please enter the folder name.');
        existsMessage = qx.locale.Manager.tr('A folder with this name already exists.');
      }
      let prompt;
      let options =
        templates &&
        templates.map(({ label }, index) => ({
          label: '' + (label.translate ? label.translate() : label),
          selected: index === 0
        }));
      const handlePrompt = function (name) {
        if (!name) {
          // canceled
          return;
        }
        const selected = templates ? prompt.getSelectedOption() : -1;
        let filename = name;
        // add visu_config_..-xml
        if (type === 'config') {
          const match = /visu[_-]config[_-]([\w\d_-]+)(\.xml)?/.exec(name);
          if (match) {
            name = match[1];
          }
          filename = 'visu_config_' + name + '.xml';
        }
        // check if name does not exist
        const exists = currentFolder.getChildren().some(child => child.getName() === filename);

        if (exists) {
          cv.ui.manager.snackbar.Controller.error(existsMessage);
          options = options && options.map(({ label }, index) => ({ label, selected: index === selected }));
          prompt = this.__getFileNamePrompt(message, handlePrompt, this, name, null, options);
        } else if (templates) {
          const { path, handlerId: templateHandlerId } = templates[selected];
          cv.io.rest.Client.getFsClient().readSync({ path }, (err, res) => {
            if (err) {
              cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('Cannot load config template'));
            } else {
              this._createFile(type, filename, currentFolder, res, templateHandlerId);
            }
          });
        } else {
          this._createFile(type, filename, currentFolder, content, handlerId);
          if (onCreated) {
            onCreated();
          }
        }
      };

      prompt = this.__getFileNamePrompt(message, handlePrompt, this, suggestedName, null, options);
    },

    /**
     * Create a new file and open it, or a new folder
     * @param type {String} 'config', 'file' or 'dir'
     * @param filename {String}
     * @param currentFolder {cv.ui.manager.model.FileItem}
     * @param content {String|null} content of the new file
     * @param handlerId {String?} classname of the editor
     */
    _createFile(type, filename, currentFolder, content, handlerId) {
      const item = new cv.ui.manager.model.FileItem(filename, currentFolder.getFullPath(), currentFolder);

      item.set({
        type: type === 'config' ? 'file' : type,
        readable: true,
        writeable: true,
        loaded: true,
        modified: true,
        temporary: true,
        parentFolder: currentFolder.getFullPath(),
        content: content || '',
        structure: type === 'config' ? cv.ui.manager.model.FileItem.findStructure(content || '') : null
      });

      if (type === 'dir') {
        // create directory directly
        cv.io.rest.Client.getFsClient().createSync(
          {
            path: item.getFullPath(),
            type: type
          },

          null,
          function (err) {
            if (err) {
              cv.ui.manager.snackbar.Controller.error(err);
              currentFolder.getChildren().remove(item);
              this._tree.refresh();
            } else {
              cv.ui.manager.snackbar.Controller.info(qx.locale.Manager.tr('Folder has been created'));

              item.set({
                modified: false,
                temporary: false
              });

              qx.event.message.Bus.dispatchByName(item.getBusTopic(), {
                type: 'created',
                file: item,
                data: '',
                source: this
              });
            }
          },
          this
        );
      }
      currentFolder.addChild(item);
      currentFolder.sortElements();
      this._tree.refresh();
      this._tree.setSelection(item);
      // do not open new folders
      if (type !== 'dir') {
        // open the file in an editor
        this.openFile(item, false, handlerId, 'edit');
      }
    },

    /**
     * Finds next droppable parent of the given element. Maybe the element itself as well.
     *
     * Looks for the attribute <code>qxDroppable</code> with the value <code>on</code>.
     *
     * @param elem {Element} The element to query
     * @return {Element} The next parent element which is droppable. May also be <code>null</code>
     */
    __findDroppable(elem) {
      while (elem && elem.nodeType === 1) {
        if (elem.getAttribute('qxDroppable') === 'on') {
          return elem;
        }

        elem = elem.parentNode;
      }

      return null;
    },

    // overridden
    _draw() {
      const domRoot = this.__getRoot();
      const root = new qx.ui.root.Inline(domRoot, true, true);
      this.bind('visible', root, 'visibility', {
        converter(visible) {
          return visible ? 'visible' : 'excluded';
        }
      });

      root.addListenerOnce('appear', () => {
        // disable file drop
        const element = root.getContentElement().getDomElement();
        element.addEventListener(
          'drop',
          function (ev) {
            const target = this.__findDroppable(ev.target);
            if (!target) {
              ev.preventDefault();
            }
          }.bind(this)
        );

        element.addEventListener(
          'dragover',
          function (ev) {
            const target = this.__findDroppable(ev.target);
            if (!target) {
              ev.preventDefault();
            }
          }.bind(this)
        );
      });
      qx.core.Init.getApplication().setRoot(root);
      root.setLayout(new qx.ui.layout.Canvas());

      const snackbar = cv.ui.manager.snackbar.Controller.getInstance();
      root.add(snackbar, {
        bottom: 10,
        left: 200
      });

      /**
       *
       */
      function resize() {
        const bounds = root.getBounds();
        snackbar.setLayoutProperties({
          bottom: 10,
          left: Math.round(bounds.width / 2) - 150
        });

        snackbar.setMaxHeight(bounds.height - 40);
      }
      root.addListener('resize', resize, this);
      root.addListener('appear', resize, this);
      window.addEventListener('resize', function () {
        // sync window height with manager height
        domRoot.style.height = window.innerHeight + 'px';
      });

      const main = new qx.ui.container.Composite(new qx.ui.layout.Dock());
      root.add(main, { edge: 0 });
      // menu on top
      const menuBar = cv.ui.manager.MenuBar.getInstance();
      main.add(menuBar, { edge: 'north' });

      const uploadButton = menuBar.getButton('upload');
      const uploadManager = new cv.ui.manager.upload.UploadMgr(uploadButton);
      this.bind('currentFolder', uploadManager, 'folder');

      this._pane = new qx.ui.splitpane.Pane();
      main.add(this._pane, { edge: 'center' });

      const rootFolder = (cv.ui.manager.model.FileItem.ROOT = new cv.ui.manager.model.FileItem('.'));
      const fakeIconFile = cv.ui.manager.model.FileItem.getIconFile();
      // TODO: needs to be verified by the backend
      rootFolder.set({
        overrideIcon: true,
        writeable: true,
        readable: true,
        open: true,
        fakeChildren: [fakeIconFile],
        icon: cv.theme.dark.Images.getIcon('home', 18)
      });

      this.setCurrentFolder(rootFolder);
      this._tree = new cv.ui.manager.tree.FileSystem(rootFolder);
      this._tree.addListener('changeSelection', this._onChangeTreeSelection, this);

      // left container
      const leftContainer = new qx.ui.container.Composite(new qx.ui.layout.VBox());

      // left toolbar
      const leftBar = new cv.ui.manager.ToolBar(uploadManager);
      this.bind('currentFolder', leftBar, 'folder');
      this.bind('currentSelection', leftBar, 'file');
      leftBar.addListener('reload', this._tree.reload, this._tree);

      // globally bind writeable folder to command for new files
      const buttonConfig = menuBar.getButtonConfiguration();
      this.bind('writeableFolder', buttonConfig['new-file'].args[2], 'enabled');
      this.bind('writeableFolder', buttonConfig['new-folder'].args[2], 'enabled');

      // this.bind('deleteableSelection', buttonConfig['delete'].args[2], 'enabled');

      leftContainer.add(leftBar);
      leftContainer.add(this._tree, { flex: 1 });
      this._pane.add(leftContainer, 0);
      cv.ui.manager.model.Preferences.getInstance().bind('expertMode', leftContainer, 'visibility', {
        converter(value) {
          return value ? 'visible' : 'excluded';
        }
      });

      this._mainContent = new qx.ui.container.Composite(new qx.ui.layout.VBox());

      // tab list
      const list = new qx.ui.form.List(true);
      list.setAppearance('open-files-tabs');
      this._openFilesController = new qx.data.controller.List(this.getOpenFiles(), list, 'file.name');

      this._openFilesController.setDelegate({
        createItem: function () {
          const item = new cv.ui.manager.form.FileTabItem();
          item.addListener('close', this._onCloseFile, this);
          return item;
        }.bind(this),

        bindItem(controller, item, index) {
          controller.bindDefaultProperties(item, index);
          controller.bindProperty('file.permanent', 'permanent', null, item, index);

          controller.bindProperty('file.modified', 'modified', null, item, index);

          controller.bindProperty('icon', 'icon', null, item, index);
          controller.bindProperty('closeable', 'closeable', null, item, index);
        }
      });

      list.addListener('changeSelection', this._onChangeFileSelection, this);
      this._mainContent.add(list);

      this._stack = new qx.ui.container.Stack();
      this._stack.addListener('changeSelection', this._onChangeStackSelection, this);

      this._mainContent.add(this._stack, { flex: 1 });
      this._pane.add(this._mainContent, 1);

      const startOpenFile = new cv.ui.manager.model.OpenFile(rootFolder, 'cv.ui.manager.Start');

      startOpenFile.setCloseable(false);
      this.getOpenFiles().push(startOpenFile);
      list.setModelSelection([startOpenFile]);
    },

    _showAbout() {
      const app = qx.core.Init.getApplication();
      const dialogConf = {
        caption: qx.locale.Manager.tr('About'),
        modal: true,
        minWidth: Math.min(500, qx.bom.Viewport.getWidth()),
        maxHeight: qx.bom.Viewport.getHeight(),
        message: `
<div class="about-cv">
 <img src="resource/icons/comet_icon_128x128_ff8000.png" width="128" height="128"/>
 <h2>CometVisu ${cv.Version.VERSION}</h2>
 <div class="info">
   <label for="date">${qx.locale.Manager.tr('Build date')}: </label>
   <span id="date">${cv.Version.DATE}</span><br/>
   <label for="build">${qx.locale.Manager.tr('Build revision')}: </label>
   <span id="build">${cv.Version.REV}</span><br/>
   <label for="lib-version">${qx.locale.Manager.tr('Library version')}: </label>
   <span id="lib-version">Pure: ${cv.Version.LIBRARY_VERSION_PURE}, Tile: ${cv.Version.LIBRARY_VERSION_TILE}</span><br/>
   <label for="server">${qx.locale.Manager.tr('Server')}: </label>
   <span id="server">${app.getServer() || '?'}</span><br/>
   <label for="php-version">${qx.locale.Manager.tr('PHP version') || '?'}: </label>
   <span id="php-version">${app.getServerPhpVersion()}</span>
 </div>
</div>`
      };

      new cv.ui.manager.dialog.BigAlert(dialogConf).show();
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this._disposeObjects('_pane', '_tree', '_stack', '_mainContent', '_openFilesController');

    // restore former command group
    const application = qx.core.Init.getApplication();
    const manager = application.getCommandManager();
    manager.setActive(this._oldCommandGroup);
    this._oldCommandGroup = null;

    // defer the reset to let the dispose queue to be emptied before removing the root
    new qx.util.DeferredCall(function () {
      application.resetRoot();
    }).schedule();

    window.removeEventListener('beforeunload', this.__beforeUnloadListener);
    this.__beforeUnloadListener = null;

    this.__root.remove();
    this.__root = null;
    this.__actionDispatcher = null;

    qx.event.message.Bus.unsubscribe('cv.manager.*', this._onManagerEvent, this);
    qx.event.message.Bus.unsubscribe('cv.manager.fs.*', this._onFileChanged, this);

    // destroy the singleton instance
    delete cv.ui.manager.Main.$$instance;
  }
});
