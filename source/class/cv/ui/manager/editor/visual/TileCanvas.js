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
    move: 'qx.event.type.Data',

    /** The user pressed the shortcut of an action, data is the name of the action */
    action: 'qx.event.type.Data'
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    sourceMap: {
      check: 'cv.ui.manager.editor.visual.SourceMap',
      nullable: true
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

    // distance (in px) to the border of a group, where elements are dropped next to that group and not inside
    GROUP_EDGE: 10,

    // distance (in px) to the upper and lower border, where the page is scrolled while dragging
    SCROLL_EDGE: 40,

    LAYER_STYLE: `
      :host { position: fixed; inset: 0; z-index: 2147483647; outline: none; touch-action: none; user-select: none; }
      :host(.dragging) { cursor: grabbing; }
      :host(.dragging.forbidden) { cursor: not-allowed; }
      .box { position: fixed; display: none; box-sizing: border-box; pointer-events: none; border-radius: 6px; }
      .hover { border: 1px dashed #4ea1ff; }
      .selection { border: 2px solid #4ea1ff; }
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
    __readyTimer: null,
    __paintRequested: false,
    __resizeObserver: null,

    /**
     * Render a config
     * @param url {String} address of the visu
     */
    load(url) {
      this.unload();
      this.setSource(url);
    },

    unload() {
      clearInterval(this.__readyTimer);
      this._cancelDrag();
      if (this.__resizeObserver) {
        this.__resizeObserver.disconnect();
        this.__resizeObserver = null;
      }
      this._layer = null;
      this._boxes = null;
      this._selected = null;
      this._hovered = null;
      this.setSource('about:blank');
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
     * Move the rendered element to the position that the element has in the config.
     * @param node {Element}
     * @return {Boolean} false if that is not possible
     */
    syncPosition(node) {
      const element = this._findRendered(node);
      const parent = this._findRendered(node.parentNode);
      if (!element || !parent) {
        return false;
      }
      const oldParent = element.parentElement;
      let before = null;
      for (let next = node.nextElementSibling; next && !before; next = next.nextElementSibling) {
        const rendered = this._findRendered(next);
        if (rendered && rendered.parentElement === parent) {
          before = rendered;
        }
      }
      const QxConnector = this.getWindow().QxConnector;
      QxConnector.moving = true;
      try {
        parent.insertBefore(element, before);
      } finally {
        QxConnector.moving = false;
      }
      // cv-group only checks this once
      for (const group of [oldParent, parent]) {
        if (group.localName === 'cv-group') {
          group.classList.toggle('empty', !group.querySelector(':scope > *:not(summary)'));
        }
      }
      this._schedulePaint();
      return true;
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
          this._createLayer(this.getDocument());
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
      for (const name of ['hover', 'selection', 'indicator']) {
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

      const repaint = () => this._schedulePaint();
      doc.addEventListener('scroll', repaint, { capture: true, passive: true });
      doc.defaultView.addEventListener('resize', repaint);
      // an observer of this window reports errors ("ResizeObserver loop completed...") for elements inside of the iframe
      this.__resizeObserver = new doc.defaultView.ResizeObserver(repaint);
      for (const page of doc.querySelectorAll('cv-page')) {
        this.__resizeObserver.observe(page);
      }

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
        cv.ui.manager.editor.visual.SourceMap.isContainer(element) &&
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
     * Find the position where an element would be dropped
     * @param x {Number}
     * @param y {Number}
     * @param dragged {HTMLElement}
     * @return {Map|null} map with the keys element, position and horizontal
     */
    _findDropTarget(x, y, dragged) {
      const edge = cv.ui.manager.editor.visual.TileCanvas.GROUP_EDGE;
      let container = this._getActivePage();
      while (container) {
        const children = this._getEditableChildren(container);
        const child = children.find(child => this._contains(child, x, y));
        if (child === dragged) {
          return null;
        }
        if (!child) {
          return this._findNearest(container, children.filter(child => child !== dragged), x, y);
        }
        const rect = child.getBoundingClientRect();
        if (!this._isOpenContainer(child)) {
          return this._getSide(container, child, x, y);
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
      this._layer.focus();
      const element = this._hitTest(ev.clientX, ev.clientY);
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
      const drag = this._drag;
      if (!drag) {
        this._setHovered(this._hitTest(ev.clientX, ev.clientY));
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
      const target = this._findDropTarget(drag.x, drag.y, drag.element);
      const validator = this.getDropValidator();
      const allowed =
        !!target && (!validator || validator(drag.node, this._getNode(target.element), target.position));
      drag.target = allowed ? target : null;
      this._layer.classList.toggle('forbidden', !!target && !allowed);
      this._schedulePaint();
    },

    _onPointerUp() {
      const drag = this._drag;
      if (drag && drag.active && drag.target) {
        const data = {
          node: drag.node,
          target: this._getNode(drag.target.element),
          position: drag.target.position
        };
        this._cancelDrag();
        this.fireDataEvent('move', data);
      } else {
        this._cancelDrag();
      }
    },

    _cancelDrag() {
      const drag = this._drag;
      this._drag = null;
      if (drag && drag.active) {
        drag.element.style.opacity = drag.opacity;
        this._layer.classList.remove('dragging', 'forbidden');
        this._schedulePaint();
      }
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
      const step = drag.y < rect.top + edge ? -8 : drag.y > rect.bottom - edge ? 8 : 0;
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
     * Open or close a group in the preview, this does not change the config.
     * @param ev {MouseEvent}
     */
    _onDoubleClick(ev) {
      const element = this._hitTest(ev.clientX, ev.clientY);
      if (element && element.localName === 'cv-group' && element.querySelector(':scope > summary')) {
        if (element.hasAttribute('open')) {
          element.removeAttribute('open');
        } else {
          element.setAttribute('open', 'true');
        }
        this._schedulePaint();
      }
    },

    _onKeyDown(ev) {
      if (ev.key === 'Escape') {
        if (this._drag) {
          this._cancelDrag();
        } else {
          this.setSelected(null);
          this.fireDataEvent('select', null);
        }
        return;
      }
      // the shortcuts of the manager do not work when the iframe has the focus
      const action = (ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey
        ? { z: 'undo', y: 'redo', s: 'save' }[ev.key.toLowerCase()]
        : null;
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
    if (this.__resizeObserver) {
      this.__resizeObserver.disconnect();
      this.__resizeObserver = null;
    }
    this._layer = null;
    this._boxes = null;
    this._selected = null;
    this._hovered = null;
    this._drag = null;
  }
});
