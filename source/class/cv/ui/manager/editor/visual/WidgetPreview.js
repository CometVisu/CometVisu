/* WidgetPreview.js
 *
 * copyright (c) 2026, Christian Mayer and the CometVisu contributors.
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
 * Shows a single widget in a visu of its own. It uses the mappings, stylings and scripts of the edited config, but all
 * backends are simulated: the values are copied from the big preview and nothing can be sent.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.WidgetPreview', {
  extend: qx.ui.embed.Iframe,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    const { MIN_WIDTH, MIN_HEIGHT } = cv.ui.manager.editor.visual.WidgetPreview;
    this.set({ minWidth: MIN_WIDTH, height: MIN_HEIGHT, minHeight: 0 });
    this.addListener('load', this._onFrameLoad, this);
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** The visu has been loaded, widgets can be shown now */
    ready: 'qx.event.type.Event',

    /** The visu could not be loaded */
    failed: 'qx.event.type.Event',

    /** The tested address has got a value, data is a map with the keys active and state, see {@link #test} */
    result: 'qx.event.type.Data'
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    /**
     * False if the feature hides the widget
     */
    widgetVisible: {
      check: 'Boolean',
      init: true,
      event: 'changeWidgetVisible'
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // the visu uses its layout for mobile phones below that
    MIN_WIDTH: 720,
    MIN_HEIGHT: 150,
    MAX_HEIGHT: 340,

    READY_TIMEOUT: 15000,

    // elements that are rendered as a whole, the outermost one is shown
    ROOTS: ['cv-widget', 'cv-tile', 'cv-widget-pair', 'cv-flow', 'cv-energy'],

    // parts of a tile, they need one to look like in the visu
    COMPONENTS: ['cv-button', 'cv-value', 'cv-slider', 'cv-spinner', 'cv-image', 'cv-select', 'cv-chart'],

    // data source of all charts, their real ones are not asked
    SAMPLE_SOURCE: 'sample',
    SAMPLE_COUNTS: { hour: 30, day: 24, week: 7, month: 30, year: 12 },

    // marks the element that is edited if it is only a part of what is shown
    EDITED_ATTRIBUTE: 'data-cv-edited',

    // space between a part of a tile and its frame
    FRAME_PADDING: 5,
    FRAME_RADIUS: '6px',

    // would cover the widget
    REMOVED_SETTINGS: 'cv-backend, cv-state-notification, cv-screensaver, cv-burn-in',

    STYLE: `
      html, body, body > main { overflow: hidden !important; background: transparent !important; }
      body > header, body > footer, body > nav, body > .popup_background, .cv-notification { display: none !important; }
      cv-popup[open] { min-height: 80px; }
      #cv-visual-test { display: none !important; }
      .cv-edited-frame { position: fixed; z-index: 1; box-sizing: border-box; border: 2px solid #4ea1ff; pointer-events: none; }
      cv-value[data-cv-edited] { min-width: 16px; min-height: 16px; }
      cv-value[data-cv-edited] label.value:empty::before { content: '–'; }
    `,

    /**
     * @param node {Element} element of a config
     * @return {Element} the widget that has to be shown to see this element
     */
    getRoot(node) {
      let root = node;
      for (let parent = node.parentElement; parent && parent.nodeName !== 'cv-popup'; parent = parent.parentElement) {
        if (this.ROOTS.includes(parent.nodeName)) {
          root = parent;
        }
      }
      return root;
    },

    /**
     * The box of an element does not contain everything the user sees, e.g. the label of a button is below of it and
     * the progress is around it.
     * @param element {HTMLElement} rendered element
     * @return {Map|null} area of the frame with the keys left, top, right, bottom and radius, null if nothing is
     *   visible
     */
    getFrame(element) {
      const win = element.ownerDocument.defaultView;
      if (element.querySelector('cv-tile')) {
        // everything is clipped by the tile
        const { left, top, right, bottom } = element.getBoundingClientRect();
        const radius = win.getComputedStyle(element).borderRadius;
        return right > left && bottom > top ? { left, top, right, bottom, radius } : null;
      }
      const rects = [];
      const collect = current => {
        const rect = current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          rects.push(rect);
        }
        if (win.getComputedStyle(current).overflow === 'visible') {
          // the open list of a cv-select only covers what is below of it
          Array.from(current.children)
            .filter(child => !child.matches('.popup, cv-popup'))
            .forEach(collect);
        }
      };
      collect(element);
      if (rects.length === 0) {
        return null;
      }
      const { FRAME_PADDING, FRAME_RADIUS } = this;
      // nothing is visible outside of the tile
      const tile = element.closest('cv-tile');
      const limit = tile
        ? tile.getBoundingClientRect()
        : { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
      return {
        left: Math.max(limit.left, Math.min(...rects.map(({ left }) => left)) - FRAME_PADDING),
        top: Math.max(limit.top, Math.min(...rects.map(({ top }) => top)) - FRAME_PADDING),
        right: Math.min(limit.right, Math.max(...rects.map(({ right }) => right)) + FRAME_PADDING),
        bottom: Math.min(limit.bottom, Math.max(...rects.map(({ bottom }) => bottom)) + FRAME_PADDING),
        radius: FRAME_RADIUS
      };
    },

    /**
     * A plugin for the charts, see {@link cv.io.timeseries.Plugin}
     * @return {Map}
     */
    createSampleSource() {
      const { SAMPLE_COUNTS } = this;
      return {
        getRequestConfig: () => ({ fetch: false }),
        fetchData: (start, end, series) => {
          const count = SAMPLE_COUNTS[series] || SAMPLE_COUNTS.day;
          const getValue = i => 20 + 6 * Math.sin((i / count) * 2 * Math.PI - 2) + 1.5 * Math.sin(i * 1.7);
          // time stamps in seconds, the chart needs ms
          const getTime = i => (start + ((end - start) * i) / count) * 1000;
          return Promise.resolve(
            Array.from({ length: count }, (_, i) => [getTime(i), Math.round(getValue(i) * 10) / 10])
          );
        }
      };
    },

    /**
     * @param element {Element} widget
     */
    replaceSources(element) {
      const sources = new Map();
      for (const child of element.querySelectorAll('dataset[src], h-line[src], v-line[src]')) {
        const src = child.getAttribute('src');
        if (!sources.has(src)) {
          sources.set(src, `plugin+${this.SAMPLE_SOURCE}://chart/${sources.size}`);
        }
        child.setAttribute('src', sources.get(src));
      }
      // live updates for a chart
      for (const address of sources.size > 0 ? element.querySelectorAll('cv-address[target]') : []) {
        const target = address.getAttribute('target');
        address.setAttribute('target', sources.get(target) || target);
      }
    },

    /**
     * @param doc {XMLDocument} edited config
     * @param id {String} ID of the page, tells later if the right config has been loaded
     * @return {String} config without any widgets
     */
    createConfig(doc, id) {
      const config = doc.documentElement.cloneNode(false);
      const copy = document.implementation.createDocument(null, null);
      copy.appendChild(copy.adoptNode(config));
      const oldMeta = doc.querySelector(':root > cv-meta');
      const meta = oldMeta ? copy.importNode(oldMeta, true) : copy.createElement('cv-meta');
      const backends = cv.ui.manager.editor.visual.ElementFields.getBackends(doc);
      meta.querySelectorAll(this.REMOVED_SETTINGS).forEach(node => node.remove());
      // without any the visu would use the backend of the server
      for (const { name, isDefault } of backends.length > 0 ? backends : [{ name: 'main', isDefault: true }]) {
        const backend = copy.createElement('cv-backend');
        backend.setAttribute('type', 'simulated');
        backend.setAttribute('name', name);
        if (isDefault) {
          backend.setAttribute('default', 'true');
        }
        meta.appendChild(backend);
      }
      const main = copy.createElement('main');
      const page = copy.createElement('cv-page');
      page.setAttribute('id', id);
      page.setAttribute('name', '');
      const group = copy.createElement('cv-group');
      group.setAttribute('open', 'true');
      page.appendChild(group);
      main.appendChild(page);
      config.appendChild(meta);
      config.appendChild(main);
      return new XMLSerializer().serializeToString(copy);
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __id: null,
    __url: null,
    __ready: false,
    __readyTimer: null,
    __resizeObserver: null,
    __frameRequest: null,
    // what has to be shown as soon as the visu is ready
    __widget: null,
    __test: null,

    /**
     * @param url {String} address of the visu with the config from {@link #createConfig}
     * @param id {String} ID of its page
     */
    load(url, id) {
      this.unload();
      this.__id = id;
      this.__url = url;
      this.setSource(url);
      this.setHeight(cv.ui.manager.editor.visual.WidgetPreview.MIN_HEIGHT);
    },

    /**
     * Stop the visu, a widget that is shown now has to wait for the next one
     */
    unload() {
      clearInterval(this.__readyTimer);
      if (this.__resizeObserver) {
        this.__resizeObserver.disconnect();
        this.__resizeObserver = null;
      }
      this._stopFrames();
      this.__ready = false;
      this.__url = null;
      this.setSource('about:blank');
    },

    /**
     * Show a widget, instead of the last one
     * @param widget {Map} with these keys:
     *  <li>node: the widget in a config, all mappings and stylings in there are used too</li>
     *  <li>states: values, maps with the keys address, state and backend</li>
     *  <li>openPopup: true if the popup of the widget should be open (optional)</li>
     */
    showWidget(widget) {
      this.__widget = widget;
      if (this.__ready) {
        this._renderWidget();
      }
    },

    /**
     * Change a value of the widget that is shown
     * @param address {String}
     * @param state {var}
     */
    updateState(address, state) {
      const old = this.__widget && this.__widget.states.find(entry => entry.address === address);
      if (old) {
        old.state = state;
        if (this.__ready) {
          this.getWindow().cv.data.Model.getInstance().onUpdate(address, state, old.backend);
          this._updateVisible();
        }
      }
    },

    /**
     * Let the visu find out what a value means for an address, the event result is sent then. This does not change what
     * is shown.
     * @param node {Element|null} cv-address with all its settings
     * @param state {var} value as it has been received from the backend
     */
    test(node, state) {
      this.__test = node ? { node, state } : null;
      if (this.__ready) {
        this._runTest();
      }
    },

    _onFrameLoad() {
      clearInterval(this.__readyTimer);
      const source = this.getSource();
      if (!source || source === 'about:blank') {
        if (this.__url) {
          // The last visu was still loading. The browser only opened the empty page then.
          this.setSource(this.__url);
        }
        return;
      }
      const start = Date.now();
      // the visu continues to load its parts and the config after the load event
      this.__readyTimer = setInterval(() => {
        const failed = Date.now() - start > cv.ui.manager.editor.visual.WidgetPreview.READY_TIMEOUT;
        const win = this.getWindow();
        const TemplateEngine = win && win.cv && win.cv.TemplateEngine;
        const rendered = !!(
          TemplateEngine &&
          TemplateEngine.$$instance &&
          TemplateEngine.$$instance.isDomFinished()
        );
        if (!rendered && !failed) {
          return;
        }
        clearInterval(this.__readyTimer);
        // another editor might have replaced the file in the meantime
        if (!rendered || !this._getGroup()) {
          this.fireEvent('failed');
          return;
        }
        this._prepareDocument();
        this.__ready = true;
        this._renderWidget();
        this._followEdited();
        this._runTest();
        this.fireEvent('ready');
      }, 30);
    },

    _getGroup() {
      const page = this.getDocument().getElementById(this.__id);
      return page ? page.querySelector('cv-group') : null;
    },

    _prepareDocument() {
      const doc = this.getDocument();
      const style = doc.createElement('style');
      style.textContent = cv.ui.manager.editor.visual.WidgetPreview.STYLE;
      doc.head.appendChild(style);
      // it is only a picture, it cannot be used with the mouse or the keyboard
      doc.body.inert = true;
      const { Plugin } = this.getWindow().cv.io.timeseries || {};
      if (Plugin) {
        const { WidgetPreview } = cv.ui.manager.editor.visual;
        Plugin.registerPlugin(WidgetPreview.SAMPLE_SOURCE, function () {
          return WidgetPreview.createSampleSource();
        });
      }
      this.__resizeObserver = new (this.getWindow().ResizeObserver)(() => this._updateHeight());
      this.__resizeObserver.observe(this._getGroup());
    },

    // a hidden widget does not make the preview smaller, otherwise everything below of it would jump
    _updateHeight() {
      const { MIN_HEIGHT, MAX_HEIGHT } = cv.ui.manager.editor.visual.WidgetPreview;
      const group = this.isDisposed() ? null : this._getGroup();
      if (group) {
        const { top, height } = group.getBoundingClientRect();
        const needed = Math.ceil(Math.max(0, top) + height + 8);
        this.setHeight(Math.max(this.getHeight(), MIN_HEIGHT, Math.min(needed, MAX_HEIGHT)));
      }
    },

    /**
     * Creates HTML elements in the same way as the tile structure does it for the whole config
     * @param nodes {Element[]} elements of a config
     * @return {HTMLElement[]}
     */
    _render(nodes) {
      const win = this.getWindow();
      const serializer = new XMLSerializer();
      const translations = nodes[0].ownerDocument.querySelector('cv-meta > cv-translations');
      const content = nodes.map(node => serializer.serializeToString(node));
      const doc = new win.DOMParser().parseFromString(
        `<config xmlns="http://www.w3.org/1999/xhtml">${translations ? serializer.serializeToString(translations) : ''}` +
          `<main>${content.join('')}</main></config>`,
        'text/xml'
      );
      win.cv.Application.structureController.translate(doc);
      return Array.from(doc.documentElement.lastElementChild.children);
    },

    _renderWidget() {
      if (!this.__widget) {
        return;
      }
      const { node, states, openPopup } = this.__widget;
      this._updateSettings(node.ownerDocument);
      const model = this.getWindow().cv.data.Model.getInstance();
      for (const { address, state, backend } of states) {
        model.onUpdate(address, state, backend);
      }
      const group = this._getGroup();
      // it has been moved out of its widget
      this._togglePopup(this.getDocument().querySelector('cv-popup[open]'), 'close');
      group.querySelectorAll(':scope > *:not(summary)').forEach(element => element.remove());
      const elements = this._render([node]);
      elements.forEach(element => cv.ui.manager.editor.visual.WidgetPreview.replaceSources(element));
      group.append(...elements);
      if (group.querySelector('[data-src]')) {
        // these are loaded when they get visible
        this.getWindow().cv.Application.structureController.observeVisibility();
      }
      if (openPopup) {
        this._togglePopup(group.querySelector('cv-popup'), 'open');
        this.setHeight(cv.ui.manager.editor.visual.WidgetPreview.MAX_HEIGHT);
      }
      this._updateVisible();
    },

    // The size changes with every value, icon and font
    _followEdited() {
      this._updateFrames();
      this.__frameRequest = window.requestAnimationFrame(() => this._followEdited());
    },

    _stopFrames() {
      window.cancelAnimationFrame(this.__frameRequest);
      this.__frameRequest = null;
    },

    /**
     * Draw a frame around the edited element, there are several ones if it is the template of a list
     */
    _updateFrames() {
      const { WidgetPreview } = cv.ui.manager.editor.visual;
      const doc = this.getDocument();
      const areas = Array.from(doc.querySelectorAll(`[${WidgetPreview.EDITED_ATTRIBUTE}]`))
        .map(element => WidgetPreview.getFrame(element))
        .filter(area => area);
      const frames = Array.from(doc.querySelectorAll('body > .cv-edited-frame'));
      frames.slice(areas.length).forEach(frame => frame.remove());
      areas.forEach(({ left, top, right, bottom, radius }, index) => {
        let frame = frames[index];
        if (!frame) {
          frame = doc.createElement('div');
          frame.className = 'cv-edited-frame';
          doc.body.appendChild(frame);
        }
        const style = `left:${left}px;top:${top}px;width:${right - left}px;height:${bottom - top}px;border-radius:${radius}`;
        if (frame.dataset.area !== style) {
          frame.dataset.area = style;
          frame.style.cssText = style;
        }
      });
    },

    _togglePopup(popup, method) {
      const instance = popup && typeof popup.getInstance === 'function' ? popup.getInstance() : null;
      if (instance) {
        instance[method]();
      }
    },

    _updateVisible() {
      const element = this._getGroup().querySelector(':scope > *:not(summary)');
      const style = element ? this.getWindow().getComputedStyle(element) : null;
      this.setWidgetVisible(!style || (style.display !== 'none' && style.opacity !== '0'));
    },

    /**
     * Only those mappings and stylings that are new or have been changed are replaced
     * @param doc {XMLDocument}
     */
    _updateSettings(doc) {
      const meta = this.getDocument().querySelector('cv-meta');
      const settings = cv.ui.manager.editor.visual.MetaFields.getAll(doc, ['cv-mapping', 'cv-styling']);
      if (!meta || settings.length === 0) {
        return;
      }
      const existing = Array.from(meta.querySelectorAll(':scope > cv-mapping, :scope > cv-styling'));
      for (const setting of this._render(settings)) {
        const old = existing.find(
          other => other.localName === setting.localName && other.getAttribute('name') === setting.getAttribute('name')
        );
        if (!old) {
          meta.appendChild(setting);
        } else if (old.innerHTML !== setting.innerHTML || old.getAttribute('type') !== setting.getAttribute('type')) {
          old.replaceWith(setting);
        }
      }
    },

    _runTest() {
      const doc = this.getDocument();
      const old = doc.getElementById('cv-visual-test');
      if (old) {
        old.remove();
      }
      if (!this.__test) {
        return;
      }
      const { node, state } = this.__test;
      this._updateSettings(node.ownerDocument);
      const container = doc.createElement('div');
      container.id = 'cv-visual-test';
      container.addEventListener('stateUpdate', ev => {
        ev.stopPropagation();
        const { addressValue, state: value } = ev.detail;
        // the same condition as in cv.ui.structure.tile.components.AbstractComponent
        // noinspection EqualityComparisonWithCoercionJS
        const active = addressValue === null ? !!value : addressValue == value;
        this.fireDataEvent('result', { active, state });
      });
      this.getWindow()
        .cv.data.Model.getInstance()
        .onUpdate(node.textContent.trim(), state, node.getAttribute('backend'));
      container.append(...this._render([node]));
      doc.body.appendChild(container);
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    clearInterval(this.__readyTimer);
    this._stopFrames();
    if (this.__resizeObserver) {
      this.__resizeObserver.disconnect();
      this.__resizeObserver = null;
    }
    this.__widget = null;
    this.__test = null;
  }
});
