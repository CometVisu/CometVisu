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
 * operated while editing. Only the selected widget can be operated: the layer has a hole there. What the widget sends
 * is only shown, it does not reach the backend unless the operation mode is 'live'. This class does not change the
 * config: it only tells the editor what the user wants to do and updates the rendered elements afterwards. All elements
 * in its public methods and events are config elements.
 *
 * @ignore(DOMRect)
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
    this.__sentBy = new WeakMap();
    this._editedPopups = [];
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
    menu: 'qx.event.type.Data',

    /**
     * The visu wants to show an error, data is a map with the keys topic, title, text and isActive. The last one is
     * false if the problem does not exist anymore.
     */
    message: 'qx.event.type.Data',

    /** A widget wants to show another page, data is the ID of the page */
    pageRequest: 'qx.event.type.Data'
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
     * Decides if an element has settings, the button to open them is only shown then. Gets the element as parameter
     */
    editValidator: {
      check: 'Function',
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
    },

    /**
     * Returns all values that are allowed for the size of an element, gets the element as parameter
     */
    sizeProvider: {
      check: 'Function',
      nullable: true
    },

    /**
     * What happens with the values that are sent by the selected widget: they are only shown ('test') or also sent to
     * the backend ('live')
     */
    operationMode: {
      check: ['test', 'live'],
      init: 'test',
      event: 'changeOperationMode',
      apply: '_applyOperationMode'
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
      d: 'duplicate',
      e: 'show-visu'
    },

    // distance (in px) to the border of a group, where elements are dropped next to that group and not inside
    GROUP_EDGE: 10,

    // distance (in px) to the upper and lower border, where the page is scrolled while dragging
    SCROLL_EDGE: 40,

    // time (in ms) between the selection of a widget and its operation, a double click must not operate it
    OPERATION_DELAY: 500,

    // values that are sent within this time (in ms) are shown together
    SENT_INTERVAL: 300,

    // components that send values
    CONTROLS: 'cv-button, cv-slider, cv-spinner, cv-select, cv-color',

    // areas and menus without content and values that have not been received would not be visible
    DOCUMENT_STYLE: `
      :is(body > header, body > footer, main > aside, :is(body > header, body > footer, main > aside) > nav):not(:has(> *)) {
        min-height: 40px; outline: 1px dashed #888; outline-offset: -4px;
      }
      cv-popup[data-cv-src]:not(:has(> [data-cv-src])) { min-height: 160px; }
      cv-value[data-cv-src] { min-width: 16px; min-height: 16px; }
      cv-value[data-cv-src] label.value:empty::before { content: '–'; }
      :is(h1, h2, h3, h4, p, label)[data-cv-src]:empty {
        min-width: 80px; min-height: 24px; outline: 1px dashed #888; outline-offset: -2px;
      }
      cv-dynamic[data-cv-src]:not(:has(> cv-ref[active] > *)) {
        display: flex; align-items: center; justify-content: center; box-sizing: border-box; width: 100%; min-height: 60px;
        padding: 8px; color: #999; font: 14px sans-serif; outline: 1px dashed #888; outline-offset: -4px;
      }
      cv-dynamic[data-cv-src]:not(:has(> cv-ref[active] > *))::before { content: var(--visual-editor-dynamic); }
      cv-dynamic[data-cv-hidden]:not(:has(> cv-ref[active] > *)) { opacity: 0.8 !important; }
      [data-cv-hidden]:not(cv-dynamic), cv-dynamic[data-cv-hidden] > cv-ref > * { opacity: 0.4 !important; }
    `,

    // the entries of a menu with the pages of the visu, those without a link only open their sub menu
    MENU_ENTRIES: '.link[data-page-id], .summary > p',

    LAYER_STYLE: `
      :host { position: fixed; inset: 0; z-index: 2147483647; outline: none; pointer-events: none; user-select: none; }
      .catcher { position: absolute; inset: 0; pointer-events: auto; touch-action: none; }
      :host(.dragging) { cursor: grabbing; }
      :host(.dragging.forbidden) { cursor: not-allowed; }
      :host(.resizing) { cursor: nwse-resize; }
      .box { position: fixed; display: none; box-sizing: border-box; pointer-events: none; border-radius: 6px; }
      .hover { border: 1px dashed #4ea1ff; }
      .selection { border: 2px solid #4ea1ff; }
      .selection.live { border-color: #ff9800; }
      .move { width: 28px; height: 28px; pointer-events: auto; cursor: grab; touch-action: none; border-radius: 50%;
        border: 2px solid #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5); background: #4ea1ff center / 18px no-repeat
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 2l4 4h-3v5h5V8l4 4-4 4v-3h-5v5h3l-4 4-4-4h3v-5H6v3l-4-4 4-4v3h5V6H8z'/%3E%3C/svg%3E"); }
      .edit { width: 28px; height: 28px; pointer-events: auto; cursor: pointer; border-radius: 50%; border: 2px solid #fff;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5); background: #4ea1ff center / 16px no-repeat
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z'/%3E%3C/svg%3E"); }
      .edit:hover { background-color: #7dbaff; }
      .sent { padding: 6px 10px; border-radius: 4px; background: #4ea1ff; color: #000; font: 14px sans-serif;
        max-width: calc(100% - 16px); overflow-wrap: anywhere; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5); }
      .sent.live { background: #ff9800; }
      .sent b { display: block; }
      .edit-popup { padding: 6px 12px; pointer-events: auto; cursor: pointer; border-radius: 4px; background: #4ea1ff;
        color: #000; font: 14px sans-serif; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5); }
      .handle { width: 32px; height: 32px; pointer-events: auto; cursor: nwse-resize; touch-action: none; }
      .handle::after { content: ''; position: absolute; left: 9px; top: 9px; width: 14px; height: 14px; box-sizing: border-box;
        border-radius: 50%; background: #4ea1ff; border: 2px solid #fff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5); }
      .size { padding: 4px 8px; border-radius: 4px; background: #4ea1ff; color: #000; font: 14px sans-serif; }
      .hint { padding: 20px; text-align: center; color: #888; font: 16px sans-serif; }
      .indicator { background: #37c871; border-radius: 2px; }
      .indicator.inside { background: rgba(55, 200, 113, 0.25); border: 2px solid #37c871; border-radius: 6px; }
    `,

    // the notifications of a user might contain this word too, their topic starts with "cv.state"
    ERROR_TOPICS: /^cv\.(?!state\.).*\berror\b/,

    /**
     * @param html {String|undefined} message of the visu
     * @return {String}
     */
    getPlainText(html) {
      const content = ('' + (html || '')).replace(/<br\s*\/?>|<div\b/gi, '\n$&');
      return new DOMParser().parseFromString(content, 'text/html').body.textContent.trim();
    },

    /**
     * @param holes {DOMRect[]} might overlap each other
     * @return {String} SVG path of a large area with holes, for the fill rule evenodd
     */
    getClipPath(holes) {
      const rects = holes.filter(({ width, height }) => width > 0 && height > 0);
      const edges = [...new Set(rects.flatMap(({ top, bottom }) => [top, bottom]))].sort((a, b) => a - b);
      let path = 'M0 0H100000V100000H0Z';
      // overlapping holes would be closed again, so they are split into rows
      edges.slice(1).forEach((bottom, i) => {
        const top = edges[i];
        let end = Number.NEGATIVE_INFINITY;
        rects
          .filter(rect => rect.top <= top && rect.bottom >= bottom)
          .sort((a, b) => a.left - b.left)
          .forEach(rect => {
            const left = Math.max(rect.left, end);
            if (rect.right > left) {
              path += `M${left} ${top}H${rect.right}V${bottom}H${left}Z`;
              end = rect.right;
            }
          });
      });
      return path;
    }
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
    // what should be shown, the source is changed to the page that has really been loaded
    __url: null,
    __readyTimer: null,
    __paintRequested: false,
    __resizeObserver: null,
    // waits for popups with a message
    __bodyObserver: null,
    // shows the messages of the visu
    __popupHandler: null,
    // elements that cannot be operated, although the visu can be used
    _inert: null,
    // waits for the entries of a list
    __entriesObserver: null,
    // the popup with the button to edit it
    __observedPopup: null,
    __styleObserver: null,
    // the widget that can be operated, map with the keys element, observer and tested
    _operation: null,
    __operationTimer: null,
    _pressed: false,
    // popups that are open because they or something in them is selected, the innermost one is the last
    _editedPopups: null,
    // the last values that have been sent, map with the keys time, live, connected and values
    _sent: null,
    // address elements => how their last value has been sent
    __sentBy: null,
    // true until the visu is ready or has failed
    __loading: false,

    /**
     * Render a config
     * @param url {String} address of the visu
     */
    load(url) {
      this.unload();
      this.__url = url;
      this.__loading = true;
      this.setSource(url);
    },

    _disconnectObservers() {
      for (const observer of [
        this.__resizeObserver,
        this.__styleObserver,
        this.__entriesObserver,
        this.__bodyObserver
      ]) {
        if (observer) {
          observer.disconnect();
        }
      }
      this.__resizeObserver = null;
      this.__observedPopup = null;
      this.__styleObserver = null;
      this.__entriesObserver = null;
      this.__bodyObserver = null;
    },

    unload() {
      clearInterval(this.__readyTimer);
      this.__url = null;
      this.__loading = false;
      this.__popupHandler = null;
      // not needed anymore, but it also stops everything that is still running
      this._selected = null;
      this._cancelDrag();
      this._stopOperation();
      this._disconnectObservers();
      this._editedPopups = [];
      this._layer = null;
      this._boxes = null;
      this._hovered = null;
      // the window of the old document does not paint anymore
      this.__paintRequested = false;
      this.setSource('about:blank');
    },

    _applySourceMap() {
      // another config has been loaded
      this.__toggled.clear();
    },

    _applyOperationMode() {
      // these values have been sent in the other mode
      this._sent = null;
      this._schedulePaint();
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
      this._observeEntries();
      this._updateEditedPopups();
      this._updateOperation();
      this._schedulePaint();
    },

    /**
     * Show the popups that contain the selected element, all others are closed
     */
    _updateEditedPopups() {
      if (!this._layer) {
        return;
      }
      const popups = [];
      for (let node = this._selected; node && node.nodeType === Node.ELEMENT_NODE; node = node.parentNode) {
        const element = node.nodeName === 'cv-popup' && this._findRendered(node);
        if (element) {
          popups.unshift(element);
        }
      }
      const isSame =
        popups.length === this._editedPopups.length && popups.every((popup, i) => popup === this._editedPopups[i]);
      if (isSame && popups.every(popup => popup.hasAttribute('open'))) {
        return;
      }
      if (popups.length > 0) {
        // it might be the popup that has been opened by the user
        this._stopOperation();
      }
      this._closeEditedPopups();
      const getInstance = popup => (typeof popup.getInstance === 'function' ? popup.getInstance() : null);
      for (const popup of popups) {
        const instance = getInstance(popup);
        if (instance) {
          instance.open();
          if (instance._autoCloseTimer) {
            instance._autoCloseTimer.stop();
          }
        } else {
          popup.setAttribute('open', '');
        }
      }
      this._editedPopups = popups;
      // the size changes when the content has been rendered
      popups.forEach(popup => this.__resizeObserver.observe(popup));
    },

    _closeEditedPopups() {
      const popups = this._editedPopups;
      this._editedPopups = [];
      popups.forEach(popup => this.__resizeObserver && this.__resizeObserver.unobserve(popup));
      // modal popups return to the element they belong to
      popups.reverse().forEach(popup => popup.dispatchEvent(new (this.getWindow().CustomEvent)('close')));
    },

    /**
     * @return {HTMLElement|null} the popup that is edited
     */
    _getEditedPopup() {
      return this._editedPopups[this._editedPopups.length - 1] || null;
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
        (this._getShownContent(element)[0] || element).scrollIntoView({ block: 'nearest', behavior: 'instant' });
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
      this._updateEditedPopups();
      this._updateOperation();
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
      if (this._editedPopups.some(popup => !popup.contains(element))) {
        // a modal popup of this element would stay where it is
        this._closeEditedPopups();
      }
      const newElement = this._render(node);
      element.replaceWith(newElement);
      this._afterRender(node, newElement);
      this._hovered = null;
      this._observeEntries();
      this._updateEditedPopups();
      this._updateOperation();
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
     * Creates the HTML element for a config element, in the same way as the tile structure does it for the whole
     * config.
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
        if (this.__url) {
          // The visu was still loading when it should be loaded again. The browser only opened the empty page then.
          this.setSource(this.__url);
        }
        return;
      }
      // the visu continues to load its parts and the config after the load event
      const start = Date.now();
      this.__popupHandler = null;
      this._interceptMessages(this.getWindow());
      this.__readyTimer = setInterval(() => {
        this._interceptMessages(this.getWindow());
        if (this._isRendered()) {
          clearInterval(this.__readyTimer);
          this.__loading = false;
          if (!this._isOwnContent()) {
            this.fireEvent('failed');
            return;
          }
          this._createLayer(this.getDocument());
          this._applyToggled();
          this.fireEvent('ready');
        } else if (Date.now() - start > cv.ui.manager.editor.visual.TileCanvas.READY_TIMEOUT) {
          clearInterval(this.__readyTimer);
          this.__loading = false;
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
      // the visu might have reloaded itself
      clearTimeout(this.__operationTimer);
      this._operation = null;
      this._sent = null;
      this._inert = [];

      const layer = doc.createElement('div');
      layer.id = 'visual-editor-layer';
      layer.tabIndex = -1;
      const root = layer.attachShadow({ mode: 'open' });
      const catcher = doc.createElement('div');
      catcher.className = 'catcher';
      const style = doc.createElement('style');
      style.textContent = cv.ui.manager.editor.visual.TileCanvas.LAYER_STYLE;
      root.append(style, catcher);
      this._boxes = {};
      for (const name of [
        'hover',
        'selection',
        'indicator',
        'hint',
        'size',
        'handle',
        'move',
        'edit',
        'edit-popup',
        'sent'
      ]) {
        const box = doc.createElement('div');
        box.className = 'box ' + name;
        root.appendChild(box);
        this._boxes[name] = box;
      }
      this._boxes.sent.setAttribute('role', 'status');
      this._boxes['edit-popup'].textContent = this.tr('Edit the popup').toString();
      this._boxes.edit.setAttribute('role', 'button');
      this._boxes.edit.title = this.tr('Edit').toString();
      // not before the button is released, the preview would get the focus back otherwise
      this._boxes.edit.addEventListener('click', () => this.fireDataEvent('action', 'edit'));
      this._boxes.edit.addEventListener('dblclick', ev => ev.stopPropagation());
      this._editedPopups = [];
      this._boxes.catcher = catcher;
      this._layer = layer;
      this.__paintRequested = false;
      this._pressed = false;

      layer.addEventListener('pointerdown', ev => this._onPointerDown(ev));
      layer.addEventListener('pointermove', ev => this._onPointerMove(ev));
      layer.addEventListener('pointerup', ev => {
        // modal popups are closed when the button is released anywhere else in the document
        ev.stopPropagation();
        this._onPointerUp(ev);
      });
      layer.addEventListener('pointercancel', () => {
        this._pressed = false;
        this._cancelDrag();
      });
      layer.addEventListener('pointerleave', () => this._setHovered(null));
      layer.addEventListener('dblclick', ev => this._onDoubleClick(ev));
      layer.addEventListener('wheel', ev => this._onWheel(ev), { passive: false });
      layer.addEventListener('keydown', ev => this._onKeyDown(ev));
      layer.addEventListener('contextmenu', ev => this._onContextMenu(ev));

      const repaint = () => this._schedulePaint();
      doc.addEventListener('scroll', repaint, { capture: true, passive: true });
      // e.g. when a popup is opened
      doc.addEventListener('transitionend', repaint, true);
      doc.addEventListener('animationend', repaint, true);
      doc.addEventListener('keydown', ev => this._onWidgetKeyDown(ev), true);
      doc.addEventListener('contextmenu', ev => this._onWidgetContextMenu(ev), true);
      doc.addEventListener('sendState', ev => this._onSendState(ev), true);
      this._interceptWrites(doc.defaultView);
      this._interceptVisibility(doc.defaultView);
      doc.defaultView.addEventListener('resize', repaint);
      // an observer of this window reports errors ("ResizeObserver loop completed...") for elements inside of the
      // iframe
      this.__resizeObserver = new doc.defaultView.ResizeObserver(repaint);
      for (const element of [...doc.querySelectorAll('cv-page'), ...this._getAreas()]) {
        this.__resizeObserver.observe(element);
      }
      // the visu changes the size of the tiles after the window has been resized, that does not affect the pages
      this.__styleObserver = new doc.defaultView.MutationObserver(repaint);
      this.__styleObserver.observe(doc.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });

      this.__bodyObserver = new doc.defaultView.MutationObserver(repaint);
      this.__bodyObserver.observe(doc.body, { childList: true });

      const documentStyle = doc.createElement('style');
      const dynamicText = this.tr('Dynamic content: nothing is shown for the current value');
      documentStyle.textContent =
        `cv-dynamic { --visual-editor-dynamic: ${JSON.stringify('' + dynamicText)}; }` +
        cv.ui.manager.editor.visual.TileCanvas.DOCUMENT_STYLE;
      doc.head.appendChild(documentStyle);

      // outside of the body, because everything in there is inert
      doc.documentElement.appendChild(layer);

      // The blocker of the iframe widget covers the iframe after it has been excluded, although its display style
      // is already set to none. It has to be changed first, otherwise release() does nothing and the first click is
      // lost.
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
      if (SourceMap.isEntry(node)) {
        const list = this._findRendered(node.parentNode.parentNode);
        // the list creates its entries later, and it might not show all of them
        return (list && this._getEntries(list).find(entry => this._getEntryNode(entry) === node)) || list;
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
      if (element && element.matches(cv.ui.manager.editor.visual.TileCanvas.MENU_ENTRIES)) {
        return this._getNode(this._getMenuEntryPage(element));
      }
      if (this._isEntry(element)) {
        return this._getEntryNode(element);
      }
      return element
        ? this.getSourceMap().getNode(element.getAttribute(cv.ui.manager.editor.visual.SourceMap.ATTRIBUTE))
        : null;
    },

    _getActivePage() {
      const { SourceMap } = cv.ui.manager.editor.visual;
      return this.getDocument().querySelector(`main cv-page.active[${SourceMap.ATTRIBUTE}]`);
    },

    /**
     * @return {HTMLElement[]} the header, the footer and the sidebars
     */
    _getAreas() {
      const { SourceMap } = cv.ui.manager.editor.visual;
      const selector = ['body > header', 'body > footer', 'main > aside'].map(
        name => `${name}[${SourceMap.ATTRIBUTE}]`
      );
      return Array.from(this.getDocument().querySelectorAll(selector.join(', ')));
    },

    /**
     * @param x {Number}
     * @param y {Number}
     * @return {HTMLElement|null} the area at this position, they are in front of the pages
     */
    _getAreaAt(x, y) {
      return this._getAreas().find(area => this._isHit(area, x, y)) || null;
    },

    /**
     * @param x {Number}
     * @param y {Number}
     * @return {HTMLElement|null} the element that contains everything that can be edited at this position: the popup
     *   that is edited, one of the areas, a widget that is not on a page, or the current page
     */
    _getRootAt(x, y) {
      const popup = this._getEditedPopup();
      if (popup) {
        return this._contains(popup, x, y) ? popup : null;
      }
      const main = this.getDocument().querySelector('main');
      const loose = main
        ? this._getEditableChildren(main).filter(child => child.localName !== 'aside')
        : [];
      return (
        this._getAreaAt(x, y) || loose.find(child => this._contains(child, x, y)) || this._getActivePage()
      );
    },

    /**
     * @param element {HTMLElement}
     * @return {Boolean} true if it might be smaller than its content, e.g. a menu that floats above the page
     */
    _isWrapper(element) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      return SourceMap.isArea(element) || SourceMap.isNavigation(element);
    },

    /**
     * @param element {HTMLElement}
     * @param x {Number}
     * @param y {Number}
     * @return {Boolean} true if the element or something editable in it is at this position
     */
    _isHit(element, x, y) {
      return (
        this._contains(element, x, y) ||
        (this._isWrapper(element) && this._getEditableChildren(element).some(child => this._isHit(child, x, y)))
      );
    },

    /**
     * @param menu {HTMLElement}
     * @param x {Number}
     * @param y {Number}
     * @return {HTMLElement|null} entry of a page
     */
    _getMenuEntryAt(menu, x, y) {
      const entries = Array.from(menu.querySelectorAll(cv.ui.manager.editor.visual.TileCanvas.MENU_ENTRIES));
      return entries.find(entry => entry.getClientRects().length > 0 && this._contains(entry, x, y)) || null;
    },

    /**
     * @param entry {HTMLElement} entry of a menu
     * @return {HTMLElement|null} the page it belongs to
     */
    _getMenuEntryPage(entry) {
      const find = link =>
        Array.from(this.getDocument().querySelectorAll('main cv-page')).find(page => page.id === link.dataset.pageId);
      if (entry.dataset.pageId) {
        return find(entry) || null;
      }
      // it has no ID, but its sub pages do
      const link = entry.closest('.details').querySelector('.link[data-page-id]');
      const page = link && find(link);
      return page ? page.parentElement.closest('cv-page') : null;
    },

    /**
     * @param container {HTMLElement} rendered page, group or area
     * @return {HTMLElement[]} all visible elements in it, that can be edited
     */
    _getEditableChildren(container) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      return Array.from(container.children).filter(child => {
        if (!child.hasAttribute(SourceMap.ATTRIBUTE) || ['cv-page', 'cv-popup'].includes(child.localName)) {
          return false;
        }
        const rect = this._getRect(child);
        return (
          (rect.width > 0 && rect.height > 0) || (this._isWrapper(child) && this._getEditableChildren(child).length > 0)
        );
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
      const content = this._getShownContent(element);
      return (content.length > 0 ? content : [element])
        .map(elem => elem.getBoundingClientRect())
        .some(rect => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom);
    },

    /**
     * A cv-dynamic has no box of its own, only the copies of other elements it shows are visible
     * @param element {HTMLElement}
     * @return {HTMLElement[]} the visible copies, empty for all other elements
     */
    _getShownContent(element) {
      return element.localName === 'cv-dynamic'
        ? Array.from(element.querySelectorAll(':scope > cv-ref[active] > *')).filter(
            child => child.getClientRects().length > 0
          )
        : [];
    },

    /**
     * @param element {HTMLElement}
     * @return {DOMRect} the area in which the element is visible
     */
    _getRect(element) {
      const rects = this._getShownContent(element).map(child => child.getBoundingClientRect());
      if (rects.length === 0) {
        return element.getBoundingClientRect();
      }
      const left = Math.min(...rects.map(rect => rect.left));
      const top = Math.min(...rects.map(rect => rect.top));
      const right = Math.max(...rects.map(rect => rect.right));
      const bottom = Math.max(...rects.map(rect => rect.bottom));
      return new DOMRect(left, top, right - left, bottom - top);
    },

    /**
     * @param element {HTMLElement}
     * @return {DOMRect} the area of the frame around the element. Parts of a tile get the same one as in the wizards,
     *   it also contains what is outside of their box, e.g. the label of a button.
     */
    _getFrame(element) {
      const { SourceMap, WidgetPreview } = cv.ui.manager.editor.visual;
      const isPart =
        element.matches('cv-tile *, cv-group > summary *') &&
        !element.hasAttribute('data-row') &&
        !SourceMap.hasEditableChildren(element) &&
        this._getShownContent(element).length === 0;
      const frame = isPart ? WidgetPreview.getFrame(element) : null;
      return frame
        ? new DOMRect(frame.left, frame.top, frame.right - frame.left, frame.bottom - frame.top)
        : this._getRect(element);
    },

    /**
     * Find the innermost element at this position
     * @param x {Number}
     * @param y {Number}
     * @return {HTMLElement|null}
     */
    _hitTest(x, y) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      let found = this._getRootAt(x, y);
      let next = found;
      while (next) {
        found = next;
        const children = SourceMap.hasEditableChildren(found) ? this._getEditableChildren(found) : [];
        const isOpen = this._isOpenContainer(found);
        next = children.find(child => (isOpen || SourceMap.isSummary(child)) && this._isHit(child, x, y));
      }
      const button = found && SourceMap.hasEditableChildren(found) ? this._getButtonByLabel(found, x, y) : null;
      if (button) {
        return button;
      }
      // the title bar stands for its group, only what is in it can be selected
      return found && SourceMap.isSummary(found) ? found.parentElement : found;
    },

    /**
     * The label of a button is below its box, and might even be outside of its row
     * @param container {HTMLElement} innermost element at this position
     * @param x {Number}
     * @param y {Number}
     * @return {HTMLElement|null} button whose label is at this position
     */
    _getButtonByLabel(container, x, y) {
      const { ATTRIBUTE } = cv.ui.manager.editor.visual.SourceMap;
      const scope = container.closest('cv-tile, cv-group > summary');
      const labels = scope ? Array.from(scope.querySelectorAll(`cv-button[${ATTRIBUTE}] > label.button-label`)) : [];
      const label = labels.find(elem => elem.getClientRects().length > 0 && this._contains(elem, x, y));
      return label ? label.parentElement : null;
    },

    /**
     * Find the element that is selected by a click at this position. The widgets inside of a widget pair are selected
     * with a second click, the first one selects the whole pair. The entries of a menu select their page, the menu
     * itself is selected with a second click.
     * @param x {Number}
     * @param y {Number}
     * @param keepPage {Boolean?} true if the entry of the selected page should not select the menu
     * @return {HTMLElement|null} might also be the entry of a menu, see {@link #_getNode}
     */
    _findSelectable(x, y, keepPage) {
      const element = this._findSelectableElement(x, y, keepPage);
      const selected = this._findRendered(this._selected);
      // the first click selects the list, the second one its entry
      return (
        (element && element.localName === 'cv-list' && element.contains(selected) && this._getEntryAt(element, x, y)) ||
        element
      );
    },

    /**
     * @param list {Element} rendered cv-list
     * @return {Element[]} what is shown for the entries that are defined in the config
     */
    _getEntries(list) {
      const entries = cv.ui.manager.editor.visual.SourceMap.getEntries(this._getNode(list));
      return entries.length > 0
        ? Array.from(list.querySelectorAll('[data-row]')).filter(
            entry => entry.closest('cv-list') === list && entry.$$model && !!entries[entry.$$model.index]
          )
        : [];
    },

    _isEntry(element) {
      return !!element && element.hasAttribute('data-row') && !!this._getEntryNode(element);
    },

    /**
     * @param element {Element} rendered entry of a list
     * @return {Element|null} its cv-data in the config
     */
    _getEntryNode(element) {
      const list = element.closest('cv-list');
      const entries = list ? cv.ui.manager.editor.visual.SourceMap.getEntries(this._getNode(list)) : [];
      // the position in the list is a different one if it is sorted
      return (element.$$model && entries[element.$$model.index]) || null;
    },

    _getEntryAt(list, x, y) {
      return this._getEntries(list).find(entry => this._contains(entry, x, y)) || null;
    },

    // Lists create the elements of their entries some time after they have been rendered, and again with every change.
    // The content of a cv-dynamic changes with its value.
    _observeEntries() {
      if (this.__entriesObserver) {
        this.__entriesObserver.disconnect();
        this.__entriesObserver = null;
      }
      const isEntry = !!this._selected && cv.ui.manager.editor.visual.SourceMap.isEntry(this._selected);
      const isDynamic = !!this._selected && this._selected.nodeName === 'cv-dynamic';
      const list =
        isEntry || isDynamic
          ? this._findRendered(isEntry ? this._selected.parentNode.parentNode : this._selected)
          : null;
      if (list) {
        this.__entriesObserver = new (this.getWindow().MutationObserver)(() => {
          this._updateOperation();
          this._schedulePaint();
        });
        this.__entriesObserver.observe(list, { childList: true, subtree: true });
      }
    },

    _findSelectableElement(x, y, keepPage) {
      const element = this._hitTest(x, y);
      if (element && element.localName === 'cv-menu') {
        const entry = this._getMenuEntryAt(element, x, y);
        const page = entry && this._getNode(entry);
        return page && (keepPage || page !== this._selected) ? entry : element;
      }
      const { SourceMap } = cv.ui.manager.editor.visual;
      let outer = element;
      while (
        outer &&
        outer.parentElement &&
        SourceMap.isComposed(outer.parentElement) &&
        outer.parentElement.hasAttribute(SourceMap.ATTRIBUTE)
      ) {
        outer = outer.parentElement;
      }
      const selected = this._findRendered(this._selected);
      return selected && outer && outer.contains(selected) ? element : outer;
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
      const { SourceMap } = cv.ui.manager.editor.visual;
      if (this._isEntry(dragged)) {
        // it can only change its place in the list
        const list = dragged.closest('cv-list');
        const target = this._contains(list, x, y) ? this._findNearest(list, this._getEntries(list), x, y) : null;
        return target && target.element !== dragged ? target : null;
      }
      let container = this._getRootAt(x, y);
      if (container && !SourceMap.hasEditableChildren(container)) {
        return this._getSide(container.parentElement, container, x, y);
      }
      while (container) {
        const children = this._getEditableChildren(container).filter(
          child => !SourceMap.isSummary(child) || this._isAllowedInSummary(child, dragged)
        );
        const child = children.find(child => this._isHit(child, x, y));
        if (child && child === dragged) {
          return null;
        }
        if (!child) {
          return this._findNearest(container, children.filter(child => child !== dragged), x, y);
        }
        const rect = this._getRect(child);
        const isComposed = SourceMap.isComposed(child);
        if (isComposed && this._isForContentOf(container, child, x, y, dragged)) {
          if (dragged && child.contains(dragged) && this._isHit(dragged, x, y)) {
            return null;
          }
          return this._findPlaceInside(child, x, y, dragged) || this._getSide(container, child, x, y);
        }
        // the widgets of a widget pair can only change their places with each other
        if (SourceMap.isSummary(child)) {
          container = child;
          continue;
        }
        if (this._isClosedWithSummary(child, x, y, dragged)) {
          container = child;
          continue;
        }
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

    /**
     * Decides if an element is dropped in a tile, or next to the widget the tile belongs to
     * @param container {HTMLElement} element that contains the widget
     * @param widget {HTMLElement} widget that consists of other elements
     * @param x {Number}
     * @param y {Number}
     * @param dragged {HTMLElement|null} null for something that is not rendered yet
     * @return {Boolean} true for parts of a tile or title bar, and for new elements that cannot be next to the widget
     */
    _isForContentOf(container, widget, x, y, dragged) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      const parent = dragged && dragged.parentElement;
      if (parent && !SourceMap.isPair(parent) && (SourceMap.isComposed(parent) || SourceMap.isSummary(parent))) {
        return true;
      }
      return !dragged && !!this._drag && !this._isDropAllowed(this._getSide(container, widget, x, y));
    },

    /**
     * Find the position in a tile or one of its rows
     * @param container {HTMLElement} widget, tile or row
     * @param x {Number}
     * @param y {Number}
     * @param dragged {HTMLElement|null}
     * @return {Map|null} see {@link #_findDropTarget}, null if the element cannot be dropped in there
     */
    _findPlaceInside(container, x, y, dragged) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      const children = this._getEditableChildren(container).filter(child => child !== dragged);
      const hit = children.find(child => this._isHit(child, x, y));
      if (hit && SourceMap.isComposed(hit)) {
        const target = this._findPlaceInside(hit, x, y, dragged);
        if (target || (dragged && hit.contains(dragged))) {
          return target;
        }
      }
      const nearest = this._findNearest(container, children, x, y);
      if (this._isDropAllowed(nearest)) {
        return nearest;
      }
      // e.g. a widget only contains its tile, so everything near the tile belongs in there
      return !hit && nearest.element !== container && SourceMap.isComposed(nearest.element)
        ? this._findPlaceInside(nearest.element, x, y, dragged)
        : null;
    },

    /**
     * @param target {Map} see {@link #_findDropTarget}
     * @return {Boolean} true if the editor allows to drop the dragged element there
     */
    _isDropAllowed(target) {
      const validator = this.getDropValidator();
      return !validator || (!!this._drag && validator(this._drag.node, this._getNode(target.element), target.position));
    },

    /**
     * Only small elements like buttons fit in the title bar of a group, everything else is dropped in the group
     * @param summary {HTMLElement}
     * @param dragged {HTMLElement|null}
     * @return {Boolean}
     */
    _isAllowedInSummary(summary, dragged) {
      if (dragged && summary.contains(dragged)) {
        return true;
      }
      const validator = this.getDropValidator();
      return !!validator && !!this._drag && validator(this._drag.node, this._getNode(summary), 'inside');
    },

    _isClosedWithSummary(group, x, y, dragged) {
      if (group.localName !== 'cv-group' || group.hasAttribute('open')) {
        return false;
      }
      const { SourceMap } = cv.ui.manager.editor.visual;
      return this._getEditableChildren(group).some(
        child => SourceMap.isSummary(child) && this._contains(child, x, y) && this._isAllowedInSummary(child, dragged)
      );
    },

    _findNearest(container, children, x, y) {
      let nearest = null;
      let distance = Number.POSITIVE_INFINITY;
      for (const child of children) {
        const rect = this._getRect(child);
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
      const rect = this._getRect(element);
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
      if (ev.composedPath()[0] === this._boxes.edit) {
        return;
      }
      if (ev.composedPath()[0] === this._boxes['edit-popup']) {
        this._select(this._getNode(this._getMarkedPopup()));
        return;
      }
      if (this._operation && this._getPopups().length > 0) {
        // a click next to a popup closes it
        this._closePopups();
        return;
      }
      const editedPopup = this._getEditedPopup();
      const isControl = [this._boxes.handle, this._boxes.move].includes(ev.composedPath()[0]);
      if (editedPopup && !isControl && !this._contains(editedPopup, ev.clientX, ev.clientY)) {
        this._select(this._getOwner(this._getNode(editedPopup)));
        return;
      }
      this._pressed = true;
      // all events until the button is released belong to the layer, even if the widget can be operated by then
      this._layer.setPointerCapture(ev.pointerId);
      // the user might have changed something in another input field, that is applied now
      this._layer.focus();
      if (ev.composedPath()[0] === this._boxes.handle) {
        this._startResize(ev);
        return;
      }
      const isMove = ev.composedPath()[0] === this._boxes.move;
      const element = isMove ? this._findRendered(this._selected) : this._findSelectable(ev.clientX, ev.clientY);
      const node = this._getNode(element);
      if (isMove) {
        this._stopOperation();
      } else {
        this.setSelected(node);
        this.fireDataEvent('select', node);
      }
      if (this._canDrag(node, element)) {
        this._drag = { node, element, startX: ev.clientX, startY: ev.clientY, active: false, target: null };
      }
    },

    /**
     * @param node {Element|null} config element
     * @param element {Element|null} rendered element
     * @return {Boolean} true if it can be moved and there is a place for it
     */
    _canDrag(node, element) {
      if (!node || !element) {
        return false;
      }
      const popup = this._getEditedPopup();
      if (popup && element.parentElement === popup && this._getEditableChildren(popup).length === 1) {
        // everything outside of the popup is covered, and it would look as if the popup itself could be moved
        return false;
      }
      if (cv.ui.manager.editor.visual.SourceMap.isEntry(node)) {
        const list = this._isEntry(element) && element.closest('cv-list');
        if (!list || this._getEntries(list).length < 2) {
          return false;
        }
      }
      const validator = this.getDragValidator();
      return !validator || validator(node);
    },

    _select(node) {
      this.setSelected(node);
      this.fireDataEvent('select', node);
    },

    /**
     * @param node {Element} config element
     * @return {Element|null} the element around it that can be selected
     */
    _getOwner(node) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      for (let parent = node.parentNode; parent && parent.nodeType === Node.ELEMENT_NODE; parent = parent.parentNode) {
        if (SourceMap.isEditable(parent)) {
          return parent;
        }
      }
      return null;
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
      const allowed = !!target && this._isDropAllowed(target);
      drag.target = allowed ? target : null;
      this._layer.classList.toggle('forbidden', !!target && !allowed);
      this._schedulePaint();
    },

    _onPointerUp() {
      this._pressed = false;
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
      this._updateOperation();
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
        this._stopOperation();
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
      this._stopOperation();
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
      const step =
        drag.outside || this._getAreaAt(drag.x, drag.y)
          ? 0
          : drag.y < rect.top + edge
            ? -8
            : drag.y > rect.bottom - edge
              ? 8
              : 0;
      if (step) {
        this._scroll(this._getEditedPopup() || this._getActivePage(), 0, step);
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
      const node = this._getNode(this._findSelectable(ev.clientX, ev.clientY, true));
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
        } else if (this._operation && this._getPopups().length > 0) {
          this._closePopups();
        } else {
          // from a widget in a widget pair to the pair
          const parent = this._selected && this._selected.parentNode;
          const { SourceMap } = cv.ui.manager.editor.visual;
          const isPart = parent && (SourceMap.isComposed(parent) || SourceMap.isEntry(this._selected));
          // the content of a popup leads to the popup and from there to its widget
          this._select(isPart || this._getEditedPopup() ? this._getOwner(this._selected) : null);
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
      OPERATE THE SELECTED WIDGET
    ***********************************************
    */

    /**
     * @param element {HTMLElement|null} rendered element
     * @return {Boolean} true if it can send a value or open a popup
     */
    _isOperable(element) {
      const { SourceMap, TileCanvas } = cv.ui.manager.editor.visual;
      // the content of a cv-dynamic is operated where it comes from
      if (!element || ['cv-page', 'cv-dynamic'].includes(element.localName) || SourceMap.hasEditableChildren(element)) {
        return false;
      }
      if (SourceMap.getEntries(this._getNode(element)).length > 0) {
        // its entries are selected with the next click, and then they can be operated
        return false;
      }
      return (
        !!element.querySelector('cv-popup') ||
        Array.from(element.querySelectorAll('cv-address')).some(
          address =>
            address.getAttribute('mode') !== 'read' &&
            // placeholder of the templates
            !['', '-'].includes(address.textContent.trim()) &&
            !!address.closest(TileCanvas.CONTROLS)
        )
      );
    },

    /**
     * Has to be called when another element is selected or rendered
     */
    _updateOperation() {
      const element = this._findRendered(this._selected);
      if (this._operation && this._operation.element === element && !this._drag && !this._resize) {
        return;
      }
      this._stopOperation();
      if (element) {
        this.__operationTimer = setTimeout(
          () => this._startOperation(),
          cv.ui.manager.editor.visual.TileCanvas.OPERATION_DELAY
        );
      }
    },

    _startOperation() {
      const element = this._findRendered(this._selected);
      // it is called again when the pointer is released
      if (this._operation || this._pressed || this._drag || this._resize || !this._isOperable(element)) {
        return;
      }
      const observer = new (this.getWindow().MutationObserver)(() => this._schedulePaint());
      observer.observe(element, { subtree: true, attributes: true, attributeFilter: ['class', 'open', 'style'] });
      // modal popups are moved to the body
      observer.observe(this.getDocument().body, { childList: true });
      this._operation = { element, observer, tested: false };
      this._hovered = null;
      this._schedulePaint();
    },

    _stopOperation() {
      clearTimeout(this.__operationTimer);
      const operation = this._operation;
      if (!operation) {
        return;
      }
      operation.observer.disconnect();
      if (!this.getDocument()) {
        // the iframe has already been removed
        this._operation = null;
        return;
      }
      this._closePopups();
      this._operation = null;
      this._sent = null;
      this._resetOperable();
      if (operation.tested) {
        this._restoreValues(operation.element);
      }
      this._schedulePaint();
    },

    /**
     * Show the values of the backend again, e.g. after a slider has been moved in the test mode
     * @param element {HTMLElement}
     */
    _restoreValues(element) {
      for (const address of element.querySelectorAll('cv-address')) {
        // these would open the popup
        if (address.parentElement.localName !== 'cv-popup' && typeof address.getInstance === 'function') {
          const instance = address.getInstance();
          if (instance && instance.isRead()) {
            instance.resend();
          }
        }
      }
    },

    /**
     * @return {HTMLElement[]} open popups of the operated widget
     */
    _getPopups() {
      const { element } = this._operation;
      return Array.from(this.getDocument().querySelectorAll('cv-popup[open]')).filter(
        popup =>
          !this._editedPopups.includes(popup) &&
          (element.contains(popup) || popup.parentElement === popup.ownerDocument.body)
      );
    },

    /**
     * @return {HTMLElement|null} popup that has been opened by the operated widget and is part of the config
     */
    _getMarkedPopup() {
      const { ATTRIBUTE } = cv.ui.manager.editor.visual.SourceMap;
      return (this._operation && this._getPopups().reverse().find(popup => popup.hasAttribute(ATTRIBUTE))) || null;
    },

    _closePopups() {
      const { element } = this._operation;
      const popups = this._getPopups();
      if ([element, ...popups].some(elem => elem.querySelector('.popup.open'))) {
        // the list of a cv-select is closed by a click anywhere else
        this.getDocument().body.click();
      }
      popups.forEach(popup => popup.dispatchEvent(new (this.getWindow().CustomEvent)('close')));
      this._schedulePaint();
    },

    /**
     * Everything else must not get the focus
     * @param elements {HTMLElement[]}
     */
    _setOperable(elements) {
      const inert = [];
      const visit = parent => {
        for (const child of parent.children) {
          if (!elements.includes(child)) {
            if (elements.some(element => child.contains(element))) {
              visit(child);
            } else {
              inert.push(child);
            }
          }
        }
      };
      const { body } = this.getDocument();
      visit(body);
      this._inert.filter(elem => !inert.includes(elem)).forEach(elem => (elem.inert = false));
      inert.forEach(elem => (elem.inert = true));
      this._inert = inert;
      body.inert = false;
    },

    _resetOperable() {
      this._inert.forEach(elem => (elem.inert = false));
      this._inert = [];
      this.getDocument().body.inert = true;
      this._boxes.catcher.style.clipPath = '';
    },

    /**
     * @return {HTMLElement[]} messages of the visu and questions, they can always be operated
     */
    _getDialogs() {
      return Array.from(this.getDocument().querySelectorAll('body > .popup_background'));
    },

    /**
     * The popups of the visu for its errors cannot be closed, and they cover everything. The editor shows them
     * somewhere else.
     * @param win {Window|null}
     */
    _interceptMessages(win) {
      const handler = win && win.cv && win.cv.ui && win.cv.ui.PopupHandler;
      if (!handler || handler === this.__popupHandler) {
        return;
      }
      this.__popupHandler = handler;
      const { TileCanvas } = cv.ui.manager.editor.visual;
      const send = (topic, title, html, isActive) => {
        // the visu might already have been replaced
        if (!this.isDisposed() && handler === this.__popupHandler) {
          this.fireDataEvent('message', {
            topic,
            title: '' + (title || ''),
            text: TileCanvas.getPlainText(html),
            isActive
          });
        }
      };
      const handleMessage = handler.handleMessage;
      handler.handleMessage = (message, config) => {
        // some of them are sent directly to the popup, without the settings of their topic
        if (config.type === 'error' || TileCanvas.ERROR_TOPICS.test(message.topic)) {
          const isActive = win.cv.core.notifications.Router.evaluateCondition(message);
          send(message.topic || 'error', message.title, message.message, isActive);
        } else {
          handleMessage.call(handler, message, config);
        }
      };
      // the visu starts earlier than the editor can listen to it
      for (const type of ['error', 'unknown']) {
        const popup = handler.popups[type];
        const element = popup && popup.getCurrentDomElement();
        if (element) {
          const getContent = selector => (element.querySelector(selector) || { innerHTML: '' }).innerHTML;
          send(type, TileCanvas.getPlainText(getContent('.head')), getContent('.main .message'), true);
          popup.close();
        }
      }
    },

    /**
     * The shortcuts of the editor also work when something in the operated widget has the focus
     * @param ev {KeyboardEvent}
     */
    _onWidgetKeyDown(ev) {
      if (!this._operation || ev.target === this._layer) {
        return;
      }
      const isInput = ev.target.matches('textarea, input:not([type="range"])');
      const { CTRL_KEYS } = cv.ui.manager.editor.visual.TileCanvas;
      const action = (ev.ctrlKey || ev.metaKey) && CTRL_KEYS[ev.key.toLowerCase()];
      const isShortcut = ev.key === 'Delete' || !!action;
      // a text field needs the other ones itself
      if (ev.key === 'Escape' || action === 'show-visu' || (isShortcut && !isInput)) {
        this._layer.focus();
        this._onKeyDown(ev);
      }
    },

    _onWidgetContextMenu(ev) {
      if (this._operation && ev.target !== this._layer) {
        ev.stopPropagation();
        if (this._getPopups().length > 0) {
          ev.preventDefault();
        } else {
          this._onContextMenu(ev);
        }
      }
    },

    /**
     * Elements can be hidden by the value of an address (target show-exclude or show-hide). They are still shown here,
     * nobody could select them otherwise.
     * @param win {Window}
     */
    _interceptVisibility(win) {
      const tile = win.cv.ui && win.cv.ui.structure && win.cv.ui.structure.tile;
      if (!tile) {
        return;
      }
      const { ATTRIBUTE } = cv.ui.manager.editor.visual.SourceMap;
      const repaint = () => this._schedulePaint();
      const getTarget = component => {
        const element = component._element;
        const target = element && component.isWidget() ? element.parentElement : element;
        return target && target.hasAttribute(ATTRIBUTE) ? target : null;
      };
      const mark = (target, value) => {
        target.toggleAttribute('data-cv-hidden', value === 'hidden' || value === 'excluded');
        repaint();
      };
      // pages have their own implementation, they are hidden until they are opened
      const { prototype } = tile.components.AbstractComponent;
      const applyVisibility = prototype._applyVisibility;
      prototype._applyVisibility = function (value, old) {
        const target = getTarget(this);
        if (target) {
          mark(target, value);
        } else {
          applyVisibility.call(this, value, old);
        }
      };
      // some have already been hidden
      for (const { _instance: component } of win.document.querySelectorAll(
        `[${ATTRIBUTE}]:not(cv-page), [${ATTRIBUTE}] > cv-tile`
      )) {
        if (component && component.getVisibility && ['hidden', 'excluded'].includes(component.getVisibility())) {
          const target = getTarget(component);
          if (target) {
            target.style.removeProperty('display');
            target.style.removeProperty('opacity');
            mark(target, component.getVisibility());
          }
        }
      }
    },

    /**
     * Only the preview knows the backends of the edited config, the manager might have been opened with another one.
     * They do not exist while the preview is loading, so this waits for it.
     * @param name {String?} name of the backend, empty for the default one
     * @return {Promise<cv.io.IClient|null>}
     */
    async getClient(name) {
      if (this.__loading) {
        await new Promise(resolve => {
          this.addListenerOnce('ready', resolve);
          this.addListenerOnce('failed', resolve);
        });
      }
      const win = this.getWindow();
      const connections = win && win.cv && win.cv.io && win.cv.io.BackendConnections;
      return (connections && connections.getClient(name)) || null;
    },

    /**
     * All values have to pass this canvas before they are sent to a backend
     * @param win {Window} window of the visu
     */
    _interceptWrites(win) {
      const connections = win.cv && win.cv.io && win.cv.io.BackendConnections;
      if (!connections) {
        return;
      }
      const intercepted = new WeakSet();
      const getClient = connections.getClient;
      connections.getClient = name => {
        const client = getClient.call(connections, name);
        if (client && !intercepted.has(client)) {
          intercepted.add(client);
          const write = client.write;
          client.write = (address, value, options) => {
            if (this._onWrite(client, address, value, options)) {
              write.call(client, address, value, options);
            }
          };
        }
        return client;
      };
    },

    /**
     * A widget tells its address to send a value
     * @param ev {CustomEvent}
     */
    _onSendState(ev) {
      const address = ev.target;
      if (address.localName !== 'cv-address') {
        return;
      }
      const mode = this.getOperationMode();
      const last = this.__sentBy.get(address);
      if (mode === 'test' || (last && last.mode === 'test')) {
        // the backend does not know the last value, so the same one has to be sent again
        address.lastSentValue = null;
      }
      const detail = ev.detail || {};
      this.__sentBy.set(address, { mode, value: address.getAttribute('value') ?? detail.value });
      const { source } = detail;
      if (mode === 'test' && source && typeof source.confirmCommand === 'function') {
        // there is no answer the button could wait for
        Promise.resolve().then(() => source.confirmCommand());
      }
    },

    /**
     * @param client {cv.io.IClient}
     * @param address {String}
     * @param value {var} encoded value
     * @param options {Element|Map} address element, or the settings of the address
     * @return {Boolean} true if the value should be sent
     */
    _onWrite(client, address, value, options) {
      if (this.isDisposed()) {
        return false;
      }
      const sent = this.__sentBy.get(options);
      // with a delay the mode might have been changed in the meantime
      const live = this.getOperationMode() === 'live' && (!sent || sent.mode === 'live');
      const toString = val => (val !== null && typeof val === 'object' ? JSON.stringify(val) : '' + val);
      const encoded = toString(value);
      const original = sent ? toString(sent.value) : encoded;
      const backend = sent && options.getAttribute('backend');
      const now = Date.now();
      const { SENT_INTERVAL } = cv.ui.manager.editor.visual.TileCanvas;
      if (!this._sent || this._sent.live !== live || now - this._sent.time > SENT_INTERVAL) {
        this._sent = { live, values: new Map() };
      }
      this._sent.time = now;
      this._sent.connected = client.isConnected();
      this._sent.values.set(
        client.getName() + ' ' + address,
        `${backend ? backend + ': ' : ''}${address} = ${original}${original === encoded ? '' : ` (${encoded})`}`
      );
      if (this._operation && !live) {
        this._operation.tested = true;
      }
      this._schedulePaint();
      if (live && client.getType() === 'system' && address === 'nav:current-page') {
        // the editor has to know which page is shown
        this.fireDataEvent('pageRequest', encoded);
        return false;
      }
      return live;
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
      const popups = this._operation ? this._getPopups() : [];
      const dialogs = this._getDialogs();
      const isCovered = popups.length > 0 || dialogs.length > 0;
      this._boxes.selection.classList.toggle('live', !!this._operation && this.getOperationMode() === 'live');
      this._paintBox('selection', isCovered ? null : selected);
      this._paintBox('hover', this._hovered === selected ? null : this._hovered);
      this._paintIndicator();
      this._paintHandle(isCovered ? null : selected);
      this._paintHint();
      this._paintOperation(popups, dialogs);
      this._paintButtons(isCovered ? null : selected);
    },

    /**
     * Only the operated widget and its popups get the events of the user, and what the visu asks or tells the user
     * @param popups {HTMLElement[]}
     * @param dialogs {HTMLElement[]}
     */
    _paintOperation(popups, dialogs) {
      const { catcher, sent } = this._boxes;
      const operation = this._operation;
      const editPopup = this._boxes['edit-popup'];
      const marked = popups.length > 0 ? this._getMarkedPopup() : null;
      if (marked !== this.__observedPopup) {
        // the size changes when the content has been rendered
        if (this.__observedPopup && !this._editedPopups.includes(this.__observedPopup)) {
          this.__resizeObserver.unobserve(this.__observedPopup);
        }
        if (marked) {
          this.__resizeObserver.observe(marked);
        }
        this.__observedPopup = marked;
      }
      if (marked) {
        const { left, top } = marked.getBoundingClientRect();
        editPopup.style.display = 'block';
        editPopup.style.left = Math.max(left, 0) + 'px';
        editPopup.style.top = Math.max(top - editPopup.offsetHeight - 6, 0) + 'px';
      } else {
        editPopup.style.display = 'none';
      }
      const operable = [...(operation ? [operation.element] : []), ...popups, ...dialogs];
      if (operable.length === 0) {
        this._resetOperable();
        sent.style.display = 'none';
        return;
      }
      // the list of a cv-select is larger than the widget
      const lists = operable.flatMap(elem => Array.from(elem.querySelectorAll('.popup.open')));
      const holes = [...operable, ...lists].map(elem => elem.getBoundingClientRect());
      const path = cv.ui.manager.editor.visual.TileCanvas.getClipPath(holes);
      catcher.style.clipPath = `path(evenodd, "${path}")`;
      this._setOperable(operable);
      if (operation) {
        this._paintSent(this._getFrame(operation.element), popups.length > 0);
      } else {
        sent.style.display = 'none';
      }
    },

    _paintSent(rect, hasPopup) {
      const { sent } = this._boxes;
      if (!this._sent) {
        sent.style.display = 'none';
        return;
      }
      const { live, connected, values } = this._sent;
      const title = !live
        ? this.tr('Test, not sent:')
        : connected
        ? this.tr('Sent to the backend:')
        : this.tr('The backend is not connected:');
      const heading = this.getDocument().createElement('b');
      heading.textContent = title.toString();
      sent.replaceChildren(
        heading,
        ...Array.from(values.values(), text => {
          const line = this.getDocument().createElement('div');
          line.textContent = text;
          return line;
        })
      );
      sent.classList.toggle('live', live);
      sent.style.display = 'block';
      const { innerWidth, innerHeight } = this.getWindow();
      const { offsetWidth, offsetHeight } = sent;
      // below the widget, or above if there is no space left
      const below = hasPopup ? innerHeight : rect.bottom + 8;
      const top = below + offsetHeight > innerHeight && !hasPopup ? rect.top - offsetHeight - 8 : below;
      sent.style.left = Math.max(8, Math.min(rect.left, innerWidth - offsetWidth - 8)) + 'px';
      sent.style.top = Math.max(8, Math.min(top, innerHeight - offsetHeight - 8)) + 'px';
    },

    /**
     * The buttons to move and to edit the selected element at its upper corners. They stay visible as long as a part of
     * the element is.
     * @param selected {HTMLElement|null}
     */
    _paintButtons(selected) {
      const { move, edit } = this._boxes;
      const isChanging = !!this._resize || (!!this._drag && this._drag.active);
      const rect = selected && !isChanging ? this._getFrame(selected) : null;
      const { innerWidth, innerHeight } = this.getWindow();
      const isVisible = !!rect && rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
      const isEditable = this.getEditValidator();
      const place = ({ style }, isShown, left) => {
        if (isShown) {
          this._place(style, left, Math.max(rect.top - 14, 0), 28, 28);
        } else {
          style.display = 'none';
        }
      };
      place(move, isVisible && this._canDrag(this._selected, selected), isVisible && Math.max(rect.left - 14, 0));
      place(
        edit,
        isVisible && !!isEditable && isEditable(this._selected),
        isVisible && Math.min(rect.right - 14, innerWidth - 32)
      );
    },

    _paintHandle(selected) {
      const { handle, size } = this._boxes;
      const rect = !this._drag && this._isResizable(selected) && this._getFrame(selected);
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
      const rect = element && this._getFrame(element);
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
      const rect = this._getRect(target.element);
      if (target.position === 'inside') {
        this._place(indicator.style, rect.left, rect.top, rect.width, rect.height);
      } else if (target.horizontal) {
        this._place(
          indicator.style,
          target.position === 'before' ? rect.left - 5 : rect.right + 1,
          rect.top,
          4,
          rect.height
        );
      } else {
        this._place(
          indicator.style,
          rect.left,
          target.position === 'before' ? rect.top - 5 : rect.bottom + 1,
          rect.width,
          4
        );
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
    this._selected = null;
    this._cancelDrag();
    this._stopOperation();
    this._disconnectObservers();
    this._editedPopups = null;
    this._layer = null;
    this._boxes = null;
    this._sent = null;
    this.__sentBy = null;
    this._hovered = null;
    this._drag = null;
    this._resize = null;
    this.__resizable = null;
    this.__toggled = null;
  }
});
