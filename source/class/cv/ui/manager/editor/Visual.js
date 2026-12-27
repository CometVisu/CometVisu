/* Visual.js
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
 * Editor that shows the rendered config and allows to edit it there.
 *
 * Pages, groups and widgets can be added, edited, moved, copied and deleted, also in the header, the footer and the
 * sidebars. The settings of the visu, e.g. backends and
 * mappings, are not visible there, they are edited in the panel next to it. It only supports the tile structure.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.Visual', {
  extend: cv.ui.manager.editor.AbstractXmlEditor,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this._setLayout(new qx.ui.layout.VBox());
    this._handledActions = ['save', 'undo', 'redo', 'cut', 'copy', 'paste'];
    this._createChildControl('toolbar');
    this._createChildControl('message');
    this._createChildControl('open-with');
    this._createChildControl('body');
    cv.ui.manager.model.Preferences.getInstance().addListener(
      'changeVisualEditorPropertiesWidth',
      this._updatePropertiesWidth,
      this
    );
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    // overridden
    appearance: {
      refine: true,
      init: 'visual-editor'
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    SUPPORTED_FILES: /^(demo|\.)?\/?visu_config.*\.xml/,
    TITLE: qx.locale.Manager.tr('Visual editor'),
    ICON: cv.theme.dark.Images.getIcon('previewMode', 18),

    // the tree editor uses its own file for the preview, both editors can be open at the same time.
    // The backend does not create backups for names that start like this.
    PREVIEW_CONFIG: 'previewtemp_visual',
    // the same for the widget in a wizard
    WIDGET_PREVIEW_CONFIG: 'previewtemp_visual_widget',
    // replaces the element whose XML is checked, see _checkSource
    SOURCE_MARKER: 'cv-visual-editor-source',
    // see getSchema
    SUPPORTED_SCHEMA: /^(\.\.\/)?visu_config_tile\.xsd$/,

    // Actions of the toolbar and the context menu. The labels have to be translated again when they are used, because
    // the language might not be known yet when this class is loaded.
    ACTIONS: {
      create: { label: qx.locale.Manager.tr('Add'), icon: 'add' },
      edit: { label: qx.locale.Manager.tr('Edit'), icon: 'edit' },
      duplicate: { label: qx.locale.Manager.tr('Duplicate'), icon: 'copy' },
      delete: { label: qx.locale.Manager.tr('Delete'), icon: 'delete' },
      // only shown when it is possible
      replace: { label: qx.locale.Manager.tr('Replace...'), icon: 'swap_horiz', optional: true },
      cut: { label: qx.locale.Manager.tr('Cut'), icon: 'cut' },
      copy: { label: qx.locale.Manager.tr('Copy'), icon: 'copy' },
      paste: { label: qx.locale.Manager.tr('Paste'), icon: 'paste' }
    },
    // changes the page that is currently shown
    PAGE_ACTIONS: {
      'page-create': { label: qx.locale.Manager.tr('New page'), icon: 'add' },
      'page-create-sub': { label: qx.locale.Manager.tr('New sub page'), icon: 'subdirectory_arrow_right' },
      'page-edit': { label: qx.locale.Manager.tr('Name and settings'), icon: 'edit' },
      'page-duplicate': { label: qx.locale.Manager.tr('Duplicate page'), icon: 'copy' },
      'page-up': { label: qx.locale.Manager.tr('Move up'), icon: 'arrow_upward' },
      'page-down': { label: qx.locale.Manager.tr('Move down'), icon: 'arrow_downward' },
      'page-indent': {
        label: qx.locale.Manager.tr('Make sub page of the previous page'),
        icon: 'format_indent_increase'
      },
      'page-outdent': { label: qx.locale.Manager.tr('Move one level up'), icon: 'format_indent_decrease' },
      'page-delete': { label: qx.locale.Manager.tr('Delete page'), icon: 'delete' }
    },
    PAGE_MENU: [
      'page-create',
      'page-create-sub',
      '-',
      'page-edit',
      'page-duplicate',
      '-',
      'page-up',
      'page-down',
      'page-indent',
      'page-outdent',
      '-',
      'page-delete'
    ],
    // widths of the preview, the visu itself decides how it looks like on such a screen
    DEVICES: {
      full: { label: qx.locale.Manager.tr('Full width'), icon: 'desktop_windows', width: null },
      tablet: { label: qx.locale.Manager.tr('Tablet'), icon: 'tablet_mac', width: 800 },
      mobile: { label: qx.locale.Manager.tr('Mobile phone'), icon: 'smartphone', width: 412 }
    },
    // what happens with the values that are sent by the selected widget
    OPERATION_MODES: {
      test: {
        label: qx.locale.Manager.tr('Test'),
        hint: qx.locale.Manager.tr('The selected widget can be operated. Its values are only shown and not sent.'),
        icon: 'view'
      },
      live: {
        label: qx.locale.Manager.tr('Live'),
        hint: qx.locale.Manager.tr('The selected widget can be operated. Its values are really sent to the backend.'),
        icon: 'flash_on'
      }
    },
    // buttons without a label, the actions are also in the menu of the manager
    FILE_ACTIONS: {
      save: { label: qx.locale.Manager.tr('Save'), icon: 'save' },
      undo: { label: qx.locale.Manager.tr('Undo'), icon: 'undo' },
      redo: { label: qx.locale.Manager.tr('Redo'), icon: 'redo' }
    },
    // the toolbar only shows icons if there is less space, otherwise there would be no room for the properties
    COMPACT_WIDTH: 1300,
    // the preview must not become narrower when the properties are resized
    MIN_PREVIEW_WIDTH: 320,
    // the last one is only shown when it is needed, this does not move the others
    TOOLBAR: ['create', 'replace', 'duplicate', 'delete', 'edit'],
    MENU: ['edit', 'replace', 'duplicate', 'delete', '-', 'cut', 'copy', 'paste', '-', 'create']
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _sourceMap: null,
    _root: null,
    _savedContent: null,
    // content of the file if it is no readable XML, there is no root element then
    _unreadable: null,
    __loadCounter: 0,
    // the preview is written again after many changes, that must not stop what depends on the file
    __previewCounter: 0,
    __previewWritten: null,
    // see _getErrors
    __knownErrors: null,
    __updatingPages: false,
    __scrollPosition: 0,
    // page to show after the config has been loaded
    __requestedPage: null,

    /*
    ***********************************************
      FILE HANDLING
    ***********************************************
    */

    isSupported(file) {
      return cv.ui.manager.editor.Visual.SUPPORTED_FILES.test(file.getName());
    },

    _loadFile(file, old) {
      if (old) {
        this._keepDraft(old);
        this._workerWrapper.close(old);
      }
      this._reset();
      this.__requestedPage = null;
      // otherwise nothing would be loaded, when both files have the same content
      this.resetContent();
      if (this._drafts.has(file)) {
        super._loadFile(null, old);
        this._restoreDraft(file);
      } else if (file && file.getType() === 'file' && this.isSupported(file)) {
        super._loadFile(file, old);
      } else {
        super._loadFile(null, old);
      }
    },

    // overridden
    _createDraft(file) {
      const properties = this.getChildControl('properties');
      properties.flush();
      const source = properties.getPendingSource();
      // it is not modified anymore if the user has discarded the changes
      if (!file.isModified() || (source === null && this.getCurrentContent() === this._savedContent)) {
        return null;
      }
      const draft = {
        root: this._root,
        structure: this._structure,
        sourceMap: this._sourceMap,
        savedContent: this._savedContent,
        unreadable: this._unreadable,
        page: this._getCurrentPage(),
        scrollPosition: this.getChildControl('canvas').getScrollPosition() || this.__scrollPosition,
        selected: this.getSelected(),
        source
      };
      // still needed, so it must not be disposed
      this._sourceMap = null;
      return draft;
    },

    // overridden
    _applyDraft(file, draft) {
      if (draft.unreadable !== null) {
        this._showUnreadable(draft.unreadable);
        this.getChildControl('properties').setPendingSource(draft.source);
        return;
      }
      this._root = draft.root;
      this._structure = draft.structure;
      this._sourceMap = draft.sourceMap;
      this._savedContent = draft.savedContent;
      this._showMessage(this.tr('Loading...'));
      this._showContent();
      this.__scrollPosition = draft.scrollPosition;
      if (draft.page) {
        this._showPage(draft.page);
      }
      this.setSelected(draft.selected);
      if (draft.source !== null) {
        this.getChildControl('properties').setPendingSource(draft.source);
        this.getChildControl('properties').show();
      }
      this._loadPreview();
    },

    // overridden
    _disposeDraft(draft) {
      if (draft.sourceMap) {
        draft.sourceMap.dispose();
      }
      super._disposeDraft(draft);
    },

    _reset() {
      // stops everything that is still loading
      this.__loadCounter++;
      this.__previewCounter++;
      this._contentFile = null;
      this.__scrollPosition = 0;
      this.resetSelected();
      this.getChildControl('properties').set({ settings: false, origin: null });
      if (this._unreadable !== null) {
        this._unreadable = null;
        this.getChildControl('properties').setMode('form');
      }
      this.getChildControl('properties').resetSource();
      this.getChildControl('canvas').unload();
      // nobody should send something by accident after opening another file
      this.getChildControl('canvas').resetOperationMode();
      this._clearPages();
      this.getChildControl('pages').setEnabled(false);
      this.getChildControl('page-menu-button').setEnabled(false);
      this.getChildControl('settings-button').setEnabled(false);
      this._root = null;
      this._structure = null;
      this._savedContent = null;
      this.clearUnDosReDos();
      if (this._sourceMap) {
        this._sourceMap.dispose();
        this._sourceMap = null;
      }
      // e.g. nothing can be added to a config of the pure structure
      this._updateActions();
    },

    async _applyContent(value) {
      this._reset();
      const file = this.getFile();
      if (!value || !file) {
        return;
      }
      const id = this.__loadCounter;
      const isOutdated = () => id !== this.__loadCounter || this.isDisposed();
      this._showMessage(this.tr('Loading...'));

      const doc = qx.xml.Document.fromString(value);
      const rootElement = doc.documentElement;
      if (doc.getElementsByTagName('parsererror').length > 0) {
        this._showUnreadable(value);
        return;
      }
      if (rootElement.nodeName !== 'config') {
        this._showMessage(
          this.tr('The visual editor only supports configurations for the tile structure.'),
          cv.ui.manager.editor.Tree
        );
        return;
      }
      if (!/visu_config_tile\.xsd$/.test(this._getSchemaLocation(rootElement) || '')) {
        // no other schema can be used, the user can fix that in the source
        this._showUnreadable(value);
        return;
      }
      this._workerWrapper.open(file, value, null, { validate: false, initialValidation: true, modified: false });
      this._workerWrapper.validateXmlConfig(value).then(result => {
        if (result !== true && !isOutdated()) {
          // most errors are inside of the widgets, they do not affect what can be done here
          cv.ui.manager.snackbar.Controller.info(
            this.tr(
              'This configuration has %1 error(s). They are shown in the tab "Source code" if nothing is selected.',
              result.length
            )
          );
        }
      });
      try {
        let schema;
        try {
          schema = await this.getSchema(this._getSchemaLocation(rootElement));
        } catch (e) {
          if (!isOutdated() && this._checkDocument(doc, value).length > 0) {
            // the file name is right, but not its path
            this.error(e);
            this._showUnreadable(value);
            return;
          }
          throw e;
        }
        if (isOutdated()) {
          return;
        }
        this._setRoot(rootElement, schema);
        this._savedContent = this.getCurrentContent();
        this._showContent();
        await this._loadPreview();
      } catch (e) {
        if (!isOutdated()) {
          this.error(e);
          this._showMessage(this.tr('The configuration could not be loaded.'));
        }
      }
    },

    /**
     * @param rootElement {Element}
     * @return {String|null}
     */
    _getSchemaLocation(rootElement) {
      return rootElement.getAttributeNS('http://www.w3.org/2001/XMLSchema-instance', 'noNamespaceSchemaLocation');
    },

    /**
     * @param rootElement {Element} of the current file
     * @param schema {cv.ui.manager.model.Schema}
     */
    _setRoot(rootElement, schema) {
      const file = this.getFile();
      const root = new cv.ui.manager.model.XmlElement(rootElement, schema.getElementNode(rootElement.nodeName), this);
      root.setEditable(file.getWriteable());
      root.load();
      this._contentFile = file;
      this._root = root;
      this._structure = schema.getStructure();
      this._sourceMap = new cv.ui.manager.editor.visual.SourceMap();
    },

    _showContent() {
      const properties = this.getChildControl('properties');
      properties.setEditable(this._isWriteable());
      // the source of the whole config
      properties.refresh();
      this._fillPages();
      this.getChildControl('canvas').setSourceMap(this._sourceMap);
      if (this.__requestedPage) {
        this.showPage(this.__requestedPage);
      }
    },

    /**
     * There is nothing but the source of a config that cannot be read, the user can fix it there. After that it is
     * shown like any other config, see {@link #_applyFixedSource}
     * @param content {String}
     */
    _showUnreadable(content) {
      const file = this.getFile();
      this._contentFile = file;
      this._unreadable = content;
      this._savedContent = content;
      this._showMessage(
        this.tr(
          'This configuration cannot be read. The error is marked in the source code, the preview is shown as soon as it has been fixed.'
        ),
        cv.ui.manager.editor.Source
      );
      // the errors of the last preview have nothing to do with this file
      this.getChildControl('error-bar').clear();
      this.getChildControl('body').show();
      const properties = this.getChildControl('properties');
      properties.set({ editable: !!file.isWriteable(), sourceOnly: true });
      properties.refresh();
      properties.show();
    },

    /**
     * Render the current content in the preview
     */
    async _loadPreview() {
      const id = ++this.__previewCounter;
      const isOutdated = () => id !== this.__previewCounter || this.isDisposed();
      // the backend cannot handle several changes of the same file at once
      const previous = this.__previewWritten || Promise.resolve();
      this.__previewWritten = previous
        .catch(() => {})
        .then(() => {
          // only the latest content is needed, e.g. when the user undoes several changes in a row
          if (!isOutdated()) {
            return this._writePreview(this._sourceMap.getMarkedContent(this._root.getNode().ownerDocument));
          }
          return undefined;
        });
      try {
        await this.__previewWritten;
      } catch (e) {
        if (!isOutdated()) {
          // e.g. the file is not writeable
          this.error(e);
          this.getChildControl('body').show();
          this.getChildControl('error-bar').clear();
          this._onCanvasFailed();
        }
        return;
      }
      if (isOutdated()) {
        // something else is loaded in the meantime
        return;
      }
      const canvas = this.getChildControl('canvas');
      // the iframe is not loaded as long as it is excluded
      this.getChildControl('body').show();
      this.getChildControl('error-bar').clear();
      canvas.load(this._getPreviewUrl());
    },

    /**
     * Render everything again, needed for changes that affect the whole visu (e.g. the pages in the menu).
     */
    _reloadPreview() {
      const canvas = this.getChildControl('canvas');
      this.__scrollPosition = canvas.getScrollPosition() || this.__scrollPosition;
      this._fillPages();
      this._loadPreview().catch(e => {
        this.error(e);
        this._showMessage(this.tr('The configuration could not be loaded.'));
      });
    },

    /**
     * @param config {String?} name of the config, default is the one of the preview
     */
    _getPreviewUrl(config) {
      return (
        qx.util.Uri.getAbsolute(qx.util.LibraryManager.getInstance().get('cv', 'resourceUri') + '/..') +
        '?config=' +
        (config || cv.ui.manager.editor.Visual.PREVIEW_CONFIG) +
        '&preview=1&libraryCheck=false'
      );
    },

    /**
     * Save the content for the preview on the server
     * @param content {String}
     * @param config {String?} name of the config, default is the one of the preview
     * @return {Promise}
     */
    _writePreview(content, config) {
      const name = 'visu_config_' + (config || cv.ui.manager.editor.Visual.PREVIEW_CONFIG) + '.xml';
      const request = (method, params) =>
        new Promise((resolve, reject) => {
          this._client[method](Object.assign({ path: name, hash: 'ignore' }, params), content, err =>
            err ? reject(new Error(err)) : resolve()
          );
        });
      // the file does not exist when this editor is used for the first time
      return request('updateSync').catch(() => request('createSync', { type: 'file' }));
    },

    // overridden
    _getRootElement() {
      return this._root;
    },

    getCurrentContent() {
      return this._root ? cv.util.Prettifier.xml(this._root.getNode().ownerDocument) : this._unreadable;
    },

    // overridden
    hasPendingInput(file) {
      if (file && file === this._contentFile) {
        return !this.getChildControl('properties').isSourceApplied();
      }
      const draft = this._drafts.get(file);
      return !!draft && draft.source !== null;
    },

    // overridden
    _onSaved(file = this.getFile(), content = this.getCurrentContent()) {
      const draft = this._drafts.get(file);
      if (draft) {
        draft.savedContent = content;
      } else if (file && file === this._contentFile) {
        this._savedContent = content;
      }
      super._onSaved(file, content);
    },

    // overridden
    _isChanged(file, savedContent) {
      return this.hasPendingInput(file) || super._isChanged(file, savedContent);
    },

    _onModified() {
      const content = this.getCurrentContent();
      this._workerWrapper.contentChanged(this._contentFile, content);
      this._contentFile.setHash(cv.ui.manager.editor.AbstractXmlEditor.getHash(content));
      this._updateModified();
    },

    /**
     * New files have to be saved even without any change. XML that is not applied yet would be lost, too.
     */
    _updateModified() {
      const file = this._contentFile;
      if (file) {
        file.setModified(file.isTemporary() || this._isChanged(file, this._savedContent));
      }
    },

    _isWriteable() {
      const file = this.getFile();
      return !!file && !!file.isWriteable() && !!this._root;
    },

    /**
     * Called by the elements for every single change. This editor checks the whole content after each user action.
     */
    updateModified() {},

    /*
    ***********************************************
      MOVE ELEMENTS
    ***********************************************
    */

    /**
     * @param node {Element} element of the config file
     * @return {cv.ui.manager.model.XmlElement|null}
     */
    _getXmlElement(node) {
      if (!node || !this._root) {
        return null;
      }
      if (node === this._root.getNode()) {
        return this._root;
      }
      const parent = this._getXmlElement(node.parentNode);
      if (!parent) {
        return null;
      }
      parent.load();
      return (
        parent
          .getChildren()
          .toArray()
          .find(child => child.getNode() === node) || null
      );
    },

    /**
     * @param node {Element} element of the config file
     * @return {Boolean} true if this element can be moved
     */
    canMove(node) {
      // pages are not shown next to each other, so there is no place to drop them, and the areas have a fixed place
      return (
        this._isWriteable() &&
        !['cv-page', 'cv-popup', 'summary'].includes(node.nodeName) &&
        !cv.ui.manager.editor.visual.SourceMap.isArea(node) &&
        // a sorted list ignores the order of its entries
        !(node.nodeName === 'cv-data' && node.parentNode && node.parentNode.getAttribute('sort-by')) &&
        !!this._getXmlElement(node)
      );
    },

    /**
     * @param node {Element} element that should be moved
     * @param target {Element} element where it should be dropped
     * @param position {String} 'before', 'after' or 'inside' the target
     * @return {Boolean} true if the element can be moved to this position
     */
    canDrop(node, target, position) {
      const targetElement = this._getXmlElement(target);
      if (!node.parentNode) {
        return !!targetElement && this._canInsert(node.nodeName, { target: targetElement, position });
      }
      const element = this._getXmlElement(node);
      if (!element || !targetElement || element === targetElement || element.isAncestor(targetElement)) {
        return false;
      }
      const parent = position === 'inside' ? targetElement : targetElement.getParent();
      if (parent !== element.getParent()) {
        return (
          this._canRemove(element) &&
          !cv.ui.manager.editor.visual.SourceMap.isPair(parent.getNode()) &&
          parent.getAddableChildren().includes(element.getName()) &&
          this._hasRoom(parent, element.getName(), targetElement, position)
        );
      }
      if (position === 'inside') {
        return false;
      }
      // nothing would change if it is already there
      const neighbour = position === 'before' ? target.previousElementSibling : target.nextElementSibling;
      const index = parent.getChildren().indexOf(targetElement) + (position === 'after' ? 1 : 0);
      return neighbour !== node && parent.isChildAllowedAtPosition(element, index);
    },

    /**
     * The number of elements in a tile or row is limited, no matter which ones they are. The bounds of a single element
     * name do not tell that.
     * @param parent {cv.ui.manager.model.XmlElement} new parent
     * @param name {String} name of the element that is added to it
     * @param target {cv.ui.manager.model.XmlElement} see {@link #canDrop}
     * @param position {String} see {@link #canDrop}
     * @return {Boolean} true if the schema allows another element there
     */
    _hasRoom(parent, name, target, position) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      if (!SourceMap.isComposed(parent.getNode())) {
        return true;
      }
      const children = parent.getChildren().toArray();
      const index = position === 'inside' ? children.length : children.indexOf(target) + (position === 'after' ? 1 : 0);
      const regex = new RegExp(`^${parent.getSchemaElement().getChildrenRegex(';', true)}$`);
      const isValid = names =>
        regex.test(
          names
            .filter(child => !child.startsWith('#'))
            .map(child => child + ';')
            .join('')
        );
      const names = children.map(child => child.getName());
      // something else is wrong in there, that is no reason to reject this element
      return !isValid(names) || isValid([...names.slice(0, index), name, ...names.slice(index)]);
    },

    /**
     * Move an element
     * @param node {Element} element that should be moved
     * @param target {Element} element where it should be dropped
     * @param position {String} 'before', 'after' or 'inside' the target
     * @return {Boolean} true if the element has been moved
     */
    move(node, target, position) {
      if (!this.canDrop(node, target, position)) {
        return false;
      }
      const element = this._getXmlElement(node);
      const targetElement = this._getXmlElement(target);
      const methods = { before: 'moveBefore', after: 'moveAfter', inside: 'moveInside' };
      const oldParent = element.getParent();
      const newParent = position === 'inside' ? targetElement : targetElement.getParent();
      // the cell in the old tile might already be used in the new one, both elements would be shown on top of each
      // other
      const cell =
        oldParent !== newParent && oldParent.getName() === 'cv-tile'
          ? ['row', 'column'].filter(name => node.hasAttribute(name))
          : [];
      let success = false;
      const change = () => {
        success = element[methods[position]](targetElement);
        if (success && cell.length > 0) {
          element.setAttributes(Object.fromEntries(cell.map(name => [name, ''])));
        }
      };
      if (cell.length > 0) {
        this._groupChanges(element, change, this.tr('Move %1', element.getTitle()));
      } else {
        change();
      }
      if (!success) {
        return false;
      }
      this.clearReDos();
      this._afterChange(element, element.getParent());
      return true;
    },

    /**
     * @param node {Element} element of the config file
     * @return {String[]} all sizes the user can choose for this element
     */
    getSizes(node) {
      const element = this._isWriteable() ? this._getXmlElement(node) : null;
      const attribute = element && element.getSchemaElement().getAllowedAttributes().size;
      // this one is only made for the header and footer
      const sizes = attribute ? attribute.getEnumeration().filter(size => size !== 'button') : [];
      // a widget pair shows its widgets below each other, so they must not be higher than half a tile (1x1 is
      // shown like 1x0.5 there), but they can be narrower or wider
      return element && this._isPartOfWidget(element) ? sizes.filter(size => Number(size.split('x')[1]) <= 1) : sizes;
    },

    // overridden
    _getAttributeFormDefinition(element, attribute) {
      const def = super._getAttributeFormDefinition(element, attribute);
      if (attribute.getName() === 'size' && def.options && this._isPartOfWidget(element)) {
        // the panel still shows a current value that is not in the list
        const sizes = this.getSizes(element.getNode());
        def.options = def.options.filter(({ value }) => !value || sizes.includes(value));
      }
      const referenceType = cv.ui.manager.editor.visual.MetaFields.getReferenceType(attribute.getName());
      if (referenceType && def.type === 'TextField') {
        const { MetaFields } = cv.ui.manager.editor.visual;
        const names = MetaFields.getAll(element.getNode().ownerDocument, [referenceType]).map(node =>
          MetaFields.getName(node)
        );
        def.type = 'SelectBox';
        def.options = ['', ...names.filter(name => name)].map(name => ({ label: name, value: name }));
      }
      if (def.options) {
        def.options = def.options.map(option =>
          option.value && option.label === option.value
            ? Object.assign({}, option, {
                label: cv.ui.manager.editor.visual.ElementFields.getValueLabel(attribute.getName(), option.value)
              })
            : option
        );
      }
      return def;
    },

    /**
     * Change the size of an element
     * @param node {Element} element of the config file
     * @param size {String|null} one of the allowed sizes, null for the default size
     */
    resize(node, size) {
      const element = this._getXmlElement(node);
      if (element && (size === null || this.getSizes(node).includes(size))) {
        this._changeProperties(element, () => element.setAttributes({ size: size || '' }));
      }
    },

    /*
    ***********************************************
      UPDATE THE PREVIEW
    ***********************************************
    */

    /**
     * Has to be called after every change of the config
     * @param element {cv.ui.manager.model.XmlElement} element that has been changed, added, moved or removed
     * @param parent {cv.ui.manager.model.XmlElement} parent of the element, the former one if it has been removed
     * @param contentChanged {Boolean?} true if the element is still at the same place, but its content is different
     */
    _afterChange(element, parent, contentChanged) {
      this._onModified();
      const node = element.getNode();
      const exists = this._root.getNode().contains(node);
      const { MetaFields } = cv.ui.manager.editor.visual;
      if (MetaFields.isMeta(node) || (parent !== this._root && MetaFields.isMeta(parent.getNode()))) {
        // it might change every widget
        this._reloadPreview();
        this._selectSetting(
          node === this._root.getNode() ? node : MetaFields.getEntry(exists ? node : parent.getNode())
        );
        this.getChildControl('properties').refresh();
        return;
      }
      if (!this._updatePreview(node, parent.getNode(), exists && contentChanged)) {
        this._reloadPreview();
      }
      const visible = this._getVisibleNode(exists ? node : parent.getNode());
      const selected = this.getSelected();
      const selectedNode = selected && selected.getNode();
      if (
        exists &&
        node.nodeName === 'cv-data' &&
        selectedNode &&
        selectedNode !== node &&
        selectedNode.contains(node)
      ) {
        // the entry of a list has been changed in the properties of the list
        this.getChildControl('canvas').setSelected(this._getCanvasNode(selected));
      } else if (
        !visible ||
        !selected ||
        this._isSetting(selected) ||
        !this._root.getNode().contains(selectedNode) ||
        this._getVisibleNode(selectedNode) !== visible
      ) {
        // stay as close as possible to what has been removed
        const next = exists || !visible || !visible.contains(parent.getNode()) ? visible : parent.getNode();
        this.setSelected(next ? this._getXmlElement(next) : null);
      } else {
        this.getChildControl('canvas').setSelected(visible);
      }
      if (visible) {
        this.getChildControl('canvas').reveal(visible);
      }
      this.getChildControl('properties').refresh();
      this._updateActions();
    },

    /**
     * Change only the rendered elements that are affected
     * @param node {Node} node that has been changed
     * @param parentNode {Element} its parent, the former one if it has been removed
     * @param contentChanged {Boolean} true if the node is still at the same place, but its content is different
     * @return {Boolean} false if that is not possible
     */
    _updatePreview(node, parentNode, contentChanged) {
      if (node.nodeName === 'cv-page' || (node.nodeType === Node.ELEMENT_NODE && node.querySelector('cv-page'))) {
        return false;
      }
      const dynamic = 'cv-menu, cv-breadcrumbs';
      if (
        node.nodeType === Node.ELEMENT_NODE &&
        (node.matches(dynamic) || node.querySelector(dynamic) || parentNode.closest('cv-menu'))
      ) {
        // they are filled while the visu is loaded
        return false;
      }
      const canvas = this.getChildControl('canvas');
      const { SourceMap } = cv.ui.manager.editor.visual;
      const isElement = node.nodeType === Node.ELEMENT_NODE;
      const isPart =
        (isElement && (node.nodeName === 'cv-popup' || node.nodeName === 'summary')) ||
        this._isRenderedWithParent(parentNode);
      if (SourceMap.hasEditableChildren(parentNode) && isElement && !isPart) {
        return contentChanged ? canvas.refresh(node) : canvas.sync(node);
      }
      if (isElement && !contentChanged && SourceMap.hasEditableChildren(parentNode) && !canvas.sync(node)) {
        // it would still be shown at its former place
        return false;
      }
      // something inside of a widget
      let visible = this._getVisibleNode(parentNode);
      while (visible && visible.parentNode && this._isRenderedWithParent(visible)) {
        visible = this._getVisibleNode(visible.parentNode);
      }
      return !!visible && visible.nodeName !== 'cv-page' && !SourceMap.isArea(visible) && canvas.refresh(visible);
    },

    /**
     * @param node {Element}
     * @return {Boolean} true for the parts of a widget or group that is only initialized as a whole
     */
    _isRenderedWithParent(node) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      return (
        SourceMap.isSummary(node) ||
        (SourceMap.isComposed(node) && !['cv-widget-pair', 'cv-widget'].includes(node.nodeName))
      );
    },

    /**
     * @param node {Node|null} any node of the config
     * @return {Element|null} the page, group, widget or area it belongs to
     */
    _getVisibleNode(node) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      while (node && node.nodeType !== Node.DOCUMENT_NODE) {
        if (node.nodeType === Node.ELEMENT_NODE && SourceMap.isEditable(node)) {
          return node;
        }
        node = node.parentNode;
      }
      return null;
    },

    // overridden
    _onReverted(elementChange) {
      if (
        elementChange.getElement() === this._root &&
        elementChange.getChanges().some(({ attribute }) => attribute === '#source')
      ) {
        this._afterConfigChange();
        return;
      }
      if (['content', 'group'].includes(elementChange.getChangeType())) {
        const element = elementChange.getElement();
        if (
          elementChange.getChangeType() === 'group' &&
          !this._isSetting(element) &&
          elementChange.getChanges().some(change => this._isSetting(change.getElement()))
        ) {
          // a new mapping together with the widget that uses it
          this._onModified();
          this._reloadPreview();
          this.setSelected(element);
          this.getChildControl('properties').refresh();
          this._updateActions();
          return;
        }
        const isMoved = elementChange.getChanges().some(
          change => change instanceof cv.ui.manager.model.ElementChange && change.getChangeType() === 'moved'
        );
        this._afterChange(element, element.getParent(), !isMoved);
      } else {
        const { child, parent } = elementChange.getChanges()[0];
        this._afterChange(child, child.getNode().parentNode ? child.getParent() : parent);
      }
    },

    /*
    ***********************************************
      SETTINGS OF THE VISU
    ***********************************************
    */

    /**
     * @param element {cv.ui.manager.model.XmlElement|null}
     * @return {Boolean} true if the element is not shown in the preview, because it is one of the settings of the visu
     */
    _isSetting(element) {
      return !!element && cv.ui.manager.editor.visual.MetaFields.isMeta(element.getNode());
    },

    /**
     * Show the list of all settings
     */
    showSettings() {
      if (this._root) {
        this._whenSourceApplied(() => {
          this._selectSetting(null);
          // the source of the whole config might be shown instead of the list
          this.getChildControl('properties').setMode('form');
          this.getChildControl('properties').show();
        });
      }
    },

    /**
     * @param node {Element|null} setting, null for the list of all settings
     */
    _selectSetting(node) {
      const element = this._getXmlElement(node);
      const properties = this.getChildControl('properties');
      if (properties.getElement() !== element) {
        properties.setOrigin(null);
      }
      properties.setSettings(true);
      this.setSelected(element);
      this._updateActions();
    },

    /**
     * Add a setting and let the user edit it
     * @param node {Element} setting that is not part of the config yet
     * @return {cv.ui.manager.model.XmlElement|null} the new element
     */
    addSetting(node) {
      if (!this._insertSetting(node)) {
        return null;
      }
      this.clearReDos();
      const element = this._getXmlElement(node);
      this._afterChange(element, element.getParent());
      this.showProperties();
      return element;
    },

    /**
     * Edit the mapping or styling an element uses, the user gets back to this element from there
     * @param element {cv.ui.manager.model.XmlElement}
     * @param attribute {String} name of the attribute that contains its name
     * @param isNew {Boolean?} create a new one and use it for this attribute
     * @return {cv.ui.manager.model.XmlElement|null} the mapping or styling
     */
    editReference(element, attribute, isNew) {
      const { MetaFields } = cv.ui.manager.editor.visual;
      const doc = this._root.getNode().ownerDocument;
      const type = MetaFields.getReferenceType(attribute);
      // the attribute might belong to a child of the element whose form is shown
      const origin = this.getSelected() || element;
      let node;
      if (isNew) {
        node = MetaFields.createNode(type, doc);
        const changed = this._groupChanges(element, () => {
          if (this._insertSetting(node)) {
            element.setAttributes({ [attribute]: MetaFields.getName(node) });
          }
        });
        if (!changed) {
          return null;
        }
        this._onModified();
        this._reloadPreview();
      } else {
        const name = MetaFields.getReferencedName(attribute, element.getAttribute(attribute));
        node = MetaFields.getAll(doc, [type]).find(entry => MetaFields.getName(entry) === name);
        if (!node) {
          return null;
        }
      }
      this._selectSetting(node);
      this.getChildControl('properties').setOrigin(origin);
      this.showProperties();
      return this.getSelected();
    },

    /**
     * @param node {Element} setting that is not part of the config yet
     * @return {Boolean} true if it has been added
     */
    _insertSetting(node) {
      const { MetaFields } = cv.ui.manager.editor.visual;
      const doc = this._isWriteable() ? this._root.getNode().ownerDocument : null;
      if (!doc || !MetaFields.canAdd(doc, node.nodeName)) {
        return false;
      }
      const createElement = (newNode, parent) => {
        const schemaElement = parent.getSchemaElement().getSchemaElementForElementName(newNode.nodeName);
        const element = new cv.ui.manager.model.XmlElement(newNode, schemaElement, this, parent);
        // needed to find out later if it has been modified
        element.load();
        return element;
      };
      let metaNode = this._root.getNode().querySelector(':scope > cv-meta');
      let success;
      if (metaNode) {
        const meta = this._getXmlElement(metaNode);
        meta.load();
        const siblings = MetaFields.getAll(doc, [node.nodeName]);
        const last = siblings.length > 0 ? this._getXmlElement(siblings[siblings.length - 1]) : null;
        const index = last ? meta.getChildren().indexOf(last) + 1 : meta.getChildren().length;
        success = meta.insertChild(createElement(node, meta), index, false, 'added');
      } else {
        metaNode = doc.createElement('cv-meta');
        metaNode.appendChild(node);
        success = this._root.insertChild(createElement(metaNode, this._root), 0, false, 'added');
      }
      return !!success;
    },

    /*
    ***********************************************
      ADD, EDIT, COPY AND DELETE ELEMENTS
    ***********************************************
    */

    /**
     * @param name {String} name of the new element
     * @param place {Map} see {@link #_findPlace}
     * @return {Boolean} true if this element can be added there
     */
    _canInsert(name, place) {
      const { target, position } = place;
      const parent = position === 'inside' ? target : target.getParent();
      if (
        !this._isWriteable() ||
        !parent ||
        cv.ui.manager.editor.visual.SourceMap.isPair(parent.getNode()) ||
        !parent.getAddableChildren().includes(name)
      ) {
        return false;
      }
      const index = parent.getChildren().indexOf(target) + (position === 'after' ? 1 : 0);
      return (
        (position === 'inside' || parent.isChildAllowedAtPosition(name, index)) &&
        this._hasRoom(parent, name, target, position)
      );
    },

    /**
     * New pages are added after the current one. As content of it they would be hidden in a sub menu.
     * @return {Map|null} see {@link #_findPlace}
     */
    _findPagePlace() {
      if (!this._isWriteable()) {
        return null;
      }
      const page = this._getPageElement();
      const main = this._root.getNode().querySelector(':scope > main');
      const place = page
        ? { target: page, position: 'after' }
        : main && { target: this._getXmlElement(main), position: 'inside' };
      return place && this._canInsert('cv-page', place) ? place : null;
    },

    /**
     * The header and the footer have a fixed place
     * @param name {String} 'header' or 'footer'
     * @return {Map|null} see {@link #_findPlace}, null if it already exists
     */
    _findAreaPlace(name) {
      const main = this._getXmlElement(this._root.getNode().querySelector(':scope > main'));
      const place = main && { target: main, position: name === 'header' ? 'before' : 'after' };
      return place && this._canInsert(name, place) ? place : null;
    },

    /**
     * Elements that are only allowed in one of the areas are added there, no matter what is selected
     * @param name {String}
     * @return {Map|null} see {@link #_findPlace}
     */
    _findPlaceInAreas(name) {
      for (const area of this._root.getNode().querySelectorAll(':scope > header, :scope > footer')) {
        const place = { target: this._getXmlElement(area), position: 'inside' };
        if (this._canInsert(name, place)) {
          return place;
        }
      }
      return null;
    },

    /**
     * Find the place for new elements: inside of the selected page or group or after the selected widget.
     * If that is not allowed the surrounding elements are used.
     * @param name {String?} name of the new element, default is any element
     * @return {Map|null} map with the keys target and position ('inside', 'before' or 'after')
     */
    _findPlace(name) {
      if (!this._isWriteable()) {
        return null;
      }
      if (name === 'cv-page') {
        return this._findPagePlace();
      }
      if (['header', 'footer'].includes(name)) {
        return this._findAreaPlace(name);
      }
      const isAllowed = parent =>
        !cv.ui.manager.editor.visual.SourceMap.isPair(parent.getNode()) &&
        (name
          ? parent.getAddableChildren().includes(name)
          : this._filterCreatable(parent.getAddableChildren()).length > 0);
      let element = this.getSelected();
      if (!element || this._isSetting(element)) {
        element = this._getXmlElement(this._getCurrentPage());
      }
      if (!element) {
        return null;
      }
      const { SourceMap } = cv.ui.manager.editor.visual;
      const node = element.getNode();
      if (name === 'summary') {
        // it has to be the first element
        const group = node.closest('cv-group');
        if (!group || group.querySelector(':scope > summary')) {
          return null;
        }
        const target = this._getXmlElement(group.firstElementChild);
        return target ? { target, position: 'before' } : { target: this._getXmlElement(group), position: 'inside' };
      }
      if (name === 'cv-popup' && !SourceMap.isContainer(node)) {
        // it is opened by this widget
        return cv.ui.manager.editor.visual.ElementFields.isAddable(element, name) &&
          !node.querySelector(':scope > cv-popup')
          ? { target: element, position: 'inside' }
          : null;
      }
      if (name === 'cv-group') {
        // groups in groups are rarely needed, they still can be moved there
        const place = this._findPlaceAfterGroup(node);
        if (place) {
          return place;
        }
      }
      const isInside =
        SourceMap.isContainer(node) ||
        (SourceMap.isComposed(node) && !['cv-widget-pair', 'cv-widget'].includes(node.nodeName));
      if (isInside && isAllowed(element)) {
        return { target: element, position: 'inside' };
      }
      if (name && node.nodeName === 'cv-group') {
        // buttons and values are only allowed in its title bar
        const summary = this._getXmlElement(node.querySelector(':scope > summary'));
        if (summary && isAllowed(summary)) {
          return { target: summary, position: 'inside' };
        }
      }
      if (name && cv.ui.manager.editor.visual.SourceMap.isArea(element.getNode())) {
        // widgets have to be in a group there
        const groups = element.getNode().querySelectorAll(':scope > cv-group');
        const group = groups.length > 0 ? this._getXmlElement(groups[groups.length - 1]) : null;
        if (group && isAllowed(group)) {
          return { target: group, position: 'inside' };
        }
      }
      if (
        element.getName() === 'cv-menu' &&
        element.getNode().getAttribute('model') !== 'pages' &&
        (!name || name === 'cv-menu-item')
      ) {
        return { target: element, position: 'inside' };
      }
      while (element && element.getParent() !== this._root) {
        const parent = element.getParent();
        if (parent && isAllowed(parent)) {
          const place = { target: element, position: 'after' };
          if (!name || this._canInsert(name, place)) {
            return place;
          }
        }
        element = parent;
      }
      return ['nav', 'cv-breadcrumbs'].includes(name) ? this._findPlaceInAreas(name) : null;
    },

    /**
     * @param node {Element} selected element
     * @return {Map|null} the place after the outermost group that contains this element, see {@link #_findPlace}
     */
    _findPlaceAfterGroup(node) {
      const area = node.closest('cv-popup, cv-page, header, footer, aside');
      let group = null;
      for (let parent = node; parent && parent !== area; parent = parent.parentElement) {
        if (parent.nodeName === 'cv-group') {
          group = parent;
        }
      }
      const place = group && { target: this._getXmlElement(group), position: 'after' };
      return place && this._canInsert('cv-group', place) ? place : null;
    },

    /**
     * Widgets have to be in a group in the areas around the pages, but there might be none yet
     * @param name {String} name of the new element
     * @return {Map|null} the place for a new group that can contain it, see {@link #_findPlace}
     */
    _findPlaceForNewGroup(name) {
      const element = this.getSelected();
      const area = element && !this._isSetting(element) && element.getNode().closest('header, footer, aside');
      if (!area || !cv.ui.manager.editor.visual.SourceMap.isArea(area)) {
        return null;
      }
      const target = this._getXmlElement(area);
      const place = { target, position: 'inside' };
      if (!this._canInsert('cv-group', place)) {
        return null;
      }
      const group = target.getSchemaElement().getSchemaElementForElementName('cv-group');
      return group && group.isChildElementAllowed(name) ? place : null;
    },

    /**
     * Add an element that is not part of the config yet
     * @param element {cv.ui.manager.model.XmlElement}
     * @param place {Map} see {@link #_findPlace}
     * @return {Boolean} true if the element has been added
     */
    _insert(element, place) {
      const { target, position } = place;
      let success;
      switch (position) {
        case 'inside':
          success = target.insertChild(element, -1, false, 'added');
          break;
        case 'before':
          success = element.insertBefore(target);
          break;
        case 'after':
          success = element.insertAfter(target);
          break;
      }
      if (success) {
        this.clearReDos();
        this._afterChange(element, element.getParent());
        this._selectNew(element);
      }
      return !!success;
    },

    // elements that are not visible in the preview can be selected, too
    _selectNew(element) {
      if (element.isElement() && this._hasProperties(element) && !this._isSetting(element)) {
        this.setSelected(element);
      }
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {cv.ui.manager.model.XmlElement} copy that can be added to the config
     */
    _createCopy(element) {
      const copy = element.clone();
      for (const node of [copy.getNode(), ...copy.getNode().querySelectorAll('[id]')]) {
        if (node.hasAttribute('id')) {
          node.setAttribute('id', this._getUniqueId(node.getAttribute('id'), copy.getNode()));
        }
      }
      cv.ui.manager.editor.visual.MetaFields.initName(copy.getNode(), this._root.getNode().ownerDocument);
      return copy;
    },

    /**
     * @param id {String} preferred ID
     * @param newNode {Element?} new element whose IDs also have to be considered
     * @return {String} this ID or a similar one if it already exists
     */
    _getUniqueId(id, newNode) {
      const used = new Set(Array.from(this._root.getNode().querySelectorAll('[id]')).map(node => node.id));
      if (!used.has(id)) {
        return id;
      }
      if (newNode) {
        newNode.querySelectorAll('[id]').forEach(node => used.add(node.id));
      }
      const name = id.replace(/-\d+$/, '');
      let counter = 2;
      while (used.has(name + '-' + counter)) {
        counter++;
      }
      return name + '-' + counter;
    },

    // overridden
    _filterCreatable(names) {
      return names.filter(name => !name.startsWith('#'));
    },

    // overridden
    _prepareNewNode(node, schemaElement) {
      cv.ui.manager.editor.visual.ElementFields.initRequiredAttributes(node, schemaElement);
      if (node.nodeName === 'cv-page') {
        node.setAttribute('id', this._getUniqueId('page'));
      }
    },

    /**
     * Let the user choose what should be added
     */
    create() {
      if (this._isActionEnabled('create')) {
        this.getChildControl('template-chooser').open(this.getChildControl('create-button'));
      }
    },

    /**
     * Let the user choose from all elements that are allowed at this place, for those there is no template for
     */
    createOther() {
      const place = this._findPlace();
      if (place) {
        this._onCreate(place.target, place.position);
      }
    },

    /**
     * What is still missing to use the selected element
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {Map|null} see {@link cv.ui.manager.editor.visual.PropertyPanel#hintProvider}
     */
    _getHint(element) {
      if (!this._isWriteable()) {
        return null;
      }
      const { SourceMap } = cv.ui.manager.editor.visual;
      if (SourceMap.isArea(element.getNode()) || SourceMap.isNavigation(element.getNode())) {
        // these elements have no settings beginners would need
        return {
          message:
            '' +
            this.tr(
              'The content of this area is selected in the preview. For example a menu, a heading or a group with small status displays can be added.'
            ),
          label: '' + this.tr('Add'),
          action: 'create'
        };
      }
      if (element.getName() === 'cv-ref') {
        return cv.ui.manager.editor.visual.ElementFields.getReferencedGroup(element.getNode())
          ? {
              message: '' + this.tr('A copy of this group is shown. Its content is edited in the original.'),
              label: '' + this.tr('Edit the original'),
              action: 'original',
              icon: 'edit'
            }
          : null;
      }
      if (element.getName() !== 'cv-page') {
        return null;
      }
      const root = this._root.getNode();
      if (root.querySelectorAll('main cv-page').length < 2 || root.querySelector('cv-menu, [href^="#"]')) {
        return null;
      }
      const hint = { message: '' + this.tr('The visu has several pages, but no menu to open them.') };
      if (this._findMenuPlace()) {
        Object.assign(hint, { label: '' + this.tr('Add menu'), action: 'menu' });
      }
      return hint;
    },

    /**
     * @param action {String} see {@link #_getHint}
     * @param element {cv.ui.manager.model.XmlElement} element with this hint
     */
    _onHintAction(action, element) {
      switch (action) {
        case 'create':
          this.create();
          break;
        case 'menu':
          this.addMenu();
          break;
        case 'original': {
          const group = cv.ui.manager.editor.visual.ElementFields.getReferencedGroup(element.getNode());
          if (group) {
            this._whenSourceApplied(() => this._openElement(this._getXmlElement(group)));
          }
          break;
        }
      }
    },

    /**
     * @return {Map|null} the place for a menu: a new header, or the existing one. See {@link #_findPlace}
     */
    _findMenuPlace() {
      return this._findAreaPlace('header') || this._findPlaceInAreas('nav');
    },

    /**
     * Add a menu with all pages
     * @return {cv.ui.manager.model.XmlElement|null} the new element
     */
    addMenu() {
      const place = this._findMenuPlace();
      if (!place) {
        return null;
      }
      const doc = this._root.getNode().ownerDocument;
      const menu = doc.createElement('cv-menu');
      menu.setAttribute('model', 'pages');
      let node = doc.createElement('nav');
      node.appendChild(menu);
      if (place.position !== 'inside') {
        const header = doc.createElement('header');
        header.appendChild(node);
        node = header;
      }
      return this._addNode(node, place);
    },

    /**
     * Add a new element
     * @param node {Element} element that is not part of the config yet, see {@link #_createNode}
     * @param place {Map|null} see {@link #_findPlace}
     * @return {cv.ui.manager.model.XmlElement|null} the new element
     */
    _addNode(node, place) {
      if (!place || !this._canInsert(node.nodeName, place)) {
        return null;
      }
      const parent = place.position === 'inside' ? place.target : place.target.getParent();
      const schemaElement = parent.getSchemaElement().getSchemaElementForElementName(node.nodeName);
      // e.g. the slot of a popup
      cv.ui.manager.editor.visual.ElementFields.initRequiredAttributes(node, schemaElement);
      const element = new cv.ui.manager.model.XmlElement(node, schemaElement, this, parent);
      // needed to find out later if it has been modified
      element.load();
      if (!this._insert(element, place)) {
        return null;
      }
      this.showProperties();
      return element;
    },

    /**
     * @param template {Map} see {@link cv.ui.manager.editor.visual.Templates}
     * @return {Element} new element for the config
     */
    _createNode(template) {
      const node = cv.ui.manager.editor.visual.Templates.createNode(template, this._root.getNode().ownerDocument);
      if (node.nodeName === 'cv-page') {
        node.setAttribute('id', this._getUniqueId('page'));
      }
      return node;
    },

    _onTemplateSelected(ev) {
      const { value, template } = ev.getData();
      if (value === cv.ui.manager.editor.visual.TemplateChooser.OTHER) {
        this.createOther();
      } else if (this._isWriteable()) {
        this.addTemplate(template);
      }
    },

    /**
     * Add a template at the best place for it, together with a group if that is needed there
     * @param template {Map} see {@link cv.ui.manager.editor.visual.Templates}
     * @return {cv.ui.manager.model.XmlElement|null} the new element
     */
    addTemplate(template) {
      const node = this._createNode(template);
      const place = this._findPlace(template.element);
      if (place) {
        return this._addNode(node, place);
      }
      const group = this._root.getNode().ownerDocument.createElement('cv-group');
      // it has no title that could be used to open it
      group.setAttribute('open', 'true');
      group.appendChild(node);
      if (!this._addNode(group, this._findPlaceForNewGroup(template.element))) {
        return null;
      }
      const element = this._getXmlElement(node);
      this.setSelected(element);
      this.showProperties();
      return element;
    },

    /**
     * Let the user choose a template that replaces the selected element
     */
    chooseReplacement() {
      if (this._isActionEnabled('replace')) {
        // the button might just have been shown
        qx.ui.core.queue.Manager.flush();
        this.getChildControl('replace-chooser').open(this.getChildControl('replace-button'));
      }
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement|null}
     * @param name {String?} name of the new element, default is any template
     * @return {Boolean} true if the element can be replaced with a new one
     */
    _canReplace(element, name) {
      if (!element || !this._isWriteable() || !this._isPartOfWidget(element)) {
        return false;
      }
      const schemaElement = element.getParent().getSchemaElement();
      if (name) {
        return name !== 'cv-address' && schemaElement.isChildElementAllowed(name);
      }
      return true;
    },

    /**
     * Replace an element with a new one, e.g. a widget of a widget pair with another type of widget.
     * The new element gets the title and the ID of the old one, everything else comes from the template.
     * @param element {cv.ui.manager.model.XmlElement}
     * @param template {Map} see {@link cv.ui.manager.editor.visual.Templates}
     * @return {cv.ui.manager.model.XmlElement|null} the new element
     */
    replace(element, template) {
      if (!this._canReplace(element, template.element)) {
        return null;
      }
      const { ElementNames } = cv.ui.manager.editor.visual;
      const title = ElementNames.getOriginalTitle(element.getNode());
      const node = this._createNode(title ? Object.assign({}, template, { name: title }) : template);
      const parent = element.getParent();
      const schemaElement = parent.getSchemaElement().getSchemaElementForElementName(node.nodeName);
      const id = element.getNode().getAttribute('id');
      if (id && !node.hasAttribute('id') && schemaElement.getAllowedAttributes().id) {
        // it might be used somewhere else
        node.setAttribute('id', id);
      }
      const newElement = new cv.ui.manager.model.XmlElement(node, schemaElement, this, parent);
      // needed to find out later if it has been modified
      newElement.load();
      const index = parent.getChildren().indexOf(element);
      let inserted = false;
      this._groupChanges(
        parent,
        () => {
          element.remove();
          inserted = parent.insertChild(newElement, index, false, 'added');
          if (!inserted) {
            parent.insertChild(element, index, true, 'added');
          }
        },
        this.tr('Replace %1', element.getTitle())
      );
      if (!inserted) {
        // the removal has to be forgotten, too
        this.getUnDos().pop();
        return null;
      }
      this._onModified();
      if (!this._updatePreview(parent.getNode(), parent.getParent().getNode(), true)) {
        this._reloadPreview();
      }
      this.setSelected(newElement);
      this.getChildControl('canvas').reveal(node);
      this.getChildControl('properties').refresh();
      this._updateActions();
      this.showProperties();
      return newElement;
    },

    /*
    ***********************************************
      SOURCE OF AN ELEMENT OR THE WHOLE CONFIG
    ***********************************************
    */

    /**
     * @param element {cv.ui.manager.model.XmlElement|null} null for the whole config
     * @return {String|null} XML of the element, formatted like in the file, null if there is no config
     */
    getElementSource(element) {
      if (this._isWholeConfig(element)) {
        return this.getCurrentContent();
      }
      return cv.util.Prettifier.node(element.getNode());
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement|null}
     * @return {Boolean} true if the source of this element is the one of the whole config
     */
    _isWholeConfig(element) {
      return !element || element === this._root;
    },

    /**
     * Change an element with its XML, but only if the whole config is still valid after that
     * @param element {cv.ui.manager.model.XmlElement|null} null for the whole config
     * @param source {String} XML of the element
     * @return {Promise<Map[]|null>} errors, null if the element cannot be changed anymore. It has been changed
     *   nevertheless if all of them have the key existing.
     */
    async applyElementSource(element, source) {
      if (this._isWholeConfig(element)) {
        return this._applyConfigSource(source);
      }
      const errors = await this._checkSource(element, source);
      if (!errors || errors.length > 0) {
        return errors;
      }
      if (cv.util.Prettifier.node(this._parse(source).documentElement) !== this.getElementSource(element)) {
        this._changeProperties(element, () => element.setAttributes({ '#source': source }));
      }
      return [];
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement|null} null for the whole config
     * @return {String} XML in front of the element that the suggestions need: the root element with the schema
     *   location, the names of the mappings and stylings, and the opening tags of its ancestors
     */
    getElementContext(element) {
      if (this._isWholeConfig(element)) {
        return '';
      }
      const node = element.getNode();
      const root = node.ownerDocument.documentElement;
      const escape = value => qx.xml.String.escape(value);
      const ancestors = [];
      for (let parent = node.parentNode; parent && parent !== root; parent = parent.parentNode) {
        ancestors.unshift(parent);
      }
      // the schema is found by its location at the start
      let context = `<${root.nodeName}`;
      for (const attr of root.attributes) {
        if (attr.name === 'xmlns:xsi' || attr.localName === 'noNamespaceSchemaLocation') {
          context += ` ${attr.name}="${escape(attr.value)}"`;
        }
      }
      context += '>\n';
      if (!ancestors.some(ancestor => ancestor.nodeName === 'cv-meta')) {
        context += '<cv-meta>\n';
        for (const name of ['cv-mapping', 'cv-styling']) {
          for (const definition of root.querySelectorAll(`:scope > cv-meta > ${name}[name]`)) {
            context += `<${name} name="${escape(definition.getAttribute('name'))}"/>\n`;
          }
        }
        context += '</cv-meta>\n';
      }
      for (const ancestor of ancestors) {
        context += `<${ancestor.nodeName}>\n`;
      }
      return context;
    },

    /**
     * Change the whole config with its XML. The config might already have errors that have nothing to do with this
     * change, so it only must not get more of them.
     * @param source {String} XML of the config
     * @return {Promise<Map[]|null>} see {@link #applyElementSource}
     */
    async _applyConfigSource(source) {
      if (this._unreadable !== null) {
        return this._applyFixedSource(source);
      }
      const errors = this._isWriteable() ? await this._checkConfigSource(source) : null;
      if (!errors || !this._isWriteable() || errors.some(({ existing }) => !existing)) {
        return errors;
      }
      // it is no change if only the format is different, that is not saved
      if (
        cv.util.Prettifier.xml(this._parse(source)) !== this.getCurrentContent() &&
        this._groupChanges(this._root, () => this._root.setAttributes({ '#source': source }))
      ) {
        const unDos = this.getUnDos();
        unDos.getItem(unDos.length - 1).setTitle(this.tr('Change the whole configuration'));
        this._afterConfigChange();
      }
      return errors;
    },

    /**
     * Use the XML instead of the content that could not be read
     * @param source {String} XML of the config
     * @return {Promise<Map[]|null>} see {@link #applyElementSource}
     */
    async _applyFixedSource(source) {
      const id = this.__loadCounter;
      const doc = this._parse(source);
      const errors = this._checkDocument(doc, source);
      if (errors.length > 0) {
        return errors.map(error => Object.assign(error, { existing: source === this._unreadable }));
      }
      let schema;
      try {
        schema = await this.getSchema(this._getSchemaLocation(doc.documentElement));
      } catch (e) {
        this.error(e);
        return [{ line: 1, message: this.tr('The configuration could not be loaded.').toString() }];
      }
      if (id !== this.__loadCounter || this.isDisposed()) {
        return null;
      }
      if (this._unreadable === null) {
        // the user has continued typing after a text that could already be read
        return this._applyConfigSource(source);
      }
      this._unreadable = null;
      this._setRoot(doc.documentElement, schema);
      this.getChildControl('properties').setSourceOnly(false);
      this.getChildControl('message').exclude();
      this.getChildControl('open-with').exclude();
      this._workerWrapper.open(this._contentFile, this.getCurrentContent(), null, {
        validate: false,
        initialValidation: true,
        modified: false
      });
      this._showContent();
      this._afterConfigChange();
      // there might still be errors in the widgets, they do not affect what can be done here
      return this._checkConfigSource(source);
    },

    /**
     * Everything might be different, e.g. after the source of the whole config has been changed
     */
    _afterConfigChange() {
      this._onModified();
      this._reloadPreview();
      const selected = this.getSelected();
      if (selected && !this._root.getNode().contains(selected.getNode())) {
        this.resetSelected();
      }
      this.getChildControl('properties').refresh();
      this._updateActions();
    },

    /**
     * Find the errors an element already has, without changing anything
     * @param element {cv.ui.manager.model.XmlElement|null} null for the whole config
     * @param source {String} XML of the element
     * @return {Promise<Map[]|null>} see {@link #_checkSource}
     */
    checkElementSource(element, source) {
      if (this._isWholeConfig(element)) {
        return this._checkConfigSource(source);
      }
      return this._checkSource(element, source, true);
    },

    /**
     * @param source {String} XML
     * @return {XMLDocument} see {@link #_getParserErrors}
     */
    _parse(source) {
      return new DOMParser().parseFromString(source, 'text/xml');
    },

    /**
     * @param doc {XMLDocument} parsed source
     * @return {Map[]} errors if the source is no XML
     */
    _getParserErrors(doc) {
      const parserError = doc.getElementsByTagName('parsererror')[0];
      if (!parserError) {
        return [];
      }
      // e.g. "This page contains the following errors:error on line 3 at column 5: ...\nBelow is a rendering..."
      const text = parserError.textContent;
      const match = /line (\d+) at column (\d+): ([^\n]*)/.exec(text);
      return [
        match
          ? { line: parseInt(match[1]), startColumn: parseInt(match[2]), message: match[3].trim() }
          : { line: 1, message: text.split('\n')[0].trim() }
      ];
    },

    /**
     * @param doc {XMLDocument} parsed source of the whole config
     * @param source {String}
     * @return {Map[]} errors that make it impossible to show this config in this editor
     */
    _checkDocument(doc, source) {
      const errors = this._getParserErrors(doc);
      if (errors.length > 0) {
        return errors;
      }
      const { documentElement } = doc;
      const lines = source.split('\n');
      const line = lines.findIndex(text => text.includes('<' + documentElement.nodeName)) + 1;
      if (documentElement.nodeName !== 'config') {
        return [{ line, message: this.tr('The element has to stay a %1.', 'config').toString() }];
      }
      const location = this._getSchemaLocation(documentElement);
      const isSame = !!this._root && location === this._getSchemaLocation(this._root.getNode());
      if (isSame || cv.ui.manager.editor.Visual.SUPPORTED_SCHEMA.test(location || '')) {
        return [];
      }
      const attribute = 'xsi:noNamespaceSchemaLocation';
      const message = this.tr('The attribute %1 has to be "%2".', attribute, '../visu_config_tile.xsd').toString();
      return [{ line: lines.findIndex(text => text.includes(attribute)) + 1 || line, message }];
    },

    /**
     * @param source {String} XML of the whole config
     * @return {Promise<Map[]|null>} errors, null if another config has been loaded in the meantime. They have the key
     *   existing if the current config does not have less of them.
     */
    async _checkConfigSource(source) {
      const id = this.__loadCounter;
      const isCurrent = source === this.getCurrentContent();
      const mark = (errors, existing) => errors.map(error => Object.assign({}, error, { existing }));
      const documentErrors = this._checkDocument(this._parse(source), source);
      if (documentErrors.length > 0) {
        return mark(documentErrors, isCurrent);
      }
      const [result, known] = await Promise.all([this._workerWrapper.validateXmlConfig(source), this._getErrors()]);
      if (id !== this.__loadCounter || this.isDisposed()) {
        return null;
      }
      const errors = (Array.isArray(result) ? result : []).map(error => ({
        line: error.line,
        startColumn: error.startColumn,
        endColumn: error.endColumn,
        message: error.message || error.title || '' + error
      }));
      if (isCurrent || errors.length <= known.length) {
        return mark(errors, true);
      }
      // the user is looking for what is wrong in the last change, not for what has already been there
      const messages = known.map(error => error.message || error.title || '' + error);
      const isNew = errors.map(({ message }) => {
        const index = messages.indexOf(message);
        if (index >= 0) {
          messages.splice(index, 1);
        }
        return index < 0;
      });
      return mark([...errors.filter((error, i) => isNew[i]), ...errors.filter((error, i) => !isNew[i])], false);
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @param source {String} XML of the element
     * @param force {Boolean?} also check it if it is not different from the current XML of the element
     * @return {Promise<Map[]|null>} errors with the line and column in the source, null if the element cannot be
     *   changed
     */
    async _checkSource(element, source, force) {
      const isChangeable = () =>
        this._isWriteable() && !!this._root && this._root.getNode().contains(element.getNode());
      if (!isChangeable()) {
        return null;
      }
      const doc = this._parse(source);
      const parserErrors = this._getParserErrors(doc);
      if (parserErrors.length > 0) {
        return parserErrors;
      }
      if (doc.documentElement.nodeName !== element.getName()) {
        return [{ line: 1, message: this.tr('The element has to stay a %1.', element.getName()).toString() }];
      }
      if (!force && source === this.getElementSource(element)) {
        return [];
      }

      // the schema decides if it is allowed at this place, so the whole config is checked
      const { SOURCE_MARKER } = cv.ui.manager.editor.Visual;
      const path = [];
      for (let node = element.getNode(); node.parentNode.nodeType !== Node.DOCUMENT_NODE; node = node.parentNode) {
        path.unshift(Array.prototype.indexOf.call(node.parentNode.childNodes, node));
      }
      const clone = this._root.getNode().ownerDocument.cloneNode(true);
      const target = path.reduce((node, index) => node.childNodes[index], clone.documentElement);
      target.replaceWith(clone.createComment(SOURCE_MARKER));
      const marker = `<!--${SOURCE_MARKER}-->`;
      const lines = cv.util.Prettifier.xml(clone).split('\n');
      const start = lines.findIndex(line => line.includes(marker));
      // there is something else in this line if the element is part of a text
      const [before, after] = lines[start].split(marker);
      const indent = before.trim() ? '' : before;
      const sourceLines = source.split('\n');
      const lastLine = sourceLines.length - 1;
      const getOffset = index => (index === 0 ? before.length : indent.length);
      lines.splice(
        start,
        1,
        ...sourceLines.map(
          (line, index) => (index === 0 ? before : indent) + line + (index === lastLine ? after : '')
        )
      );
      const [result, known] = await Promise.all([
        this._workerWrapper.validateXmlConfig(lines.join('\n')),
        this._getErrors()
      ]);
      if (!isChangeable()) {
        return null;
      }
      const all = Array.isArray(result) ? result : [];
      // line and column numbers start with 1
      const isInside = ({ line, startColumn }) => {
        const index = line - 1 - start;
        if (index < 0 || index > lastLine) {
          return false;
        }
        const column = (startColumn || 0) - getOffset(index);
        return (
          !startColumn ||
          ((index > 0 || !before.trim() || column > 0) &&
            (index < lastLine || !after.trim() || column <= sourceLines[index].length))
        );
      };
      const errors = all.filter(isInside).map(error => {
        const offset = getOffset(error.line - 1 - start);
        return {
          line: error.line - start,
          startColumn: Math.max(1, (error.startColumn || 1) - offset),
          endColumn: Math.max(1, (error.endColumn || 1) - offset),
          message: error.message || error.title || '' + error
        };
      });
      const outside = all.filter(error => !isInside(error));
      if (errors.length === 0 && outside.length > known.length) {
        // e.g. a widget pair needs exactly two widgets
        const [first] = outside;
        errors.push({
          line: 1,
          message: this.tr(
            'This change is not allowed at this place: %1',
            first.message || first.title || '' + first
          ).toString()
        });
      }
      return errors;
    },

    /**
     * @return {Promise<Map[]>} errors the config has now
     */
    _getErrors() {
      const content = this.getCurrentContent();
      if (!this.__knownErrors || this.__knownErrors.content !== content) {
        const promise = this._workerWrapper
          .validateXmlConfig(content)
          .then(result => (Array.isArray(result) ? result : []));
        this.__knownErrors = { content, promise };
      }
      return this.__knownErrors.promise;
    },

    _onTemplateDragged(ev) {
      const { item, pointerEvent } = ev.getData();
      if (this._isWriteable()) {
        this.getChildControl('canvas').startDrag(this._createNode(item.template), item.template.name, pointerEvent);
      }
    },

    /*
    ***********************************************
      PAGES
    ***********************************************
    */

    /**
     * @return {cv.ui.manager.model.XmlElement|null} page that is currently shown
     */
    _getPageElement() {
      return this._getXmlElement(this._getCurrentPage());
    },

    /**
     * Add a new page
     * @param inside {Boolean?} true to add it as sub page of the current one, default is after it
     */
    async createPage(inside) {
      const { Templates } = cv.ui.manager.editor.visual;
      const template = (await Templates.getTemplates()).find(({ element }) => element === 'cv-page');
      if (!this.isDisposed() && this._isWriteable()) {
        this._addNode(
          this._createNode(template),
          inside ? { target: this._getPageElement(), position: 'inside' } : this._findPagePlace()
        );
      }
    },

    /**
     * @param page {cv.ui.manager.model.XmlElement}
     * @param direction {String} 'previous' or 'next'
     * @return {cv.ui.manager.model.XmlElement|null} the page before or after this one on the same level
     */
    _getSiblingPage(page, direction) {
      let node = page.getNode();
      do {
        node = node[direction + 'ElementSibling'];
      } while (node && node.nodeName !== 'cv-page');
      return this._getXmlElement(node);
    },

    /**
     * Find out where a page has to be moved to
     * @param page {cv.ui.manager.model.XmlElement}
     * @param action {String} 'page-up', 'page-down', 'page-indent' or 'page-outdent'
     * @return {Map|null} see {@link #_findPlace}
     */
    _findPageTarget(page, action) {
      let target = null;
      let position;
      switch (action) {
        case 'page-up':
          target = this._getSiblingPage(page, 'previous');
          position = 'before';
          break;
        case 'page-down':
          target = this._getSiblingPage(page, 'next');
          position = 'after';
          break;
        case 'page-indent':
          target = this._getSiblingPage(page, 'previous');
          position = 'inside';
          break;
        case 'page-outdent':
          target = page.getParent().getName() === 'cv-page' ? page.getParent() : null;
          position = 'after';
          break;
      }
      return target ? { target, position } : null;
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {Boolean} true if there would be no page anymore without this element
     */
    _containsAllPages(element) {
      const node = element.getNode();
      return (
        node.nodeName === 'cv-page' &&
        node.querySelectorAll('cv-page').length + 1 === this._root.getNode().querySelectorAll('main cv-page').length
      );
    },

    /**
     * Do something with the current page
     * @param actionName {String} one of the PAGE_ACTIONS
     */
    _handlePageAction(actionName) {
      const page = this._getPageElement();
      if (!this._isPageActionEnabled(actionName)) {
        return;
      }
      switch (actionName) {
        case 'page-create':
          this.createPage();
          break;
        case 'page-create-sub':
          this.createPage(true);
          break;
        case 'page-edit':
          this.setSelected(page);
          this.showProperties();
          break;
        case 'page-duplicate':
          this._insert(this._createCopy(page), { target: page, position: 'after' });
          break;
        case 'page-delete':
          this.delete(page);
          break;
        default: {
          const { target, position } = this._findPageTarget(page, actionName);
          this.move(page.getNode(), target.getNode(), position);
          break;
        }
      }
    },

    _isPageActionEnabled(actionName) {
      const page = this._getPageElement();
      if (actionName === 'page-create') {
        return !!this._findPagePlace();
      }
      if (!page || !this._isWriteable()) {
        return false;
      }
      switch (actionName) {
        case 'page-create-sub':
          return this._canInsert('cv-page', { target: page, position: 'inside' });
        case 'page-edit':
          return true;
        case 'page-duplicate':
          return this._canDuplicate(page);
        case 'page-delete':
          return page.isDeletable() && !this._containsAllPages(page);
        default: {
          const place = this._findPageTarget(page, actionName);
          return !!place && this.canDrop(page.getNode(), place.target.getNode(), place.position);
        }
      }
    },

    /**
     * Delete an element. Pages are only deleted with their content after the user has confirmed that.
     * @param element {cv.ui.manager.model.XmlElement?} default is the selected element
     */
    delete(element) {
      element = element || this.getSelected();
      if (!this._canRemove(element)) {
        return;
      }
      const { ElementNames, MetaFields } = cv.ui.manager.editor.visual;
      const node = element.getNode();
      const isPage = element.getName() === 'cv-page';
      const usage = MetaFields.isSupported(node.nodeName) ? MetaFields.getUsageCount(node) : 0;
      if (isPage ? node.children.length === 0 : usage === 0) {
        this._onDelete(null, element);
        return;
      }
      const title = '<br/><b>' + qx.bom.String.escape(ElementNames.getTitle(node)) + '</b>';
      qxl.dialog.Dialog.confirm(
        isPage
          ? this.tr('Do you really want to delete this page with everything on it? %1', title)
          : this.trn(
              'This setting is still used in one place. Do you really want to delete it? %2',
              'This setting is still used in %1 places. Do you really want to delete it? %2',
              usage,
              usage,
              title
            ),
        confirmed => {
          if (this.isDisposed()) {
            return;
          }
          if (confirmed && this._isWriteable() && this._root.getNode().contains(element.getNode())) {
            this._onDelete(null, element);
          }
          this.getChildControl('canvas').focusLayer();
        },
        this,
        isPage ? this.tr('Delete page') : this.tr('Delete setting')
      );
    },

    // overridden
    _onCreated(element) {
      this.clearReDos();
      this._afterChange(element, element.getParent());
      this._selectNew(element);
      if (this._hasProperties(element)) {
        this.showProperties();
      } else {
        this.getChildControl('canvas').focusLayer();
      }
    },

    // overridden
    _editNewElement(element) {
      return this._hasProperties(element) ? Promise.resolve(true) : super._editNewElement(element);
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {Boolean} false if the content of the element is edited as text
     */
    _hasProperties(element) {
      return !element.getSchemaElement().isChildElementAllowed('*');
    },

    /**
     * Elements are replaced when the XML they are part of is applied
     * @param node {Element|null} element of the config file, or a new one that is not part of it yet
     * @return {Function} returns the element that is at the same place now, or null if there is none
     */
    _rememberPlace(node) {
      if (!node || !this._root || !this._root.getNode().contains(node)) {
        return () => node;
      }
      const path = [];
      for (let current = node; current !== this._root.getNode(); current = current.parentElement) {
        path.unshift({ name: current.nodeName, index: Array.from(current.parentElement.children).indexOf(current) });
      }
      return () => {
        if (this._root.getNode().contains(node)) {
          return node;
        }
        return path.reduce((parent, { name, index }) => {
          const child = parent && parent.children[index];
          return child && child.nodeName === name ? child : null;
        }, this._root.getNode());
      };
    },

    /**
     * Something else can only be selected when the XML of the selected element has been applied, the form cannot fix
     * what is wrong in it
     * @param callback {Function} called when that is possible
     */
    _whenSourceApplied(callback) {
      const properties = this.getChildControl('properties');
      if (properties.isSourceApplied()) {
        callback();
        return;
      }
      properties.applySource().then(applied => {
        if (this.isDisposed()) {
          return;
        }
        if (applied) {
          callback();
        } else {
          // the canvas has already shown the new selection
          const selected = this.getSelected();
          this.getChildControl('canvas').setSelected(this._getCanvasNode(selected));
          cv.ui.manager.snackbar.Controller.error(this.tr('Please fix the errors in the XML first.'));
        }
      });
    },

    /**
     * Show the properties of an element around or inside of the selected one
     * @param element {cv.ui.manager.model.XmlElement}
     */
    _openElement(element) {
      this.setSelected(element);
      const node = this._getCanvasNode(element);
      if (node) {
        this.getChildControl('canvas').reveal(node);
      }
    },

    /**
     * Let the user edit the selected element
     */
    showProperties() {
      const properties = this.getChildControl('properties');
      properties.show();
      properties.focusFirst();
    },

    /**
     * Change something in the config with the form next to the preview
     * @param element {cv.ui.manager.model.XmlElement} page, group or widget that is edited
     * @param callback {Function} does the changes
     */
    _changeProperties(element, callback) {
      if (!this._isWriteable() || !this._root.getNode().contains(element.getNode())) {
        return;
      }
      const isSetting = this._isSetting(element);
      // e.g. the widgets that use a mapping need its new name
      const change = isSetting
        ? () =>
            cv.ui.manager.editor.visual.MetaFields.change(element, callback, node => this._getXmlElement(node))
        : callback;
      if (this._groupChanges(element, change)) {
        // the selection is not changed here, because the user might be selecting something else right now
        this._onModified();
        if (isSetting || !this._updatePreview(element.getNode(), element.getParent().getNode(), true)) {
          this._reloadPreview();
        }
        this._updateActions();
      }
      this.getChildControl('properties').refresh();
    },

    /**
     * Configure a feature of a widget with its wizard
     * @param wizard {Map} see {@link cv.ui.manager.editor.visual.Wizards#getWizards}
     * @param element {cv.ui.manager.model.XmlElement} widget
     */
    openFeature(wizard, element) {
      if (this._isWriteable()) {
        this.getChildControl('feature-wizard').openWizard(wizard, element);
      }
    },

    _addFeature(wizard, element, value) {
      const { Features, SourceMap } = cv.ui.manager.editor.visual;
      const isNew = !!wizard.element && !Features.getElement(wizard, element);
      this.changeFeature(wizard, element, value);
      const child = isNew ? Features.getElement(wizard, element) : null;
      if (child && SourceMap.isContainer(child.getNode())) {
        // a popup is useless without content
        this.setSelected(child);
        this.showProperties();
      }
    },

    /**
     * Change a feature of a widget, that is one step in the history
     * @param wizard {Map} see {@link cv.ui.manager.editor.visual.Wizards#getWizards}
     * @param element {cv.ui.manager.model.XmlElement} widget
     * @param value {Map|null} see {@link cv.ui.manager.editor.visual.Features}, null removes the feature
     */
    changeFeature(wizard, element, value) {
      const { Features } = cv.ui.manager.editor.visual;
      let settingsChanged = false;
      const settings = {
        add: node => {
          const added = this._insertSetting(node);
          settingsChanged = settingsChanged || added;
          return added;
        },
        remove: node => {
          settingsChanged = true;
          this._getXmlElement(node).remove();
        },
        replace: (node, newNode) => {
          settingsChanged = true;
          this._getXmlElement(node).setAttributes({ '#source': new XMLSerializer().serializeToString(newNode) });
        }
      };
      this._changeProperties(element, () =>
        value ? Features.write(wizard, element, value, settings) : Features.remove(wizard, element, settings)
      );
      if (settingsChanged) {
        // the mappings are only read when the visu is loaded
        this._reloadPreview();
      }
    },

    /**
     * @param field {Map} see {@link cv.ui.manager.editor.visual.ElementFields}
     * @param value {String|Map}
     * @return {String|null} error message
     */
    _validateProperty(field, value) {
      const error = this._isSetting(field.element)
        ? cv.ui.manager.editor.visual.MetaFields.validate(field, value)
        : null;
      if (error) {
        return error;
      }
      if (!cv.ui.manager.editor.visual.ElementFields.isValid(field, value)) {
        return this.tr('This is not a valid value.');
      }
      if (field.name === 'id' && value && value !== field.value && this._getUniqueId(value) !== value) {
        return this.tr('This ID is already used.');
      }
      return null;
    },

    // overridden
    _onEdit(ev, element, isNew) {
      element = element || this.getSelected();
      const promise = super._onEdit(ev, element, isNew);
      if (promise && !isNew) {
        promise.then(data => {
          if (data && this._isWriteable()) {
            this._afterChange(element, element.getParent(), true);
          }
          this.getChildControl('canvas').focusLayer();
        });
      }
      return promise;
    },

    // overridden
    _onDelete(ev, element) {
      element = element || this.getSelected();
      if (!this._canRemove(element)) {
        return null;
      }
      const parent = element.getParent();
      const siblings = parent.getChildren();
      const index = siblings.indexOf(element);
      const nextPage =
        element.getName() === 'cv-page' &&
        (this._getSiblingPage(element, 'previous') || this._getSiblingPage(element, 'next'));
      const deleted = super._onDelete(ev, element);
      if (deleted) {
        this._afterChange(element, parent);
        if (nextPage) {
          this._showPage(nextPage.getNode());
        }
        // makes it possible to delete several elements one after another
        const next = siblings.getItem(Math.min(index, siblings.length - 1));
        if (
          next &&
          next.isElement() &&
          element.getName() !== 'cv-page' &&
          !this._isSetting(next) &&
          // nothing next to the header or footer can be selected
          parent !== this._root &&
          !['cv-popup', 'summary'].includes(next.getName()) &&
          cv.ui.manager.editor.visual.SourceMap.isEditable(next.getNode())
        ) {
          this.setSelected(next);
        }
      }
      return deleted;
    },

    // overridden
    _onPaste() {
      const element = this.getClipboard();
      if (!element || this._editing) {
        return;
      }
      const { MetaFields } = cv.ui.manager.editor.visual;
      if (MetaFields.isSupported(element.getName())) {
        if (this._isActionEnabled('paste')) {
          this.addSetting(this._root.getNode().ownerDocument.importNode(this._createCopy(element).getNode(), true));
        }
        return;
      }
      const place = this._findPlace(element.getName());
      // the clipboard is not changed, so that the element can be pasted again
      if (!place || !this._insert(this._createCopy(element), place)) {
        cv.ui.manager.snackbar.Controller.info(this.tr('This element cannot be pasted here.'));
      }
    },

    /**
     * Add a copy of the selected element after it
     */
    duplicate() {
      const element = this.getSelected();
      if (this._canDuplicate(element)) {
        if (this._isSetting(element)) {
          this.addSetting(this._createCopy(element).getNode());
          return;
        }
        this._insert(this._createCopy(element), { target: element, position: 'after' });
      }
    },

    _canDuplicate(element) {
      if (this._isSetting(element)) {
        return (
          this._isWriteable() &&
          cv.ui.manager.editor.visual.MetaFields.canAdd(this._root.getNode().ownerDocument, element.getName())
        );
      }
      return (
        !!element &&
        this._isWriteable() &&
        !this._isPartOfWidget(element) &&
        element.getParent().getAddableChildren().includes(element.getName())
      );
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {Boolean} true if the element can be deleted or cut
     */
    _canRemove(element) {
      return (
        !!element &&
        this._isWriteable() &&
        !!element.getParent() &&
        element.isDeletable() &&
        !this._isPartOfWidget(element) &&
        !this._containsAllPages(element)
      );
    },

    /**
     * The schema model does not know that e.g. a widget pair needs exactly two widgets, so they can only be changed
     * with each other.
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {Boolean} true if the element is one of the widgets that make up another widget
     */
    _isPartOfWidget(element) {
      const parent = element.getParent();
      return (
        !!parent &&
        element.getName() !== 'cv-address' &&
        cv.ui.manager.editor.visual.SourceMap.isPair(parent.getNode())
      );
    },

    /*
    ***********************************************
      ACTIONS
    ***********************************************
    */

    // overridden
    commitInput() {
      this.getChildControl('properties').flush();
    },

    // overridden
    async applyPendingInput() {
      const properties = this.getChildControl('properties');
      if (!properties.isSourceApplied() && !(await properties.applySource())) {
        if (!this.isDisposed()) {
          cv.ui.manager.snackbar.Controller.error(this.tr('Please fix the errors in the XML first.'));
        }
        return false;
      }
      if (this.isDisposed()) {
        return false;
      }
      properties.flush();
      return true;
    },

    handleAction(actionName) {
      const properties = this.getChildControl('properties');
      if (actionName === 'show-visu') {
        // the shortcut has been used in the preview, the manager is responsible for it
        qx.event.message.Bus.dispatchByName('cv.manager.action.show-visu');
        return;
      }
      // deleting the element is a way to get rid of invalid XML
      if (actionName !== 'delete' && !properties.isSourceApplied()) {
        // what has just been typed should be saved, or be undone, too
        this.applyPendingInput().then(applied => {
          if (applied) {
            this.handleAction(actionName);
          }
        });
        return;
      }
      // e.g. when the user saves the file while typing
      properties.flush();
      if (this._editing) {
        // the form is responsible as long as it is open
        super.handleAction(actionName);
        return;
      }
      switch (actionName) {
        case 'create':
          this.create();
          break;

        case 'edit':
          if (this.getSelected() && this._hasProperties(this.getSelected())) {
            this.showProperties();
          } else {
            this._onEdit();
          }
          break;

        case 'duplicate':
          this.duplicate();
          break;

        case 'delete':
          this.delete();
          break;

        case 'replace':
          this.chooseReplacement();
          break;

        default:
          if (cv.ui.manager.editor.Visual.PAGE_ACTIONS[actionName]) {
            this._handlePageAction(actionName);
            break;
          }
          super.handleAction(actionName);
          break;
      }
    },

    _isActionEnabled(actionName) {
      const element = this.getSelected();
      switch (actionName) {
        case 'create':
          return !!this._findPlace() || !!this._findPagePlace();
        case 'edit':
          // the form also shows what is in an element that has no attributes
          return !!element && this._isWriteable() && (this._hasProperties(element) || element.isShowEditButton());
        case 'duplicate':
          return this._canDuplicate(element);
        case 'cut':
        case 'delete':
          return this._canRemove(element);
        case 'replace':
          return this._canReplace(element);
        case 'copy':
          return !!element;
        case 'paste':
          if (
            this.getClipboard() &&
            cv.ui.manager.editor.visual.MetaFields.isSupported(this.getClipboard().getName())
          ) {
            return (
              this._isWriteable() &&
              cv.ui.manager.editor.visual.MetaFields.canAdd(
                this._root.getNode().ownerDocument,
                this.getClipboard().getName()
              )
            );
          }
          return !!this.getClipboard() && !!this._findPlace(this.getClipboard().getName());
      }
      if (cv.ui.manager.editor.Visual.PAGE_ACTIONS[actionName]) {
        return this._isPageActionEnabled(actionName);
      }
      return false;
    },

    /**
     * Show the name of the selected element and what can be done with it
     */
    _updateActions() {
      const element = this.getSelected();
      this.getChildControl('selection').setValue(
        element ? cv.ui.manager.editor.visual.ElementNames.getTitle(element.getNode()) : ''
      );
      const { TOOLBAR, ACTIONS } = cv.ui.manager.editor.Visual;
      const isFormOpen = this.getChildControl('properties').getVisibility() === 'visible';
      for (const name of TOOLBAR) {
        const enabled = this._isActionEnabled(name);
        // the form already is open, only some elements are edited in a dialog
        const isNeeded = name !== 'edit' || !isFormOpen || (!!element && !this._hasProperties(element));
        this.getChildControl(name + '-button').set({
          enabled,
          visibility: isNeeded && (enabled || !ACTIONS[name].optional) ? 'visible' : 'excluded'
        });
      }
      this.getChildControl('delete-button').set({
        toolTipText:
          element && this._isWriteable() && this._containsAllPages(element)
            ? this.tr('A config needs at least one page.')
            : ACTIONS.delete.label.translate(),
        showToolTipWhenDisabled: true
      });
    },

    /**
     * The properties have the width chosen by the user, as long as there is enough space left for the preview
     */
    _updatePropertiesWidth() {
      const { MIN_PREVIEW_WIDTH } = cv.ui.manager.editor.Visual;
      const { MIN_WIDTH } = cv.ui.manager.editor.visual.PropertyPanel;
      const body = this.getChildControl('body');
      const bounds = body.getBounds();
      let width = cv.ui.manager.model.Preferences.getInstance().getVisualEditorPropertiesWidth();
      if (bounds) {
        const splitter = body.getChildControl('splitter').getSizeHint().width;
        width = Math.min(width, bounds.width - splitter - MIN_PREVIEW_WIDTH);
      }
      this.getChildControl('properties').setWidth(Math.max(width, MIN_WIDTH));
    },

    /**
     * Show the buttons of the toolbar without labels if there is not enough space for them
     * @param width {Number} of the toolbar
     */
    _updateToolbar(width) {
      const { COMPACT_WIDTH, TOOLBAR } = cv.ui.manager.editor.Visual;
      const show = width < COMPACT_WIDTH ? 'icon' : 'both';
      const buttons = ['page-menu', 'settings', ...TOOLBAR].map(name => this.getChildControl(name + '-button'));
      this.getChildControl('operation-modes')
        .getChildren()
        .forEach(button => buttons.push(button));
      buttons.forEach(button => button.setShow(show));
      this.getChildControl('pages').setWidth(width < COMPACT_WIDTH + 150 ? 180 : 250);
    },

    /**
     * The buttons in the toolbar for the actions that are also in the menu of the manager
     */
    _updateFileActions() {
      const file = this.getFile();
      const enabled = {
        save: !!file && file.isModified() && file.isWriteable(),
        undo: this.getUnDos().length > 0,
        redo: this.getReDos().length > 0
      };
      const { FILE_ACTIONS } = cv.ui.manager.editor.Visual;
      const history = { undo: this.getUnDos(), redo: this.getReDos() };
      for (const name of Object.keys(FILE_ACTIONS)) {
        const { label } = FILE_ACTIONS[name];
        const last = enabled[name] && history[name] ? history[name].getItem(history[name].length - 1).getTitle() : '';
        this.getChildControl(name + '-button').set({
          enabled: enabled[name],
          toolTipText: label.translate() + (last ? ': ' + last : '')
        });
      }
    },

    _openMenu(position) {
      const menu = this.getChildControl('menu');
      this._updateMenu(menu);
      menu.openAtPoint(position);
    },

    _updateMenu(menu) {
      for (const item of menu.getChildren()) {
        const action = item.getUserData('action');
        if (action) {
          const enabled = this._isActionEnabled(action);
          const optional = !!(cv.ui.manager.editor.Visual.ACTIONS[action] || {}).optional;
          item.set({ enabled, visibility: enabled || !optional ? 'visible' : 'excluded' });
        }
      }
    },

    _createMenu(names, actions) {
      const menu = new qx.ui.menu.Menu();
      for (const name of names) {
        if (name === '-') {
          menu.addSeparator();
        } else {
          const { label, icon } = actions[name];
          const button = new qx.ui.menu.Button(label.translate(), cv.theme.dark.Images.getIcon(icon, 18));
          button.setUserData('action', name);
          button.addListener('execute', () => this.handleAction(name));
          menu.add(button);
        }
      }
      return menu;
    },

    /*
    ***********************************************
      SELECTION AND PAGES
    ***********************************************
    */

    // overridden
    _applySelected(element) {
      if (element) {
        const page = element.getNode().closest('cv-page');
        if (page) {
          this._showPage(page);
        }
      }
      const isSetting = this._isSetting(element);
      this.getChildControl('canvas').setSelected(this._getCanvasNode(element));
      const properties = this.getChildControl('properties');
      if (element) {
        properties.setSettings(isSetting);
      }
      properties.setElement(element);
      this._updateActions();
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement|null}
     * @return {Element|null} what is marked in the preview when this element is selected
     */
    _getCanvasNode(element) {
      return element && !this._isSetting(element) ? this._getVisibleNode(element.getNode()) : null;
    },

    /**
     * @return {Element|null} page that is currently shown
     */
    _getCurrentPage() {
      const [item] = this.getChildControl('pages').getSelection();
      return item ? item.getModel() : null;
    },

    _clearPages() {
      this.__updatingPages = true;
      this.getChildControl('pages')
        .removeAll()
        .forEach(item => item.destroy());
      this.__updatingPages = false;
    },

    _fillPages() {
      const pages = this.getChildControl('pages');
      const current = this._getCurrentPage();
      this._clearPages();
      this.__updatingPages = true;
      for (const page of this._root.getNode().querySelectorAll('main cv-page')) {
        const name = cv.ui.manager.editor.visual.ElementNames.stripTranslation(
          page.getAttribute('name') || page.id
        );
        let level = 0;
        for (let parent = page.parentNode; parent.nodeName === 'cv-page'; parent = parent.parentNode) {
          level++;
        }
        const item = new qx.ui.form.ListItem(name, null, page);
        item.setPaddingLeft(10 + level * 15);
        pages.add(item);
      }
      if (current) {
        // it is another node if the source of the whole config has been changed
        const page = this._root.getNode().contains(current) ? current : this._findPage(current.getAttribute('id'));
        if (page) {
          this._showPage(page);
        }
      }
      this.__updatingPages = false;
    },

    /**
     * @return {String|null} ID of the page that is currently shown
     */
    getCurrentPageId() {
      const page = this._getCurrentPage();
      return page ? page.getAttribute('id') : null;
    },

    /**
     * Show a page, as soon as the config has been loaded. Nothing happens if it does not exist.
     * @param pageId {String}
     */
    showPage(pageId) {
      this.__requestedPage = this._root ? null : pageId;
      const page = this._root && this._findPage(pageId);
      if (page) {
        this._showPage(page);
      }
    },

    /**
     * @param pageId {String}
     * @return {Element|undefined}
     */
    _findPage(pageId) {
      return Array.from(this._root.getNode().querySelectorAll('main cv-page')).find(
        page => page.getAttribute('id') === pageId
      );
    },

    _showPage(page) {
      const pages = this.getChildControl('pages');
      const item = pages.getSelectables(true).find(item => item.getModel() === page);
      if (item && !pages.isSelected(item)) {
        pages.setSelection([item]);
      }
    },

    _onPageSelected(ev) {
      const [item] = ev.getData();
      if (item && !this.__updatingPages) {
        this.getChildControl('canvas').showPage(item.getModel().getAttribute('id'));
        const selected = this.getSelected();
        const selectedPage = selected && selected.getNode().closest('cv-page');
        const properties = this.getChildControl('properties');
        // Settings and everything around the pages do not depend on the page.
        // The XML that is being fixed stays where it is.
        if (
          selectedPage &&
          selectedPage !== item.getModel() &&
          properties.isSourceApplied()
        ) {
          this.resetSelected();
        }
      }
    },

    /**
     * Show the visu like on another device
     * @param name {String} one of the DEVICES
     */
    setDevice(name) {
      const { width } = cv.ui.manager.editor.Visual.DEVICES[name];
      const canvas = this.getChildControl('canvas');
      if (width) {
        const { left, right } = canvas.getInsets();
        canvas.setMaxWidth(width + left + right);
      } else {
        canvas.resetMaxWidth();
      }
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {String} name that is used to describe a change of this element
     */
    getElementTitle(element) {
      return element.isElement()
        ? cv.ui.manager.editor.visual.ElementNames.getTitle(element.getNode())
        : element.getDisplayName();
    },

    /**
     * @param message {String}
     * @param editor {Class?} editor the file can be opened with instead, e.g. if this is the default editor
     */
    _showMessage(message, editor) {
      this.getChildControl('message').set({ value: message, visibility: 'visible' });
      const button = this.getChildControl('open-with');
      if (editor) {
        button.set({
          label: this.tr('Open with %1', editor.TITLE.translate()),
          icon: editor.ICON || null,
          visibility: 'visible'
        });
        button.setUserData('handlerId', editor.classname);
      } else {
        button.exclude();
      }
      this.getChildControl('body').exclude();
    },

    _enablePages() {
      this.getChildControl('message').exclude();
      this.getChildControl('open-with').exclude();
      this.getChildControl('pages').setEnabled(true);
      this.getChildControl('page-menu-button').setEnabled(true);
      this.getChildControl('settings-button').setEnabled(true);
    },

    /**
     * Everything except the preview can still be used, e.g. to undo the change that has caused the problem. The next
     * change loads the preview again.
     */
    _onCanvasFailed() {
      this.getChildControl('canvas').unload();
      this._enablePages();
      this.getChildControl('error-bar').addError(
        'failed',
        this.tr('The preview of this configuration could not be loaded.').toString()
      );
      this._updateActions();
    },

    _onCanvasReady() {
      this._enablePages();
      const page = this._getCurrentPage();
      const canvas = this.getChildControl('canvas');
      const selected = this._isSetting(this.getSelected()) ? null : this.getSelected();
      if (page) {
        canvas.showPage(page.getAttribute('id'));
      }
      canvas.setScrollPosition(this.__scrollPosition);
      const node = this._getCanvasNode(selected);
      canvas.setSelected(node);
      if (node && node.nodeName !== 'cv-page') {
        canvas.reveal(node);
      }
      this._updateActions();
      const wizard = this.getChildControl('feature-wizard', true);
      if (wizard) {
        wizard.refreshState();
      }
    },

    // overridden
    _createChildControlImpl(id) {
      const { ACTIONS, FILE_ACTIONS, TOOLBAR, MENU, PAGE_ACTIONS, PAGE_MENU } = cv.ui.manager.editor.Visual;
      let control;

      const [action, type] = id.split('-');
      if (type === 'button' && ACTIONS[action]) {
        const { label, icon } = ACTIONS[action];
        control = new qx.ui.toolbar.Button(label.translate(), cv.theme.dark.Images.getIcon(icon, 18));
        control.set({ enabled: false, toolTipText: label.translate() });
        control.addListener('execute', () => this.handleAction(action));
        return control;
      }

      if (type === 'button' && FILE_ACTIONS[action]) {
        const { label, icon } = FILE_ACTIONS[action];
        control = new qx.ui.toolbar.Button(null, cv.theme.dark.Images.getIcon(icon, 18));
        control.set({ enabled: false, toolTipText: label.translate() });
        control.addListener('execute', () => this.handleAction(action));
        return control;
      }

      switch (id) {
        case 'toolbar':
          control = new qx.ui.toolbar.ToolBar();
          control.setPadding(4);
          control.setSpacing(10);
          control.setMinWidth(0);
          control.addListener('resize', ev => this._updateToolbar(ev.getData().width));
          control.add(this.getChildControl('pages'));
          control.add(this.getChildControl('page-menu-button'));
          control.add(this.getChildControl('settings-button'));
          Object.keys(FILE_ACTIONS).forEach(name => control.add(this.getChildControl(name + '-button')));
          this.getUnDos().addListener('changeLength', this._updateFileActions, this);
          this.getReDos().addListener('changeLength', this._updateFileActions, this);
          this.addListener('changeFile', ev => {
            const old = ev.getOldData();
            if (old && old.removeListener) {
              old.removeListener('changeModified', this._updateFileActions, this);
            }
            if (ev.getData()) {
              ev.getData().addListener('changeModified', this._updateFileActions, this);
            }
            this._updateFileActions();
          });
          TOOLBAR.forEach(name => control.add(this.getChildControl(name + '-button')));
          control.add(this.getChildControl('selection'), { flex: 1 });
          control.add(this.getChildControl('operation-modes'));
          control.add(this.getChildControl('devices'));
          this._add(control);
          break;

        case 'pages':
          control = new qx.ui.form.SelectBox();
          control.set({ width: 250, alignY: 'middle', enabled: false });
          // the theme shows a select box like a simple label
          control.getChildControl('arrow').set({ source: cv.theme.dark.Images.getIcon('drop-down', 18) });
          control.addListener('changeSelection', this._onPageSelected, this);
          break;

        case 'selection':
          control = new qx.ui.basic.Label();
          control.set({ alignY: 'middle', allowGrowX: true, allowShrinkX: true, minWidth: 0 });
          break;

        case 'devices': {
          const { DEVICES } = cv.ui.manager.editor.Visual;
          control = new qx.ui.toolbar.Part();
          const group = new qx.ui.form.RadioGroup();
          for (const [name, { label, icon }] of Object.entries(DEVICES)) {
            const button = new qx.ui.toolbar.RadioButton(label.translate(), cv.theme.dark.Images.getIcon(icon, 18));
            button.set({ show: 'icon', toolTipText: label.translate(), model: name });
            control.add(button);
            group.add(button);
          }
          group.addListener('changeSelection', () => this.setDevice(group.getModelSelection().getItem(0)));
          break;
        }

        case 'operation-modes': {
          const { OPERATION_MODES } = cv.ui.manager.editor.Visual;
          control = new qx.ui.toolbar.Part();
          const group = new qx.ui.form.RadioGroup();
          const canvas = this.getChildControl('canvas');
          for (const [name, { label, icon }] of Object.entries(OPERATION_MODES)) {
            const button = new qx.ui.toolbar.RadioButton(label.translate(), cv.theme.dark.Images.getIcon(icon, 18));
            button.set({ toolTipText: OPERATION_MODES[name].hint.translate(), model: name });
            control.add(button);
            group.add(button);
          }
          group.addListener('changeSelection', () => canvas.setOperationMode(group.getModelSelection().getItem(0)));
          canvas.addListener('changeOperationMode', ev => group.setModelSelection([ev.getData()]));
          break;
        }

        case 'menu':
          control = this._createMenu(MENU, ACTIONS);
          break;

        case 'page-menu':
          control = this._createMenu(PAGE_MENU, PAGE_ACTIONS);
          control.addListener('appear', () => this._updateMenu(control));
          break;

        case 'page-menu-button':
          control = new qx.ui.toolbar.MenuButton(
            this.tr('Pages'),
            cv.theme.dark.Images.getIcon('menu', 18),
            this.getChildControl('page-menu')
          );
          control.set({ enabled: false, toolTipText: this.tr('Pages') });
          break;

        case 'settings-button':
          control = new qx.ui.toolbar.Button(
            this.tr('Settings of the visu'),
            cv.theme.dark.Images.getIcon('settings', 18)
          );
          control.set({ enabled: false, toolTipText: this.tr('Backends, mappings, stylings and more') });
          control.addListener('execute', () => this.showSettings());
          break;

        case 'feature-wizard': {
          const { WIDGET_PREVIEW_CONFIG } = cv.ui.manager.editor.Visual;
          control = new cv.ui.manager.editor.visual.FeatureWizard();
          control.set({
            configWriter: content =>
              this._writePreview(content, WIDGET_PREVIEW_CONFIG).then(() => this._getPreviewUrl(WIDGET_PREVIEW_CONFIG)),
            windowProvider: () => this.getChildControl('canvas').getWindow(),
            clientProvider: name => this.getChildControl('canvas').getClient(name)
          });
          control.addListener('done', ev => {
            const { wizard, element, value } = ev.getData();
            this._addFeature(wizard, element, value);
          });
          break;
        }

        case 'template-chooser': {
          const { TemplateChooser } = cv.ui.manager.editor.visual;
          control = new TemplateChooser();
          control.set({
            validator: ({ element }) => !!this._findPlace(element) || !!this._findPlaceForNewGroup(element),
            // pages are not shown next to each other, so there is no place to drop them
            // the header and the footer have a fixed place, others belong to the selected element
            dragValidator: ({ element }) => !['cv-page', 'header', 'footer', 'summary', 'cv-popup'].includes(element)
          });
          control.addListener('select', this._onTemplateSelected, this);
          control.addListener('dragTemplate', this._onTemplateDragged, this);
          this.getChildControl('properties').protectTextFields(control);
          break;
        }

        case 'replace-chooser': {
          const { TemplateChooser } = cv.ui.manager.editor.visual;
          control = new TemplateChooser();
          control.set({
            validator: ({ element }) => this._canReplace(this.getSelected(), element),
            dragValidator: () => false,
            showOther: false
          });
          control
            .getChildControl('hint')
            .setValue(this.tr('Click to replace the selected widget. It keeps its title.'));
          control.addListener('select', ev => {
            const element = this.getSelected();
            if (element) {
              this.replace(element, ev.getData().template);
            }
          });
          this.getChildControl('properties').protectTextFields(control);
          break;
        }

        case 'message':
          control = new qx.ui.basic.Label();
          control.set({ rich: true, padding: 20, visibility: 'excluded' });
          this._add(control);
          break;

        case 'open-with':
          control = new qx.ui.form.Button();
          control.set({ marginLeft: 20, allowGrowX: false, visibility: 'excluded' });
          control.addListener('execute', () =>
            qx.event.message.Bus.dispatchByName('cv.manager.openWith', {
              file: this.getFile(),
              handler: control.getUserData('handlerId')
            })
          );
          this._add(control);
          break;

        case 'canvas':
          control = new cv.ui.manager.editor.visual.TileCanvas();
          control.set({
            dragValidator: this.canMove.bind(this),
            editValidator: () => this._isActionEnabled('edit'),
            dropValidator: this.canDrop.bind(this),
            sizeProvider: this.getSizes.bind(this),
            emptyHint: this.tr('This page is still empty. Click on "Add" to choose something for it.').toString()
          });
          control.addListener('resizeElement', ev => {
            const { node, size } = ev.getData();
            const getNode = this._rememberPlace(node);
            this._whenSourceApplied(() => this.resize(getNode(), size));
          });
          control.addListener('ready', this._onCanvasReady, this);
          control.addListener('failed', this._onCanvasFailed, this);
          control.addListener('message', ev => {
            const { topic, title, text, isActive } = ev.getData();
            const bar = this.getChildControl('error-bar');
            if (isActive) {
              bar.addError(topic, title, text);
            } else {
              bar.removeError(topic);
            }
          });
          control.addListener('select', ev => {
            // clicks inside of the iframe do not close them
            qx.ui.menu.Manager.getInstance().hideAll();
            qx.ui.popup.Manager.getInstance().hideAll();
            const getNode = this._rememberPlace(ev.getData());
            this._whenSourceApplied(() => this.setSelected(this._getXmlElement(getNode())));
          });
          control.addListener('menu', ev => this._openMenu(ev.getData()));
          control.addListener('pageRequest', ev => {
            const page = this._findPage(ev.getData());
            if (page) {
              this._showPage(page);
            }
          });
          control.addListener('moveElement', ev => {
            const { node, target, position } = ev.getData();
            const getNode = this._rememberPlace(node);
            const getTarget = this._rememberPlace(target);
            this._whenSourceApplied(() => {
              if (getNode() && getTarget()) {
                this.move(getNode(), getTarget(), position);
              }
            });
          });
          control.addListener('insertElement', ev => {
            const { node, target, position } = ev.getData();
            const getTarget = this._rememberPlace(target);
            this._whenSourceApplied(() => {
              const element = this._getXmlElement(getTarget());
              if (element) {
                this._addNode(node, { target: element, position });
              }
            });
          });
          control.addListener('action', ev => this.handleAction(ev.getData()));
          break;

        case 'stage':
          // the canvas is smaller when another device is selected
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox(0, 'center'));
          control.setMinWidth(cv.ui.manager.editor.Visual.MIN_PREVIEW_WIDTH);
          control.add(this.getChildControl('canvas'), { flex: 1 });
          break;

        case 'error-bar':
          control = new cv.ui.manager.editor.visual.ErrorBar();
          control.addListener('reload', this._reloadPreview, this);
          break;

        case 'preview-area':
          control = new qx.ui.container.Composite(new qx.ui.layout.VBox());
          control.add(this.getChildControl('error-bar'));
          control.add(this.getChildControl('stage'), { flex: 1 });
          break;

        case 'body':
          control = new cv.ui.manager.editor.visual.SplitPane();
          // the splitter must not cover the scrollbar of the preview
          control.setOffset(2);
          control.add(this.getChildControl('preview-area'), 1);
          control.add(this.getChildControl('properties'), 0);
          control.addListener('resizeByUser', ev => {
            cv.ui.manager.model.Preferences.getInstance().setVisualEditorPropertiesWidth(ev.getData());
            this._updatePropertiesWidth();
          });
          control.addListener('resize', this._updatePropertiesWidth, this);
          this._add(control, { flex: 1 });
          break;

        case 'properties': {
          const { ElementFields, PropertyPanel } = cv.ui.manager.editor.visual;
          control = new PropertyPanel();
          control.set({
            attributeDefinition: this._getAttributeFormDefinition.bind(this),
            validator: this._validateProperty.bind(this),
            sourceProvider: this.getElementSource.bind(this),
            sourceApplier: this.applyElementSource.bind(this),
            sourceChecker: this.checkElementSource.bind(this),
            sourceContext: this.getElementContext.bind(this),
            clientProvider: name => this.getChildControl('canvas').getClient(name),
            documentProvider: () => (this._root ? this._root.getNode().ownerDocument : null)
          });
          control.setHintProvider(this._getHint.bind(this));
          control.setWidth(cv.ui.manager.model.Preferences.getInstance().getVisualEditorPropertiesWidth());
          control.addListener('hintAction', ev => this._onHintAction(ev.getData(), control.getElement()));
          control.addListener('editReference', ev => {
            const { field, isNew } = ev.getData();
            this.editReference(field.element, field.name, isNew);
          });
          control.addListener('showOrigin', () => {
            const origin = control.getOrigin();
            this._whenSourceApplied(() => {
              if (this._root.getNode().contains(origin.getNode())) {
                this._openElement(origin);
              } else {
                this.showSettings();
              }
            });
          });
          control.addListener('changeVisibility', () => this._updateActions());
          control.addListener('changeSourceApplied', this._updateModified, this);
          control.addListener('leave', () => this.getChildControl('canvas').focusLayer());
          control.addListener('reloadPreview', () => {
            if (this._root) {
              this._reloadPreview();
            }
          });
          control.addListener('showSettings', this.showSettings, this);
          control.addListener('openSetting', ev => {
            this._selectSetting(ev.getData());
            this.showProperties();
          });
          control.addListener('addSetting', ev => {
            if (this._isWriteable()) {
              const { MetaFields } = cv.ui.manager.editor.visual;
              this.addSetting(MetaFields.createNode(ev.getData(), this._root.getNode().ownerDocument));
            }
          });
          control.addListener('deleteSetting', ev => this.delete(this._getXmlElement(ev.getData())));
          control.addListener('change', ev => {
            const { field, value } = ev.getData();
            this._changeProperties(field.element, () => ElementFields.setValue(field, value));
          });
          control.addListener('remove', ev => {
            const field = ev.getData();
            this._changeProperties(field.element, () => ElementFields.remove(field));
          });
          cv.ui.manager.editor.visual.Wizards.getWizards()
            .then(wizards => {
              if (!control.isDisposed()) {
                control.setWizards(wizards);
              }
            })
            .catch(e => this.error(e));
          // the icons of the features, everything can also be used without them
          cv.ui.manager.editor.visual.IconChooser.getIcons().catch(e => this.error(e));
          control.addListener('openFeature', ev => this.openFeature(ev.getData(), control.getElement()));
          control.addListener('removeFeature', ev => this.changeFeature(ev.getData(), control.getElement(), null));
          control.addListener('addAddress', ev => {
            const element = control.getElement();
            this._changeProperties(element, () => ElementFields.addAddress(element, ev.getData()));
          });
          control.addListener('moveChild', ev => {
            const { field, target, position } = ev.getData();
            if (this._isWriteable() && this.move(field.child.getNode(), target, position)) {
              // it can be moved further with the keyboard
              const input = control.getInputs().find(({ field: { child } }) => child === field.child);
              if (input && input.focusMove) {
                input.focusMove(position);
              }
            }
          });
          control.addListener('addValue', ev => {
            const element = control.getElement();
            this._changeProperties(element, () => ElementFields.addValue(element, ev.getData()));
            const input = control.getInput('@' + ev.getData());
            if (input) {
              input.focus();
            }
          });
          control.addListener('replace', ev => {
            const { child } = ev.getData();
            this.setSelected(child);
            this.getChildControl('canvas').reveal(child.getNode());
            this.chooseReplacement();
          });
          control.addListener('edit', ev => {
            const { child } = ev.getData();
            if (!this._isSetting(child) && this._hasProperties(child)) {
              this._whenSourceApplied(() => this._openElement(child));
            } else {
              this._onEdit(null, child);
            }
          });
          control.addListener('showParent', () => {
            const element = control.getElement();
            this._whenSourceApplied(() => this._openElement(element.getParent()));
          });
          control.addListener('showWholeConfig', () => this._whenSourceApplied(() => this.resetSelected()));
          control.addListener('addChild', ev => {
            if (this._isWriteable()) {
              this._onCreate(control.getElement(), 'inside', ev.getData());
            }
          });
          control.addListener('close', () => {
            this._whenSourceApplied(() => {
              control.exclude();
              if (!this.getSelected()) {
                control.setSettings(false);
              }
              this.getChildControl('canvas').focusLayer();
            });
          });
          break;
        }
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
    cv.ui.manager.model.Preferences.getInstance().removeListener(
      'changeVisualEditorPropertiesWidth',
      this._updatePropertiesWidth,
      this
    );
    const file = this.getFile();
    if (file) {
      file.removeListener('changeModified', this._updateFileActions, this);
    }
    this._disposeObjects('_sourceMap');
    this._root = null;
  }
});
