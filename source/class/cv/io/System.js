/* System.js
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
 * A backend client to handle internal system states.
 * With this backend you get access to e.g. backend connection states, currently shown page in the UI and can
 * trigger some things like:
 * - Restart a backend connection
 * - navigate to another page
 * - reload the browser
 * - trigger HTTP requests
 */
qx.Class.define('cv.io.System', {
  extend: cv.io.AbstractClient,
  implement: cv.io.IClient,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this.addresses = [];
    this.implementedAddresses = ['browser', 'client:id', 'design', 'nav:current-page', 'theme'];
    this.__persistedTargets = {
      theme: '_applyTheme',
      design: '_applyDesign',
      'client:id': '_applyCid'
    };
    qx.event.message.Bus.subscribe('cv.ui.structure.tile.currentPage', this._onPageChange, this);

    // set client id
    this.setCid(cv.Config.clientID);
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    // system backend is always connected
    connected: {
      refine: true,
      init: true
    },
    cid: {
      check: 'String',
      nullable: true,
      apply: '_applyCid'
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    backendName: 'system',
    addresses: null,
    implementedAddresses: null,
    __persistedTargets: null,
    __themeMediaQuery: null,
    __themeChangeHandler: null,

    _onPageChange(ev) {
      const page = ev.getData();
      const data = {};
      data['nav:current-page'] = page.getAttribute('id');
      cv.data.Model.getInstance().updateFrom('system', data);
    },

    _applyCid(value) {
      const data = {};
      data['client:id'] = value;
      cv.data.Model.getInstance().updateFrom('system', data);
    },

    getType() {
      return this.backendName;
    },

    receive(json) {},

    login(loginOnly, credentials, callback, context) {
      if (callback) {
        callback.call(context);
      }
    },

    subscribe(addresses, filters) {
      this.addresses = addresses ? addresses : [];
      let themeApplied = false;
      if (qx.core.Environment.get('html.storage.local')) {
        let value;
        for (const name in this.__persistedTargets) {
          value = localStorage.getItem('system:' + name);
          if (value) {
            const func = this[this.__persistedTargets[name]];
            if (typeof func === 'function') {
              func.call(this, value);
              if (name === 'theme') {
                themeApplied = true;
              }
            } else {
              this.error(name + 'is no function');
            }
          }
        }
      }
      if (!themeApplied) {
        // No manual/backend override: use the configured theme, the operating
        // system preference or the dark default when neither states a theme.
        const { theme } = cv.Config.configSettings;
        if (theme && theme !== 'system') {
          this._applyTheme(theme);
        } else {
          this._initThemeFallback();
        }
      }
    },

    addSubscription(address) {
      if (!this.addresses.includes(address)) {
        this.addresses.push(address);
      }
    },

    write(address, value, options) {
      if (address) {
        const parts = address.split(':');
        const target = parts.shift();
        if (target === 'backend') {
          const name = parts.shift();
          const backend = name === 'system' ? this : cv.io.BackendConnections.getClient(name);
          if (backend) {
            switch (value) {
              case 'restart':
                backend.restart(true);
                break;

              default:
                this.warn('unhandled backend action:', value);
            }
          }
        } else if (target === 'browser') {
          let url;
          switch (value) {
            case 'reload':
              window.location.reload();
              break;

            case 'forced-reload':
              url = new URL(window.location.href);
              url.searchParams.set('forceReload', 'true');
              window.location.replace(url.toString());
              break;

            default:
              this.warn('unhandled browser action:', value);
          }
        } else if (target === 'nav') {
          const action = parts.shift();
          switch (action) {
            case 'current-page':
              cv.Application.structureController.scrollToPage(value);
              break;
          }
        } else if (target === 'theme') {
          this._applyTheme(value);
        } else if (target === 'design') {
          this._applyDesign(value);
        } else if (target === 'http' || target === 'https') {
          // send HTTP request, ignore the answer
          if (parts.length >= 2 && parts[0] === 'proxy') {
            const url = new URL(cv.io.rest.Client.getBaseUrl() + '/proxy', window.location.origin);

            url.searchParams.set('url', target + ':' + parts[1]);
            address = url.toString();
          }
          const xhr = new qx.io.request.Xhr(address);
          xhr.send();
        } else if (target === 'state' || target === 'notification') {
          // just write the value to the states to update Listeners
          cv.data.Model.getInstance().onUpdate(address, value, 'system');
        }

        if (qx.core.Environment.get('html.storage.local') && target in this.__persistedTargets) {
          localStorage.setItem('system:' + target, value);
        }
      }
    },

    /**
     * Apply an explicit light/dark mode chosen by the user or the backend.
     * An explicit choice always wins over the operating system preference,
     * therefore the OS theme fallback is detached.
     *
     * @param theme {String} "light" or "dark"
     */
    _applyTheme(theme) {
      this.__detachThemeFallback();
      this.__applyThemeValue(theme);
    },

    /**
     * Apply the theme attribute and notify listeners without detaching the
     * operating system fallback.
     *
     * @param theme {String} "light" or "dark"
     */
    __applyThemeValue(theme) {
      document.documentElement.setAttribute('data-theme', theme);
      cv.data.Model.getInstance().onUpdate('theme', theme, 'system');
      qx.event.message.Bus.dispatchByName('cv.design.modeChanged', theme);
    },

    /**
     * Follow the operating system light/dark preference as long as no explicit
     * theme has been selected. This is the lowest priority in the theme
     * cascade (manual override -> backend address -> config -> prefers-color-scheme);
     * the dark theme is used when the system does not state a preference.
     */
    _initThemeFallback() {
      if (typeof window.matchMedia !== 'function') {
        this.__applyThemeValue('dark');
        return;
      }
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const apply = () => this.__applyThemeValue(cv.Config.resolveSystemTheme());
      apply();
      this.__themeMediaQuery = mediaQuery;
      this.__themeChangeHandler = () => apply();
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', this.__themeChangeHandler);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(this.__themeChangeHandler);
      }
    },

    /**
     * Stop following the operating system theme preference.
     */
    __detachThemeFallback() {
      if (!this.__themeMediaQuery) {
        return;
      }
      if (typeof this.__themeMediaQuery.removeEventListener === 'function') {
        this.__themeMediaQuery.removeEventListener('change', this.__themeChangeHandler);
      } else if (typeof this.__themeMediaQuery.removeListener === 'function') {
        this.__themeMediaQuery.removeListener(this.__themeChangeHandler);
      }
      this.__themeMediaQuery = null;
      this.__themeChangeHandler = null;
    },

    /**
     * Switch to another design. Used for the system target "design" so the
     * design can be changed by a group address (e.g. day/night designs).
     * Because the design and its assets are resolved during startup a reload
     * is used to apply the new design.
     *
     * @param design {String} name of the design
     */
    _applyDesign(design) {
      if (!design) {
        return;
      }
      const structure = cv.Config.getStructureName();
      const designs = cv.Config.designStructureMap[structure] || [];
      if (designs.indexOf(design) === -1) {
        this.warn('unknown design "' + design + '" for structure "' + structure + '"');
        return;
      }
      document.documentElement.setAttribute('data-design', design);
      // Persist before the reload so the choice survives the navigation.
      if (qx.core.Environment.get('html.storage.local')) {
        localStorage.setItem('system:design', design);
      }
      if (design === cv.Config.getDesign()) {
        return;
      }
      // Never navigate during (Karma) tests: a full page reload aborts the run.
      if (cv.Config.testMode || window.cvTestMode) {
        return;
      }
      const parts = window.location.href.split('#');
      let url = qx.util.Uri.appendParamsToUrl(parts[0], { design: design });
      if (parts.length > 1) {
        url += '#' + parts[1];
      }
      cv.util.Location.setHref(url);
    },

    restart() {},

    stop() {},

    getResourcePath(name, params) {
      if (name === 'charts') {
        return null;
      }
      return name;
    },

    getLastError() {
      return null;
    },

    getBackend() {
      return new Map();
    },

    authorize(req) {},
    canAuthorize() {
      return false;
    },

    terminate() {},

    update(json) {},
    record(type, data) {},
    showError(type, message, args) {},

    // not used / needed in this client
    setInitialAddresses(addresses) {},

    hasCustomChartsDataProcessor() {
      return false;
    },
    processChartsData(data) {
      return data;
    },
    hasProvider(name) {
      return name === 'addresses';
    },
    getProviderUrl(name) {
      return null;
    },

    getProviderData(name, format) {
      if (name === 'addresses') {
        const addresses = [...this.implementedAddresses];
        for (const backend of Object.keys(cv.io.BackendConnections.getClients())) {
          if (backend !== this.backendName) {
            addresses.push(`backend:${backend}`, `backend:${backend}:connected`);
          }
        }
        const data = addresses.map(address =>
          format === 'monaco'
            ? {
              label: address,
              insertText: address,
              kind: window.monaco.languages.CompletionItemKind.Value
            }
            : { label: address, value: address }
        );
        return Promise.resolve(data);
      }
      return null;
    },

    getProviderConvertFunction(name, format) {
      return null;
    }
  }
});
