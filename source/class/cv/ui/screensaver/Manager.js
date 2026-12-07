/* Manager.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General
 * Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

/**
 * Generic screen saver framework.
 *
 * Responsibilities of the manager:
 * - detect user inactivity and show a configured screen saver,
 * - support multiple, pluggable screen savers ({@link #registerScreenSaver}),
 * - select among multiple configured screen savers by their `priority` and an
 *   optional time window (`from`/`to`),
 * - actively show a scheduled screen saver when its time window starts,
 * - expose a small API so the active/default screen saver can later be changed
 *   by a group address (see PR #1574 `systemtrigger`).
 *
 * The manager owns the overlay shell, wake handling and the idle/schedule
 * timers. The actual content is provided by the screen savers.
 *
 * Burn-in protection is NOT handled here: it protects the visu content and is
 * managed by {@link cv.ui.BurnInProtection}, completely independently of the
 * screen savers.
 *
 * Configuration (see {@link #init}):
 * - `standby`: seconds without interaction before an individual saver appears
 * - one or more `<screensaver name="..." priority="...">` entries, each with
 *   optional `from`/`to` (schedule window), `values` and `options`
 */
qx.Class.define('cv.ui.screensaver.Manager', {
  extend: qx.core.Object,
  type: 'singleton',

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();

    this.__enabled = false;
    this.__visible = false;
    this.__overlay = null;
    this.__contentEl = null;
    this.__saver = null;
    this.__activeName = null;
    this.__reason = null;
    this.__timer = null;
    this.__attached = false;
    this.__activityHandler = null;
    this.__swallowUntil = 0;
    this.__lastActivity = 0;
    this.__dismissed = new Map();

    this.__registry = {};
    this.__registry[cv.ui.screensaver.Manager.DEFAULT_SCREENSAVER] = cv.ui.screensaver.Clock;
    this.__registry.black = cv.ui.screensaver.Black;
    this.__registry.slideshow = cv.ui.screensaver.SlideShow;
    this.__registry.snowfall = cv.ui.screensaver.SnowFall;
    this.__registry.fireworks = cv.ui.screensaver.Fireworks;
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    /**
     * Seconds without user interaction before the screen saver appears.
     * A value <= 0 disables the framework.
     */
    idleTime: {
      check: 'Number',
      init: 0
    },

    /**
     * Configured screen savers: `[{ name, priority, from, to, values, options }]`.
     * Lower priority numbers win when several entries match.
     */
    configuredScreenSavers: {
      check: 'Array',
      init: []
    },

    /**
     * Name used when none of the configured entries matches (e.g. manual API).
     */
    defaultScreenSaver: {
      check: 'String',
      init: 'clock'
    },

    /**
     * Fallback values for the clock screen saver (older API).
     */
    values: {
      check: 'Array',
      init: []
    },

    /**
     * Global fallback options, merged with the options of the selected entry.
     */
    options: {
      check: 'Object',
      init: {}
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    DEFAULT_SCREENSAVER: 'clock',
    DEFAULT_IDLE_TIME: 45,

    /**
     * Parse a `values` list. Each entry is either a bare address or an
     * `address:label` pair, entries are separated by commas.
     *
     * @param input {String|Array} raw value from config or URL
     * @return {Array<Object>} list of `{ address, label }`
     */
    parseValues(input) {
      if (!input) {
        return [];
      }
      if (Array.isArray(input)) {
        return input;
      }
      return String(input)
        .split(',')
        .map(item => {
          const trimmed = item.trim();
          if (!trimmed) {
            return null;
          }
          const separator = trimmed.indexOf(':');
          if (separator === -1) {
            return { address: trimmed, label: '' };
          }
          return {
            address: trimmed.substring(0, separator).trim(),
            label: trimmed.substring(separator + 1).trim()
          };
        })
        .filter(Boolean);
    },

    /**
     * Parse an `options` string (`key=value;key=value`).
     *
     * @param input {String|Object} raw value from config or URL
     * @return {Object} parsed options
     */
    parseOptions(input) {
      if (!input) {
        return {};
      }
      if (typeof input === 'object') {
        return input;
      }
      const options = {};
      String(input)
        .split(';')
        .forEach(part => {
          const trimmed = part.trim();
          if (!trimmed) {
            return;
          }
          const separator = trimmed.indexOf('=');
          if (separator === -1) {
            options[trimmed] = true;
          } else {
            options[trimmed.substring(0, separator).trim()] = trimmed.substring(separator + 1).trim();
          }
        });
      return options;
    },

    /**
     * Read a `<screensaver>` configuration element into a configured saver
     * entry.
     *
     * @param element {Element} the `<screensaver>` element
     * @return {Object|null} `{ name, priority, from, to, values, standby, message, options }`
     */
    parseScreenSaverConfig(element) {
      if (!element) {
        return null;
      }
      const standby = parseFloat(element.getAttribute('standby'));
      const priority = parseInt(element.getAttribute('priority'), 10);
      return {
        name: element.getAttribute('name') || cv.ui.screensaver.Manager.DEFAULT_SCREENSAVER,
        priority: isNaN(priority) ? 0 : priority,
        from: element.getAttribute('from') || null,
        to: element.getAttribute('to') || null,
        values: element.getAttribute('values'),
        message: element.getAttribute('message'),
        standby: isNaN(standby) ? null : standby,
        whitelist: element.getAttribute('whitelist'),
        blacklist: element.getAttribute('blacklist'),
        options: cv.ui.screensaver.Manager.parseOptions(element.getAttribute('options'))
      };
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __enabled: null,
    __visible: null,
    __overlay: null,
    __contentEl: null,
    __saver: null,
    __activeName: null,
    __activeEntry: null,
    __reason: null,
    __timer: null,
    __attached: null,
    __activityHandler: null,
    __swallowUntil: null,
    __lastActivity: null,
    __dismissed: null,
    __registry: null,

    /**
     * Configure and enable the framework. Reads the settings from
     * {@link cv.Config} when not given explicitly.
     *
     * @param settings {Object?} optional configuration overrides
     * @return {cv.ui.screensaver.Manager} this
     */
    init(settings) {
      settings = settings || {};
      const config = cv.Config.configSettings || {};
      const configured = settings.configuredScreenSavers ?? config.screenSavers;
      const entries = Array.isArray(configured) ? configured.map(entry => ({ ...entry })) : [];
      if (cv.Config.screensaver === 'false' || (!entries.length && settings.idleTime == null)) {
        this.destroy();
        return this;
      }

      const idleTime = settings.idleTime ?? cv.ui.screensaver.Manager.DEFAULT_IDLE_TIME;
      if (!Number.isFinite(idleTime) || idleTime <= 0) {
        this.destroy();
        return this;
      }
      this.destroy();
      this.setIdleTime(idleTime);

      // apply URL/programmatic overrides for the clock values
      const clockValues = settings.values ?? cv.Config.screensaverValues ?? cv.Config.standbyValues;
      if (clockValues != null) {
        for (const clock of entries.filter(entry => entry.name === 'clock')) {
          clock.values = clockValues;
        }
        if (!entries.length && settings.idleTime != null) {
          entries.push({ name: 'clock', priority: 0, values: clockValues });
        }
      }
      this.setConfiguredScreenSavers(entries);

      // fallback default name
      let defaultScreenSaver =
        settings.defaultScreenSaver !== undefined && settings.defaultScreenSaver !== null
          ? settings.defaultScreenSaver
          : cv.Config.screensaver !== undefined && cv.Config.screensaver !== null
            ? cv.Config.screensaver
            : config.screensaver;
      if (!defaultScreenSaver) {
        const always = entries.filter(entry => !entry.from && !entry.to);
        if (always.length) {
          // the lowest priority number wins
          always.sort((a, b) => (a.priority || 0) - (b.priority || 0));
          defaultScreenSaver = always[0].name;
        }
      }
      this.setDefaultScreenSaver(defaultScreenSaver || cv.ui.screensaver.Manager.DEFAULT_SCREENSAVER);

      // global fallback options
      const rawOptions =
        settings.options !== undefined && settings.options !== null
          ? settings.options
          : cv.Config.screensaverOptions !== undefined && cv.Config.screensaverOptions !== null
            ? cv.Config.screensaverOptions
            : config.screensaverOptions;
      this.setOptions(
        rawOptions && typeof rawOptions === 'object'
          ? rawOptions
          : cv.ui.screensaver.Manager.parseOptions(rawOptions)
      );

      this.__enabled = true;
      this.__attachListeners();
      this.__lastActivity = Date.now();
      this.__evaluate();
      return this;
    },

    /**
     * @return {Boolean} true when the framework is active (timeout configured)
     */
    isEnabled() {
      return this.__enabled === true;
    },

    /**
     * @return {Boolean} true while a screen saver is visible
     */
    isVisible() {
      return this.__visible === true;
    },

    /**
     * @return {String|null} name of the currently visible screen saver
     */
    getActiveScreenSaver() {
      return this.__activeName;
    },

    /**
     * Show a screen saver immediately.
     *
     * @param name {String?} screen saver name (default automatic selection)
     * @param reason {String?} `idle`, `scheduled`, `manual`
     * @param entry {Object?} configured entry providing values/options
     * @return {cv.ui.screensaver.Manager} this
     */
    show(name, reason, entry) {
      if (!this.__enabled) {
        return this;
      }
      if (!name) {
        entry = this._selectConfiguredScreenSaver(new Date());
        if (!entry && this.getConfiguredScreenSavers().length) {
          return this;
        }
        name = entry?.name ?? this.getDefaultScreenSaver();
      }
      reason = reason || 'manual';
      entry = entry || this._findEntryForName(name);

      const wasVisible = this.__visible;
      if (wasVisible && this.__activeName === name && this.__activeEntry === entry) {
        this.__reason = reason;
        return this;
      }

      // validate before touching the DOM
      const saver = this._createScreenSaver(name);
      if (!saver) {
        this.warn('Unknown screen saver "' + name + '"');
        return this;
      }

      if (wasVisible) {
        this._teardownSaver();
      } else {
        this.__createOverlay();
        this.__visible = true;
        document.body.classList.add('cv-screensaver-active');
      }
      saver.init(this._getSaverConfig(entry));
      saver.show(this.__contentEl);
      this.__saver = saver;
      this.__activeName = name;
      this.__activeEntry = entry;
      this.__reason = reason;
      if (this.__overlay) {
        // lets designs target a specific screen saver
        this.__overlay.setAttribute('data-screensaver', name);
      }
      if (!wasVisible) {
        // each screen saver may opt out of the blend-in
        this.__applyBlendIn(saver);
      }

      qx.event.message.Bus.dispatchByName('cv.screensaver.show', { name });
      return this;
    },

    /**
     * Hide the current screen saver.
     *
     * @return {cv.ui.screensaver.Manager} this
     */
    hide(resetIdle = true) {
      if (!this.__visible) {
        return this;
      }
      const wasName = this.__activeName;
      if (resetIdle && this.__activeEntry && this.__getDelay(this.__activeEntry) === 0) {
        const now = new Date();
        const window = this.__getRuleWindow(this.__activeEntry, now);
        if (window?.start <= now || !(this.__activeEntry.from && this.__activeEntry.to)) {
          this.__dismissed.set(this.__activeEntry, window?.end ?? Infinity);
        }
      }
      this._teardownSaver();
      this.__removeOverlay();
      this.__visible = false;
      this.__reason = null;
      document.body.classList.remove('cv-screensaver-active');

      qx.event.message.Bus.dispatchByName('cv.screensaver.hide', { name: wasName });
      if (this.__enabled && resetIdle) {
        this.__lastActivity = Date.now();
        this.__evaluate();
      }
      return this;
    },

    /**
     * Force a screen saver to be shown. This is the entry point for an
     * external trigger (e.g. a group address via `systemtrigger`).
     *
     * @param name {String} screen saver name
     * @return {cv.ui.screensaver.Manager} this
     */
    trigger(name) {
      // respect the client filter of configured entries with this name; an
      // unconfigured name (manual API) is always allowed
      const entries = (this.getConfiguredScreenSavers() || []).filter(entry => entry.name === name);
      if (
        entries.length &&
        !entries.some(entry => cv.util.ClientFilter.isAllowed(cv.Config.clientID, entry.whitelist, entry.blacklist))
      ) {
        return this;
      }
      return this.show(name, 'manual', this._findEntryForName(name));
    },

    /**
     * Alias of {@link #trigger} so a GA backed configuration can set the
     * active screen saver directly.
     *
     * @param name {String} screen saver name
     * @return {cv.ui.screensaver.Manager} this
     */
    setActiveScreenSaver(name) {
      return this.trigger(name);
    },

    /**
     * Register an additional screen saver implementation.
     *
     * @param name {String} unique name
     * @param SaverClass {Class} class implementing cv.ui.screensaver.IScreenSaver
     * @return {cv.ui.screensaver.Manager} this
     */
    registerScreenSaver(name, SaverClass) {
      this.__registry[name] = SaverClass;
      return this;
    },

    /**
     * @return {Array<String>} names of all registered screen savers
     */
    getRegisteredScreenSavers() {
      return Object.keys(this.__registry);
    },

    /**
     * Disable the framework and release all listeners, timers and DOM.
     *
     * @return {cv.ui.screensaver.Manager} this
     */
    destroy() {
      this.__enabled = false;
      this.hide(false);
      clearTimeout(this.__timer);
      this.__timer = null;
      this.__detachListeners();
      this.__dismissed.clear();
      return this;
    },

    /*
    -----------------------------------------------
      automatic selection / schedule
    -----------------------------------------------
    */

    _selectConfiguredScreenSaver(date) {
      return this.__getSelection(date, -Infinity).entry;
    },

    __getDelay(entry) {
      return entry.standby ?? (entry.from && entry.to ? 0 : this.getIdleTime());
    },

    __getSelection(date, idleSince) {
      const now = date.getTime();
      let entry = null;
      let next = Infinity;
      for (const candidate of this.getConfiguredScreenSavers()) {
        if (!cv.util.ClientFilter.isAllowed(cv.Config.clientID, candidate.whitelist, candidate.blacklist)) {
          continue;
        }
        const scheduled = candidate.from && candidate.to;
        const window = scheduled ? this.__getRuleWindow(candidate, date) : null;
        const delay = this.__getDelay(candidate);
        if (!Number.isFinite(delay) || delay < 0 || (scheduled && !window)) {
          continue;
        }
        const end = window?.end ?? Infinity;
        const available = Math.max(idleSince + delay * 1000, window?.start ?? -Infinity,
          this.__dismissed.get(candidate) ?? -Infinity);
        if (now < end) {
          next = Math.min(next, end, available > now ? available : Infinity);
        }
        if (available <= now && now < end && (!entry || (candidate.priority || 0) < (entry.priority || 0))) {
          entry = candidate;
        }
      }
      return { entry, next };
    },

    /**
     * @param name {String} screen saver name
     * @return {Object|null} the highest priority configured entry for the name
     */
    _findEntryForName(name) {
      const entries = this.getConfiguredScreenSavers() || [];
      let best = null;
      entries.forEach(entry => {
        if (!cv.util.ClientFilter.isAllowed(cv.Config.clientID, entry.whitelist, entry.blacklist)) {
          return;
        }
        // the lowest priority number wins
        if (entry.name === name && (!best || (entry.priority || 0) < (best.priority || 0))) {
          best = entry;
        }
      });
      return best;
    },

    /**
     * Return the current or next occurrence of a configured time window.
     */
    __getRuleWindow(rule, now) {
      if (!rule.from || !rule.to) {
        return null;
      }
      const yearly = /^\d{2}-\d{2}T\d{2}:\d{2}$/.test(rule.from);
      const year = now.getFullYear();
      for (const startYear of yearly ? [year - 1, year, year + 1] : [year]) {
        const from = this._parseDateSpec(rule.from, startYear);
        let to = this._parseDateSpec(rule.to, startYear);
        if (!from || !to) {
          return null;
        }
        if (yearly && to <= from) {
          to = this._parseDateSpec(rule.to, startYear + 1);
        }
        if (to > from && to > now) {
          return { start: from.getTime(), end: to.getTime() };
        }
      }
      return null;
    },

    /**
     * @param spec {String} `MM-DDTHH:mm` or `YYYY-MM-DDTHH:mm`
     * @param year {Number} year used for yearless specs
     * @return {Date|null} parsed date
     */
    _parseDateSpec(spec, year) {
      let match = /^(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(spec);
      if (match) {
        return new Date(year, +match[1] - 1, +match[2], +match[3], +match[4], 0, 0);
      }
      match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(spec);
      if (match) {
        return new Date(+match[1], +match[2] - 1, +match[3], +match[4], +match[5], 0, 0);
      }
      return null;
    },

    /**
     * Re-evaluate at the next idle deadline or time-window boundary.
     */
    __evaluate() {
      if (!this.__enabled) {
        return;
      }
      clearTimeout(this.__timer);
      this.__timer = null;

      const date = new Date();
      const now = date.getTime();
      const { entry, next } = this.__getSelection(date, this.__lastActivity);
      const fallbackAt = this.__lastActivity + this.getIdleTime() * 1000;
      const useFallback = !this.getConfiguredScreenSavers().length;
      const wakeAt = useFallback && fallbackAt > now ? fallbackAt : next;
      if (Number.isFinite(wakeAt)) {
        this.__timer = setTimeout(() => this.__evaluate(), Math.min(Math.ceil(wakeAt - now), 2147483647));
      }

      const scheduled = entry?.from && entry?.to;
      if (this.__reason === 'manual' && !scheduled) {
        return;
      }
      if (entry) {
        this.show(entry.name, scheduled ? 'scheduled' : 'idle', entry);
      } else if (useFallback && fallbackAt <= now) {
        this.show(this.getDefaultScreenSaver(), 'idle');
      } else if (this.__visible) {
        this.hide(false);
      }
    },

    /*
    -----------------------------------------------
      internals
    -----------------------------------------------
    */

    /**
     * @param name {String} screen saver name
     * @return {cv.ui.screensaver.IScreenSaver|null} new instance
     */
    _createScreenSaver(name) {
      const SaverClass = this.__registry[name];
      if (!SaverClass) {
        return null;
      }
      return new SaverClass();
    },

    /**
     * @param entry {Object?} configured saver entry
     * @return {Object} saver configuration
     */
    _getSaverConfig(entry) {
      const config = Object.assign({}, this.getOptions(), entry && entry.options ? entry.options : {});
      delete config.message;
      if (entry?.message != null) {
        config.message = entry.message;
      }
      const values = entry && entry.values != null ? entry.values : this.getValues();
      if (values != null) {
        config.values = Array.isArray(values)
          ? values
          : cv.ui.screensaver.Manager.parseValues(values);
      }
      return config;
    },

    /**
     * Destroy the current saver.
     */
    _teardownSaver() {
      if (this.__saver) {
        this.__saver.destroy();
        this.__saver = null;
      }
      if (this.__contentEl) {
        this.__contentEl.innerHTML = '';
      }
      this.__activeName = null;
      this.__activeEntry = null;
    },

    /**
     * Create the full screen overlay shell.
     */
    __createOverlay() {
      const overlay = document.createElement('div');
      overlay.id = 'cv-screensaver-overlay';
      overlay.className = 'cv-screensaver-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-label', qx.locale.Manager.tr('Screen saver'));

      const content = document.createElement('div');
      content.className = 'cv-screensaver-content';
      overlay.appendChild(content);
      document.body.appendChild(overlay);

      this.__overlay = overlay;
      this.__contentEl = content;
    },

    /**
     * Fade the overlay in unless the screen saver opts out. The transition
     * itself lives in CSS (and is disabled for reduced motion there), so
     * designs can adjust the duration via `--cv-screensaver-blend-duration`.
     *
     * @param saver {cv.ui.screensaver.IScreenSaver} active screen saver
     */
    __applyBlendIn(saver) {
      const overlay = this.__overlay;
      if (!overlay) {
        return;
      }
      const blendIn =
        !saver || typeof saver.shouldBlendIn !== 'function' || saver.shouldBlendIn();
      if (!blendIn) {
        overlay.classList.add('no-blend');
        overlay.classList.add('cv-screensaver-visible');
        return;
      }
      overlay.classList.remove('no-blend');
      // reveal on the next frame so the CSS opacity transition runs
      window.requestAnimationFrame(() => {
        if (this.__overlay === overlay) {
          overlay.classList.add('cv-screensaver-visible');
        }
      });
    },

    /**
     * Remove the overlay shell.
     */
    __removeOverlay() {
      if (this.__overlay && this.__overlay.parentNode) {
        this.__overlay.parentNode.removeChild(this.__overlay);
      }
      this.__overlay = null;
      this.__contentEl = null;
    },

    /*
    -----------------------------------------------
      user activity / wake handling
    -----------------------------------------------
    */

    /**
     * Attach the global user activity listeners (capture phase so wake events
     * can be consumed before they reach any widget).
     */
    __attachListeners() {
      if (this.__attached) {
        return;
      }
      this.__activityHandler = this._onGlobalActivity.bind(this);

      const activeOptions = { capture: true, passive: false };
      ['pointerdown', 'touchstart', 'keydown', 'click', 'pointerup', 'mouseup'].forEach(type => {
        window.addEventListener(type, this.__activityHandler, activeOptions);
      });
      const passiveOptions = { capture: true, passive: true };
      ['mousemove', 'wheel'].forEach(type => {
        window.addEventListener(type, this.__activityHandler, passiveOptions);
      });
      this.__attached = true;
    },

    /**
     * Detach the global user activity listeners.
     */
    __detachListeners() {
      if (!this.__attached) {
        return;
      }
      [
        'pointerdown',
        'touchstart',
        'keydown',
        'click',
        'pointerup',
        'mouseup',
        'mousemove',
        'wheel'
      ].forEach(type => {
        window.removeEventListener(type, this.__activityHandler, true);
      });
      this.__attached = false;
      this.__activityHandler = null;
    },

    /**
     * Central handler for all captured user activity.
     *
     * @param event {Event} DOM event
     */
    _onGlobalActivity(event) {
      if (!this.__enabled) {
        return;
      }
      const type = event.type;

      if (this.__visible) {
        if (type === 'pointerdown' || type === 'touchstart' || type === 'keydown') {
          this.__wake(event);
          return;
        }
        if (type === 'click' || type === 'pointerup' || type === 'mouseup') {
          this.__consumeEvent(event);
          return;
        }
        return;
      }

      if (
        (type === 'click' || type === 'pointerup' || type === 'mouseup') &&
        Date.now() < this.__swallowUntil
      ) {
        this.__consumeEvent(event);
        return;
      }

      this.__lastActivity = Date.now();
      this.__evaluate();
    },

    /**
     * Wake the UI from a pointer/keystroke and consume the event.
     *
     * @param event {Event} the waking event
     */
    __wake(event) {
      const modified = event.ctrlKey || event.metaKey || event.altKey;
      if (!modified) {
        this.__consumeEvent(event);
      }
      // swallow the synthesized click/pointerup that follows a wake tap
      this.__swallowUntil = Date.now() + 750;
      this.hide();
    },

    /**
     * Stop an event from reaching widgets underneath the overlay.
     *
     * @param event {Event} the event to consume
     */
    __consumeEvent(event) {
      if (!event) {
        return;
      }
      if (event.cancelable) {
        event.preventDefault();
      }
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === 'function') {
        event.stopImmediatePropagation();
      }
    }
  }
});
