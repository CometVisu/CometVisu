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
 * This is a prototype: elements can be selected and moved, it only supports the tile structure.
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
    this._handledActions = ['save', 'undo', 'redo'];
    this._createChildControl('toolbar');
    this._createChildControl('message');
    this._createChildControl('canvas');
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    SUPPORTED_FILES: /^(demo|\.)?\/?visu_config.*\.xml/,
    TITLE: qx.locale.Manager.tr('Visual editor (prototype)'),
    ICON: cv.theme.dark.Images.getIcon('previewMode', 18),

    // the tree editor uses its own file for the preview, both editors can be open at the same time.
    // The backend does not create backups for names that start like this.
    PREVIEW_CONFIG: 'previewtemp_visual'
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

        await this._writePreview(this._sourceMap.getMarkedContent(doc));
        if (isOutdated()) {
          return;
        }
        const canvas = this.getChildControl('canvas');
        canvas.setSourceMap(this._sourceMap);
        // the iframe is not loaded as long as it is excluded
        canvas.show();
        canvas.load(this._getPreviewUrl());
      } catch (e) {
        if (!isOutdated()) {
          this.error(e);
          this._showMessage(this.tr('The configuration could not be loaded.'));
        }
      }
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
      // the worker calculates the hash that is needed to save the file
      this._workerWrapper.contentChanged(file, content);
      file.setModified(content !== this._savedContent);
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
      return this.getFile().isWriteable() && node.nodeName !== 'cv-page' && !!this._getXmlElement(node);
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
      this._afterMove(element);
      return true;
    },

    _afterMove(element) {
      this._onModified();
      this.setSelected(element);
      if (!this.getChildControl('canvas').syncPosition(element.getNode())) {
        this.error('could not update the preview of', element.getDisplayName());
      }
    },

    // overridden
    _onReverted(elementChange) {
      // nothing else can be changed here yet
      this._afterMove(elementChange.getElement());
    },

    /*
    ***********************************************
      SELECTION AND PAGES
    ***********************************************
    */

    // overridden
    _applySelected(element) {
      this.getChildControl('selection').setValue(element ? element.getDisplayName() : '');
      if (element) {
        const page = element.getNode().closest('cv-page');
        if (page) {
          this._showPage(page);
        }
      }
      this.getChildControl('canvas').setSelected(element ? element.getNode() : null);
    },

    _fillPages() {
      const pages = this.getChildControl('pages');
      this.__updatingPages = true;
      pages.removeAll().forEach(item => item.destroy());
      for (const page of this._root.getNode().querySelectorAll('main cv-page')) {
        const name = (page.getAttribute('name') || page.id).replace(/^tr\('(.+)'\)$/, '$1');
        let level = 0;
        for (let parent = page.parentNode; parent.nodeName === 'cv-page'; parent = parent.parentNode) {
          level++;
        }
        const item = new qx.ui.form.ListItem(name, null, page);
        item.setPaddingLeft(10 + level * 15);
        pages.add(item);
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
      this.getChildControl('canvas').exclude();
    },

    _onCanvasReady() {
      this.getChildControl('message').exclude();
      const pages = this.getChildControl('pages');
      pages.setEnabled(true);
      const [item] = pages.getSelection();
      if (item) {
        this.getChildControl('canvas').showPage(item.getModel().getAttribute('id'));
      }
    },

    // overridden
    _createChildControlImpl(id) {
      let control;

      switch (id) {
        case 'toolbar':
          control = new qx.ui.toolbar.ToolBar();
          control.setPadding(4);
          control.setSpacing(10);
          control.add(this.getChildControl('pages'));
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
          control.addListener('select', ev => this.setSelected(this._getXmlElement(ev.getData())));
          control.addListener('move', ev => {
            const { node, target, position } = ev.getData();
            this.move(node, target, position);
          });
          control.addListener('action', ev => this.handleAction(ev.getData()));
          this._add(control, { flex: 1 });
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
    this._disposeObjects('_sourceMap');
    this._root = null;
  }
});
