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
 * Pages, groups and widgets can be added, edited, moved, copied and deleted. It only supports the tile structure.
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
    this._createChildControl('body');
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

    // Actions of the toolbar and the context menu. The labels have to be translated again when they are used, because the
    // language might not be known yet when this class is loaded.
    ACTIONS: {
      create: { label: qx.locale.Manager.tr('Add'), icon: 'add' },
      edit: { label: qx.locale.Manager.tr('Edit'), icon: 'edit' },
      duplicate: { label: qx.locale.Manager.tr('Duplicate'), icon: 'copy' },
      delete: { label: qx.locale.Manager.tr('Delete'), icon: 'delete' },
      cut: { label: qx.locale.Manager.tr('Cut'), icon: 'cut' },
      copy: { label: qx.locale.Manager.tr('Copy'), icon: 'copy' },
      paste: { label: qx.locale.Manager.tr('Paste'), icon: 'paste' }
    },
    TOOLBAR: ['create', 'edit', 'duplicate', 'delete'],
    MENU: ['edit', 'duplicate', 'delete', '-', 'cut', 'copy', 'paste', '-', 'create'],

    /**
     * Calculate the CRC-32 checksum that is needed to save a file, it has to be the same as in resource/manager/crc32.js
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
    MEMBERS
  ***********************************************
  */
  members: {
    _sourceMap: null,
    _root: null,
    _savedContent: null,
    __loadCounter: 0,
    __updatingPages: false,
    __scrollPosition: 0,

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
        this._workerWrapper.close(old);
      }
      this._reset();
      // otherwise nothing would be loaded, when both files have the same content
      this.resetContent();
      if (file && file.getType() === 'file' && this.isSupported(file)) {
        super._loadFile(file, old);
      } else {
        super._loadFile(null, old);
      }
    },

    _reset() {
      // stops everything that is still loading
      this.__loadCounter++;
      this.__scrollPosition = 0;
      this.resetSelected();
      this.getChildControl('canvas').unload();
      this.getChildControl('pages').setEnabled(false);
      this._root = null;
      this._structure = null;
      this._savedContent = null;
      this.clearUnDosReDos();
      if (this._sourceMap) {
        this._sourceMap.dispose();
        this._sourceMap = null;
      }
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
        this._showMessage(this.tr('This configuration cannot be read. Please fix it in the text editor first.'));
        return;
      }
      if (rootElement.nodeName !== 'config') {
        this._showMessage(this.tr('The visual editor only supports configurations for the tile structure.'));
        return;
      }
      this._workerWrapper.open(file, value, null, { validate: false, initialValidation: true, modified: false });
      this._workerWrapper.validateXmlConfig(value).then(result => {
        if (result !== true && !isOutdated()) {
          // most errors are inside of the widgets, they do not affect what can be done here
          cv.ui.manager.snackbar.Controller.info(
            this.tr('This configuration has %1 error(s). You can check them in the text editor.', result.length)
          );
        }
      });
      try {
        const schema = await this.getSchema(
          rootElement.getAttributeNS('http://www.w3.org/2001/XMLSchema-instance', 'noNamespaceSchemaLocation')
        );
        if (isOutdated()) {
          return;
        }
        const root = new cv.ui.manager.model.XmlElement(rootElement, schema.getElementNode(rootElement.nodeName), this);
        root.setEditable(file.getWriteable());
        root.load();
        this._root = root;
        this._structure = schema.getStructure();
        this._sourceMap = new cv.ui.manager.editor.visual.SourceMap();
        this._savedContent = this.getCurrentContent();
        this._fillPages();

        this.getChildControl('canvas').setSourceMap(this._sourceMap);
        await this._loadPreview();
      } catch (e) {
        if (!isOutdated()) {
          this.error(e);
          this._showMessage(this.tr('The configuration could not be loaded.'));
        }
      }
    },

    /**
     * Render the current content in the preview
     */
    async _loadPreview() {
      const id = ++this.__loadCounter;
      await this._writePreview(this._sourceMap.getMarkedContent(this._root.getNode().ownerDocument));
      if (id !== this.__loadCounter || this.isDisposed()) {
        // something else is loaded in the meantime
        return;
      }
      const canvas = this.getChildControl('canvas');
      // the iframe is not loaded as long as it is excluded
      this.getChildControl('body').show();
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

    _getPreviewUrl() {
      return (
        qx.util.Uri.getAbsolute(qx.util.LibraryManager.getInstance().get('cv', 'resourceUri') + '/..') +
        '?config=' +
        cv.ui.manager.editor.Visual.PREVIEW_CONFIG +
        '&preview=1&libraryCheck=false'
      );
    },

    /**
     * Save the content for the preview on the server
     * @param content {String}
     * @return {Promise}
     */
    _writePreview(content) {
      const name = 'visu_config_' + cv.ui.manager.editor.Visual.PREVIEW_CONFIG + '.xml';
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
      return this._root ? cv.util.Prettifier.xml(this._root.getNode().ownerDocument) : null;
    },

    _onSaved() {
      super._onSaved();
      this._savedContent = this.getCurrentContent();
    },

    _onModified() {
      const file = this.getFile();
      const content = this.getCurrentContent();
      this._workerWrapper.contentChanged(file, content);
      // the worker needs some time to calculate the hash, but the content might be saved right now
      file.setHash(cv.ui.manager.editor.Visual.getHash(content));
      file.setModified(content !== this._savedContent);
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
      // pages are not shown next to each other, so there is no place to drop them
      return this._isWriteable() && node.nodeName !== 'cv-page' && !!this._getXmlElement(node);
    },

    /**
     * @param node {Element} element that should be moved
     * @param target {Element} element where it should be dropped
     * @param position {String} 'before', 'after' or 'inside' the target
     * @return {Boolean} true if the element can be moved to this position
     */
    canDrop(node, target, position) {
      const element = this._getXmlElement(node);
      const targetElement = this._getXmlElement(target);
      if (!element || !targetElement || element === targetElement || element.isAncestor(targetElement)) {
        return false;
      }
      const parent = position === 'inside' ? targetElement : targetElement.getParent();
      if (parent !== element.getParent()) {
        return element.isDeletable() && parent.getAddableChildren().includes(element.getName());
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
      if (!element[methods[position]](targetElement)) {
        return false;
      }
      this.clearReDos();
      this._afterChange(element, element.getParent());
      return true;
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
      if (!this._updatePreview(node, parent.getNode(), exists && contentChanged)) {
        this._reloadPreview();
      }
      const visible = this._getVisibleNode(exists ? node : parent.getNode());
      this.setSelected(visible ? this._getXmlElement(visible) : null);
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
      const canvas = this.getChildControl('canvas');
      if (cv.ui.manager.editor.visual.SourceMap.isContainer(parentNode)) {
        return contentChanged ? canvas.refresh(node) : canvas.sync(node);
      }
      // something inside of a widget
      const visible = this._getVisibleNode(parentNode);
      return !!visible && visible.nodeName !== 'cv-page' && canvas.refresh(visible);
    },

    /**
     * @param node {Node|null} any node of the config
     * @return {Element|null} the page, group or widget it belongs to
     */
    _getVisibleNode(node) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      while (node && node.nodeType !== Node.DOCUMENT_NODE) {
        const parent = node.parentNode;
        if (node.nodeType === Node.ELEMENT_NODE && parent) {
          if (SourceMap.isContainer(parent) || (parent.nodeName === 'main' && SourceMap.isContainer(node))) {
            return node;
          }
        }
        node = parent;
      }
      return null;
    },

    // overridden
    _onReverted(elementChange) {
      if (['content', 'group'].includes(elementChange.getChangeType())) {
        const element = elementChange.getElement();
        this._afterChange(element, element.getParent(), true);
      } else {
        const { child, parent } = elementChange.getChanges()[0];
        this._afterChange(child, child.getNode().parentNode ? child.getParent() : parent);
      }
    },

    /*
    ***********************************************
      ADD, EDIT, COPY AND DELETE ELEMENTS
    ***********************************************
    */

    /**
     * Find the place for new elements: inside of the selected page or group or after the selected widget.
     * If that is not allowed the surrounding elements are used.
     * @param name {String?} name of the new element, default is any element
     * @return {Map|null} map with the keys target and position ('inside' or 'after')
     */
    _findPlace(name) {
      if (!this._isWriteable()) {
        return null;
      }
      const isAllowed = parent =>
        name
          ? parent.getAddableChildren().includes(name)
          : this._filterCreatable(parent.getAddableChildren()).length > 0;
      let element = this.getSelected() || this._getXmlElement(this._getCurrentPage());
      if (!element) {
        return null;
      }
      if (cv.ui.manager.editor.visual.SourceMap.isContainer(element.getNode()) && isAllowed(element)) {
        return { target: element, position: 'inside' };
      }
      while (element && element.getName() !== 'main') {
        const parent = element.getParent();
        if (parent && isAllowed(parent)) {
          const index = parent.getChildren().indexOf(element) + 1;
          if (!name || parent.isChildAllowedAtPosition(name, index)) {
            return { target: element, position: 'after' };
          }
        }
        element = parent;
      }
      return null;
    },

    /**
     * Add an element that is not part of the config yet
     * @param element {cv.ui.manager.model.XmlElement}
     * @param place {Map} see {@link #_findPlace}
     * @return {Boolean} true if the element has been added
     */
    _insert(element, place) {
      const { target, position } = place;
      const success =
        position === 'inside' ? target.insertChild(element, -1, false, 'added') : element.insertAfter(target);
      if (success) {
        this.clearReDos();
        this._afterChange(element, element.getParent());
      }
      return !!success;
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
     * Let the user choose a new element
     */
    create() {
      const place = this._findPlace();
      if (place) {
        this._onCreate(place.target, place.position);
      }
    },

    // overridden
    _onCreated(element) {
      this.clearReDos();
      this._afterChange(element, element.getParent());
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
      if (this._groupChanges(element, callback)) {
        // the selection is not changed here, because the user might be selecting something else right now
        this._onModified();
        if (!this._updatePreview(element.getNode(), element.getParent().getNode(), true)) {
          this._reloadPreview();
        }
        this._updateActions();
      }
      this.getChildControl('properties').refresh();
    },

    /**
     * @param field {Map} see {@link cv.ui.manager.editor.visual.ElementFields}
     * @param value {String|Map}
     * @return {String|null} error message
     */
    _validateProperty(field, value) {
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
      if (!element || !this._isWriteable()) {
        return null;
      }
      const parent = element.getParent();
      const siblings = parent.getChildren();
      const index = siblings.indexOf(element);
      const deleted = super._onDelete(ev, element);
      if (deleted) {
        this._afterChange(element, parent);
        // makes it possible to delete several elements one after another
        const next = siblings.getItem(Math.min(index, siblings.length - 1));
        if (next && next.isElement() && element.getName() !== 'cv-page') {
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
        this._insert(this._createCopy(element), { target: element, position: 'after' });
      }
    },

    _canDuplicate(element) {
      return (
        !!element && this._isWriteable() && element.getParent().getAddableChildren().includes(element.getName())
      );
    },

    /*
    ***********************************************
      ACTIONS
    ***********************************************
    */

    handleAction(actionName) {
      // e.g. when the user saves the file while typing
      this.getChildControl('properties').flush();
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
          this._onDelete();
          break;

        default:
          super.handleAction(actionName);
          break;
      }
    },

    _isActionEnabled(actionName) {
      const element = this.getSelected();
      switch (actionName) {
        case 'create':
          return !!this._findPlace();
        case 'edit':
          return !!element && this._isWriteable() && element.isShowEditButton();
        case 'duplicate':
          return this._canDuplicate(element);
        case 'cut':
        case 'delete':
          return !!element && this._isWriteable() && element.isDeletable();
        case 'copy':
          return !!element;
        case 'paste':
          return !!this.getClipboard() && !!this._findPlace(this.getClipboard().getName());
      }
      return false;
    },

    /**
     * Show the name of the selected element and what can be done with it
     */
    _updateActions() {
      const element = this.getSelected();
      this.getChildControl('selection').setValue(
        element
          ? this._stripTranslation(element.getDisplayName())
            // marks elements that are modified since the file has been loaded
            .replace(/ \*$/, '')
          : ''
      );
      for (const name of cv.ui.manager.editor.Visual.TOOLBAR) {
        this.getChildControl(name + '-button').setEnabled(this._isActionEnabled(name));
      }
    },

    _openMenu(position) {
      const menu = this.getChildControl('menu');
      for (const item of menu.getChildren()) {
        const action = item.getUserData('action');
        if (action) {
          item.setEnabled(this._isActionEnabled(action));
        }
      }
      menu.openAtPoint(position);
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
      this.getChildControl('canvas').setSelected(element ? element.getNode() : null);
      this.getChildControl('properties').setElement(element);
      this._updateActions();
    },

    /**
     * @return {Element|null} page that is currently shown
     */
    _getCurrentPage() {
      const [item] = this.getChildControl('pages').getSelection();
      return item ? item.getModel() : null;
    },

    /**
     * @param text {String} text that might contain the key of a translation, e.g. tr('kitchen')
     * @return {String}
     */
    _stripTranslation(text) {
      return text.replace(/tr\('([^']+)'\)/, '$1');
    },

    _fillPages() {
      const pages = this.getChildControl('pages');
      const current = this._getCurrentPage();
      this.__updatingPages = true;
      pages.removeAll().forEach(item => item.destroy());
      for (const page of this._root.getNode().querySelectorAll('main cv-page')) {
        const name = this._stripTranslation(page.getAttribute('name') || page.id);
        let level = 0;
        for (let parent = page.parentNode; parent.nodeName === 'cv-page'; parent = parent.parentNode) {
          level++;
        }
        const item = new qx.ui.form.ListItem(name, null, page);
        item.setPaddingLeft(10 + level * 15);
        pages.add(item);
      }
      if (current && this._root.getNode().contains(current)) {
        this._showPage(current);
      }
      this.__updatingPages = false;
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
        if (selected && selected.getNode().closest('cv-page') !== item.getModel()) {
          this.resetSelected();
        }
      }
    },

    _showMessage(message) {
      this.getChildControl('message').set({ value: message, visibility: 'visible' });
      this.getChildControl('body').exclude();
    },

    _onCanvasReady() {
      this.getChildControl('message').exclude();
      const pages = this.getChildControl('pages');
      pages.setEnabled(true);
      const page = this._getCurrentPage();
      const canvas = this.getChildControl('canvas');
      const selected = this.getSelected();
      if (page) {
        canvas.showPage(page.getAttribute('id'));
      }
      canvas.setScrollPosition(this.__scrollPosition);
      canvas.setSelected(selected ? selected.getNode() : null);
      if (selected && selected.getName() !== 'cv-page') {
        canvas.reveal(selected.getNode());
      }
      this._updateActions();
    },

    // overridden
    _createChildControlImpl(id) {
      const { ACTIONS, TOOLBAR, MENU } = cv.ui.manager.editor.Visual;
      let control;

      const [action, type] = id.split('-');
      if (type === 'button' && ACTIONS[action]) {
        const { label, icon } = ACTIONS[action];
        control = new qx.ui.toolbar.Button(label.translate(), cv.theme.dark.Images.getIcon(icon, 18));
        control.setEnabled(false);
        control.addListener('execute', () => this.handleAction(action));
        return control;
      }

      switch (id) {
        case 'toolbar':
          control = new qx.ui.toolbar.ToolBar();
          control.setPadding(4);
          control.setSpacing(10);
          control.add(this.getChildControl('pages'));
          TOOLBAR.forEach(name => control.add(this.getChildControl(name + '-button')));
          control.add(this.getChildControl('selection'));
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
          control.setAlignY('middle');
          break;

        case 'menu':
          control = new qx.ui.menu.Menu();
          for (const name of MENU) {
            if (name === '-') {
              control.addSeparator();
            } else {
              const { label, icon } = ACTIONS[name];
              const button = new qx.ui.menu.Button(label.translate(), cv.theme.dark.Images.getIcon(icon, 18));
              button.setUserData('action', name);
              button.addListener('execute', () => this.handleAction(name));
              control.add(button);
            }
          }
          break;

        case 'message':
          control = new qx.ui.basic.Label();
          control.set({ rich: true, padding: 20, visibility: 'excluded' });
          this._add(control);
          break;

        case 'canvas':
          control = new cv.ui.manager.editor.visual.TileCanvas();
          control.set({
            dragValidator: this.canMove.bind(this),
            dropValidator: this.canDrop.bind(this)
          });
          control.addListener('ready', this._onCanvasReady, this);
          control.addListener('failed', () =>
            this._showMessage(this.tr('The preview of this configuration could not be loaded.'))
          );
          control.addListener('select', ev => {
            // clicks inside of the iframe do not close them
            qx.ui.menu.Manager.getInstance().hideAll();
            qx.ui.popup.Manager.getInstance().hideAll();
            this.setSelected(this._getXmlElement(ev.getData()));
          });
          control.addListener('menu', ev => this._openMenu(ev.getData()));
          control.addListener('move', ev => {
            const { node, target, position } = ev.getData();
            this.move(node, target, position);
          });
          control.addListener('action', ev => this.handleAction(ev.getData()));
          break;

        case 'body':
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox());
          control.add(this.getChildControl('canvas'), { flex: 1 });
          control.add(this.getChildControl('properties'));
          this._add(control, { flex: 1 });
          break;

        case 'properties': {
          const { ElementFields, PropertyPanel } = cv.ui.manager.editor.visual;
          control = new PropertyPanel();
          control.set({
            attributeDefinition: this._getAttributeFormDefinition.bind(this),
            validator: this._validateProperty.bind(this)
          });
          control.addListener('change', ev => {
            const { field, value } = ev.getData();
            this._changeProperties(field.element, () => ElementFields.setValue(field, value));
          });
          control.addListener('remove', ev => {
            const field = ev.getData();
            this._changeProperties(field.element, () => ElementFields.remove(field));
          });
          control.addListener('addAddress', ev => {
            const element = control.getElement();
            this._changeProperties(element, () => ElementFields.addAddress(element, ev.getData()));
          });
          control.addListener('edit', ev => this._onEdit(null, ev.getData().child));
          control.addListener('close', () => {
            control.exclude();
            this.getChildControl('canvas').focusLayer();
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
    this._disposeObjects('_sourceMap');
    this._root = null;
  }
});
