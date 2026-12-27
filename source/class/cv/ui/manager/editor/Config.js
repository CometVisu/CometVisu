/* Config.js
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
 * Editor for the (hidden) configuration.
 */
qx.Class.define('cv.ui.manager.editor.Config', {
  extend: cv.ui.manager.editor.AbstractEditor,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this._handledActions = ['save'];
    this._setLayout(new qx.ui.layout.VBox(8));
    this._createChildControl('list');
    this._createChildControl('add-section');
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    TITLE: qx.locale.Manager.tr('Hidden configuration')
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    appearance: {
      refine: true,
      init: 'cv-editor-config'
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _model: null,
    _listController: null,
    // JSON of the saved config
    __savedData: null,

    _initClient() {
      this._client = cv.io.rest.Client.getConfigClient();
      this._client.addListener('getSuccess', this._onModelValueChange, this);
      this._client.addListener('updateSuccess', this._onSaved, this);
      this._client.addListener('error', function(ev) {
        let data = ev.getData();
        if (typeof data === 'string') {
          if (data.startsWith('{') && data.endsWith('}')) {
            try {
              data = JSON.parse(data);
            } catch (e) {}
          }
        }
        if (data && data.error) {
          data = data.error;
        }
        if (data && data.message) {
          cv.ui.manager.snackbar.Controller.error(data.message);
        }
      }, this);
    },

    _loadFile(file) {
      if (file) {
        this._client.get({ section: '*', key: '*' });
      }
    },

    _onModelValueChange(ev) {
      if (this.getFile()) {
        const content = ev.getData();
        if (Object.prototype.hasOwnProperty.call(content, 'error')) {
          // loading error
          qxl.dialog.Dialog.confirm(
            this.tr(
              'Hidden configuration has a syntax error and could not be loaded, you can try to fix the problem in the text editor. Do you want to open the file in the text editor?'
            ),
            function (confirmed) {
              const file = this.getFile();
              qx.event.message.Bus.dispatchByName('cv.manager.action.close', file);

              if (confirmed) {
                qx.event.message.Bus.dispatchByName('cv.manager.openWith', {
                  file: file,
                  handler: 'cv.ui.manager.editor.Source',
                  handlerOptions: {
                    jumpToError: true
                  }
                });
              }
            },
            this,
            qx.locale.Manager.tr('Hidden configuration error')
          );
        } else {
          this.setContent(content);
        }
      }
    },

    // overridden
    _applyContent(value) {
      const model = this._listController.getModel();
      model.removeAll();

      Object.keys(value).forEach(function (sectionName) {
        const section = new cv.ui.manager.model.config.Section(sectionName);
        Object.keys(value[sectionName]).forEach(function (optionKey) {
          section.addOption(optionKey, value[sectionName][optionKey]);
        }, this);
        model.push(section);
      }, this);

      this.__savedData = this.__getState();
      this.__checkForModification();
    },

    // overridden
    getCurrentContent() {
      return this.getContent();
    },

    _onDeleteSection(ev) {
      if (this.getFile() && this.getFile().isWriteable()) {
        const section = ev.getData();
        const model = this._listController.getModel();
        model.remove(section);
        this.__checkForModification();
      }
    },

    // compare current controller model with the loaded config content
    __checkForModification() {
      const file = this.getFile();
      if (file) {
        file.setModified(this.__savedData !== this.__getState());
      }
    },

    /**
     * @return {String} everything that has been entered, also if it is not valid
     */
    __getState() {
      const sections = this._listController.getModel().toArray();
      return JSON.stringify(
        sections.map(section => [
          section.getName(),
          section
            .getOptions()
            .toArray()
            .filter(option => !option.isEmpty())
            .map(option => [option.getKey(), option.getValue()])
        ])
      );
    },

    save() {
      if (!this.getFile() || !this.getFile().isWriteable()) {
        cv.ui.manager.snackbar.Controller.info(this.tr('Hidden configuration file (hidden.php) not writeable'));

        return;
      }
      // check for duplicate section names of keys
      const model = this._listController.getModel();
      const keys = [];
      let valid = true;
      model.forEach(function (section) {
        const key = section.getName();
        if (!key) {
          valid = false;
        }
        if (!keys.includes(key)) {
          keys.push(key);
        } else {
          valid = false;
          cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('Section name duplicate: "%1".', key));
        }
        // check for key duplicates in this sections options
        const optionKeys = [];
        section.getOptions().forEach(function (option) {
          if (option.isEmpty()) {
            return;
          }
          const optionKey = option.getKey();
          try {
            option.getSavedValue();
          } catch (e) {
            valid = false;
            cv.ui.manager.snackbar.Controller.error(
              qx.locale.Manager.tr('Option "%1" in section "%2" is no valid JSON.', optionKey, key)
            );
          }
          if (!optionKey) {
            valid = false;
          }
          if (!optionKeys.includes(optionKey)) {
            optionKeys.push(optionKey);
          } else {
            valid = false;
            cv.ui.manager.snackbar.Controller.error(
              qx.locale.Manager.tr('Option key duplicate: "%1" in section "%2".', optionKey, key)
            );
          }
        }, this);
      }, this);

      if (valid) {
        const data = {};
        this._listController.getModel().forEach(function (section) {
          const options = {};
          section.getOptions().forEach(function (option) {
            if (!option.isEmpty()) {
              options[option.getKey()] = option.getSavedValue();
            }
          });
          data[section.getName()] = options;
        }, this);
        const savedData = this.__getState();
        this._client.saveSync(
          null,
          data,
          function (err) {
            if (err) {
              cv.ui.manager.snackbar.Controller.error(
                this.tr('Saving hidden config failed with error %1 (%2)', err.status, err.statusText)
              );
            } else {
              cv.ui.manager.snackbar.Controller.info(this.tr('Hidden config has been saved'));

              this.__savedData = savedData;
              this._onSaved();
              // there might be new changes in the meantime
              this.__checkForModification();
            }
          },
          this
        );
      } else {
        cv.ui.manager.snackbar.Controller.error(qx.locale.Manager.tr('Section is invalid and has not been saved.'));
      }
    },

    // overridden
    _createChildControlImpl(id) {
      let control;

      switch (id) {
        case 'list':
          control = new qx.ui.form.List();
          control.setEnableInlineFind(false);
          this._listController = new qx.data.controller.List(new qx.data.Array(), control);

          this._listController.setDelegate({
            createItem() {
              return new cv.ui.manager.form.SectionListItem();
            },

            configureItem: function (item) {
              item.addListener('delete', this._onDeleteSection, this);
              item.addListener('change', this.__checkForModification, this);
            }.bind(this),

            bindItem: function (controller, item, index) {
              controller.bindProperty('', 'model', null, item, index);
              this.bind('file.writeable', item, 'readOnly', {
                converter(value) {
                  return !value;
                }
              });
            }.bind(this)
          });

          this._add(control, { flex: 1 });
          break;

        case 'buttons':
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox(8));
          this._add(control);
          break;

        case 'add-section':
          control = new qx.ui.form.Button(this.tr('Add section'));
          control.addListener('execute', () => {
            this._listController.getModel().push(new cv.ui.manager.model.config.Section(''));
            this.__checkForModification();
          });
          this.bind('file.writeable', control, 'visibility', {
            converter(value) {
              return value ? 'visible' : 'excluded';
            }
          });

          this.getChildControl('buttons').add(control);
          break;
      }

      return control || super._createChildControlImpl(id);
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this._disposeObjects('_model', '_listController');
  }
});
