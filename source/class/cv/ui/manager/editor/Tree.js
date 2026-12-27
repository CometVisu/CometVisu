/* Tree.js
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
 * New XML-Editor base on a node tree
 */
qx.Class.define('cv.ui.manager.editor.Tree', {
  extend: cv.ui.manager.editor.AbstractXmlEditor,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this._setLayout(new qx.ui.layout.Grow());
    this._handledActions = ['save', 'cut', 'copy', 'paste', 'undo', 'redo', 'help'];

    this.__modifiedElements = [];
    this.__modifiedPreviewElements = new qx.data.Array();
    this.__modifiedPreviewElements.addListener('changeLength', this.__updatePreviewState, this);
    this.__previewedChanges = new Map();
    qx.core.Init.getApplication().getRoot().addListener('keyup', this._onElementKeyUp, this);
    this.addListener('resize', this._maintainPreviewVisibility, this);
    this._draw();
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    SUPPORTED_FILES: /^(demo|\.)?\/?visu_config.*\.xml/,
    TITLE: qx.locale.Manager.tr('Xml-editor'),
    ICON: cv.theme.dark.Images.getIcon('xml', 18),

    Allowed: {
      NONE: 0,
      BEFORE: 1,
      AFTER: 2,
      INSIDE: 4,
      FIRST_CHILD: 8 // Is allowed to added as first child
    }
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    appearance: {
      refine: true,
      init: 'tree-editor'
    },

    autoRefreshPreview: {
      check: 'Boolean',
      init: false
    },

    /**
     * Content and shown preview are equal
     */
    previewState: {
      check: ['synced', 'changed', 'structureChanged'],
      init: 'synced',
      event: 'previewStateChanged',
      apply: '_updateHighlightWidget'
    },

    showPreview: {
      check: 'Boolean',
      init: true,
      apply: '_applyShowPreview',
      event: 'showPreviewChanged'
    },

    /**
     * true while the user is dragging something
     */
    dragging: {
      check: 'Boolean',
      init: false,
      event: 'changeDragging'
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __modifiedElements: null,
    __modifiedPreviewElements: null,
    // elements whose changes are part of the preview, with the information if their structure has been changed
    __previewedChanges: null,
    __searchResults: null,
    __searchResultIndex: 0,
    __loadCounter: 0,

    // overridden
    _getRootElement() {
      return this.getChildControl('tree').getModel();
    },

    // overridden
    _onCreated(element) {
      const tree = this.getChildControl('tree');
      tree.openNodeAndParents(element);
      tree.setSelection([element]);
    },

    isPreviewSynced() {
      return this.getPreviewState() === 'synced';
    },

    _applyHandlerOptions() {
      this._maintainPreviewVisibility();
    },

    _maintainPreviewVisibility() {
      const handlerOptions = this.getHandlerOptions();
      let enablePreview = qx.bom.Viewport.getWidth() > 800 && (!handlerOptions || !handlerOptions.noPreview);
      if (enablePreview) {
        const previewFile = this.__getPreviewFile();
        if (!previewFile.isTemporary() && !previewFile.isWriteable()) {
          // preview file already exists, but it is not writable
          enablePreview = false;
        } else if (previewFile.isTemporary() && !cv.ui.manager.model.FileItem.ROOT.isWriteable()) {
          // parent folder is not writable and preview file does not exist
          enablePreview = false;
        }
      }
      this.setShowPreview(enablePreview);
    },

    _applyShowPreview(value) {
      this.getChildControl('right').setVisibility(value ? 'visible' : 'excluded');

      if (value) {
        this.getChildControl('left').clearLayoutProperties();
        this.getChildControl('left').updateLayoutProperties();
      } else {
        const handlerOptions = this.getHandlerOptions();
        if (!handlerOptions || !handlerOptions.noStretch) {
          this.getChildControl('left').setLayoutProperties({ flex: 1 });
        }
      }
      const file = this.getFile();
      if (value && file) {
        const preview = this.getChildControl('preview');
        if (file.isWriteable()) {
          if (!preview.getFile()) {
            preview.setFile(this.__getPreviewFile());
          }
        } else {
          // this file is not writable, we can use the real one for preview
          preview.setFile(file);
        }
        this._updatePreview();
      }
    },

    showErrors(path, errorList) {},
    showDecorations(path, decorators) {},

    _loadFile(file, old) {
      if (old) {
        this._keepDraft(old);
        this._workerWrapper.close(old);
      }
      this._reset();
      // otherwise nothing would be loaded, when both files have the same content
      this.resetContent();
      if (this._drafts.has(file)) {
        super._loadFile(null, old);
        this._restoreDraft(file);
      } else if (file && file.getType() === 'file' && this.isSupported(file)) {
        super._loadFile(file, old);
      } else {
        super._loadFile(null, old);
        if (this.hasChildControl('preview')) {
          this.getChildControl('preview').resetFile();
        }
        this.resetPreviewState();
      }
    },

    // Forget everything that belongs to the content that has been shown
    _reset() {
      // stops everything that is still loading
      this.__loadCounter++;
      this._contentFile = null;
      // before the state of the preview changes, that would highlight an element that might have been removed
      this.resetSelected();
      this.__modifiedElements = [];
      this.__previewedChanges.clear();
      this.__modifiedPreviewElements.removeAll();
      this.__searchResults = null;
      this.__searchResultIndex = 0;
      this.clearUnDosReDos();
      this.getChildControl('tree').resetModel();
    },

    // overridden
    _createDraft(file) {
      // it is not modified anymore if the user has discarded the changes
      if (!file.isModified() || this.__modifiedElements.length === 0) {
        return null;
      }
      const tree = this.getChildControl('tree');
      return {
        root: tree.getModel(),
        structure: this._structure,
        modifiedElements: this.__modifiedElements,
        openNodes: tree.getOpenNodes().slice(),
        selected: this.getSelected()
      };
    },

    // overridden
    _applyDraft(file, draft) {
      const tree = this.getChildControl('tree');
      this._structure = draft.structure;
      this.__modifiedElements = draft.modifiedElements;
      this.__showContent(file, draft.root);
      draft.openNodes.forEach(node => tree.openNodeWithoutScrolling(node));
      if (draft.selected && draft.root.getNode().contains(draft.selected.getNode())) {
        tree.setSelection([draft.selected]);
      }
    },

    // overridden
    _createChildControlImpl(id, hash) {
      let control;

      switch (id) {
        case 'splitpane':
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox());
          this._add(control);
          break;

        case 'left':
          control = new qx.ui.container.Composite(new qx.ui.layout.Canvas());
          this.getChildControl('splitpane').addAt(control, 0);
          break;

        case 'right':
          control = new qx.ui.container.Composite(new qx.ui.layout.VBox());
          if (!this.isShowPreview()) {
            control.exclude();
          }
          this.getChildControl('splitpane').addAt(control, 1, { flex: 1 });
          break;

        case 'preview':
          control = new cv.ui.manager.viewer.Config();
          control.set({
            target: 'iframe',
            minWidth: 600
          });

          this.getChildControl('right').addAt(control, 1, { flex: 1 });
          break;

        case 'preview-sync-hint': {
          const ok = this.tr('Preview shows the current state of the edited configuration.');

          const noSync = this.tr('Preview is out of sync. Click here to refresh.');

          const notOk = this.tr(
            'Preview is out of sync. Highlighting of the currently selected tree element is deactivated until you refresh the preview. Click here to refresh.'
          );

          control = new qx.ui.basic.Atom(ok, cv.theme.dark.Images.getIcon('valid', 16));

          control.setRich(true);
          control.getChildControl('label').setWrap(true);
          control.addListener('tap', () => {
            if (!this.isPreviewSynced() && this.isShowPreview()) {
              this._updatePreview();
            }
          });
          this.getChildControl('right').addAt(control, 0);
          this.addListener('previewStateChanged', ev => {
            switch (ev.getData()) {
              case 'synced':
                control.set({
                  label: ok,
                  icon: cv.theme.dark.Images.getIcon('valid', 16)
                });

                control.getChildControl('icon').removeState('error');
                control.getChildControl('icon').removeState('warning');
                break;

              case 'changed':
                control.set({
                  label: noSync,
                  icon: cv.theme.dark.Images.getIcon('out-of-sync', 16)
                });

                control.getChildControl('icon').removeState('error');
                control.getChildControl('icon').addState('warning');
                break;

              case 'structureChanged':
                control.set({
                  label: notOk,
                  icon: cv.theme.dark.Images.getIcon('out-of-sync', 16)
                });

                control.getChildControl('icon').addState('error');
                control.getChildControl('icon').removeState('warning');
                break;
            }
          });
          break;
        }

        case 'edit-button':
          control = new qx.ui.toolbar.Button(null, cv.theme.dark.Images.getIcon('edit', 24));

          control.setEnabled(false);
          control.addListener('execute', this._onEdit, this);
          this.bind('file.writeable', control, 'icon', {
            converter(value) {
              return value ? cv.theme.dark.Images.getIcon('edit', 16) : cv.theme.dark.Images.getIcon('view', 16);
            }
          });

          this.getChildControl('toolbar').add(control);
          break;

        case 'delete-button':
          control = new qx.ui.toolbar.Button(null, cv.theme.dark.Images.getIcon('delete', 16));

          control.setEnabled(false);
          control.addListener('execute', this._onDelete, this);
          this.getChildControl('toolbar').add(control);
          break;

        case 'toggle-expert':
          control = new qx.ui.toolbar.CheckBox(this.tr('Expertview'), cv.theme.dark.Images.getIcon('expert', 16));

          control.addListener('execute', () => {
            this.toggleExpert();
          });
          this.getChildControl('toolbar').add(control);
          break;

        case 'refresh-preview':
          control = new qx.ui.toolbar.Button(null, cv.theme.dark.Images.getIcon('reload', 16));

          control.setToolTipText(this.tr('Reload preview'));
          control.addListener('execute', this._updatePreview, this);
          this.bind('showPreview', control, 'visibility', {
            converter(value) {
              return value ? 'visible' : 'hidden';
            }
          });

          this.bind('previewState', control, 'enabled', {
            converter(value) {
              return value !== 'synced';
            }
          });

          this.getChildControl('toolbar').add(control);
          break;

        case 'toolbar':
          control = new qx.ui.toolbar.ToolBar();
          this.getChildControl('left').add(control, {
            top: 0,
            left: 0,
            right: 0
          });

          break;

        case 'searchbar-container':
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox());
          this.getChildControl('left').add(control, {
            top: 36,
            left: 0,
            right: 0
          });

          break;

        case 'searchbar':
          control = new qx.ui.form.TextField();
          control.set({
            liveUpdate: true,
            placeholder: this.tr('Search...'),
            margin: 8
          });

          control.addListener('changeValue', qx.util.Function.debounce(this._onSearch, 250), this);

          control.addListener('keyup', ev => {
            switch (ev.getKeyIdentifier()) {
              case 'Enter':
              case 'Down':
                this._showNextResult();
                break;
              case 'Up':
                this._showPreviousResult();
                break;
            }

            ev.stopPropagation();
          });
          this.getChildControl('searchbar-container').add(control, { flex: 1 });
          break;

        case 'tree':
          control = new qx.ui.tree.VirtualTree(null, 'displayName', 'children');
          control.set({
            selectionMode: 'single',
            width: 350,
            openMode: 'none',
            itemHeight: qx.core.Environment.get('device.touch') ? 40 : 20
          });

          this.bind('file.writeable', control, 'droppable');
          this.bind('file.writeable', control, 'draggable');
          this._initDragDrop(control);
          control.setDelegate({
            createItem: function () {
              const item = new cv.ui.manager.tree.VirtualElementItem();
              if (!qx.core.Environment.get('device.touch')) {
                item.addListener('contextmenu', this._onContextMenu, this);
              } else {
                item.addListener('action', this._onContextMenuAction, this);
              }
              item.addListener('dbltap', this._onEdit, this);
              return item;
            }.bind(this),

            // Bind properties from the item to the tree-widget and vice versa
            bindItem(controller, item, index) {
              controller.bindProperty('', 'model', null, item, index);
              controller.bindProperty('displayName', 'label', null, item, index);

              controller.bindProperty('name', 'name', null, item, index);
              controller.bindPropertyReverse('open', 'open', null, item, index);
              controller.bindProperty('open', 'open', null, item, index);
              controller.bindProperty('showEditButton', 'editable', null, item, index);

              controller.bindProperty('sortable', 'sortable', null, item, index);

              controller.bindProperty('icon', 'icon', null, item, index);
              controller.bindProperty('status', 'status', null, item, index);
              controller.bindProperty('invalidMessage', 'toolTipText', null, item, index);

              controller.bindProperty('dragging', 'dragging', null, item, index);
            }
          });

          control.getSelection().addListener('change', this._onChangeTreeSelection, this);
          this.getChildControl('left').add(control, {
            top: 72,
            left: 0,
            right: 0,
            bottom: 0
          });

          break;

        case 'add-button':
          control = new qx.ui.basic.Atom(null, cv.theme.dark.Images.getIcon('add', 32));

          control.setDraggable(true);
          control.setMarginLeft(-16);
          control.setZIndex(20);
          this.addListener('changeDragging', ev => {
            control.setLayoutProperties({
              bottom: 16,
              left: ev.getData() ? -1000 : '50%'
            });
          });
          control.setAppearance('round-button');
          control.addListener('pointerover', () => control.addState('hovered'));
          control.addListener('pointerout', () => control.removeState('hovered'));

          control.addListener('tap', () => {
            if (this.getSelected()) {
              this._onCreate(this.getSelected(), 'inside');
            } else {
              qxl.dialog.Dialog.alert(
                this.tr(
                  'Please create a new Element either by dragging this button to the place where the new element should be inserted or by selecting an element and pressing this button to insert a new child to this element.'
                )
              );
            }
          });
          this.getChildControl('left').add(control, {
            bottom: 16,
            left: '50%'
          });

          break;

        case 'drag-indicator':
          // Create drag indicator
          control = new qx.ui.core.Widget();
          control.setDecorator(
            new qx.ui.decoration.Decorator().set({
              widthTop: 1,
              styleTop: 'solid',
              colorTop: 'white'
            })
          );

          control.setHeight(0);
          control.setOpacity(0.5);
          control.setZIndex(100);
          control.setDroppable(true);
          control.setLayoutProperties({ left: -1000, top: -1000 });
          qx.core.Init.getApplication().getRoot().add(control);
          break;

        case 'context-menu':
          control = new cv.ui.manager.contextmenu.ConfigElement(this);
          control.addListener('action', this._onContextMenuAction, this);
          break;
      }

      return control || super._createChildControlImpl(id);
    },

    _onContextMenu(ev) {
      const target = ev.getCurrentTarget();
      if (target instanceof cv.ui.manager.tree.VirtualElementItem) {
        const element = target.getModel();
        this.getChildControl('tree').getSelection().replace([element]);
        this.setSelected(element);
        const menu = this.getChildControl('context-menu');
        menu.setElement(element);
        menu.openAtPointer(ev);
      }

      // Do not show native menu
      // don't open any other contextmenus
      if (ev.getBubbles()) {
        ev.stop();
      }
    },

    _onContextMenuAction(ev) {
      const data = ev.getData();
      if (this.canHandleAction(data.action)) {
        this.handleAction(data.action);
      } else {
        switch (data.action) {
          case 'view':
          case 'edit':
            this._onEdit(null, data.element);
            break;

          case 'delete':
            this._onDelete(null, data.element);
            break;

          case 'create':
            // add a new child
            this._onCreate(data.element, 'inside');
            break;

          default:
            this.error('unhandled context menu action', data.action);
            break;
        }
      }
    },

    _onChangeTreeSelection(ev) {
      const data = ev.getData();
      if (data.added.length === 1) {
        this.setSelected(data.added[0]);
      } else {
        this.resetSelected();
      }
    },

    openByQuerySelector(selector, edit) {
      return new Promise((resolve, reject) => {
        const root = this.getChildControl('tree').getModel();
        const result = root ? root.getNode().querySelector(selector) : null;
        if (result) {
          this.__searchResults = [result];
          this.__searchResultIndex = 0;
          this.__showSearchResult();
          if (edit) {
            this._onEdit();
          }
          resolve(true);
        } else {
          resolve(false);
        }
      });
    },

    _onSearch(ev) {
      const value = ev.getData();
      this.__searchResults = [];
      this.__searchResultIndex = 0;
      const root = this.getChildControl('tree').getModel();
      if (value && value.length >= 2 && root) {
        this.__searchResults = Array.from(root.getNode().querySelectorAll('*')).filter(function (el) {
          return el.tagName.startsWith(value) || (el.hasAttribute('name') && el.getAttribute('name').startsWith(value));
        });
        this.__showSearchResult();
      }
    },

    _showNextResult() {
      if (this.__searchResults && this.__searchResults.length > this.__searchResultIndex + 1) {
        this.__searchResultIndex++;
        this.__showSearchResult();
      }
    },

    _showPreviousResult() {
      if (this.__searchResults && this.__searchResultIndex > 0) {
        this.__searchResultIndex--;
        this.__showSearchResult();
      }
    },

    __showSearchResult() {
      if (this.__searchResults.length > this.__searchResultIndex) {
        // find and open the first result and save the rest for traversal (with keyboard arrows
        const firstMatch = this.__searchResults[this.__searchResultIndex];
        const tree = this.getChildControl('tree');
        if (firstMatch.$$widget) {
          tree.openNodeAndParents(firstMatch.$$widget);
          tree.getSelection().replace([firstMatch.$$widget]);
        } else {
          let current = firstMatch;
          const ancestors = [];
          // lookup the path until we find the first one with a widget
          while (current && !current.$$widget) {
            current = current.parentElement;
            if (current) {
              ancestors.push(current);
            }
          }
          if (current && current.$$widget) {
            current.$$widget.load();
            // now git down the path of found ancestors and load them all
            for (let i = ancestors.length - 1; i >= 0; i--) {
              const p = ancestors[i].$$widget;
              if (p) {
                p.load();
              }
            }
            if (firstMatch.$$widget) {
              tree.openNodeAndParents(firstMatch.$$widget);
              tree.getSelection().replace([firstMatch.$$widget]);
            }
          }
        }
      }
    },

    _initDragDrop(control) {
      let draggedXmlElement;
      control.addListener('dragstart', ev => {
        const dragTarget = ev.getDragTarget();
        let element;
        if (dragTarget instanceof cv.ui.manager.tree.VirtualElementItem) {
          element = dragTarget.getModel();
          if (!element.isEditable() || !element.isDeletable()) {
            ev.preventDefault();
            ev.stopPropagation();
            return;
          }
          element.setDragging(true);
          ev.addAction('copy');
          if (element.isDeletable()) {
            ev.addAction('move');
          }
          ev.addType('cv/tree-element');
          ev.addData('cv/tree-element', element);
          draggedXmlElement = element;
        }
        this.setDragging(true);
      });

      const addButton = this.getChildControl('add-button');
      addButton.addListener('dragstart', ev => {
        ev.addAction('copy');
        ev.addType('cv/new-tree-element');
        this.setDragging(true);
      });

      const Allowed = cv.ui.manager.editor.Tree.Allowed;
      const accepted = {
        mode: 0,
        target: null
      };

      control.addListener('dragover', ev => {
        // add ist a custom action that cannot be detected, so we only check if its supported
        let action = ev.getCurrentAction();
        let element;
        if (ev.supportsType('cv/tree-element')) {
          element = ev.getData('cv/tree-element');
        }
        const addNew = action === 'copy' && !element && ev.supportsType('cv/new-tree-element');
        let target = ev.getTarget();
        if (target === indicator) {
          // no change when we are dragging over the indicator
          this.debug('dragging over indicator');
          return;
        }
        if (action !== 'copy' && target && target instanceof cv.ui.manager.tree.VirtualElementItem) {
          if (target.getModel() === element) {
            // cannot drop on myself
            this.debug('dropping on same element forbidden');
            accepted.mode = Allowed.NONE;
            ev.preventDefault();
            return;
          } else if (element && element.isAncestor(target.getModel())) {
            // cannot move into myself
            this.debug('moving inside own subtree forbidden');
            accepted.mode = Allowed.NONE;
            ev.preventDefault();
            return;
          }
        }
        if (target === control) {
          const layerContent = control.getPane().getLayers()[0].getContentLocation();
          if (layerContent && ev.getDocumentTop() - layerContent.bottom <= 20) {
            // when we are not more than 10px away from the last tree element we use that one, otherwise dropping is forbidden
            const lastElem = document.elementFromPoint(
              Math.round((layerContent.left + layerContent.right) / 2),
              layerContent.bottom - 20
            );

            target = qx.ui.core.Widget.getWidgetByElement(lastElem);
            if (target) {
              while (target.isAnonymous()) {
                target = target.getLayoutParent();
              }
            }
          } else {
            target = null;
          }
          if (!target || target === control) {
            accepted.mode = Allowed.NONE;
            ev.preventDefault();
            this.debug('drop target not found');
            return;
          }
          if (target instanceof cv.ui.manager.tree.VirtualElementItem) {
            lastTreeItem = target;
          }
        }
        if (!addNew && !element) {
          // not for us
          this.debug('drop not allowed here, no drag element');
          accepted.mode = Allowed.NONE;
          ev.preventDefault();
          return;
        }
        const model = target.getModel();
        const parent = model.getParent();
        accepted.target = model;
        accepted.mode = Allowed.NONE;

        if (parent) {
          const parentSchemaElement = parent.getSchemaElement();
          if (addNew) {
            const allowedElements = parentSchemaElement.getAllowedElements();
            if (Object.keys(allowedElements).length > 0) {
              // check if there could be added more children
              const addable = parent.getAddableChildren();
              if (addable.length > 0) {
                // check if a child could be added at this position
                if (parentSchemaElement.areChildrenSortable()) {
                  // children can be put anywhere
                  // so this is allowed anywhere
                  accepted.mode = Allowed.BEFORE | Allowed.AFTER;
                } else {
                  let acc = Allowed.NONE;
                  const allowedSorting = parentSchemaElement.getAllowedElementsSorting();
                  addable.some(elementName => {
                    acc |= this._getAllowedPositions(allowedSorting, elementName, model.getName());

                    if (acc & Allowed.BEFORE && acc & Allowed.AFTER) {
                      // we cannot find more
                      return true;
                    }
                    return false;
                  });
                  accepted.mode = acc;
                }
              }
            } else {
              ev.preventDefault();
              // not children allowed here
              accepted.mode = Allowed.NONE;
              this.debug('no children allowed here');
            }
          } else if (!parentSchemaElement.isChildElementAllowed(element.getName())) {
            // not allowed on this level
            accepted.mode = Allowed.NONE;
            this.debug('not allowed as child element of', parent.getName());
          } else if (parentSchemaElement.areChildrenSortable()) {
            // children can be put anywhere
            // so this is allowed anywhere
            accepted.mode = Allowed.BEFORE | Allowed.AFTER;
          } else {
            // check position
            accepted.mode = this._getAllowedPositions(
              parentSchemaElement.getAllowedElementsSorting(),
              element.getName(),
              model.getName()
            );
          }
        } else {
          accepted.mode = Allowed.NONE;
        }
        let lookInside;
        if (addNew) {
          lookInside = Object.keys(model.getSchemaElement().getAllowedElements(true)).length > 0;
        } else {
          lookInside = model.getSchemaElement().isChildElementAllowed(element.getName());
        }
        if (lookInside) {
          // allowed inside
          accepted.mode |= Allowed.INSIDE;
          if (model.getSchemaElement().areChildrenSortable()) {
            accepted.mode |= Allowed.FIRST_CHILD;
          } else {
            const allowedSorting = model.getSchemaElement().getFirstLevelElementSorting();
            if (allowedSorting) {
              if (element) {
                let targetPosition = allowedSorting[element.getName()];
                if (targetPosition !== undefined) {
                  if (targetPosition === 0 || model.getChildren().length === 0) {
                    accepted.mode |= Allowed.FIRST_CHILD;
                  } else {
                    // check if we can add it before the current first child
                    const firstChild = model.getChildren().getItem(0);
                    const maxPosition = allowedSorting[firstChild.getName()];
                    if (maxPosition >= targetPosition) {
                      accepted.mode |= Allowed.FIRST_CHILD;
                    }
                  }
                }
              } else if (model.getChildren().length > 0) {
                const firstChild = model.getChildren().getItem(0);
                const firstChildPosition = allowedSorting[firstChild.getName()];
                if (model.getAddableChildren().some(name => allowedSorting[name] <= firstChildPosition)) {
                  // there are elements that can be added before the current first child
                  accepted.mode |= Allowed.FIRST_CHILD;
                }
              } else if (Object.keys(allowedSorting).length > 0) {
                // target is empty, but children are allowed
                accepted.mode |= Allowed.FIRST_CHILD;
              }
            }
          }
        }
        if (accepted.mode === Allowed.NONE) {
          ev.preventDefault();
          this.debug('dropping not accepted here');
        }
      });

      const indicator = this.getChildControl('drag-indicator');

      let expandTimer;

      control.addListener('dragleave', ev => {
        if (expandTimer) {
          expandTimer.stop();
          expandTimer = null;
        }
      });

      let lastTreeItem;
      const treeContainer = control.getPane();

      const onDrag = function (ev) {
        let left = -1000;
        let top = -1000;
        let position = '';
        let cursor = ev.getManager().getCursor();
        if (!cursor) {
          cursor = qx.ui.core.DragDropCursor.getInstance();
        }
        if (ev._native.pointerType === 'touch') {
          if (!cursor.hasState('touch')) {
            cursor.addState('touch');
          }
        }

        if (accepted.mode !== Allowed.NONE) {
          const origElem = document.elementFromPoint(ev.getDocumentLeft(), ev.getDocumentTop());

          let orig = qx.ui.core.Widget.getWidgetByElement(origElem);
          let skipDetection = false;
          if (!orig) {
            return;
          }
          while (orig.isAnonymous()) {
            orig = orig.getLayoutParent();
          }

          const origCoords = orig.getContentLocation();
          let leftPos = origCoords.left;
          if (orig instanceof cv.ui.manager.tree.VirtualElementItem) {
            const spacer = orig._getChildren()[0];
            leftPos = spacer.getWidth() + orig.getPaddingLeft();
            indicator.setWidth(orig.getBounds().width - leftPos);
            if (accepted.target && orig.getModel() !== accepted.target) {
              skipDetection = true;
            }
            lastTreeItem = orig;
          } else if (orig !== indicator) {
            if (orig === treeContainer && lastTreeItem) {
              const lastCoords = lastTreeItem.getContentLocation();
              const distance = ev.getDocumentTop() - lastCoords.bottom;
              if (distance <= 20 && accepted.mode & Allowed.AFTER) {
                const spacer = lastTreeItem._getChildren()[0];
                left = spacer.getWidth() + lastTreeItem.getPaddingLeft();
                top = lastCoords.bottom;
                position = 'after';
              }
              skipDetection = true;
            } else {
              skipDetection = true;
            }
          } else {
            // on drag indicator, do nothing here
            return;
          }
          if (!skipDetection) {
            if (ev.getDocumentTop() - origCoords.top <= 5) {
              // above
              if (expandTimer) {
                expandTimer.stop();
                expandTimer = null;
              }
              // check if this item is allowed here
              if (accepted.mode & Allowed.BEFORE) {
                left = leftPos;
                top = origCoords.top;
                position = 'before';
              } else if (accepted.mode & Allowed.INSIDE) {
                left = -1000;
                top = -1000;
                position = 'inside';
              }
            } else if (origCoords.bottom - ev.getDocumentTop() <= 5) {
              // below
              if (accepted.target && !accepted.target.isOpen()) {
                if (accepted.mode & Allowed.AFTER) {
                  left = leftPos;
                  top = origCoords.bottom;
                  position = 'after';
                } else if (accepted.mode & Allowed.INSIDE) {
                  left = -1000;
                  top = -1000;
                  position = 'inside';
                }
              } else {
                // when an element is opened this position is not after this element. but before its first child
                // eslint-disable-next-line no-lonely-if
                if (accepted.mode & Allowed.FIRST_CHILD) {
                  left = leftPos + 19;
                  indicator.setWidth(indicator.getWidth() - 19);
                  top = origCoords.bottom;
                  position = 'first-child';
                } else {
                  this.debug('not allowed as first child');
                }
              }
              if (expandTimer) {
                expandTimer.stop();
                expandTimer = null;
              }
            } else {
              // inside
              // eslint-disable-next-line no-lonely-if
              if (accepted.target && accepted.target.isOpen()) {
                // treat dropping on an opened node as "first-child" position
                if (accepted.mode & Allowed.FIRST_CHILD) {
                  if (indicator.getUserData('position') !== 'first-child') {
                    left = leftPos + 19;
                    indicator.setWidth(indicator.getWidth() - 19);
                  }
                  top = origCoords.bottom;
                  position = 'first-child';
                }
              } else {
                indicator.setDomPosition(-1000, -1000);
                if (accepted.mode & Allowed.INSIDE) {
                  position = 'inside';
                }
                if (!expandTimer) {
                  expandTimer = qx.event.Timer.once(
                    function () {
                      if (accepted.target) {
                        control.openNode(accepted.target);
                      }
                    },
                    this,
                    1000
                  );
                }
              }
            }
          }
        }
        indicator.setDomPosition(left, top);
        indicator.setUserData('position', position);
        if (!position && cursor.getAction()) {
          indicator.setUserData('action', ev.getCurrentAction());
          cursor.resetAction();
          // eslint-disable-next-line no-console
          console.assert(left < 0);
          // eslint-disable-next-line no-console
          console.assert(top < 0);
        } else if (position && !cursor.getAction() && cursor.getAction() !== indicator.getUserData('action')) {
          cursor.setAction(indicator.getUserData('action'));
          indicator.setUserData('action', null);
        }
      };
      control.addListener('drag', onDrag, this);
      addButton.addListener('drag', onDrag, this);

      const onDrop = function (ev) {
        let action = ev.getCurrentAction();
        let element = ev.supportsType('cv/tree-element') ? ev.getData('cv/tree-element') : null;
        if (action === 'copy') {
          if (element) {
            element = element.clone();
          } else {
            action = 'add';
          }
        }
        const elementName = element ? element.getDisplayName() : 'new';
        const target = accepted.target;
        if (action === 'move' && element === target) {
          // cannot move before/after/inside myself
          return;
        }
        switch (indicator.getUserData('position')) {
          case 'after':
            if (accepted.mode & Allowed.AFTER) {
              this.debug(action, elementName, 'after', target.getDisplayName());
              switch (action) {
                case 'move':
                  if (element.moveAfter(target)) {
                    cv.ui.manager.snackbar.Controller.info(
                      this.tr('"%1" has been moved after "%2"', elementName, target.getDisplayName())
                    );
                  }
                  break;

                case 'copy':
                  if (element.insertAfter(target)) {
                    cv.ui.manager.snackbar.Controller.info(
                      this.tr('"%1" has been copied after "%2"', elementName, target.getDisplayName())
                    );
                  }
                  break;

                case 'add':
                  this._onCreate(target, indicator.getUserData('position'));
                  break;
              }
            } else {
              this.debug('NOT ALLOWED', action, elementName, 'after', target.getDisplayName());
            }
            break;
          case 'before':
            if (accepted.mode & Allowed.BEFORE) {
              this.debug(action, elementName, 'before', target.getDisplayName());

              switch (action) {
                case 'move':
                  if (element.moveBefore(target)) {
                    cv.ui.manager.snackbar.Controller.info(
                      this.tr('"%1" has been moved before "%2"', elementName, target.getDisplayName())
                    );
                  }
                  break;

                case 'copy':
                  if (element.insertBefore(target)) {
                    cv.ui.manager.snackbar.Controller.info(
                      this.tr('"%1" has been copied before "%2"', elementName, target.getDisplayName())
                    );
                  }
                  break;

                case 'add':
                  this._onCreate(target, indicator.getUserData('position'));
                  break;
              }
            } else {
              this.debug('NOT ALLOWED', action, elementName, 'after', target.getDisplayName());
            }
            break;

          case 'first-child':
            if (accepted.mode & Allowed.FIRST_CHILD) {
              this.debug(action, elementName, 'into', target.getDisplayName(), 'as first child');

              switch (action) {
                case 'move':
                  if (
                    target.getChildren().length > 0
                      ? element.moveBefore(target.getChildren().getItem(0))
                      : element.moveInside(target)
                  ) {
                    cv.ui.manager.snackbar.Controller.info(
                      this.tr('"%1" has been moved into "%2" as first child', elementName, target.getDisplayName())
                    );
                  }
                  break;

                case 'copy':
                  if (target.insertChild(element, 0, false, 'added')) {
                    cv.ui.manager.snackbar.Controller.info(
                      this.tr('"%1" has been copied into "%2" as first child', elementName, target.getDisplayName())
                    );
                  }
                  break;

                case 'add':
                  this._onCreate(target, indicator.getUserData('position'));
                  break;
              }
            } else {
              this.debug('NOT ALLOWED', elementName, 'into', target.getDisplayName() + ' as first child');
            }
            break;

          case 'inside':
            if (accepted.mode & Allowed.INSIDE) {
              this.debug(action, elementName, 'into', target.getDisplayName(), 'as child');

              switch (action) {
                case 'move':
                  if (element.moveInside(target)) {
                    cv.ui.manager.snackbar.Controller.info(
                      this.tr('"%1" has been moved into "%2"', elementName, target.getDisplayName())
                    );
                  }
                  break;

                case 'copy':
                  if (target.insertChild(element, -1, false, 'added')) {
                    cv.ui.manager.snackbar.Controller.info(
                      this.tr('"%1" has been copied into "%2"', elementName, target.getDisplayName())
                    );
                  }
                  break;

                case 'add':
                  this._onCreate(target, indicator.getUserData('position'));
                  break;
              }
            } else {
              this.debug('NOT ALLOWED', elementName, 'into', target.getDisplayName(), 'as child');
            }
            break;
        }
      }.bind(this);

      control.addListener('drop', onDrop, this);
      indicator.addListener('drop', onDrop, this);

      const onDragEnd = function (ev) {
        // Move indicator away
        indicator.setDomPosition(-1000, -1000);
        indicator.resetUserData();
        if (expandTimer) {
          expandTimer.stop();
          expandTimer = null;
        }
        if (draggedXmlElement) {
          draggedXmlElement.resetDragging();
          draggedXmlElement = null;
        }
        accepted.target = null;
        accepted.mode = 0;
        let cursor = ev.getManager().getCursor();
        if (!cursor) {
          cursor = qx.ui.core.DragDropCursor.getInstance();
        }
        if (cursor.hasState('touch')) {
          cursor.removeState('touch');
        }
        this.setDragging(false);
      };
      control.addListener('dragend', onDragEnd, this);
      addButton.addListener('dragend', onDragEnd, this);
    },

    _getAllowedPositions(allowedSorting, elementName, targetName, depth) {
      if (allowedSorting) {
        let currentPosition = allowedSorting[elementName];
        if (typeof currentPosition === 'string') {
          currentPosition = currentPosition.split('.').map(i => (/^\d+$/.test(i) ? parseInt(i) : i));
        } else {
          currentPosition = [currentPosition];
        }
        let targetPosition = allowedSorting[targetName];
        if (typeof targetPosition === 'string') {
          targetPosition = targetPosition.split('.').map(i => (/^\d+$/.test(i) ? parseInt(i) : i));
        } else {
          targetPosition = [targetPosition];
        }
        const maxDepth = Math.min(depth || 1, currentPosition.length, targetPosition.length);

        for (let i = 0; i < maxDepth; i++) {
          if (currentPosition[i] === targetPosition[i]) {
            // no special position
            return cv.ui.manager.editor.Tree.Allowed.BEFORE | cv.ui.manager.editor.Tree.Allowed.AFTER;
          } else if (currentPosition[i] - 1 === targetPosition[i]) {
            return cv.ui.manager.editor.Tree.Allowed.AFTER;
          } else if (currentPosition[i] + 1 === targetPosition[i]) {
            return cv.ui.manager.editor.Tree.Allowed.BEFORE;
          }
        }
      }
      return cv.ui.manager.editor.Tree.Allowed.NONE;
    },

    /**
     * Maintain global modification state.
     * This method is called by a single cv.ui.manager.model.XmlElement when it has changed its modified state.
     * @param element {cv.ui.manager.model.XmlElement}
     */
    updateModified(element) {
      const file = this._contentFile;
      if (!file) {
        // nothing is shown, e.g. while another file is loaded
        return;
      }
      const index = this.__modifiedElements.indexOf(element);
      const previewIndex = this.__modifiedPreviewElements.indexOf(element);
      if (element.$$removed) {
        // we dont care about elements that have been removed (its the parent that has changed then by loosing a child)
        if (index >= 0) {
          this.__modifiedElements.splice(index, 1);
        }
        if (previewIndex >= 0) {
          this.__modifiedPreviewElements.splice(previewIndex, 1);
        }
      } else {
        const modified = element.isModified();
        if (modified && index === -1) {
          this.__modifiedElements.push(element);
        } else if (!modified && index >= 0) {
          this.__modifiedElements.splice(index, 1);
        }
        // a change that has been reverted is still shown in the preview
        const outdated = modified || this.__previewedChanges.has(element);
        if (outdated && previewIndex === -1) {
          this.__modifiedPreviewElements.push(element);
        } else if (!outdated && previewIndex >= 0) {
          this.__modifiedPreviewElements.splice(previewIndex, 1);
        }
      }
      this.__updatePreviewState();
      // new files have to be saved even without any change
      file.setModified(file.isTemporary() || this.__modifiedElements.length > 0);
      this._onContentChanged();
    },

    __updatePreviewState() {
      const elements = this.__modifiedPreviewElements;
      if (elements.length === 0) {
        this.setPreviewState('synced');
      } else {
        const structureChanges = elements.some(
          element => element.hasChildrenModified() || this.__previewedChanges.get(element)
        );

        this.setPreviewState(structureChanges ? 'structureChanged' : 'changed');
      }
    },

    // The preview shows the current state of the editor
    __onPreviewSynced() {
      this.__previewedChanges = new Map(
        this.__modifiedElements.map(element => [element, element.hasChildrenModified()])
      );
      this.__modifiedPreviewElements.removeAll();
      this.resetPreviewState();
    },

    _draw() {
      const toolbar = this.getChildControl('toolbar');
      this._createChildControl('searchbar');
      if (!this.hasChildControl('add-button')) {
        this._createChildControl('add-button');
      }
      toolbar.addSeparator();
      this._createChildControl('edit-button');
      this._createChildControl('delete-button');
      toolbar.addSeparator();
      this._createChildControl('toggle-expert');
      toolbar.addSpacer();
      this._createChildControl('refresh-preview');

      if (!this.hasChildControl('tree')) {
        this._createChildControl('tree');
      }
      if (!this.hasChildControl('right')) {
        this._createChildControl('right');
      }
      if (!this.hasChildControl('preview-sync-hint')) {
        this._createChildControl('preview-sync-hint');
      }
      if (!this.hasChildControl('preview')) {
        this._createChildControl('preview');
      }
    },

    _applySelected(value, old) {
      if (old) {
        old.removeRelatedBindings(this.getChildControl('delete-button'));
      }
      if (value) {
        this.getChildControl('edit-button').setEnabled(value.getShowEditButton());

        if (this.getFile().isWriteable()) {
          value.bind('deletable', this.getChildControl('delete-button'), 'enabled');
        }
      } else {
        this.getChildControl('edit-button').setEnabled(false);
        this.getChildControl('delete-button').setEnabled(false);
      }
      this._updateHighlightWidget();
    },

    _updateHighlightWidget() {
      const selected = this.getSelected();
      if (this.isShowPreview()) {
        const preview = this.getChildControl('preview');
        if (this.getPreviewState() !== 'structureChanged' && selected) {
          // get page path for this node
          let path = [];
          let node = selected.getNode();
          if (this._structure === 'tile') {
            while (node && node.nodeName !== 'config') {
              if (node.nodeName === 'cv-page') {
                preview.openPage(node.getAttribute('id'));
                break;
              }
              node = node.parentNode;
            }
          } else {
            while (node && node.nodeName !== 'pages') {
              if (node.nodeName === 'page') {
                path.unshift(node.getAttribute('name'));
              }
              node = node.parentNode;
            }
            if (path.length > 0) {
              preview.openPage(path.pop(), path.join('/'));
            }
          }
          preview.setHighlightWidget(selected.getWidgetPath());
        } else {
          preview.setHighlightWidget(null);
        }
      }
    },

    _onElementKeyUp(ev) {
      if (this.getSelected() && this.isVisible()) {
        if (ev.getKeyIdentifier() === 'Enter') {
          if (!this._editing) {
            this._onEdit();
          }
        }
      }
    },

    _applyContent(value) {
      this._reset();
      const file = this.getFile();
      const id = this.__loadCounter;
      const isOutdated = () => id !== this.__loadCounter || this.isDisposed();
      this._updatePreview(null, null, true);
      if (value && file) {
        if (this._workerWrapper) {
          this._workerWrapper.open(file, value, null, {
            validate: false,
            initialValidation: true,
            modified: false
          });

          this._workerWrapper.validateXmlConfig(value).then(res => {
            if (isOutdated()) {
              // another file has been selected in the meantime
              return;
            }
            if (res === true) {
              this.info(file.getPath() + ' is a valid config file');
              this.__loadContent(file, value, isOutdated);
            } else {
              const dialog = new cv.ui.manager.dialog.ValidationError(file, value, res);

              dialog.addListener('action', ev => {
                switch (ev.getData()) {
                  case 'proceed':
                    this.__loadContent(file, value, isOutdated, res);
                    break;

                  case 'open-source': {
                    cv.ui.manager.Main.getInstance().closeFile(file);
                    qx.event.message.Bus.dispatchByName('cv.manager.openWith', {
                      file: file.getFullPath(),
                      handler: 'cv.ui.manager.editor.Source',
                      handlerOptions: {
                        jumpToError: true
                      }
                    });

                    break;
                  }

                  case 'cancel':
                    // close this editor
                    cv.ui.manager.Main.getInstance().closeFile(file);
                    break;
                }

                dialog.hide();
                dialog.destroy();
              });
              dialog.show();
            }
          });
        }
      } else if (this.hasChildControl('add-button')) {
        this.getChildControl('add-button').setEnabled(false);
      }
    },

    __getPreviewFile() {
      let file;
      cv.ui.manager.model.FileItem.ROOT.getChildren().some(f => {
        if (f.getName() === 'visu_config_previewtemp.xml') {
          file = f;
          return true;
        }
        return false;
      });
      if (!file) {
        file = new cv.ui.manager.model.FileItem('visu_config_previewtemp.xml', '/', cv.ui.manager.model.FileItem.ROOT);

        file.setTemporary(true);
      }
      return file;
    },

    async __loadContent(file, value, isOutdated, errors) {
      const tree = this.getChildControl('tree');
      if (!isOutdated()) {
        const doc = qx.xml.Document.fromString(value);
        const rootElement = doc.documentElement;
        const schema = await this.getSchema(
          rootElement.getAttributeNS('http://www.w3.org/2001/XMLSchema-instance', 'noNamespaceSchemaLocation')
        );

        if (isOutdated()) {
          return;
        }
        this._contentFile = file;
        const schemaElement = schema.getElementNode(rootElement.nodeName);
        const rootNode = new cv.ui.manager.model.XmlElement(rootElement, schemaElement, this);

        this._structure = schema.getStructure();
        rootNode.setEditable(file.getWriteable());
        rootNode.load();
        this.__showContent(file, rootNode, value);
        if (file.isTemporary()) {
          this._onContentChanged();
        }
        if (errors) {
          errors.forEach(error => {
            if (error.path && (error.path.startsWith('/pages') || error.path.startsWith('/config'))) {
              let current = rootNode;
              // comments and texts are not counted in the path, and elements that are not allowed are not in the tree
              let node = rootElement;
              let parts = error.path.substr(1).split('/');
              while (parts.length > 0) {
                let part = parts.shift();
                let match = /^([^[]+)\[(\d+)\]$/.exec(part);
                if (match) {
                  node = node.children[parseInt(match[2])];
                  current = (node && node.$$widget) || null;
                  if (current) {
                    try {
                      // this can always lead to a loading error, because the element is invalid
                      current.load();
                    } catch (e) {
                      this.error('Error loading ' + current.getName() + ': ' + e.toString());

                      current = null;
                      break;
                    }
                  } else {
                    break;
                  }
                } else {
                  this.error('patch segment format error: ' + part);
                  current = null;
                  break;
                }
              }
              if (current) {
                current.setValid(false);
                current.validate(false);
                tree.openNodeAndParents(current);
              }
            }
          });
        }
      }
    },

    /**
     * @param file {cv.ui.manager.model.FileItem}
     * @param rootNode {cv.ui.manager.model.XmlElement}
     * @param content {String?} content of the file, default is the current one
     */
    __showContent(file, rootNode, content) {
      const tree = this.getChildControl('tree');
      tree.setModel(rootNode);
      if (this.hasChildControl('add-button')) {
        this.getChildControl('add-button').setEnabled(true);
        this.getChildControl('add-button').setVisibility(file.getWriteable() ? 'visible' : 'excluded');

        // extra space für add-button
        tree.setContentPaddingBottom(file.getWriteable() ? 80 : 0);
      }
      if (this.isShowPreview()) {
        const preview = this.getChildControl('preview');
        if (file.isWriteable()) {
          if (!preview.getFile()) {
            preview.setFile(this.__getPreviewFile());
          }
        } else {
          preview.setFile(file);
        }
        this._updatePreview(null, content);
        if (!preview.isVisible()) {
          preview.show();
        }
      }
    },

    _onContentChanged() {
      const content = this.getCurrentContent();
      if (this._workerWrapper) {
        this._workerWrapper.contentChanged(this._contentFile, content);
      }
      if (this.isAutoRefreshPreview() && this.isShowPreview()) {
        this._updatePreview(null, content);
      }
    },

    _updatePreview(ev, content, reset) {
      const previewFile = this.getChildControl('preview').getFile();
      if (previewFile) {
        if (!content && !reset) {
          content = this.getCurrentContent(true);
        } else if (reset === true) {
          this.getChildControl('preview').hide();
          return;
        }
        this.getChildControl('preview').show();
        if (previewFile.isTemporary()) {
          this._client.createSync(
            {
              path: previewFile.getFullPath(),
              hash: 'ignore',
              type: 'file'
            },
            content,
            err => {
              if (err) {
                // disable preview, because the file could not be created
                this.setShowPreview(false);
                this.error(err);
                cv.ui.manager.snackbar.Controller.error(this.tr('Disabling preview because the preview file could not be created.'));
              } else {
                qx.event.message.Bus.dispatchByName(previewFile.getBusTopic(), {
                  type: 'contentChanged',
                  file: previewFile,
                  data: content,
                  source: this
                });
                this.__onPreviewSynced();
                previewFile.resetTemporary();
              }
            },
            this
          );
        } else {
          this._client.updateSync(
            {
              path: previewFile.getFullPath(),
              hash: 'ignore'
            },
            content,
            err => {
              if (err) {
                cv.ui.manager.snackbar.Controller.error(err);
              } else {
                qx.event.message.Bus.dispatchByName(previewFile.getBusTopic(), {
                  type: 'contentChanged',
                  file: previewFile,
                  data: content,
                  source: this
                });

                this.__onPreviewSynced();
              }
            },
            this
          );
        }
      }
    },

    getCurrentContent(fast) {
      const tree = this.getChildControl('tree');
      if (tree.getModel()) {
        const rootNode = tree.getModel().getNode();
        if (fast) {
          return new XMLSerializer().serializeToString(rootNode.ownerDocument);
        }
        // prettify content
        return cv.util.Prettifier.xml(rootNode.ownerDocument);
      }
      return null;
    },

    _onSaved(file = this.getFile(), content = null) {
      super._onSaved(file, content);
      if (file !== this.getFile() || (file && file.isModified())) {
        // another file is shown, or there are new changes that have to be saved, too
        return;
      }
      this.__modifiedElements.forEach(elem => elem.onSaved());
      this.__previewedChanges.clear();
      this.__modifiedElements = [];
      this.clearUnDosReDos();
    },

    isSupported(file) {
      return cv.ui.manager.editor.Tree.SUPPORTED_FILES.test(file.getName());
    },

    _showHelp() {
      const focusedWidget = qx.ui.core.FocusHandler.getInstance().getFocusedWidget();
      const dialogConf = {
        caption: this.tr('Help'),
        modal: true,
        image: 'qxl.dialog.icon.info',
        minWidth: Math.min(600, qx.bom.Viewport.getWidth()),
        maxHeight: qx.bom.Viewport.getHeight(),
        message: ''
      };

      if (focusedWidget === this.getChildControl('searchbar')) {
        dialogConf.message = this.tr(
          '<h3>Search for elements</h3>\
<p>You can search for element names (tag names or content of name attribute) by typing a search value here. \
All elements whose tag name or name-attribute start with the search term will be found</p>\
<p>Search will start automatically when the search term is at least 2 characters long.</p>\
<p>The first found element will be opened and selected in the element tree. You can jump to the next \
found element with \'Enter\' or the \'Down\' key. Accordingly you can jump the the previous found element \
with the \'Up\' key.</p>'
        );
      } else {
        // show general help
        dialogConf.message = this.tr(
          '<h3>CometVisu XML-Editor - a brief introduction</h3>\
<p>The CometVisu XMl-Editor shows the content of a CometVisu config file in a tree-like structure. \
You can traverse through the tree by opening/closing elements with a click on the expand icon.</p>\
<p>The Xml-Editor will make sure that you do not create an invalid configuration file. \
If you experience a change that has not been accepted / or is not allowed that is most likely due to avoid an invalid configuration.</p>\
<h4>Editing attributes</h4>\
<p>The elements attributes can be edited by double clicking on it or selecting an element and clicking on the \'edit\'-button in the toolbar \
above the tree of by right-clicking on the element and the \'edit\'-button in the context menu</p>\
<h4>Editing elements</h4>\
<p>The elements in the tree support re-ordering via drag & drop. You can also cut/copy or paste them. \
You can add new elements by starting a drag in the round + button on the bottom of the tree, or \
by right clicking on an element and choosing the \'add child\'-button.</p>\
<p>You can delete elements by the delete buttons in the toolbar</p>\
<h4>Expert view</h4>\
<p>Some attributes are hidden in the editing dialog, because they provide access to settings that usually \
are not needed that often. You can access these attributes by toggling to the \'Expertview\'-button \
in the toolbar directly above the tree.</p>\
<h4>Config preview</h4>\
<p>An preview of the edited config file is shown on the right part of the screen. The preview will not automatically \
refresh after you have changed something. You can refresh is manually by clicking the most right button in the toolbar.</p>'
        );
      }
      new cv.ui.manager.dialog.BigAlert(dialogConf).show();
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this._disposeArray('__modifiedElements', '__modifiedPreviewElements');
    qx.core.Init.getApplication().getRoot().removeListener('keyup', this._onElementKeyUp, this);
  }
});
