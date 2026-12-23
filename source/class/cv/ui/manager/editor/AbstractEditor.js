/* AbstractEditor.js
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
 * Abstract base class for all editors.
 */
qx.Class.define('cv.ui.manager.editor.AbstractEditor', {
  extend: qx.ui.core.Widget,
  implement: [cv.ui.manager.editor.IEditor, cv.ui.manager.IActionHandler],

  type: 'abstract',

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this._initClient();
    if (this._client) {
      this._client.addListener('error', function(ev) {
        if (ev.getRequest().getStatus() === 401) {
          this.fireEvent('unauthorized');
        }
      }, this);
    }
    // The async Clipboard API is the only reliable way to read the OS
    // clipboard programmatically. It is only available in secure contexts
    // (HTTPS or localhost). `document.queryCommandSupported('paste')` returns
    // false in all modern browsers and must not be used to detect paste
    // support, see https://w3c.github.io/editing/execCommand.html.
    this._nativePasteSupported = !!(navigator.clipboard && typeof navigator.clipboard.readText === 'function');
  },

  /*
  ***********************************************
   EVENTS
  ***********************************************
  */
  events: {
   'unauthorized': 'qx.event.type.Event'
  },

  /*
  ***********************************************
   PROPERTIES
  ***********************************************
  */
  properties: {
    file: {
      check: 'cv.ui.manager.model.FileItem || cv.ui.manager.model.CompareFiles',
      nullable: true,
      apply: '_loadFile',
      event: 'changeFile'
    },

    content: {
      nullable: true,
      event: 'changeContent',
      apply: '_applyContent'
    },

    handlerOptions: {
      check: 'Map',
      nullable: true,
      apply: '_applyHandlerOptions'
    },

    /**
     * External viewers just open the file in a new frame but to not show a new tab in the manager for the opened file
     */
    external: {
      check: 'Boolean',
      init: false
    },

    ready: {
      check: 'Boolean',
      init: true,
      event: 'changeReady'
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // fake clipboard data when native clipboard is not supported
    CLIPBOARD: null,

    // last editor that had the text focus (used as target when the context
    // menu has the focus, see overrideClipboardCommands)
    _lastClipboardEditor: null,

    // whether the global Monaco clipboard commands have already been overridden
    _clipboardCommandsOverridden: false,

    /**
     * Make an embedded Monaco editor accept the clipboard shortcuts
     * (Ctrl+C / Ctrl+X / Ctrl+V, the Cmd variants and the Insert/Delete ones).
     *
     * CometVisu registers global `cut`, `copy` and `paste` commands bound to
     * these shortcuts. qooxdoo's shortcut handler calls `event.stop()`, which
     * also calls `preventDefault()` on the native keydown event. Modern Monaco
     * (based on the EditContext API) does not bind these shortcuts itself in
     * the browser, so the native copy/cut/paste never happened.
     *
     * This guard keeps the shortcuts away from the global qooxdoo handler and
     * performs paste itself (see
     * {@link cv.ui.manager.editor.AbstractEditor.pasteIntoEditor}). Copy and
     * cut are handled through
     * {@link cv.ui.manager.editor.AbstractEditor.copyFromEditor} so they also
     * work when the editor lost the text focus (context menu). For nested real
     * inputs (e.g. the editor's find widget) only the propagation is stopped
     * so their native behaviour keeps working.
     *
     * @param element {Element} DOM element that contains the embedded editor
     * @param getEditor {Function} returns the Monaco editor instance
     */
    enableClipboardShortcuts(element, getEditor) {
      const editor = typeof getEditor === 'function' ? getEditor() : getEditor;
      if (editor) {
        cv.ui.manager.editor.AbstractEditor.trackClipboardEditor(editor);
      }
      if (!element || element.__cvClipboardShortcutGuard) {
        return;
      }
      element.__cvClipboardShortcutGuard = true;
      qx.bom.Event.addNativeListener(element, 'keydown', function (e) {
        const key = (e.key || '').toLowerCase();
        const mod = e.ctrlKey || e.metaKey;
        const isPaste = (key === 'v' && mod) || (key === 'insert' && e.shiftKey);
        const isCopy = (key === 'c' && mod) || (key === 'insert' && e.ctrlKey && !e.shiftKey);
        const isCut = (key === 'x' && mod) || (key === 'delete' && e.shiftKey);
        if (!isPaste && !isCopy && !isCut) {
          return;
        }
        // always keep the event away from the global qooxdoo clipboard commands
        e.stopPropagation();

        // Nested real inputs (e.g. the find widget) handle the native
        // clipboard correctly, so leave them alone. Only the editor's own text
        // input (Monaco's EditContext div or hidden textarea) needs help.
        const target = e.target;
        const isEditorInput =
          target &&
          (target.tagName === 'TEXTAREA' || (target.classList && target.classList.contains('native-edit-context')));
        if (!isEditorInput) {
          return;
        }

        const editor = typeof getEditor === 'function' ? getEditor() : getEditor;
        if (!editor) {
          return;
        }

        if (isPaste) {
          // avoid a second, native paste that is not handled by Monaco
          e.preventDefault();
          cv.ui.manager.editor.AbstractEditor.pasteIntoEditor(editor);
          return;
        }

        // copy / cut: only handle non-empty selections, otherwise let the
        // browser/Monaco handle an empty-selection copy/cut (whole line) itself
        const model = editor.getModel && editor.getModel();
        const selection = editor.getSelection && editor.getSelection();
        const hasSelection = model && selection && !(typeof selection.isEmpty === 'function' && selection.isEmpty());
        if (hasSelection) {
          e.preventDefault();
          cv.ui.manager.editor.AbstractEditor.copyFromEditor(editor, isCut);
        }
      });
    },

    /**
     * Insert the content of the OS clipboard into the given Monaco editor.
     *
     * Reads the clipboard through the async Clipboard API. When it is not
     * available (insecure context) it falls back to the internal clipboard,
     * which only contains content copied inside CometVisu.
     *
     * @param editor {Object} Monaco editor instance
     */
    pasteIntoEditor(editor) {
      const canReadClipboard =
        window.isSecureContext && navigator.clipboard && typeof navigator.clipboard.readText === 'function';
      if (canReadClipboard) {
        navigator.clipboard
          .readText()
          .then(text => cv.ui.manager.editor.AbstractEditor.insertClipboardText(editor, text))
          .catch(() =>
            cv.ui.manager.editor.AbstractEditor.insertClipboardText(
              editor,
              cv.ui.manager.editor.AbstractEditor.CLIPBOARD
            )
          );
      } else {
        cv.ui.manager.editor.AbstractEditor.insertClipboardText(editor, cv.ui.manager.editor.AbstractEditor.CLIPBOARD);
      }
    },

    /**
     * Insert text at the current selection of a Monaco editor.
     *
     * @param editor {Object} Monaco editor instance
     * @param text {String} text to insert
     */
    insertClipboardText(editor, text) {
      if (!editor || !text) {
        return;
      }
      const selection = editor.getSelection();
      if (!selection) {
        return;
      }
      editor.executeEdits('clipboard', [
        {
          identifier: { major: 1, minor: 1 },
          range: selection,
          text,
          forceMoveMarkers: true
        }
      ]);
      editor.pushUndoStop();
    },

    /**
     * Remember the editor as clipboard target and make sure the global
     * clipboard commands are overridden.
     *
     * @param editor {Object} Monaco editor instance
     */
    trackClipboardEditor(editor) {
      const AE = cv.ui.manager.editor.AbstractEditor;
      AE._lastClipboardEditor = editor;
      if (!editor.__cvClipboardFocusTracked && typeof editor.onDidFocusEditorText === 'function') {
        editor.__cvClipboardFocusTracked = true;
        editor.onDidFocusEditorText(() => {
          cv.ui.manager.editor.AbstractEditor._lastClipboardEditor = editor;
        });
      }
      AE.overrideClipboardCommands();
    },

    /**
     * Override Monaco's global clipboard commands
     * (`editor.action.clipboardCopyAction`, `editor.action.clipboardCutAction`
     * and `editor.action.clipboardPasteAction`).
     *
     * The original commands only act when the editor still has the text focus.
     * As soon as Monaco's context menu is open it takes the focus away from the
     * editor, so selecting `Copy`, `Cut` or `Paste` from the context menu did
     * nothing. A command registered for the same id is prepended and therefore
     * wins (see `CommandsRegistry.getCommand`), while the context menu still
     * shows a single entry per action.
     */
    overrideClipboardCommands() {
      const AE = cv.ui.manager.editor.AbstractEditor;
      if (AE._clipboardCommandsOverridden) {
        return;
      }
      if (!window.monaco || !window.monaco.editor || typeof window.monaco.editor.registerCommand !== 'function') {
        return;
      }
      AE._clipboardCommandsOverridden = true;
      window.monaco.editor.registerCommand('editor.action.clipboardPasteAction', () => {
        const target = AE.getClipboardTargetEditor();
        if (target) {
          AE.pasteIntoEditor(target);
          return true;
        }
        return false;
      });
      window.monaco.editor.registerCommand('editor.action.clipboardCopyAction', () => {
        const target = AE.getClipboardTargetEditor();
        return target ? AE.copyFromEditor(target, false) : false;
      });
      window.monaco.editor.registerCommand('editor.action.clipboardCutAction', () => {
        const target = AE.getClipboardTargetEditor();
        return target ? AE.copyFromEditor(target, true) : false;
      });
    },

    /**
     * Determine the editor to act on. Usually this is the editor that had the
     * text focus last, because the context menu steals the focus.
     *
     * @return {Object|null} Monaco editor instance
     */
    getClipboardTargetEditor() {
      const AE = cv.ui.manager.editor.AbstractEditor;
      // Prefer the editor that had the text focus last. Opening the context
      // menu focuses the menu, but right-clicking the editor calls
      // editor.focus() first, so this is the editor the action belongs to.
      const last = AE._lastClipboardEditor;
      if (last && last.getModel && last.getModel()) {
        return last;
      }
      const editors =
        window.monaco && window.monaco.editor && window.monaco.editor.getEditors
          ? window.monaco.editor.getEditors()
          : [];
      const focused = editors.find(e => typeof e.hasTextFocus === 'function' && e.hasTextFocus());
      if (focused && focused.getModel && focused.getModel()) {
        return focused;
      }
      return null;
    },

    /**
     * Copy the current selection of the editor to the clipboard and, when
     * requested, delete it (cut).
     *
     * @param editor {Object} Monaco editor instance
     * @param cut {Boolean} delete the selection after copying it
     * @return {Boolean} whether something has been copied
     */
    copyFromEditor(editor, cut) {
      const AE = cv.ui.manager.editor.AbstractEditor;
      const model = editor.getModel && editor.getModel();
      const selection = editor.getSelection && editor.getSelection();
      if (!model || !selection) {
        return false;
      }
      if (typeof selection.isEmpty === 'function' && selection.isEmpty()) {
        return false;
      }
      const text = model.getValueInRange(selection);
      if (!text) {
        return false;
      }
      AE.writeClipboardText(text);
      if (cut) {
        editor.executeEdits('clipboard', [
          {
            identifier: { major: 1, minor: 1 },
            range: selection,
            text: '',
            forceMoveMarkers: true
          }
        ]);
        editor.pushUndoStop();
        editor.focus();
      }
      return true;
    },

    /**
     * Write text to the OS clipboard and remember it in the internal clipboard
     * fallback.
     *
     * @param text {String} text to write
     */
    writeClipboardText(text) {
      const AE = cv.ui.manager.editor.AbstractEditor;
      AE.CLIPBOARD = text;
      const canWrite =
        window.isSecureContext && navigator.clipboard && typeof navigator.clipboard.writeText === 'function';
      if (canWrite) {
        try {
          navigator.clipboard.writeText(text).catch(() => AE.fallbackWriteText(text));
        } catch (e) {
          AE.fallbackWriteText(text);
        }
      } else {
        AE.fallbackWriteText(text);
      }
    },

    /**
     * Fallback for writing to the clipboard when the async Clipboard API is not
     * available (insecure context).
     *
     * @param text {String} text to write
     */
    fallbackWriteText(text) {
      const active = document.activeElement;
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-1000px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } catch (e) {
        // ignore, nothing more we can do
      }
      textarea.remove();
      if (active && typeof active.focus === 'function') {
        try {
          active.focus();
        } catch (e) {
          // ignore
        }
      }
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _handledActions: null,
    _nativePasteSupported: false,

    canHandleAction(actionName) {
      if (actionName === 'save' && this.getFile() && !this.getFile().isWriteable()) {
        return false;
      }
      return this._handledActions && this._handledActions.includes(actionName);
    },

    handleAction(actionName) {
      if (this.canHandleAction(actionName)) {
        switch (actionName) {
          case 'save':
            this.save();
            break;
        }
      }
    },

    configureButton(button) {},
    unConfigureButton(button) {},

    /**
     * Apply what is still being typed to the file, e.g. before the manager is left
     * @return {Promise<Boolean>} false if that is not possible, the user has been informed about the reason then
     */
    applyPendingInput() {
      return Promise.resolve(true);
    },

    /**
     * Take over what is still being typed as far as that is possible without waiting, e.g. before the user is asked what
     * should happen with the unsaved changes
     */
    commitInput() {},

    /**
     * @param file {cv.ui.manager.model.FileItem} file that is opened in this editor, also if another one is shown
     * @return {Boolean} true if {@link #applyPendingInput} is needed before the file can be saved
     */
    hasPendingInput(file) {
      return false;
    },

    /**
     * One editor is responsible for all files that are opened with it, but it shows only one of them
     * @param file {cv.ui.manager.model.FileItem}
     * @return {String|null} content with all changes, null if this editor does not know it
     */
    getFileContent(file) {
      return file && file === this.getFile() ? this.getCurrentContent() : null;
    },

    /**
     * The file has been closed, nothing has to be remembered anymore
     * @param file {cv.ui.manager.model.FileItem}
     */
    forgetFile(file) {},

    _initClient() {
      this._client = cv.io.rest.Client.getFsClient();
    },

    _applyHandlerOptions() {},

    _loadFile(file, old) {
      if (old) {
        qx.event.message.Bus.unsubscribe(old.getBusTopic(), this._onChange, this);
      }
      if (file && file.getType() === 'file') {
        if (file.getContent() !== null) {
          this.setContent(file.getContent());
        } else {
          this._loadFromFs();
        }
        qx.event.message.Bus.subscribe(file.getBusTopic(), this._onChange, this);
      } else {
        this.resetContent();
      }
    },

    _loadFromFs() {
      const file = this.getFile();
      this._client.readSync(
        { path: file.getFullPath() },
        function (err, res) {
          if (this.isDisposed() || file !== this.getFile()) {
            // the content must not end up in the file that has been selected in the meantime
            return;
          }
          if (err) {
            cv.ui.manager.snackbar.Controller.error(err);
          } else {
            if (res instanceof XMLDocument) {
              res = new XMLSerializer().serializeToString(res);
            }
            this.setContent(res);
          }
        },
        this
      );
    },

    _onChange(ev) {
      const data = ev.getData();
      if (data.type === 'fsContentChanged' && data.source !== this) {
        this.setContent(data.data);
      }
    },

    // must be overridden by inheriting classes
    _applyContent() {},

    // must be overridden by inheriting classes
    getCurrentContent() {},

    /**
     * @param type {String} 'created' or 'contentChanged'
     * @param file {cv.ui.manager.model.FileItem} the saved file, another one might be shown in the meantime
     * @param content {String} what has been saved, there might be new changes in the meantime
     * @param err {String?}
     */
    _handleSaveResponse(type, file, content, err) {
      if (err) {
        cv.ui.manager.snackbar.Controller.error(err);
      } else {
        const message = type === 'created' ? this.tr('File has been created') : this.tr('File has been saved');
        cv.ui.manager.snackbar.Controller.info(message);
        this._onSaved(file, content);
        // file content loaded from FS is outdated now
        file.resetContent();
        qx.event.message.Bus.dispatchByName(file.getBusTopic(), {
          type: type,
          file: file,
          data: content,
          source: this
        });
      }
    },

    save(callback, overrideHash) {
      return this.saveFile(this.getFile(), callback, overrideHash);
    },

    /**
     * Save a file that is opened in this editor, also if another one is shown
     * @param file {cv.ui.manager.model.FileItem}
     * @param callback {Function?} called with the response instead of the default handling
     * @param overrideHash {String?}
     * @return {Promise<Boolean>} true if the file has been saved, or if there is nothing to save
     */
    saveFile(file, callback, overrideHash) {
      if (!file.isModified()) {
        return Promise.resolve(true);
      }
      const content = this.getFileContent(file);
      if (typeof content !== 'string') {
        this.error('content of ' + file.getFullPath() + ' is unknown');
        return Promise.resolve(false);
      }
      const isNew = file.isTemporary();
      const params = {
        path: file.getFullPath(),
        hash: overrideHash || file.getHash()
      };
      if (isNew) {
        params.type = 'file';
      }
      return new Promise(resolve => {
        this._client[isNew ? 'createSync' : 'updateSync'](
          params,
          content,
          (err, ...args) => {
            if (callback) {
              callback.call(this, err, ...args);
            } else {
              this._handleSaveResponse(isNew ? 'created' : 'contentChanged', file, content, err);
            }
            resolve(!err);
          },
          this
        );
      });
    },

    /**
     * @param file {cv.ui.manager.model.FileItem?} default is the one that is shown
     * @param content {String?} what has been saved, default is the current content
     */
    _onSaved(file = this.getFile(), content = null) {
      if (file) {
        // the user might have changed something while it was saved
        file.setModified(content !== null && this._isChanged(file, content));
        file.resetTemporary();
      }
    },

    /**
     * @param file {cv.ui.manager.model.FileItem}
     * @param savedContent {String}
     * @return {Boolean} true if there are changes that have not been saved
     */
    _isChanged(file, savedContent) {
      const content = this.getFileContent(file);
      return typeof content === 'string' && content !== savedContent;
    },

    showErrors(path, errorList) {},
    showDecorations(path, decorators) {}
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    if (this._client) {
      this._client = null;
    }
  }
});
