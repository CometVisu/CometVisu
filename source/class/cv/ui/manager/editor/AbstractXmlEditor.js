/* AbstractXmlEditor.js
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
 * Base class for editors that work on the elements of a config file, using the {@link cv.ui.manager.model.XmlElement}
 * model.
 *
 * It provides everything that does not depend on how the elements are shown: loading the schema, the forms to create
 * and edit elements, the clipboard and the history of changes.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.AbstractXmlEditor', {
  extend: cv.ui.manager.editor.AbstractEditor,
  type: 'abstract',

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this._schemas = {};
    this._drafts = new Map();
    this._buttonListeners = {};
    this.initUnDos(new qx.data.Array());
    this.initReDos(new qx.data.Array());
    this._initWorker();
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    /**
     * Calculate the CRC-32 checksum that is needed to save a file, it has to be the same as in
     * resource/manager/crc32.js
     * @param content {String}
     * @return {Number}
     */
    getHash(content) {
      let crc = 0xffffffff;
      for (const byte of new window.TextEncoder().encode(content)) {
        crc ^= byte;
        for (let i = 0; i < 8; i++) {
          crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
        }
      }
      return (crc ^ 0xffffffff) >>> 0;
    }
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    ready: {
      refine: true,
      init: false
    },

    // show expert level settings
    expert: {
      check: 'Boolean',
      init: false
    },

    selected: {
      check: 'cv.ui.manager.model.XmlElement',
      nullable: true,
      event: 'changeSelected',
      apply: '_applySelected'
    },

    clipboard: {
      check: 'cv.ui.manager.model.XmlElement',
      nullable: true,
      event: 'changeClipboard',
      apply: '_applyClipboard'
    },

    unDos: {
      check: 'qx.data.Array',
      deferredInit: true
    },

    reDos: {
      check: 'qx.data.Array',
      deferredInit: true
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _schemas: null,
    _workerWrapper: null,
    // true as long as a form is open
    _editing: false,
    _buttonListeners: null,
    _structure: null,
    __groupedChanges: null,
    // file the content belongs to, the property is already changed while another one is loaded
    _contentFile: null,
    // file => what is needed to continue with its unsaved changes, see _keepDraft
    _drafts: null,

    /*
    ***********************************************
      TO BE IMPLEMENTED BY THE EDITORS
    ***********************************************
    */

    /**
     * @return {cv.ui.manager.model.XmlElement|null} root element of the loaded config
     */
    _getRootElement() {
      throw new Error('Abstract method call: _getRootElement');
    },

    /**
     * Called when the user has selected another element
     * @param value {cv.ui.manager.model.XmlElement|null}
     * @param old {cv.ui.manager.model.XmlElement|null}
     */
    _applySelected(value, old) {},

    /**
     * @param file {cv.ui.manager.model.FileItem} the file that is still shown
     * @return {Map|null} what is needed to continue with the unsaved changes of the file, null if there are none. The
     *   key root is always needed (null with the key savedContent if the content cannot be read), the history is added
     *   to it.
     */
    _createDraft(file) {
      return null;
    },

    /**
     * Show the unsaved changes of a file again
     * @param file {cv.ui.manager.model.FileItem}
     * @param draft {Map} see {@link #_createDraft}
     */
    _applyDraft(file, draft) {},

    /**
     * Restrict the elements the user can choose from, when a new one is created
     * @param names {String[]} names of all elements that are allowed at that position
     * @return {String[]}
     */
    _filterCreatable(names) {
      return names;
    },

    /**
     * Called with a new element before its attributes are edited
     * @param node {Element}
     * @param schemaElement {cv.ui.manager.model.schema.Element}
     */
    _prepareNewNode(node, schemaElement) {},

    /**
     * Let the user edit a new element before it is added
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {Promise} resolves with a falsy value if the element should not be added
     */
    _editNewElement(element) {
      // only show edit dialog when we actually have something to edit
      return element.isShowEditButton() ? this._onEdit(null, element, true) : Promise.resolve(true);
    },

    /**
     * Called after a new element has been added
     * @param element {cv.ui.manager.model.XmlElement}
     */
    _onCreated(element) {},

    /**
     * Called after a change has been undone or redone
     * @param elementChange {cv.ui.manager.model.ElementChange}
     */
    _onReverted(elementChange) {},

    /**
     * Show the help for this editor, only needed if it handles the 'help' action
     */
    _showHelp() {},

    /*
    ***********************************************
      SCHEMA AND VALIDATION
    ***********************************************
    */

    _initWorker() {
      this._workerWrapper = cv.ui.manager.editor.Worker.getInstance();
    },

    async getSchema(file) {
      if (file.startsWith('../')) {
        file = file.substring(3);
      }
      if (!Object.prototype.hasOwnProperty.call(this._schemas, file)) {
        this._schemas[file] = await cv.ui.manager.model.Schema.getInstance(file);
      }
      return new Promise((resolve, reject) => {
        this._schemas[file].onLoaded(function () {
          this.setReady(true);
          resolve(this._schemas[file]);
        }, this);
      });
    },

    /*
    ***********************************************
      ACTIONS
    ***********************************************
    */

    handleAction(actionName) {
      if (this.canHandleAction(actionName)) {
        switch (actionName) {
          case 'undo':
            if (!this._editing) {
              this.undo();
            }
            break;

          case 'redo':
            if (!this._editing) {
              this.redo();
            }
            break;

          case 'cut':
            this._onCut();
            break;

          case 'copy':
            this._onCopy();
            break;

          case 'paste':
            this._onPaste();
            break;

          case 'help':
            if (!this._editing) {
              this._showHelp();
            }
            break;

          default:
            super.handleAction(actionName);
            break;
        }
      }
    },

    configureButton(actionId, button) {
      switch (actionId) {
        case 'undo':
          this._buttonListeners[actionId] = this.getUnDos().addListener('changeLength', () => {
            const length = this.getUnDos().length;
            if (length > 0) {
              button.setEnabled(true);
              button.setToolTipText(
                this.tr(
                  'Undo: %1',
                  this.getUnDos()
                    .getItem(length - 1)
                    .getTitle()
                )
              );
            } else {
              button.setEnabled(false);
              button.resetToolTipText();
            }
          });

          button.setEnabled(this.getUnDos().length > 0);
          break;

        case 'redo':
          this._buttonListeners[actionId] = this.getReDos().addListener('changeLength', () => {
            const length = this.getReDos().length;
            if (length > 0) {
              button.setEnabled(true);
              button.setToolTipText(
                this.tr(
                  'Redo: %1',
                  this.getReDos()
                    .getItem(length - 1)
                    .getTitle()
                )
              );
            } else {
              button.setEnabled(false);
              button.resetToolTipText();
            }
          });

          button.setEnabled(this.getReDos().length > 0);
          break;

        case 'cut':
          this.bind('selected', button, 'enabled', {
            converter(value) {
              return value ? value.isDeletable() : false;
            }
          });

          break;

        case 'copy':
          this.bind('selected', button, 'enabled', {
            converter(value) {
              return !!value;
            }
          });

          break;

        case 'paste':
          this.bind('clipboard', button, 'enabled', {
            converter(value) {
              return !!value;
            }
          });

          break;
      }
    },

    unConfigureButton(actionId, button) {
      switch (actionId) {
        case 'undo':
          if (this._buttonListeners[actionId]) {
            this.getUnDos().removeListenerById(this._buttonListeners[actionId]);

            delete this._buttonListeners[actionId];
          }
          button.setEnabled(false);
          break;

        case 'redo':
          if (this._buttonListeners[actionId]) {
            this.getReDos().removeListenerById(this._buttonListeners[actionId]);

            delete this._buttonListeners[actionId];
          }
          button.setEnabled(false);
          break;

        case 'paste':
        case 'cut':
        case 'copy':
          this.removeRelatedBindings(button);
          break;
      }
    },

    /*
    ***********************************************
      HISTORY
    ***********************************************
    */

    addUndo(elementChange) {
      if (elementChange instanceof cv.ui.manager.model.ElementChange) {
        if (this.__groupedChanges) {
          this.__groupedChanges.push(elementChange);
        } else {
          this.getUnDos().push(elementChange);
        }
      }
    },

    /**
     * Combine several changes to one, that is undone at once
     * @param element {cv.ui.manager.model.XmlElement} element that is changed, or that contains the changed elements
     * @param callback {Function} changes the elements
     * @param title {String?} what has been done, default is 'Change' with the title of the element
     * @return {Boolean} true if something has been changed
     */
    _groupChanges(element, callback, title) {
      title = title || this.tr('Change %1', element.getTitle());
      const changes = (this.__groupedChanges = []);
      try {
        callback();
      } finally {
        this.__groupedChanges = null;
        if (changes.length > 0) {
          const [first] = changes;
          const isSimple =
            changes.length === 1 && first.getElement() === element && first.getChangeType() === 'content';
          this.addUndo(
            isSimple ? first : new cv.ui.manager.model.ElementChange(title, element, changes, 'group')
          );
          this.clearReDos();
        }
      }
      return changes.length > 0;
    },

    undo() {
      const unDos = this.getUnDos();
      if (unDos.length > 0) {
        const elementChange = unDos.pop();
        if (elementChange.undo()) {
          this.getReDos().push(elementChange);
          this._onReverted(elementChange);
        } else {
          this.error('could not undo ' + elementChange.getTitle());
          unDos.push(elementChange);
        }
      }
    },

    redo() {
      const reDos = this.getReDos();
      if (reDos.length > 0) {
        const elementChange = reDos.pop();
        if (elementChange.redo()) {
          this.getUnDos().push(elementChange);
          this._onReverted(elementChange);
        } else {
          this.error('could not redo ' + elementChange.getTitle());
          reDos.push(elementChange);
        }
      }
    },

    /*
    ***********************************************
      SEVERAL FILES
    ***********************************************
    */

    /**
     * There is only one instance of an editor for all files. Remember the unsaved changes of a file, and how to undo
     * them, before another one is shown.
     * @param file {cv.ui.manager.model.FileItem} the file that is still shown
     */
    _keepDraft(file) {
      const draft = this._contentFile === file ? this._createDraft(file) : null;
      if (!draft) {
        return;
      }
      draft.unDos = this.getUnDos().toArray().slice();
      draft.reDos = this.getReDos().toArray().slice();
      // they are still needed, so they must not be disposed
      this.getUnDos().removeAll();
      this.getReDos().removeAll();
      draft.listenerId = file.addListener('changeModified', () => {
        // saved or discarded
        if (!file.isModified()) {
          this.forgetFile(file);
        }
      });
      this._drafts.set(file, draft);
    },

    /**
     * Continue with the unsaved changes of a file
     * @param file {cv.ui.manager.model.FileItem}
     */
    _restoreDraft(file) {
      const draft = this._drafts.get(file);
      const content = this.getFileContent(file);
      file.removeListenerById(draft.listenerId);
      this._drafts.delete(file);
      qx.event.message.Bus.subscribe(file.getBusTopic(), this._onChange, this);
      this._contentFile = file;
      this.getUnDos().append(draft.unDos);
      this.getReDos().append(draft.reDos);
      this._workerWrapper.open(file, content, null, { validate: false, initialValidation: true, modified: false });
      this._applyDraft(file, draft);
    },

    // overridden
    forgetFile(file) {
      const draft = this._drafts.get(file);
      if (draft) {
        this._drafts.delete(file);
        file.removeListenerById(draft.listenerId);
        this._disposeDraft(draft);
      }
    },

    _disposeDraft(draft) {
      draft.unDos.concat(draft.reDos).forEach(change => change.dispose());
    },

    // overridden
    getFileContent(file) {
      if (file && file === this._contentFile) {
        return this.getCurrentContent();
      }
      const draft = this._drafts.get(file);
      if (!draft) {
        return null;
      }
      return draft.root ? cv.util.Prettifier.xml(draft.root.getNode().ownerDocument) : draft.savedContent;
    },

    // overridden
    saveFile(file, callback, overrideHash) {
      const content = this.getFileContent(file);
      if (content !== null) {
        // the worker needs some time to calculate it, and it only knows the file that is shown
        file.setHash(cv.ui.manager.editor.AbstractXmlEditor.getHash(content));
      }
      return super.saveFile(file, callback, overrideHash);
    },

    clearUnDosReDos() {
      this.getUnDos()
        .removeAll()
        .forEach(elem => elem.dispose());
      this.clearReDos();
    },

    clearReDos() {
      this.getReDos()
        .removeAll()
        .forEach(elem => elem.dispose());
    },

    /*
    ***********************************************
      CREATE, EDIT AND DELETE ELEMENTS
    ***********************************************
    */

    /**
     * Create a new element an insert if after target
     *
     * @param target {cv.ui.manager.model.XmlElement} target element
     * @param position {String} one of "after", "before" or "inside"
     * @param elementName {String?} if not set a selection of possible elements at that position will be shown
     * @private
     */
    _onCreate(target, position, elementName) {
      const parent = position === 'inside' || position === 'first-child' ? target : target.getParent();
      const parentSchemaElement = parent.getSchemaElement();
      let addable = parent.getAddableChildren(false);
      if (addable.length > 0) {
        // check if a child could be added at this position
        const children = parent.getChildren();
        // only check if we already have children, because otherwise we can add any child even in ordered sequences
        if (!parentSchemaElement.areChildrenSortable() && position !== 'inside' && children.length > 0) {
          // we only care about the first level here
          const sorting = parentSchemaElement.getFirstLevelElementSorting();
          let minPosition = 0;
          let maxPosition = 0;
          if (position === 'before') {
            maxPosition = sorting[target.getName()];
            const targetIndex = children.indexOf(target);
            if (targetIndex > 0) {
              let found = false;
              // find the first real element before that is not from the same type
              for (let i = targetIndex - 1; i >= 0; i--) {
                const sibling = children.getItem(i);
                if (!sibling.getName().startsWith('#') && sibling.getName() !== target.getName()) {
                  minPosition = sorting[sibling.getName()];
                  found = true;
                  break;
                }
              }
              if (!found) {
                // only siblings of the same type
                minPosition = maxPosition;
              }
            }
          } else if (position === 'after') {
            minPosition = sorting[target.getName()];
            const targetIndex = children.indexOf(target);
            if (targetIndex < children.length - 1) {
              // find the first real element after that is not from the same type
              let found = false;
              for (let i = targetIndex; i < children.length; i++) {
                const sibling = children.getItem(i);
                if (!sibling.getName().startsWith('#') && sibling.getName() !== target.getName()) {
                  maxPosition = sorting[sibling.getName()];
                  found = true;
                  break;
                }
              }
              if (!found) {
                // only siblings of the same type
                maxPosition = minPosition;
              }
            } else {
              // we want to append ot to the end
              maxPosition = minPosition + 1;
            }
          } else if (position === 'first-child') {
            // add before first child
            const firstChild = children.getItem(0);
            maxPosition = sorting[firstChild.getName()];
          }
          addable = addable.filter(
            name =>
              Object.prototype.hasOwnProperty.call(sorting, name) &&
              sorting[name] <= maxPosition &&
              sorting[name] >= minPosition
          );
        }
      }
      addable = this._filterCreatable(addable);
      if (elementName) {
        addable = addable.filter(name => name === elementName);
      }
      if (addable.length > 0) {
        this._editing = true;
        let typeChooserForm;
        if (addable.length > 1) {
          // user has to select a type
          typeChooserForm = new cv.ui.manager.form.ElementForm({
            allowCancel: true,
            context: this,
            message: this.tr(
              '<p style=\'font-weight:bold\'>Choose element</p><p>Several possible element can be created at this position, please select one to proceed.</p>'
            ),

            formData: {
              type: {
                type: 'SelectBox',
                label: this.tr('Choose element'),
                help: this.tr('Please choose the element you want to add here.'),

                options: addable
                  .sort((a, b) => {
                    if (a.startsWith('#') && !b.startsWith('#')) {
                      return 1;
                    } else if (!a.startsWith('#') && b.startsWith('#')) {
                      return -1;
                    }
                    return a.localeCompare(b);
                  })
                  .map(name => ({ label: name, value: name })),
                validation: {
                  required: true
                }
              }
            }
          })
            .show()
            .promise();
        } else {
          typeChooserForm = Promise.resolve({ type: addable[0] });
        }
        typeChooserForm.then(result => {
          this._editing = false;
          if (result) {
            const type = result.type;
            // create new element, open the edit dialog and insert it
            const document = target.getNode().ownerDocument;
            let element;
            let isElement = false;
            switch (type) {
              case '#comment':
                element = document.createComment('');
                break;

              case '#text':
                element = document.createTextNode('');
                break;

              case '#cdata-section':
                element = document.createCDATASection('');
                break;

              default:
                element = document.createElement(type);
                isElement = true;
                break;
            }

            const schemaElement = parentSchemaElement.getSchemaElementForElementName(type);

            const initChildren = function (element, schemaElement) {
              const requiredChildren = schemaElement.getRequiredElements();
              if (requiredChildren.length > 1) {
                if (!schemaElement.areChildrenSortable()) {
                  // a special order 1s required
                  const allowedSorting = schemaElement.getAllowedElementsSorting();
                  requiredChildren.sort(cv.ui.manager.model.schema.Element.sortChildNodes(allowedSorting));
                }
              }
              requiredChildren.forEach(childName => {
                const child = document.createElement(childName);
                element.appendChild(child);
                // do this recursively
                initChildren(child, schemaElement.getSchemaElementForElementName(childName));
              });
              if (schemaElement.isTextContentRequired()) {
                const child = document.createTextNode('-');
                element.appendChild(child);
              }
            };
            if (isElement) {
              initChildren(element, schemaElement);
              this._prepareNewNode(element, schemaElement);
            }

            const xmlElement = new cv.ui.manager.model.XmlElement(element, schemaElement, target.getEditor(), parent);

            // load the "empty" element to init the modification comparison
            xmlElement.load();
            this._editNewElement(xmlElement)
              .then(data => {
                if (data) {
                  // finally insert the new node
                  switch (position) {
                    case 'before':
                      xmlElement.insertBefore(target);
                      break;

                    case 'after':
                      xmlElement.insertAfter(target);
                      break;

                    case 'inside':
                      target.insertChild(xmlElement, -1, false, 'added');
                      break;

                    case 'first-child':
                      target.insertChild(xmlElement, 0, false, 'added');
                      break;
                  }

                  this._onCreated(xmlElement);
                }
              }, this)
              .catch(err => this.error(err));
          }
        });
      }
    },

    _onEdit(ev, element, isNew) {
      if (!this.getFile() || !this.getFile().isWriteable()) {
        return null;
      }
      let title;
      let caption;
      if (!element) {
        if (this.getSelected()) {
          element = this.getSelected();
        } else {
          return null;
        }
      }
      if (!element.getShowEditButton()) {
        return null;
      }
      element.load();
      const formData = {};
      const typeElement = element.getSchemaElement();
      let convertToCData = false;
      if (isNew) {
        title = this.tr('Create new %1 element', element.getName());
        caption = this.tr(
          'Please edit the attributes of the new %1 element, that will be added to the chosen position.',
          element.getName()
        );
      } else {
        title = this.tr('Edit element attributes');
        caption = element.isEditable() ? this.tr('Edit %1', element.getName()) : this.tr('Show %1', element.getName());
      }
      if (element.getNode().nodeType === Node.ELEMENT_NODE) {
        const allowed = typeElement.getAllowedAttributes();
        Object.keys(allowed).forEach(name => {
          const attribute = allowed[name];
          if (!this.getExpert()) {
            const appInfo = attribute.getAppinfo();
            if (appInfo.includes('level:expert')) {
              // do not this this attribute
              return;
            }
          }
          formData[name] = this._getAttributeFormDefinition(element, attribute);
        });
        if (typeElement.isChildElementAllowed('*')) {
          const parser = new DOMParser();
          const attrName = element.getNode().nodeName === 'custom' ? '#innerHTML' : '#outerHTML';
          if (isNew) {
            title = this.tr('Create new %1 element', element.getName());
            caption = this.tr(
              'Please edit the content of the new %1 element, that will be added to the chosen position.',
              element.getName()
            );
          } else {
            title = attrName === '#outerHTML' ? this.tr('Edit element and content') : this.tr('Edit element content');
          }
          formData[attrName] = {
            type: 'TextArea',
            label: '',
            lines: 5,
            autoSize: true,
            width: Math.min(qx.bom.Viewport.getWidth(), 500),
            enabled: element.isEditable(),
            value: attrName === '#outerHTML' ? element.getNode().outerHTML : element.getNode().innerHTML,
            validation: {
              validator(value) {
                if (value) {
                  const dom = parser.parseFromString(value, 'text/xml');
                  if (dom.getElementsByTagName('parsererror').length > 0) {
                    throw new qx.core.ValidationError(qx.locale.Manager.tr('This is not a valid value.'));
                  }
                }
              }
            }
          };
        }
      } else if (
        element.getNode().nodeType === Node.TEXT_NODE ||
        element.getNode().nodeType === Node.COMMENT_NODE ||
        element.getNode().nodeType === Node.CDATA_SECTION_NODE
      ) {
        title = this.tr('Edit text content', element.getName());
        caption = '';
        let nodeName = element.getNode().nodeName;
        // only in text-only mode we can add text editing to the form
        const docs = typeElement.getDocumentation();
        formData[nodeName] = {
          type: 'TextArea',
          label: '',
          lines: 1,
          autoSize: true,
          width: Math.min(qx.bom.Viewport.getWidth(), 500),
          placeholder: this.tr('not set'),
          help: docs.join('<br/>'),
          enabled: element.isEditable(),
          value: element.getTextContent(),
          validation: {
            validator(value) {
              if (value instanceof qx.ui.form.ListItem) {
                value = value.getModel().getValue();
              }
              if (!typeElement.isValueValid(value)) {
                throw new qx.core.ValidationError(qx.locale.Manager.tr('This is not a valid value.'));
              }
            }
          }
        };

        if (element.isTextNode()) {
          let type = '';
          let language = '';
          const parent = element.getParent();
          switch (parent.getName()) {
            case 'status':
              type = element.getParent().getAttribute('type');
              convertToCData = (type === 'html' || type === 'xml');
              break;

            case 'style':
              type = 'css';
              convertToCData = true;
              break;

            case 'formula':
              type = 'js';
              language = 'javascript';
              convertToCData = true;
              break;

            case 'dataset':
              if ((parent.getAttribute('src') || '').startsWith('flux://')) {
                type = 'flux';
              }
              convertToCData = true;
              break;
          }
          convertToCData = convertToCData && element.getNode().nodeType === Node.TEXT_NODE;
          if (convertToCData) {
            // the element itself is not converted before the changes are saved
            const newNodeName = '#cdata-section';
            formData[newNodeName] = formData[nodeName];
            delete formData[nodeName];
            nodeName = newNodeName;
          }

          // special handling for status content: check of source editor supports the type and use it instead of a plain
          // TextArea
          if (type && cv.ui.manager.editor.Source.SUPPORTED_FILES('test.' + type)) { // eslint-disable-line new-cap
            formData[nodeName].type = 'SourceEditor';
            formData[nodeName].language = language || type;
            formData[nodeName].width = Math.min(qx.bom.Viewport.getWidth(), 800);
            delete formData[nodeName].placeholder;
          }
        }
        this._checkProvider(
          element.getParent().getName() + '@' + element.getName(),
          formData[nodeName],
          element.getNode()
        );
      }
      this._editing = true;

      const formDialog = new cv.ui.manager.form.ElementForm({
        allowCancel: true,
        context: this,
        caption: title,
        message: caption,
        formData: formData,
        minWidth: Math.min(qx.bom.Viewport.getWidth(), 400),
        maxWidth: qx.bom.Viewport.getWidth()
      }).show();
      return formDialog.promise().then(data => {
        if (data && element.isEditable()) {
          // save changes
          if (convertToCData) {
            element.convertTextNodeType(Node.CDATA_SECTION_NODE);
          }
          element.setAttributes(data);
          this.clearReDos();
          if (
            !Object.prototype.hasOwnProperty.call(data, '#outerHTML') &&
            !Object.prototype.hasOwnProperty.call(data, '#innerHTML')
          ) {
            element.validate();
          }
        }
        this._editing = false;
        formDialog.destroy();
        return data;
      });
    },

    _getAttributeFormDefinition(element, attribute) {
      const docs = attribute.getDocumentation();
      const def = {
        type: 'TextField',
        label: attribute.getName(),
        placeholder: ' - ' + this.tr('not set') + ' - ',
        help: docs.join('<br/>'),
        enabled: element.isEditable(),
        value: element.getAttribute(attribute.getName()) || attribute.getDefaultValue(),
        validation: {
          required: !attribute.isOptional(),
          validator(value) {
            if (value instanceof qx.ui.form.ListItem) {
              value = value.getModel().getValue();
            }
            if (!attribute.isValueValid(value)) {
              throw new qx.core.ValidationError(qx.locale.Manager.tr('This is not a valid value.'));
            }
          }
        }
      };

      switch (attribute.getTypeString()) {
        case 'boolean':
          def.type = 'CheckBox';
          def.value =
            def.value === '' || def.value === null || def.value === undefined
              ? null
              : ['true', '1'].includes(def.value);
          delete def.placeholder;
          break;

        case 'string': {
          const enums = attribute.getEnumeration();
          if (enums.length > 0) {
            def.type = 'SelectBox';
            delete def.placeholder;
            def.options = [];
            enums.forEach(name => {
              def.options.push({ label: name, value: name });
            });
            if (attribute.isOptional()) {
              // allow empty value
              def.options.unshift({
                label: ' - ' + this.tr('not set') + ' - ',
                value: ''
              });
            }
          } else {
            // check if we have a dataprovider for this
            this._checkProvider(element.getName() + '@' + attribute.getName(), def, element.getNode());
          }
          break;
        }
      }

      return def;
    },

    _checkProvider(id, formData, element) {
      const provider = cv.ui.manager.editor.data.Provider.get(id);
      if (provider) {
        if (typeof provider.getLive === 'function') {
          formData.options = provider.getLive(element);
        } else if (provider.data) {
          formData.options = provider.data;
        } else {
          this.error('misconfigured provider found for ' + id);
        }
        formData.type = provider.userInputAllowed ? 'VirtualComboBox' : 'VirtualSelectBox';
      } else if (['mapping', 'styling'].includes(id.split('@').pop())) {
        const type = id.split('@').pop();
        // these are directly filled from data inside the currently used config
        const rootNode = this._getRootElement().getNode();
        formData.type = 'SelectBox';
        formData.options = [];
        const selector = this._structure === 'tile' ? 'cv-meta > cv-' + type : 'meta > ' + type + 's > ' + type;
        rootNode.querySelectorAll(selector).forEach(element => {
          const name = element.getAttribute('name');
          formData.options.push({ label: name, value: name });
        });
        const { value } = formData;
        if (value && !formData.options.some(option => option.value === value)) {
          // must not get lost when the form is saved, e.g. if it is added to the config later
          formData.options.push({ label: value, value });
        }
      }
      if (formData.type.endsWith('SelectBox')) {
        // not allowed here
        delete formData.placeholder;
        if (!formData.validation.required) {
          if (formData.options instanceof Promise) {
            formData.options
              .then(res => {
                if (Array.isArray(res)) {
                  res.unshift({
                    label: ' - ' + this.tr('not set') + ' - ',
                    value: ''
                  });
                }
              })
              .catch(() => {}); // ignore error here, will be handled somewhere else
          } else {
            // do not change the options of the provider, they are used again for the next form
            formData.options = [{ label: ' - ' + this.tr('not set') + ' - ', value: '' }].concat(formData.options);
          }
        }
      }
    },

    _onDelete(ev, element) {
      if (!element) {
        element = this.getSelected();
      }
      if (element && element.isDeletable()) {
        element.remove();
        this.clearReDos();
        return element;
      }
      return null;
    },

    /*
    ***********************************************
      CLIPBOARD
    ***********************************************
    */

    _applyClipboard(value) {
      const content = value ? value.getNode().outerHTML : '';
      const useFallback = () => {
        cv.ui.manager.editor.AbstractEditor.CLIPBOARD = content;
      };
      try {
        // rejected without permission or when an iframe (e.g. the preview) has the focus
        navigator.clipboard.writeText(content).catch(useFallback);
      } catch (e) {
        // clipboard api is only available in secure environment, otherwise we have to do it ourself
        useFallback();
      }
    },

    _onCut() {
      if (this._editing) {
        document.execCommand('cut');
      } else {
        const element = this._onDelete();
        if (element) {
          this.setClipboard(element);
        }
      }
    },

    _onCopy() {
      if (this._editing) {
        document.execCommand('copy');
      } else {
        const element = this.getSelected();
        if (element) {
          const copy = element.clone();
          this.setClipboard(copy);
        }
      }
    },

    _onPaste() {
      if (this._editing) {
        // a source code field is focused, its own paste handling applies
        return;
      }
      const target = this.getSelected();
      const clipboardElement = this.getClipboard();
      if (target && clipboardElement) {
        // the element that has been cut is still needed to undo that, maybe in another file
        if (target.insertChild(clipboardElement.clone(), -1, false, 'added')) {
          // this was successful, clean the clipboard
          this.resetClipboard();
        }
      }
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    Array.from(this._drafts.keys()).forEach(file => this.forgetFile(file));
    this._drafts = null;
    this._contentFile = null;
    this._schemas = null;
    this._buttonListeners = null;
    this._workerWrapper = null;
  }
});
