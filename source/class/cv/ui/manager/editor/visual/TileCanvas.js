/* TileCanvas.js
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
 * Shows the rendered config of a tile structure and lets the user select and move elements in it.
 *
 * The config is rendered in an iframe. A transparent layer on top of it receives all events, so that nothing can be
 * operated while editing. This class does not change the config: it only tells the editor what the user wants to do
 * and updates the rendered elements afterwards. All elements in its public methods and events are config elements.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.TileCanvas', {
  extend: qx.ui.embed.Iframe,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this.setNativeContextMenu(true);
    this.__toggled = new Map();
    this.addListener('load', this._onFrameLoad, this);
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** The config has been rendered and can be edited */
    ready: 'qx.event.type.Event',

    /** The config could not be rendered */
    failed: 'qx.event.type.Event',

    /** The user selected an element, data is the element or null */
    select: 'qx.event.type.Data',

    /** The user dropped an element, data is a map with the keys node, target and position (before, after or inside) */
    moveElement: 'qx.event.type.Data',

    /** The user dropped something that is not part of the config yet, data is the same as for moveElement */
    insertElement: 'qx.event.type.Data',

    /** The user changed the size of an element, data is a map with the keys node and size (null for the default) */
    resizeElement: 'qx.event.type.Data',

    /** The user pressed the shortcut of an action, data is the name of the action */
    action: 'qx.event.type.Data',

    /** The user wants to open the context menu, data is the position in the window of the manager (left and top) */
    menu: 'qx.event.type.Data'
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    sourceMap: {
      check: 'cv.ui.manager.editor.visual.SourceMap',
      nullable: true,
      apply: '_applySourceMap'
    },

    /**
     * Decides if an element can be moved, gets the element as parameter
     */
    dragValidator: {
      check: 'Function',
      nullable: true
    },

    /**
     * Decides if an element can be dropped, gets the element, the target and the position as parameters
     */
    dropValidator: {
      check: 'Function',
      nullable: true
    },

    /**
     * Returns all values that are allowed for the size of an element, gets the element as parameter
     */
    sizeProvider: {
      check: 'Function',
      nullable: true
    },

    /**
     * Shown on pages without content
     */
    emptyHint: {
      check: 'String',
      nullable: true
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    READY_TIMEOUT: 30000,

    // the pointer must be moved that far (in px) to start dragging
    DRAG_THRESHOLD: 5,

    // keys that trigger an action of the editor
    KEYS: {
      Delete: 'delete',
      Backspace: 'delete',
      Enter: 'edit'
    },

    // the same together with the Ctrl or Cmd key
    CTRL_KEYS: {
      z: 'undo',
      y: 'redo',
      s: 'save',
      x: 'cut',
      c: 'copy',
      v: 'paste',
      d: 'duplicate'
    },

    // distance (in px) to the border of a group, where elements are dropped next to that group and not inside
    GROUP_EDGE: 10,

    // distance (in px) to the upper and lower border, where the page is scrolled while dragging
    SCROLL_EDGE: 40,

    LAYER_STYLE: `
      :host { position: fixed; inset: 0; z-index: 2147483647; outline: none; touch-action: none; user-select: none; }
      :host(.dragging) { cursor: grabbing; }
      :host(.dragging.forbidden) { cursor: not-allowed; }
      :host(.resizing) { cursor: nwse-resize; }
      .box { position: fixed; display: none; box-sizing: border-box; pointer-events: none; border-radius: 6px; }
      .hover { border: 1px dashed #4ea1ff; }
      .selection { border: 2px solid #4ea1ff; }
      .handle { width: 32px; height: 32px; pointer-events: auto; cursor: nwse-resize; touch-action: none; }
      .handle::after { content: ''; position: absolute; left: 9px; top: 9px; width: 14px; height: 14px; box-sizing: border-box;
        border-radius: 50%; background: #4ea1ff; border: 2px solid #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5); }
      .size { padding: 4px 8px; border-radius: 4px; background: #4ea1ff; color: #000; font: 14px sans-serif; }
      .hint { padding: 20px; text-align: center; color: #888; font: 16px sans-serif; }
      .indicator { background: #37c871; border-radius: 2px; }
      .indicator.inside { background: rgba(55, 200, 113, 0.25); border: 2px solid #37c871; border-radius: 6px; }
    `
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _layer: null,
    _boxes: null,
    _selected: null,
    _hovered: null,
    _drag: null,
    // the element whose size is currently changed
    _resize: null,
    // the last element that has been checked, and if its size can be changed
    __resizable: null,
    // groups that have been opened or closed in the preview only
    __toggled: null,
    __readyTimer: null,
    __paintRequested: false,
    __resizeObserver: null,
    __styleObserver: null,

    /**
     * Render a config
     * @param url {String} address of the visu
     */
    load(url) {
      this.unload();
      this.setSource(url);
    },

    _disconnectObservers() {
      for (const observer of [this.__resizeObserver, this.__styleObserver]) {
        if (observer) {
          observer.disconnect();
        }
      }
      this.__resizeObserver = null;
      this.__styleObserver = null;
    },

    unload() {
      clearInterval(this.__readyTimer);
      this._cancelDrag();
      this._disconnectObservers();
      this._layer = null;
      this._boxes = null;
      this._selected = null;
      this._hovered = null;
      this.setSource('about:blank');
    },

    _applySourceMap() {
      // another config has been loaded
      this.__toggled.clear();
    },

    /**
     * Show the page with this ID
     * @param pageId {String}
     */
    showPage(pageId) {
      if (this._layer) {
        this.getWindow().cv.Application.structureController.scrollToPage(pageId, true);
        this._hovered = null;
        this._schedulePaint();
      }
    },

    /**
     * Mark an element as selected
     * @param node {Element|null}
     */
    setSelected(node) {
      this._selected = node;
      this._schedulePaint();
    },

    /**
     * Make an element visible: opens all closed groups that contain it and scrolls to it.
     * @param node {Element}
     */
    reveal(node) {
      const element = this._findRendered(node);
      if (element) {
        for (let parent = node.parentNode; parent && parent.nodeName !== 'main'; parent = parent.parentNode) {
          if (parent.nodeName === 'cv-group') {
            this._toggleGroup(parent, true);
          }
        }
        element.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        this._schedulePaint();
      }
    },

    /**
     * Listen to the keyboard again, e.g. after a dialog has been closed
     */
    focusLayer() {
      if (this._layer) {
        this.getWindow().focus();
        this._layer.focus();
      }
    },

    /**
     * @return {Number} vertical scroll position of the visu
     */
    getScrollPosition() {
      const main = this._layer && this.getDocument().querySelector('main');
      return main ? main.scrollTop : 0;
    },

    /**
     * @param value {Number}
     */
    setScrollPosition(value) {
      const main = this._layer && this.getDocument().querySelector('main');
      if (main) {
        main.scrollTo({ top: value, behavior: 'instant' });
      }
    },

    /**
     * Update the rendered element after the position of the element in the config has changed.
     * Elements that are not rendered yet are created, those that do not exist in the config anymore are removed.
     * @param node {Element} page, group or direct child of them
     * @return {Boolean} false if that is not possible
     */
    sync(node) {
      if (!this._layer) {
        return false;
      }
      let element = this._findRendered(node);
      const oldParent = element ? element.parentElement : null;
      const parent = node.parentNode ? this._findRendered(node.parentNode) : null;
      if (!node.parentNode) {
        if (element) {
          element.remove();
        }
      } else if (!parent) {
        return false;
      } else {
        const before = this._findNextRendered(node, parent);
        if (element) {
          this._withoutReconnect(() => parent.insertBefore(element, before));
        } else {
          element = this._render(node);
          parent.insertBefore(element, before);
          this._afterRender(node, element);
        }
      }
      this._updateEmptyState(oldParent);
      this._updateEmptyState(parent);
      this._hovered = null;
      this._schedulePaint();
      return true;
    },

    /**
     * Render an element again, because its content has been changed
     * @param node {Element} page, group or direct child of them
     * @return {Boolean} false if that is not possible
     */
    refresh(node) {
      const element = this._findRendered(node);
      if (!element) {
        return false;
      }
      const newElement = this._render(node);
      element.replaceWith(newElement);
      this._afterRender(node, newElement);
      this._hovered = null;
      this._schedulePaint();
      return true;
    },

    _findNextRendered(node, parent) {
      for (let next = node.nextElementSibling; next; next = next.nextElementSibling) {
        const element = this._findRendered(next);
        if (element && element.parentElement === parent) {
          return element;
        }
      }
      return null;
    },

    /**
     * Elements keep their state when they are moved in this callback
     * @param callback {Function}
     */
    _withoutReconnect(callback) {
      const QxConnector = this.getWindow().QxConnector;
      QxConnector.moving = true;
      try {
        callback();
      } finally {
        QxConnector.moving = false;
      }
    },

    /**
     * Creates the HTML element for a config element, in the same way as the tile structure does it for the whole config.
     * @param node {Element}
     * @return {HTMLElement} element that is not part of the document yet
     */
    _render(node) {
      const win = this.getWindow();
      const serializer = new XMLSerializer();
      // needed to translate the names
      const translations = node.ownerDocument.querySelector('cv-meta > cv-translations');
      const content =
        '<config xmlns="http://www.w3.org/1999/xhtml">' +
        (translations ? serializer.serializeToString(translations) : '') +
        serializer.serializeToString(this.getSourceMap().getMarkedCopy(node)) +
        '</config>';
      const doc = new win.DOMParser().parseFromString(content, 'text/xml');
      win.cv.Application.structureController.translate(doc);
      return doc.documentElement.lastElementChild;
    },

    _afterRender(node, element) {
      this._applyToggled(node);
      if (element.matches('[data-src]') || element.querySelector('[data-src]')) {
        // these are loaded when they get visible
        this.getWindow().cv.Application.structureController.observeVisibility();
      }
    },

    /**
     * The group itself only checks this once
     * @param element {HTMLElement|null}
     */
    _updateEmptyState(element) {
      if (element && element.localName === 'cv-group') {
        element.classList.toggle('empty', !element.querySelector(':scope > *:not(summary)'));
      }
    },

    /**
     * Open or close a group in the preview, this does not change the config.
     * @param node {Element} group in the config
     * @param open {Boolean}
     */
    _toggleGroup(node, open) {
      const element = this._findRendered(node);
      if (element && element.hasAttribute('open') !== open && element.querySelector(':scope > summary')) {
        this.__toggled.set(node, { open, config: node.getAttribute('open') });
        this._setOpen(element, open);
        this._schedulePaint();
      }
    },

    _setOpen(element, open) {
      if (open) {
        element.setAttribute('open', 'true');
      } else {
        element.removeAttribute('open');
      }
    },

    /**
     * Restore the state of groups that have been opened or closed in the preview
     * @param container {Element|null} only check this element and its content
     */
    _applyToggled(container) {
      for (const [node, state] of this.__toggled) {
        if (!container || container.contains(node)) {
          const element = this._findRendered(node);
          if (node.getAttribute('open') !== state.config) {
            // the user has changed it in the config
            this.__toggled.delete(node);
          } else if (element) {
            this._setOpen(element, state.open);
          }
        }
      }
    },

    /*
    ***********************************************
      SETUP
    ***********************************************
    */

    _onFrameLoad() {
      clearInterval(this.__readyTimer);
      const source = this.getSource();
      if (!source || source === 'about:blank') {
        return;
      }
      // the visu continues to load its parts and the config after the load event
      const start = Date.now();
      this.__readyTimer = setInterval(() => {
        if (this._isRendered()) {
          clearInterval(this.__readyTimer);
          if (!this._isOwnContent()) {
            this.fireEvent('failed');
            return;
          }
          this._createLayer(this.getDocument());
          this._applyToggled();
          this.fireEvent('ready');
        } else if (Date.now() - start > cv.ui.manager.editor.visual.TileCanvas.READY_TIMEOUT) {
          clearInterval(this.__readyTimer);
          this.fireEvent('failed');
        }
      }, 50);
    },

    _isRendered() {
      const win = this.getWindow();
      // do not create the instance of the TemplateEngine here, that has to be done by the visu
      const TemplateEngine = win && win.cv && win.cv.TemplateEngine;
      return !!(TemplateEngine && TemplateEngine.$$instance && TemplateEngine.$$instance.isDomFinished());
    },

    /**
     * @return {Boolean} false if another editor has replaced the preview in the meantime
     */
    _isOwnContent() {
      const { SourceMap } = cv.ui.manager.editor.visual;
      const element = this.getDocument().querySelector(`[${SourceMap.ATTRIBUTE}]`);
      return !element || !!this._getNode(element);
    },

    _createLayer(doc) {
      // no keyboard access to the visu
      doc.body.inert = true;

      const layer = doc.createElement('div');
      layer.id = 'visual-editor-layer';
      layer.tabIndex = -1;
      const root = layer.attachShadow({ mode: 'open' });
      const style = doc.createElement('style');
      style.textContent = cv.ui.manager.editor.visual.TileCanvas.LAYER_STYLE;
      root.appendChild(style);
      this._boxes = {};
      for (const name of ['hover', 'selection', 'indicator', 'hint', 'size', 'handle']) {
        const box = doc.createElement('div');
        box.className = 'box ' + name;
        root.appendChild(box);
        this._boxes[name] = box;
      }
      this._layer = layer;

      layer.addEventListener('pointerdown', ev => this._onPointerDown(ev));
      layer.addEventListener('pointermove', ev => this._onPointerMove(ev));
      layer.addEventListener('pointerup', ev => this._onPointerUp(ev));
      layer.addEventListener('pointercancel', () => this._cancelDrag());
      layer.addEventListener('pointerleave', () => this._setHovered(null));
      layer.addEventListener('dblclick', ev => this._onDoubleClick(ev));
      layer.addEventListener('wheel', ev => this._onWheel(ev), { passive: false });
      layer.addEventListener('keydown', ev => this._onKeyDown(ev));
      layer.addEventListener('contextmenu', ev => this._onContextMenu(ev));

      const repaint = () => this._schedulePaint();
      doc.addEventListener('scroll', repaint, { capture: true, passive: true });
      doc.defaultView.addEventListener('resize', repaint);
      // an observer of this window reports errors ("ResizeObserver loop completed...") for elements inside of the iframe
      this.__resizeObserver = new doc.defaultView.ResizeObserver(repaint);
      for (const page of doc.querySelectorAll('cv-page')) {
        this.__resizeObserver.observe(page);
      }
      // the visu changes the size of the tiles after the window has been resized, that does not affect the pages
      this.__styleObserver = new doc.defaultView.MutationObserver(repaint);
      this.__styleObserver.observe(doc.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });

      // outside of the body, because everything in there is inert
      doc.documentElement.appendChild(layer);

      // The blocker of the iframe widget covers the iframe after it has been excluded, although its display style
      // is already set to none. It has to be changed first, otherwise release() does nothing and the first click is lost.
      this.block();
      this.release();
    },

    /*
    ***********************************************
      FIND ELEMENTS
    ***********************************************
    */

    /**
     * @param node {Element} config element
     * @return {HTMLElement|null}
     */
    _findRendered(node) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      if (!node || !this._layer) {
        return null;
      }
      const id = this.getSourceMap().getId(node);
      return (
        Array.from(this.getDocument().querySelectorAll(`[${SourceMap.ATTRIBUTE}="${id}"]`)).find(
          // cv-dynamic shows copies of other elements
          element => !element.closest('cv-ref')
        ) || null
      );
    },

    /**
     * @param element {HTMLElement|null} rendered element
     * @return {Element|null} config element
     */
    _getNode(element) {
      return element
        ? this.getSourceMap().getNode(element.getAttribute(cv.ui.manager.editor.visual.SourceMap.ATTRIBUTE))
        : null;
    },

    _getActivePage() {
      const { SourceMap } = cv.ui.manager.editor.visual;
      return this.getDocument().querySelector(`main cv-page.active[${SourceMap.ATTRIBUTE}]`);
    },

    /**
     * @param container {HTMLElement} rendered page or group
     * @return {HTMLElement[]} all visible elements in it, that can be edited
     */
    _getEditableChildren(container) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      return Array.from(container.children).filter(child => {
        if (!child.hasAttribute(SourceMap.ATTRIBUTE) || child.localName === 'cv-page') {
          return false;
        }
        const rect = child.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
    },

    /**
     * @param element {HTMLElement}
     * @return {Boolean} true if other elements can be selected and dropped in this element
     */
    _isOpenContainer(element) {
      return (
        cv.ui.manager.editor.visual.SourceMap.hasEditableChildren(element) &&
        (element.localName !== 'cv-group' || element.hasAttribute('open'))
      );
    },

    _contains(element, x, y) {
      const rect = element.getBoundingClientRect();
      return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    },

    /**
     * Find the innermost element at this position
     * @param x {Number}
     * @param y {Number}
     * @return {HTMLElement|null}
     */
    _hitTest(x, y) {
      let found = this._getActivePage();
      let next = found;
      while (next) {
        found = next;
        next = this._isOpenContainer(found)
          ? this._getEditableChildren(found).find(child => this._contains(child, x, y))
          : null;
      }
      return found;
    },

    /**
     * Find the element that is selected by a click at this position. The widgets inside of a widget pair are selected
     * with a second click, the first one selects the whole pair.
     * @param x {Number}
     * @param y {Number}
     * @return {HTMLElement|null}
     */
    _findSelectable(x, y) {
      const element = this._hitTest(x, y);
      const parent = element && element.parentElement;
      if (parent && cv.ui.manager.editor.visual.SourceMap.isComposed(parent)) {
        const selected = this._findRendered(this._selected);
        if (!selected || !parent.contains(selected)) {
          return parent;
        }
      }
      return element;
    },

    /**
     * Find the position where an element would be dropped
     * @param x {Number}
     * @param y {Number}
     * @param dragged {HTMLElement|null} null for something that is not rendered yet
     * @return {Map|null} map with the keys element, position and horizontal
     */
    _findDropTarget(x, y, dragged) {
      const edge = cv.ui.manager.editor.visual.TileCanvas.GROUP_EDGE;
      let container = this._getActivePage();
      while (container) {
        const children = this._getEditableChildren(container);
        const child = children.find(child => this._contains(child, x, y));
        if (child && child === dragged) {
          return null;
        }
        if (!child) {
          return this._findNearest(container, children.filter(child => child !== dragged), x, y);
        }
        const rect = child.getBoundingClientRect();
        // the widgets of a widget pair can only change their places with each other
        const isComposed = cv.ui.manager.editor.visual.SourceMap.isComposed(child);
        if (!this._isOpenContainer(child) || (isComposed && !(dragged && child.contains(dragged)))) {
          return this._getSide(container, child, x, y);
        }
        if (isComposed) {
          container = child;
          continue;
        }
        if (y < rect.top + edge) {
          return { element: child, position: 'before', horizontal: false };
        } else if (y > rect.bottom - edge) {
          return { element: child, position: 'after', horizontal: false };
        }
        container = child;
      }
      return null;
    },

    _findNearest(container, children, x, y) {
      let nearest = null;
      let distance = Number.POSITIVE_INFINITY;
      for (const child of children) {
        const rect = child.getBoundingClientRect();
        const dx = Math.max(rect.left - x, 0, x - rect.right);
        const dy = Math.max(rect.top - y, 0, y - rect.bottom);
        if (Math.hypot(dx, dy) < distance) {
          distance = Math.hypot(dx, dy);
          nearest = child;
        }
      }
      return nearest
        ? this._getSide(container, nearest, x, y)
        : { element: container, position: 'inside', horizontal: false };
    },

    /**
     * Elements are arranged in rows, so they are dropped on the left or right side of the others.
     * Only elements that need the whole row have others above and below.
     * @param container {HTMLElement}
     * @param element {HTMLElement}
     * @param x {Number}
     * @param y {Number}
     * @return {Map} map with the keys element, position and horizontal
     */
    _getSide(container, element, x, y) {
      const rect = element.getBoundingClientRect();
      const horizontal = rect.width < container.getBoundingClientRect().width * 0.7;
      let before;
      if (y > rect.bottom) {
        before = false;
      } else if (y < rect.top) {
        before = true;
      } else {
        before = horizontal ? x < rect.left + rect.width / 2 : y < rect.top + rect.height / 2;
      }
      return { element, position: before ? 'before' : 'after', horizontal };
    },

    /*
    ***********************************************
      USER INTERACTION
    ***********************************************
    */

    _onPointerDown(ev) {
      if (ev.button !== 0) {
        return;
      }
      // the user might have changed something in another input field, that is applied now
      this._layer.focus();
      if (ev.composedPath()[0] === this._boxes.handle) {
        this._startResize(ev);
        return;
      }
      const element = this._findSelectable(ev.clientX, ev.clientY);
      const node = this._getNode(element);
      this.setSelected(node);
      this.fireDataEvent('select', node);
      const validator = this.getDragValidator();
      if (node && (!validator || validator(node))) {
        this._drag = { node, element, startX: ev.clientX, startY: ev.clientY, active: false, target: null };
        this._layer.setPointerCapture(ev.pointerId);
      }
    },

    _onPointerMove(ev) {
      if (this._resize) {
        this._updateResize(ev);
        return;
      }
      const drag = this._drag;
      if (!drag) {
        this._setHovered(this._findSelectable(ev.clientX, ev.clientY));
        return;
      }
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      if (!drag.active) {
        const distance = Math.hypot(drag.x - drag.startX, drag.y - drag.startY);
        if (distance < cv.ui.manager.editor.visual.TileCanvas.DRAG_THRESHOLD) {
          return;
        }
        drag.active = true;
        drag.opacity = drag.element.style.opacity;
        drag.element.style.opacity = '0.4';
        this._layer.classList.add('dragging');
        this._setHovered(null);
        this._autoScroll();
      }
      this._updateDropTarget();
    },

    _updateDropTarget() {
      const drag = this._drag;
      const target = drag.outside ? null : this._findDropTarget(drag.x, drag.y, drag.element);
      const validator = this.getDropValidator();
      const allowed =
        !!target && (!validator || validator(drag.node, this._getNode(target.element), target.position));
      drag.target = allowed ? target : null;
      this._layer.classList.toggle('forbidden', !!target && !allowed);
      this._schedulePaint();
    },

    _onPointerUp() {
      if (this._resize) {
        const { node, original, size } = this._resize;
        this._cancelDrag();
        if (size !== original) {
          this.fireDataEvent('resizeElement', { node, size });
        }
        return;
      }
      const drag = this._drag;
      if (drag && drag.active && drag.target) {
        const data = {
          node: drag.node,
          target: this._getNode(drag.target.element),
          position: drag.target.position
        };
        this._cancelDrag();
        this.fireDataEvent(drag.ghost ? 'insertElement' : 'moveElement', data);
      } else {
        this._cancelDrag();
      }
    },

    _cancelDrag() {
      if (this._resize) {
        // the element is changed by the editor
        this._setSize(this._resize.element, this._resize.original);
        this._resize = null;
        if (this._layer) {
          this._layer.classList.remove('resizing');
          this._schedulePaint();
        }
      }
      const drag = this._drag;
      this._drag = null;
      if (drag && drag.active) {
        if (drag.ghost) {
          drag.ghost.remove();
          window.removeEventListener('keydown', drag.onKeyDown, true);
        } else {
          drag.element.style.opacity = drag.opacity;
        }
        if (this._layer) {
          this._layer.classList.remove('dragging', 'forbidden');
          this._schedulePaint();
        }
      }
    },

    /**
     * @param element {HTMLElement} rendered element
     * @param size {String|null} null for the default size
     */
    _setSize(element, size) {
      size = size || this._getDefaultSize(element);
      if (size) {
        element.setAttribute('size', size);
      } else {
        element.removeAttribute('size');
      }
    },

    /**
     * @param element {HTMLElement} rendered element
     * @return {String|null} size that is set by the template of the widget, when there is nothing in the config
     */
    _getDefaultSize(element) {
      const template = this.getDocument().getElementById(element.localName.replace(/^cv-/, ''));
      return template && template.localName === 'template' ? template.getAttribute('size') : null;
    },

    /**
     * Find out how big an element is with all of its sizes. That depends on the design and the screen.
     * @param node {Element} config element
     * @param element {HTMLElement} rendered element
     * @return {Map[]} maps with the keys size (null for the default), width and height
     */
    _getSizes(node, element) {
      const provider = this.getSizeProvider();
      const names = (provider && provider(node)) || [];
      if (names.length === 0) {
        return [];
      }
      const original = element.getAttribute('size');
      const sizes = [];
      // the first one is used if several sizes look the same
      for (const size of new Set([node.getAttribute('size'), null, ...names])) {
        this._setSize(element, size);
        const { width, height } = element.getBoundingClientRect();
        if (!sizes.some(other => Math.abs(other.width - width) < 2 && Math.abs(other.height - height) < 2)) {
          sizes.push({ size, width, height });
        }
      }
      this._setSize(element, original);
      return sizes;
    },

    _isResizable(element) {
      if (!element) {
        return false;
      }
      if (!this.__resizable || this.__resizable.element !== element) {
        this.__resizable = { element, value: this._getSizes(this._selected, element).length > 1 };
      }
      return this.__resizable.value;
    },

    _startResize(ev) {
      const node = this._selected;
      const element = this._findRendered(node);
      const sizes = element ? this._getSizes(node, element) : [];
      if (sizes.length > 1) {
        this._resize = {
          node,
          element,
          sizes,
          original: node.getAttribute('size'),
          size: node.getAttribute('size'),
          width: sizes[0].width,
          height: sizes[0].height,
          x: ev.clientX,
          y: ev.clientY
        };
        this._layer.setPointerCapture(ev.pointerId);
        this._layer.classList.add('resizing');
        this._setHovered(null);
        this._schedulePaint();
      }
    },

    /**
     * Show the element with the size that fits best to the position of the pointer
     * @param ev {PointerEvent}
     */
    _updateResize(ev) {
      const resize = this._resize;
      const width = resize.width + ev.clientX - resize.x;
      const height = resize.height + ev.clientY - resize.y;
      const distance = size => Math.hypot(size.width - width, size.height - height);
      const best = resize.sizes.reduce((a, b) => (distance(b) < distance(a) ? b : a));
      if (best.size !== resize.size) {
        resize.size = best.size;
        this._setSize(resize.element, best.size);
        this._schedulePaint();
      }
    },

    /**
     * Drag something from outside to this canvas, that is not part of the config yet.
     * @param node {Element} new element
     * @param label {String} shown next to the pointer
     * @param ev {PointerEvent} event of the pointer that drags it
     */
    startDrag(node, label, ev) {
      this._cancelDrag();
      if (!this._layer) {
        return;
      }
      const ghost = document.createElement('div');
      ghost.className = 'cv-visual-editor-ghost';
      ghost.textContent = label;
      ghost.style.cssText =
        'position:fixed;z-index:2147483647;padding:6px 12px;border-radius:4px;background:#4ea1ff;color:#000;' +
        'font:14px sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.5);touch-action:none;user-select:none;cursor:grabbing';
      document.body.appendChild(ghost);
      const onKeyDown = event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          this._cancelDrag();
        }
      };
      window.addEventListener('keydown', onKeyDown, true);
      this._drag = { node, element: null, ghost, onKeyDown, active: true, target: null };
      ghost.addEventListener('pointermove', event => this._onGhostMove(event));
      ghost.addEventListener('pointerup', () => this._onPointerUp());
      ghost.addEventListener('lostpointercapture', () => this._cancelDrag());
      // all events of this pointer go to the ghost, even those inside of the iframe
      ghost.setPointerCapture(ev.pointerId);
      this._layer.classList.add('dragging');
      this._setHovered(null);
      this._onGhostMove(ev);
      this._autoScroll();
    },

    /**
     * @return {DOMRect} position of the iframe in the window of the manager
     */
    _getFrameRect() {
      return this.getContentElement().getDomElement().getBoundingClientRect();
    },

    _onGhostMove(ev) {
      const drag = this._drag;
      if (!drag || !drag.ghost) {
        return;
      }
      drag.ghost.style.left = ev.clientX + 12 + 'px';
      drag.ghost.style.top = ev.clientY + 12 + 'px';
      const rect = this._getFrameRect();
      drag.x = ev.clientX - rect.left;
      drag.y = ev.clientY - rect.top;
      drag.outside = drag.x < 0 || drag.y < 0 || drag.x > rect.width || drag.y > rect.height;
      this._updateDropTarget();
      drag.ghost.style.cursor = drag.target ? 'grabbing' : 'not-allowed';
      drag.ghost.style.opacity = drag.target ? '1' : '0.6';
    },

    /**
     * Scroll the page as long as an element is dragged near its upper or lower border
     */
    _autoScroll() {
      const drag = this._drag;
      if (!drag || !drag.active) {
        return;
      }
      const edge = cv.ui.manager.editor.visual.TileCanvas.SCROLL_EDGE;
      const main = this.getDocument().querySelector('main');
      const rect = main.getBoundingClientRect();
      const step = drag.outside ? 0 : drag.y < rect.top + edge ? -8 : drag.y > rect.bottom - edge ? 8 : 0;
      if (step) {
        this._scroll(this._getActivePage(), 0, step);
        this._updateDropTarget();
      }
      this.getWindow().requestAnimationFrame(() => {
        if (this._drag === drag) {
          this._autoScroll();
        }
      });
    },

    _onWheel(ev) {
      ev.preventDefault();
      if (!ev.ctrlKey) {
        const factor = ev.deltaMode === 1 ? 16 : 1;
        this._scroll(this._hitTest(ev.clientX, ev.clientY), ev.deltaX * factor, ev.deltaY * factor);
      }
    },

    /**
     * Scroll the innermost element that can be scrolled in this direction
     * @param element {HTMLElement|null}
     * @param dx {Number}
     * @param dy {Number}
     */
    _scroll(element, dx, dy) {
      for (let current = element; current; current = current.parentElement) {
        const { scrollLeft, scrollTop } = current;
        current.scrollBy({ left: dx, top: dy, behavior: 'instant' });
        if (current.scrollLeft !== scrollLeft || current.scrollTop !== scrollTop) {
          return;
        }
      }
    },

    /**
     * Opens and closes groups, everything else is edited
     * @param ev {MouseEvent}
     */
    _onDoubleClick(ev) {
      const element = this._hitTest(ev.clientX, ev.clientY);
      if (element && element.localName === 'cv-group' && element.querySelector(':scope > summary')) {
        this._toggleGroup(this._getNode(element), !element.hasAttribute('open'));
      } else if (element && element.localName !== 'cv-page') {
        this.fireDataEvent('action', 'edit');
      }
    },

    _onContextMenu(ev) {
      ev.preventDefault();
      this._cancelDrag();
      const node = this._getNode(this._findSelectable(ev.clientX, ev.clientY));
      this.setSelected(node);
      this.fireDataEvent('select', node);
      const rect = this._getFrameRect();
      this.fireDataEvent('menu', { left: Math.round(rect.left + ev.clientX), top: Math.round(rect.top + ev.clientY) });
    },

    _onKeyDown(ev) {
      // the visu has its own shortcuts
      ev.stopPropagation();
      const { KEYS, CTRL_KEYS } = cv.ui.manager.editor.visual.TileCanvas;
      if (ev.key === 'Escape') {
        if (this._drag || this._resize) {
          this._cancelDrag();
        } else {
          // from a widget in a widget pair to the pair
          const parent = this._selected && this._selected.parentNode;
          const node = parent && cv.ui.manager.editor.visual.SourceMap.isComposed(parent) ? parent : null;
          this.setSelected(node);
          this.fireDataEvent('select', node);
        }
        return;
      }
      // the shortcuts of the manager do not work when the iframe has the focus
      let action = null;
      if (!ev.shiftKey && !ev.altKey) {
        action = ev.ctrlKey || ev.metaKey ? CTRL_KEYS[ev.key.toLowerCase()] : KEYS[ev.key];
      }
      if (action) {
        ev.preventDefault();
        this._cancelDrag();
        this.fireDataEvent('action', action);
      }
    },

    _setHovered(element) {
      if (this._hovered !== element) {
        this._hovered = element;
        this._schedulePaint();
      }
    },

    /*
    ***********************************************
      PAINT
    ***********************************************
    */

    _schedulePaint() {
      if (this._layer && !this.__paintRequested) {
        this.__paintRequested = true;
        this.getWindow().requestAnimationFrame(() => {
          this.__paintRequested = false;
          this._paint();
        });
      }
    },

    _paint() {
      if (!this._layer) {
        return;
      }
      const selected = this._findRendered(this._selected);
      this._paintBox('selection', selected);
      this._paintBox('hover', this._hovered === selected ? null : this._hovered);
      this._paintIndicator();
      this._paintHandle(selected);
      this._paintHint();
    },

    _paintHandle(selected) {
      const { handle, size } = this._boxes;
      const rect = !this._drag && this._isResizable(selected) && selected.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        this._place(handle.style, rect.right - 17, rect.bottom - 17, 32, 32);
      } else {
        handle.style.display = 'none';
      }
      if (rect && this._resize) {
        size.textContent = this._resize.size || this._getDefaultSize(selected) || '1x1';
        size.style.display = 'block';
        size.style.left = rect.left + 8 + 'px';
        size.style.top = rect.top + 8 + 'px';
      } else {
        size.style.display = 'none';
      }
    },

    _paintHint() {
      const { hint } = this._boxes;
      const { ATTRIBUTE } = cv.ui.manager.editor.visual.SourceMap;
      const page = this._getActivePage();
      const text = this.getEmptyHint();
      if (page && text && !page.querySelector(`:scope > [${ATTRIBUTE}]:not(cv-page)`)) {
        const rect = page.getBoundingClientRect();
        hint.textContent = text;
        hint.style.display = 'block';
        hint.style.left = rect.left + 'px';
        hint.style.top = rect.top + 40 + 'px';
        hint.style.width = rect.width + 'px';
      } else {
        hint.style.display = 'none';
      }
    },

    _paintBox(name, element) {
      const style = this._boxes[name].style;
      const rect = element && element.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        this._place(style, rect.left, rect.top, rect.width, rect.height);
      } else {
        style.display = 'none';
      }
    },

    _paintIndicator() {
      const indicator = this._boxes.indicator;
      const target = this._drag && this._drag.target;
      if (!target) {
        indicator.style.display = 'none';
        return;
      }
      indicator.classList.toggle('inside', target.position === 'inside');
      const rect = target.element.getBoundingClientRect();
      if (target.position === 'inside') {
        this._place(indicator.style, rect.left, rect.top, rect.width, rect.height);
      } else if (target.horizontal) {
        this._place(indicator.style, target.position === 'before' ? rect.left - 5 : rect.right + 1, rect.top, 4, rect.height);
      } else {
        this._place(indicator.style, rect.left, target.position === 'before' ? rect.top - 5 : rect.bottom + 1, rect.width, 4);
      }
    },

    _place(style, left, top, width, height) {
      style.display = 'block';
      style.left = left + 'px';
      style.top = top + 'px';
      style.width = width + 'px';
      style.height = height + 'px';
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    clearInterval(this.__readyTimer);
    this._cancelDrag();
    this._disconnectObservers();
    this._layer = null;
    this._boxes = null;
    this._selected = null;
    this._hovered = null;
    this._drag = null;
    this._resize = null;
    this.__resizable = null;
    this.__toggled = null;
  }
});
