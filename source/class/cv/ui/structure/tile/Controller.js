/* Controller.js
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
 * Controller for the 'tile' structure.
 *
 * This structure is based on web-components and does not need a parser to work.
 * The config file is directly attached to the document body.
 * The widgets in this structure register a customElement and the browser automatically creates instances
 * of this widgets once the customElement is added to the body.
 *
 * The basic structure is a set of pages that contain a list of tiles.
 * Each tile contains a grid of 3 rows and 3 columns. The components can be added to a cell of that grid
 * but also can spread over more than one cell by using row-/column spanning.
 *
 * This structure provides some tiles with a pre-defined content, e.g. a <cv-switch> which
 * contains of a button in the middle of the tile and a primary- and secondary label in the third row.
 *
 * Those pre-defined tiles are provided by a <template> (@see https://developer.mozilla.org/de/docs/Web/HTML/Element/template)
 * User are able to define own templates for re-usable tiles if they need one that this structure does not provide.
 *
 * @asset(structures/tile/*)
 * @author Tobias Bräutigam
 * @since 2022
 * @ignore(IntersectionObserver)
 */
qx.Class.define('cv.ui.structure.tile.Controller', {
  extend: qx.core.Object,
  type: 'singleton',
  implement: cv.ui.structure.IController,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this.__HTML_STRUCT = '';
    qx.bom.Stylesheet.includeFile(
      qx.util.ResourceManager.getInstance().toUri('designs/tile-globals.scss').replace('.scss', '.css') +
        (cv.Config.forceReload === true ? '?' + Date.now() : '')
    );
    qx.locale.Manager.getInstance().addListener('changeLocale', this._onChangeLocale, this);
    this.__templates = qx.util.ResourceManager.getInstance().toUri('structures/tile/templates.xml');
    const prefetchLink = document.createElement('link');
    prefetchLink.rel = 'prefetch';
    prefetchLink.href = this.__templates;
    document.head.appendChild(prefetchLink);
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // prefix for all custom components uses/provided by this structure
    PREFIX: 'cv-',
    __MAP: {},
    __I: {},

    MAPPING_PARAM_REGEX: /^(.+)\(([^)]+)\)$/,

    register(webComponentName, qxClass) {
      this.__MAP[webComponentName] = qxClass;
    },

    onComponentCreated(element) {
      const name = element.tagName.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(this, name)) {
        const QxClass = this.__MAP[name];
        if (!Object.prototype.hasOwnProperty.call(this, name)) {
          this.__I[name] = [];
        }
        this.__I[name].push(new QxClass(element));
      } else {
        qx.log.Logger.error(this, 'no QxClass registered for custom element ' + name);
      }
    }
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    /**
     * The target this structure should be inserted into
     */
    renderTarget: {
      check: 'Element',
      init: document.body
    },

    /**
     * Namespace for path ids
     */
    namespace: {
      check: 'String',
      init: ''
    },

    scrolled: {
      check: 'Boolean',
      init: false,
      apply: '_applyScrolled'
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __HTML_STRUCT: null,
    __mappings: null,
    __stylings: null,
    _templateWidgets: null,
    __templates: null,
    __mainScrollElement: null,
    __mainScrollHandler: null,
    __themeMediaQuery: null,
    __themeChangeHandler: null,
    __visibilityObserver: null,

    getHtmlStructure() {
      return this.__HTML_STRUCT;
    },

    supports(feature, subfeature) {
      return false;
    },

    initLayout() {},

    __gotoStartPage() {
      // open first page
      if (!document.location.hash) {
        this.scrollToPage(this.getInitialPageId());
      } else {
        this.scrollToPage(document.location.hash.substring(1));
      }
    },

    onHistoryRequest(anchor) {
      if (anchor) {
        this.scrollToPage(anchor);
      }
    },

    /**
     * @return {String|null} ID of the page that is currently shown
     */
    getCurrentPageId() {
      const page = document.querySelector('cv-page.active');
      return page ? page.id || null : null;
    },

    /**
     * @param pageId {String}
     * @return {Boolean} true if there is a page with this ID
     */
    hasPage(pageId) {
      return !!this.__getPage(pageId);
    },

    /**
     * The ID might come from the URL, so it can contain characters that are not allowed in a selector.
     * @param pageId {String}
     * @return {Element|undefined}
     */
    __getPage(pageId) {
      return Array.from(document.querySelectorAll('cv-page')).find(page => page.id === pageId);
    },

    scrollToPage(pageId, skipHistory) {
      if (!pageId) {
        return;
      }
      const page = this.__getPage(pageId);
      if (page) {
        if (!page.classList.contains('active')) {
          for (let oldPage of document.querySelectorAll('cv-page.active')) {
            oldPage.classList.remove('active');
          }
          for (let oldPage of document.querySelectorAll('cv-page.sub-active')) {
            oldPage.classList.remove('sub-active');
          }
          page.classList.add('active');
          // mark parent pages that there is an active subpage
          let parentElement = page.parentElement;
          while (parentElement && parentElement.nodeName.toLowerCase() !== 'main') {
            if (parentElement.nodeName.toLowerCase() === 'cv-page') {
              parentElement.classList.add('sub-active');
            }
            parentElement = parentElement.parentElement;
          }
          if (window.self !== window.top) {
            // no history management in iframes
            skipHistory = true;
          }

          if (skipHistory === undefined) {
            const headline = page.getAttribute('name');
            let pageTitle = 'CometVisu';
            if (headline) {
              pageTitle = headline + ' - ' + pageTitle;
            }
            qx.bom.History.getInstance().addToHistory(pageId, pageTitle);
          }
          qx.event.message.Bus.dispatchByName('cv.ui.structure.tile.currentPage', page);
        }
      } else {
        this.warn('no page with id', pageId, 'found');
      }
    },

    // not needed, backend parse/init themselves
    parseBackendSettings(xml) {
      return false;
    },

    /**
     * Parses structure specific settings
     * @param config {XMLDocument} loaded config
     */
    parseSettings(config) {
      document.body.classList.add('loading-structure');
      const settings = cv.Config.configSettings;
      const configElement = config.documentElement;
      settings.bindClickToWidget = configElement.getAttribute('bind_click_to_widget') === 'true';
      cv.ui.DeviceAttributes.applySettings(configElement);
      if (configElement.getAttribute('ack_timeout') !== null) {
        cv.Config.ackTimeout = parseInt(configElement.getAttribute('ack_timeout'), 10);
      }
      this.translate(config, true);

      if (!cv.Config.cacheUsed) {
        const ajaxRequest = new qx.io.request.Xhr(this.__templates);
        ajaxRequest.set({
          accept: 'application/xml',
          cache: !cv.Config.forceReload
        });

        ajaxRequest.addListenerOnce('success', e => {
          let content = e.getTarget().getResponse();
          const target = this.getRenderTarget();
          this.debug('creating pages');
          // register custom elements for templates in this document
          this.registerTemplates(content);
          let child;
          // we need the documents to be in HTML namespace
          if (!content.documentElement.xmlns) {
            let text = e.getTarget().getResponseText();
            text = text.replace('<templates', '<templates xmlns="http://www.w3.org/1999/xhtml"');

            const parser = new DOMParser();
            content = parser.parseFromString(text, 'text/xml');
          }
          while ((child = content.documentElement.firstElementChild)) {
            target.appendChild(child);
          }

          while ((child = configElement.firstElementChild)) {
            target.appendChild(child);
          }
          // Burn-in protection normally initialises itself through the
          // <cv-burn-in> web component. When it is switched on only through
          // the burn_in URL parameter, no such element exists, so start it
          // here explicitly.
          if (cv.Config.burnIn === true && !target.querySelector(':scope > cv-meta > cv-burn-in')) {
            cv.ui.BurnInProtection.getInstance().init();
          }
          document.body.classList.remove('loading-structure');
          this.debug('finalizing');
          this.observeVisibility();
          qx.event.message.Bus.dispatchByName('setup.dom.append');
          this.debug('pages created');
          this.__gotoStartPage();
          this.debug('setup.dom.finished');
          qx.event.message.Bus.dispatchByName('setup.dom.finished.before');
          cv.TemplateEngine.getInstance().setDomFinished(true);

          if (qx.core.Environment.get('qx.debug')) {
            cv.report.Replay.start();
          }

          const main = document.body.querySelector(':scope > main');
          this.__detachMainScrollListener();
          if (main) {
            let shrinkHeight = -1;
            let canAnimate = false;
            this.__mainScrollElement = main;
            this.__mainScrollHandler = () => {
              // we need to know the space that we gain in height, when the shrinked elements are not shown
              // and must not start the effect before we reach that threshold, otherwise
              // main.scrollTop would go back to 0 because we have more height available and do not have to scroll+
              // anymore, that would lead to an endless toggling this effect
              // so long story short: avoid that applying this effect would lead to: main.scrollTop === 0
              if (shrinkHeight < 0) {
                shrinkHeight = 1;
                let style;
                for (const elem of document.body.querySelectorAll(':scope > header [hide-on-scroll="true"]')) {
                  style = getComputedStyle(elem);
                  if (!canAnimate) {
                    // we need at least one element that has a defined height, to get a working animation
                    canAnimate = !!elem.style.height;
                  }
                  shrinkHeight += parseInt(style.height) +
                    parseInt(style.paddingTop) +
                    parseInt(style.paddingBottom) +
                    parseInt(style.marginTop) +
                    parseInt(style.marginBottom);
                }
              }
              if (!this.isScrolled() && main.scrollTop > shrinkHeight) {
                this.setScrolled(true);
                if (!canAnimate) {
                  main.scrollTop -= shrinkHeight;
                }
              } else if (this.isScrolled() && main.scrollTop === 0) {
                this.setScrolled(false);
                shrinkHeight = -1;
              }
            };
            main.addEventListener('scroll', this.__mainScrollHandler);
          }

          this.enablePullToRefresh();
        });
        ajaxRequest.addListener('statusError', e => {
          const status = e.getTarget().getTransport().status;
          if (!qx.util.Request.isSuccessful(status)) {
            this.error('filenotfound', this.__templates);
          }
          document.body.classList.remove('loading-structure');
        });

        ajaxRequest.send();
      }
    },

    _applyScrolled(value) {
      if (value) {
        for (const elem of document.body.querySelectorAll(':scope > header [hide-on-scroll="true"]')) {
          elem.classList.add('scrolled');
        }
      } else {
        for (const elem of document.body.querySelectorAll(':scope > header [hide-on-scroll="true"]')) {
          elem.classList.remove('scrolled');
        }
      }
    },

    /**
     * Pre parsing hook, do everything here that is needed before the real parsing process can start
     * @param xml {XMLDocument}
     */
    async preParse(xml) {
      this.__detachThemeChangeListener();
      cv.Config.configSettings.theme = xml.documentElement.getAttribute('theme') || null;
      if (xml.documentElement.hasAttribute('theme')) {
        let theme = xml.documentElement.getAttribute('theme');
        const data = {};
        if (theme === 'system') {
          if (window.matchMedia) {
            const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
            theme = mediaQuery.matches ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', theme);
            data['theme'] = theme;
            cv.data.Model.getInstance().updateFrom('system', data);
            this.__themeMediaQuery = mediaQuery;
            this.__themeChangeHandler = e => {
              document.documentElement.setAttribute('data-theme', e.matches ? 'dark' : 'light');

              data['theme'] = e.matches ? 'dark' : 'light';
              cv.data.Model.getInstance().updateFrom('system', data);
            };
            if (typeof mediaQuery.addEventListener === 'function') {
              mediaQuery.addEventListener('change', this.__themeChangeHandler);
            } else if (typeof mediaQuery.addListener === 'function') {
              mediaQuery.addListener(this.__themeChangeHandler);
            }
          } else {
            this.error('system theme detection not possible in this browser');
          }
        } else {
          document.documentElement.setAttribute('data-theme', theme);
          data['theme'] = theme;
          cv.data.Model.getInstance().updateFrom('system', data);
        }
      }
      return true;
    },

    /**
     * Generate the UI code from the config file
     * @param config {Object} loaded config file usually an XMLDocument but other structures might use different formats
     */
    createUI(config) {
    },

    observeVisibility() {
      this.__disconnectVisibilityObserver();
      // find all pages with an iframe with attribute "data-src" and observe its parent page
      const observer = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
          if (entry.isIntersecting && entry.target.hasAttribute('data-src')) {
            entry.target.setAttribute('src', entry.target.getAttribute('data-src'));
            entry.target.removeAttribute('data-src');
            observer.unobserve(entry.target);
          }
        });
      }, {
        root: document.querySelector('body > main')
      });
      this.__visibilityObserver = observer;
      for (const iframe of document.querySelectorAll('iframe[data-src], img[data-src]')) {
        observer.observe(iframe);
      }
    },

    __detachMainScrollListener() {
      if (this.__mainScrollElement && this.__mainScrollHandler) {
        this.__mainScrollElement.removeEventListener('scroll', this.__mainScrollHandler);
      }
      this.__mainScrollElement = null;
      this.__mainScrollHandler = null;
    },

    __detachThemeChangeListener() {
      if (this.__themeMediaQuery && this.__themeChangeHandler) {
        if (typeof this.__themeMediaQuery.removeEventListener === 'function') {
          this.__themeMediaQuery.removeEventListener('change', this.__themeChangeHandler);
        } else if (typeof this.__themeMediaQuery.removeListener === 'function') {
          this.__themeMediaQuery.removeListener(this.__themeChangeHandler);
        }
      }
      this.__themeMediaQuery = null;
      this.__themeChangeHandler = null;
    },

    __disconnectVisibilityObserver() {
      if (this.__visibilityObserver) {
        this.__visibilityObserver.disconnect();
        this.__visibilityObserver = null;
      }
    },

    translate(doc, rememberKeys, useKeys) {
      let language = qx.locale.Manager.getInstance().getLanguage();
      let match = /locale=([a-z]{2,3})/.exec(document.location.search);
      if (match) {
        language = match[1];
      }
      if (rememberKeys || !this._trKeys) {
        this._trKeys = {};
      }
      const translations = new Map();
      for (const entry of doc.querySelectorAll(`cv-translations > language[name="${language}"] > tr`)) {
        translations.set(entry.getAttribute('key'), entry.textContent.trim());
      }
      for (const attr of ['name', 'label', 'title', 'format']) {
        for (const trNameElement of doc.querySelectorAll(`*[${attr}^="tr("]`)) {
          const match = /^tr\('([^']+)'\)$/.exec(trNameElement.getAttribute(attr));

          if (!match && !useKeys) {
            this.warn('attribute content no valid translation string', trNameElement.getAttribute(attr));

            continue;
          }
          const key = useKeys ? this._trKeys[trNameElement.getAttribute(attr)] : match[1];
          if (translations.has(key)) {
            this._trKeys[translations.get(key)] = key;
            trNameElement.setAttribute(attr, translations.get(key));
          } else {
            trNameElement.setAttribute(attr, key);
            this.warn(`[${language}] no translation found for: "${key}"`);
          }
        }
      }
      for (const trTextElement of doc.querySelectorAll('*[tr="true"]')) {
        const text = trTextElement.textContent.trim();
        // texts that have not been translated so far still show their key
        const key = (useKeys && this._trKeys[text]) || text;

        if (translations.has(key)) {
          this._trKeys[translations.get(key)] = key;
          trTextElement.textContent = translations.get(key);
        } else {
          trTextElement.textContent = key;
          this.warn(`[${language}] no translation found for: "${key}"`);
        }
      }
    },

    /**
     * Handle fired event from screensaver
     * @return {Array<string>} Array with addresses
     */
    doScreenSave() {
      if (cv.Config.configSettings.screensave_page) {
        this.scrollToPage(cv.Config.configSettings.screensave_page);
      }
    },

    /**
     * Return the addresses needed to update all states on the initially loaded page
     * @param backendName {String} name of the backend
     * @return {Array<String>} list of addresses
     */
    getInitialAddresses(backendName) {
      const hash = document.location.hash;
      const pageId = hash ? hash.substring(1) : this.getInitialPageId();
      const page = this.__getPage(pageId);
      if (!page) {
        return [];
      }
      const addresses = [];
      const defaultBackend = cv.data.Model.getInstance().getDefaultBackendName();
      for (const addr of page.querySelectorAll('cv-address')) {
        const mode = addr.getAttribute('mode') ?? 'readwrite';
        if (mode !== 'write') {
          const addrBackend = addr.getAttribute('backend') ?? defaultBackend;
          if (!backendName || addrBackend === backendName) {
            const addressText = addr.textContent.trim();
            if (addressText) {
              addresses.push(addressText);
            }
          }
        }
      }
      return addresses;
    },

    /**
     * Returns the widget id of the page item initially loaded
     * @returns {String} widget path like 'id_'...
     */
    getInitialPageId() {
      const firstPage = document.querySelector('cv-page');
      return firstPage ? firstPage.id : '';
    },

    /**
     *
     * @param name {String} mapping name
     * @param mapping {cv.ui.structure.tile.elements.Mapping}
     */
    addMapping(name, mapping) {
      if (!this.__mappings) {
        this.__mappings = {};
      }
      this.__mappings[name] = mapping;
    },

    removeMapping(name) {
      if (this.__mappings) {
        delete this.__mappings[name];
      }
    },

    mapValue(mappingName, value, store) {
      let match;
      let params = [];
      if ((match = cv.ui.structure.tile.Controller.MAPPING_PARAM_REGEX.exec(mappingName)) !== null) {
        // this mapping name contains a parameter
        try {
          params = JSON.parse(`[${match[2].replaceAll('\'', '"')}]`);
        } catch (e) {
          this.error('error parsing parameters from ' + mappingName);
        }
        mappingName = match[1];
      }
      if (this.__mappings && Object.prototype.hasOwnProperty.call(this.__mappings, mappingName)) {
        return this.__mappings[mappingName].mapValue(value, store, params);
      }
      return value;
    },

    /**
     * Checks if the mapping defines an entry for exactly this value
     * @param mappingName {String}
     * @param value {String}
     * @return {Boolean}
     */
    hasMappingEntry(mappingName, value) {
      const match = cv.ui.structure.tile.Controller.MAPPING_PARAM_REGEX.exec(mappingName);
      const mapping = this.__mappings && this.__mappings[match ? match[1] : mappingName];
      return !!mapping && mapping.hasEntry(value);
    },

    /**
     * Checks if the styling defines an entry for exactly this value
     * @param stylingName {String}
     * @param value {String}
     * @return {Boolean}
     */
    hasStylingEntry(stylingName, value) {
      const styling = this.__stylings && this.__stylings[stylingName];
      return !!styling && styling.hasEntry(value);
    },

    /**
     * @param name {String} styling name
     * @param styling {cv.ui.structure.tile.elements.Styling}
     */
    addStyling(name, styling) {
      if (!this.__stylings) {
        this.__stylings = {};
      }
      this.__stylings[name] = styling;
    },

    removeStyling(name) {
      if (this.__stylings) {
        delete this.__stylings[name];
      }
    },

    styleValue(stylingName, value, store) {
      if (this.__stylings && Object.prototype.hasOwnProperty.call(this.__stylings, stylingName)) {
        return this.__stylings[stylingName].mapValue(value, store);
      }
      return '';
    },

    // for compatibility with pure controller
    parseLabel() {
      return '';
    },

    _onChangeLocale() {
      this.translate(document.body, false, true);
    },

    enablePullToRefresh() {
      let startY = 0;
      let scrollContainer;

      const refreshSpinner = document.createElement('div');
      refreshSpinner.classList.add('pull-to-refresh');
      const icon = document.createElement('i');
      icon.classList.add('ri-loader-4-fill');
      refreshSpinner.append(icon);
      document.body.append(refreshSpinner);
      const eventSource = document;

      const onMove = ev => {
        const touchY = ev.touches[0].clientY;
        const touchDiff = touchY - startY;
        if (touchDiff > 60 && scrollContainer.scrollTop === 0) {
          refreshSpinner.classList.add('visible');
        } else {
          refreshSpinner.classList.remove('visible');
        }
      };
      const onEnd = () => {
        finish();
        if (refreshSpinner.classList.contains('visible')) {
          refreshSpinner.classList.remove('visible');
          location.reload();
        }
      };
      const finish = () => {
        eventSource.removeEventListener('touchmove', onMove);
        eventSource.removeEventListener('touchend', onEnd);
        eventSource.removeEventListener('touchcancel', finish);
      };
      eventSource.addEventListener('touchstart', ev => {
        startY = ev.touches[0].clientY;
        scrollContainer = document.querySelector('main');
        if (scrollContainer && scrollContainer.scrollTop === 0) {
          eventSource.addEventListener('touchmove', onMove);
          eventSource.addEventListener('touchend', onEnd);
          eventSource.addEventListener('touchcancel', finish);
        }
      });
    },

    isTemplateWidget(name) {
      return this._templateWidgets.includes(name);
    },

    /**
     * Registers customElements for all templates in the given xml that are direct children of a <templates structure="tile"> element
     * @param xml {XMLDocument}
     */
    registerTemplates(xml) {
      if (this._templateWidgets === null) {
        this._templateWidgets = [];
      }
      for (const template of xml.querySelectorAll('templates[structure=\'tile\'] > template')) {
        const className = qx.lang.String.firstUp(qx.lang.String.camelCase(template.getAttribute('id')));
        let Clazz = qx.Class.getByName(`cv.ui.structure.tile.widgets.${className}`);
        if (!Clazz) {
          Clazz = cv.ui.structure.tile.widgets.TemplateWidget;
        }
        customElements.define(
          cv.ui.structure.tile.Controller.PREFIX + template.getAttribute('id'),
          class extends TemplatedElement {
            constructor() {
              super(template.getAttribute('id'), Clazz);
            }
          }
        );
        this._templateWidgets.push(cv.ui.structure.tile.Controller.PREFIX + template.getAttribute('id'));
      }
    },
    updateSentryScope() {
      if (cv.Config.sentryEnabled && window.Sentry) {
        Sentry.setTag('ui.structure', 'tile');
        Sentry.setTag('ui.design', cv.Config.getDesign());
      }
    }
  },

  defer(statics) {
    if (!window.cvTestMode) {
      // do not apply ourselves automatically in test mode
      cv.Application.structureController = statics.getInstance();
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    qx.locale.Manager.getInstance().removeListener('changeLocale', this._onChangeLocale, this);
    this.__detachMainScrollListener();
    this.__detachThemeChangeListener();
    this.__disconnectVisibilityObserver();
  }
});

class QxConnector extends HTMLElement {
  constructor(QxClass) {
    super();
    this.templateElement = false;
    if (QxClass) {
      if (qx.Class.isSubClassOf(QxClass, cv.ui.structure.tile.elements.AbstractCustomElement)) {
        this._instance = new QxClass(this);
      } else {
        throw Error(QxClass + ' must be a subclass of cv.ui.structure.tile.elements.AbstractCustomElement');
      }
    }
    if (this.hasAttribute('colspan')) {
      this.classList.add('colspan-' + this.getAttribute('colspan'));
    }
    if (this.hasAttribute('rowspan')) {
      this.classList.add('rowspan-' + this.getAttribute('rowspan'));
    }
  }

  getInstance() {
    return this._instance;
  }

  connectedCallback() {
    if (this._instance && this.templateElement === false && !QxConnector.moving) {
      this._instance.setConnected(true);
    }
  }

  disconnectedCallback() {
    if (this._instance && this.templateElement === false && !QxConnector.moving) {
      this._instance.setConnected(false);
    }
  }

  attributeChangedCallback(name, oldValue, newValue) {
    name = qx.lang.String.camelCase(name);
    if (this._instance && qx.Class.hasProperty(this._instance.constructor, name)) {
      this._instance.set(name, newValue);
    }
  }
}

// true while connected elements are moved inside the document (they keep their state then)
QxConnector.moving = false;

window.QxConnector = QxConnector;

class TemplatedElement extends QxConnector {
  constructor(templateId, QxClass) {
    super(QxClass);
    this.templateElement = true;
    const renderAttributeName = 'data-cv-rendered';
    if (this.getAttribute(renderAttributeName) === 'true') {
      // do not render the template twice
      return;
    }
    const controller = cv.ui.structure.tile.Controller.getInstance();
    let template = document.getElementById(templateId);
    if (template) {
      const slotAttributes = ['name', 'replaces', 'parent-scope'];
      const content = template.content.cloneNode(true);

      // copy all attributes, except 'id' of the template itself to the widget
      for (const name of template.getAttributeNames()) {
        if (name !== 'id' && !this.hasAttribute(name)) {
          this.setAttribute(name, template.getAttribute(name));
        }
      }

      // move slots into template
      for (let slot of content.querySelectorAll('slot')) {
        const slotName = slot.getAttribute('name');
        const replacementSelector = slot.hasAttribute('replaces') ? slot.getAttribute('replaces') : '';
        const slotParentScope = slot.hasAttribute('parent-scope') ? parseInt(slot.getAttribute('parent-scope')) : 0;
        let slotContents = this.querySelectorAll(`[slot='${slotName}']`);
        if (slotContents.length === 0 && slotName === 'default') {
          // add all elements that have no slot to this default slot
          slotContents = this.querySelectorAll(':scope > *:not([slot])');
        }
        const attrs = {};
        for (let i = 0, l = slot.attributes.length; i < l; i++) {
          if (!slotAttributes.includes(slot.attributes[i].name)) {
            attrs[slot.attributes[i].name] = slot.attributes[i].value;
          }
        }
        if (slotContents.length > 0) {
          Array.from(slotContents).forEach(slotContent => {
            const newNode = slotContent.cloneNode(true);
            Object.keys(attrs).forEach(attrName => {
              if (newNode.hasAttribute(attrName)) {
                if (attrName === 'class') {
                  // append it
                  newNode.classList.add(attrs[attrName]);
                } else {
                  qx.log.Logger.debug(controller, '[' + templateId + '] attribute', attrName, 'already set, skipping');
                }
              } else {
                newNode.setAttribute(attrName, attrs[attrName]);
              }
            });
            newNode.removeAttribute('slot');
            slot.parentNode.insertBefore(newNode, slot);
          });
          slot.remove();
          if (replacementSelector) {
            content.querySelectorAll(replacementSelector).forEach(replaced => {
              replaced.remove();
            });
          }
        } else {
          let parentNode = slot.parentNode;
          if (slotParentScope > 0) {
            // got slotParentScope elements up and remove that one
            let i = slotParentScope - 1;
            while (i > 0) {
              parentNode = parentNode.parentNode;
              i--;
            }
            if (parentNode) {
              parentNode.remove();
            }
          } else {
            slot.remove();
            if (parentNode.children.length === 0 && slotParentScope >= 0) {
              // also remove slots parent when it has no content
              // can be obeyed by setting parent-scope="-1"
              parentNode.remove();
            }
          }
        }
      }
      // transfer attribute slots
      const attributes = this.getAttributeNames();
      for (const name of attributes) {
        let value = this.getAttribute(name);
        const slotAttributeName = `slot-${name}`;
        const targets = content.querySelectorAll(`[${slotAttributeName}]`);
        let targetName = name;

        for (const target of targets) {
          if (target.hasAttribute(slotAttributeName)) {
            const targetValue = target.getAttribute(slotAttributeName);
            if (targetValue.startsWith(':')) {
              // this template slot-attribute contains some configuration
              for (const entry of targetValue.substring(1).split(',')) {
                const [key, val] = entry.split('=');
                switch (key) {
                  case 'target':
                    targetName = val;
                    break;
                  case 'value':
                    // not needed here
                    break;
                  default:
                    qx.log.Logger.error(this, 'unhandled slot-attribute configuration key', key);
                    break;
                }
              }
            }
          }

          target.setAttribute(targetName, value);
          target.removeAttribute(slotAttributeName);
        }
        if (targets.length > 0) {
          this.removeAttribute(name);
        }
      }

      for (const elem of content.querySelectorAll('*')) {
        for (const attr of [...elem.attributes]) {
          if (attr.name.startsWith('slot-')) {
            let attrValue = attr.value;
            let targetName = attr.name.substring(5);
            // only e.g. map slot-progress-mapping to mapping if we have no slot-mapping attribute
            if (attr.name.endsWith('-mapping') && elem.hasAttribute('slot-mapping')) {
              targetName = 'mapping';
            } else if (attr.name.endsWith('-styling') && elem.hasAttribute('slot-styling')) {
              targetName = 'styling';
            } else if (attr.name.endsWith('-format') && elem.hasAttribute('slot-format')) {
              targetName = 'format';
            } else if (attr.value.startsWith(':')) {
              attrValue = '';
              // this template slot-attribute contains some configuration
              const parts = attr.value.substring(1).split(',');
              for (const entry of parts) {
                const [key, val] = entry.split('=');
                switch (key) {
                  case 'target':
                    targetName = val;
                    break;
                  case 'value':
                    attrValue = val;
                    break;
                  default:
                    qx.log.Logger.error(this, 'unhandled slot-attribute configuration key', key);
                    break;
                }
              }
            }
            if (attrValue) {
              elem.setAttribute(targetName, attrValue);
            }
            elem.removeAttribute(attr.name);
          }
        }
      }

      // clear content
      this.innerHTML = '';
      this.templateElement = false;
      this.appendChild(content);
      this.classList.add('cv-widget');
      this.setAttribute(renderAttributeName, 'true');
    } else {
      qx.log.Logger.error(controller, '[' + templateId + '] no template found for id', templateId);
    }
  }
}
