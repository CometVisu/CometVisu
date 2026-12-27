/* Diff.js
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
 * Monaco Texteditor for file content comparison
 */
qx.Class.define('cv.ui.manager.editor.Diff', {
  extend: cv.ui.manager.editor.Source,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    // this._handledActions = [];
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    COUNTER: 0,
    TITLE: qx.locale.Manager.tr('File compare'),
    ICON: cv.theme.dark.Images.getIcon('compare', 18)
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    originalContent: {
      check: 'String',
      init: '',
      apply: '_applyContent'
    },

    modifiedContent: {
      check: 'String',
      init: '',
      apply: '_applyContent'
    },

    editable: {
      check: 'Boolean',
      init: false,
      apply: '_applyEditable'
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _applyEditable(value) {
      if (this._editor) {
        this._editor.updateOptions({ readOnly: !value });
      }
    },

    // overridden, worker is a singleton and not usable for the diff editor
    _initWorker() {},

    _draw() {
      if (!window.monaco) {
        cv.ui.manager.editor.Source.load(this._draw, this);
      } else {
        const domElement = this.getContentElement().getDomElement();
        if (!domElement) {
          this.addListenerOnce('appear', this._draw, this);
        } else {
          this._editor = window.monaco.editor.createDiffEditor(domElement, {
            folding: true,
            autoIndent: true,
            automaticLayout: true,
            theme: 'vs-dark',
            readOnly: !this.getEditable()
          });

          if (this.getFile()) {
            this._loadFile(this.getFile());
          }
        }
      }
    },

    _applyContent() {
      const original = this.getOriginalContent();
      const modified = this.getModifiedContent();
      if (original && modified) {
        const file = this.getFile();
        const originalFile = file instanceof cv.ui.manager.model.CompareFiles ? file.getOriginalFile() : file;
        const modifiedFile = file instanceof cv.ui.manager.model.CompareFiles ? file.getModifiedFile() : file;
        const originalModel = window.monaco.editor.createModel(original, this._getLanguage(originalFile));

        originalModel.updateOptions(this._getDefaultModelOptions());
        const modifiedModel = window.monaco.editor.createModel(modified, this._getLanguage(modifiedFile));

        modifiedModel.updateOptions(this._getDefaultModelOptions());
        const oldModel = this._editor.getModel();
        this._editor.setModel({
          original: originalModel,
          modified: modifiedModel
        });
        if (oldModel) {
          oldModel.original.dispose();
          oldModel.modified.dispose();
        }
      }
    },

    getCurrentContent() {
      return this._editor.getModifiedEditor().getValue();
    },

    // overridden
    getFileContent(file) {
      // the text editor finds the model of the file, but that is not the one with the changes shown here
      return file && file === this.getFile() ? this.getCurrentContent() : null;
    },

    clear() {
      const model = this._editor && this._editor.getModel();
      if (model) {
        model.original.dispose();
        model.modified.dispose();
      }
    },

    save(callback) {
      const handlerOptions = this.getHandlerOptions();
      if (
        this.getFile() instanceof cv.ui.manager.model.FileItem &&
        Object.prototype.hasOwnProperty.call(handlerOptions, 'upgradeVersion') &&
        handlerOptions.upgradeVersion === true
      ) {
        return super.save(callback, 'ignore');
      }
      return undefined;
    },

    /**
     * Save the upgraded config and start the visu with it
     * @return {Promise<Boolean>} false if it could not be saved, the user has been informed about the reason then
     */
    async _applyUpgrade() {
      // without a callback, because the file would still be marked as modified and the browser would warn about lost
      // changes
      const saved = await this.save();
      if (saved) {
        this._startVisu();
      }
      return !!saved;
    },

    _startVisu() {
      // remove #manager to avoid reloading into manager
      window.location.hash = '';
      window.location.reload();
    },

    _loadFile(file, old) {
      if (old && old instanceof cv.ui.manager.model.FileItem) {
        qx.event.message.Bus.unsubscribe(old.getBusTopic(), this._onChange, this);
      }
      if (this._editor) {
        const handlerOptions = this.getHandlerOptions();
        if (
          file &&
          file instanceof cv.ui.manager.model.FileItem &&
          Object.prototype.hasOwnProperty.call(handlerOptions, 'upgradeVersion') &&
          handlerOptions.upgradeVersion === true
        ) {
          if (!file.isWriteable()) {
            cv.ui.manager.snackbar.Controller.error(
              this.tr('"%1" is not writable. Upgrading not possible.', this.getFile().getFullPath())
            );

            cv.ui.manager.Main.getInstance().closeFile(file);
            return;
          }
          qx.event.message.Bus.subscribe(file.getBusTopic(), this._onChange, this);

          this.setEditable(file.isWriteable());
          this._client.readSync(
            { path: file.getFullPath() },
            function (err, res) {
              if (err) {
                cv.ui.manager.snackbar.Controller.error(err);
              } else {
                this.setOriginalContent(res);
                const [err, upgradedContent, changes] = this._upgradeConfig(res);
                if (err) {
                  qxl.dialog.Dialog.error(err);
                  qx.event.message.Bus.dispatchByName('cv.manager.action.close');
                } else {
                  this.setModifiedContent(this._convertToString(upgradedContent));

                  let changesText =
                    changes.length > 0
                      ? '<div>' +
                        qx.locale.Manager.tr('The following changes have been made') +
                        '</div>' +
                        '<ul><li>' +
                        changes.join('</li><li>') +
                        '</li></ul>' +
                        '<div>' +
                        qx.locale.Manager.tr(
                          'You can check the changes in the editor. The left side shows the content before the upgrade and the right side shows the content after the upgrade.'
                        ) +
                        '</div>'
                      : '<div><strong>' + qx.locale.Manager.tr('No changes have been made') + '</strong></div>';

                  let msg =
                    '<h3>' +
                    qx.locale.Manager.tr('Config file has been upgraded to the current library version.')
                      .translate()
                      .toString() +
                    '</h3>' +
                    changesText +
                    '<div>' +
                    qx.locale.Manager.tr('Click "Apply" if you want to save the changes and reload the browser.') +
                    '</div>' +
                    '<div>' +
                    qx.locale.Manager.tr(
                      'Click "Check" if you want to check the changes. You have to save the changes and reload your browser yourself in this case.'
                    ) +
                    '</div>';
                  const d = qxl.dialog.Dialog.confirm(
                    msg,
                    function (ok) {
                      if (ok) {
                        this._applyUpgrade();
                      }
                    },
                    this,
                    qx.locale.Manager.tr('Upgrade successful')
                  );

                  d.set({
                    width: Math.min(qx.bom.Viewport.getWidth(), 600),
                    yesButtonLabel: qx.locale.Manager.tr('Apply'),
                    noButtonLabel: qx.locale.Manager.tr('Check')
                  });

                  file.setModified(true);
                }
              }
            },
            this
          );
        } else if (
          file &&
          file instanceof cv.ui.manager.model.CompareFiles &&
          this.isSupported(file.getModifiedFile())
        ) {
          this.resetEditable();
          this._client.readSync(
            { path: file.getModifiedFile().getFullPath() },
            function (err, res) {
              if (err) {
                cv.ui.manager.snackbar.Controller.error(err);
              } else {
                this.setModifiedContent(res);
              }
            },
            this
          );

          this._client.readSync(
            { path: file.getOriginalFile().getFullPath() },
            function (err, res) {
              if (err) {
                cv.ui.manager.snackbar.Controller.error(err);
              } else {
                this.setOriginalContent(res);
              }
            },
            this
          );
        } else {
          this.resetOriginalContent();
          this.resetModifiedContent();
        }
      }
    }
  }
});
