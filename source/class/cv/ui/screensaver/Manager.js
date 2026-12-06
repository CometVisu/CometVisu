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
 * Burn-in (OLED pixel shift) protection is a completely separate concern: it is
 * configured through its own `<burn-in>` element and implemented by the
 * independent {@link cv.util.PixelShift} utility. The manager only attaches it
 * to the element returned by the screen saver's `getBurnInTarget()`.
 *
 * Configuration (see {@link #init}):
 * - `standby` (framework): seconds without interaction before the overlay
 *   appears, configured on any `<screensaver>` element
 * - one or more `<screensaver name="..." priority="...">` entries, each with
 *   optional `from`/`to` (schedule window), `values` and `options`
 * - an optional `<burn-in enabled="..." interval="..." radius="..."/>` element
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
    this.__burnIn = null;
    this.__activeName = null;
    this.__reason = null;
    this.__idleTimer = null;
    this.__scheduleTimer = null;
    this.__attached = false;
    this.__activityHandler = null;
    this.__swallowUntil = 0;
    this.__lastActivity = 0;
    this.__userDismissed = false;
    this.__scheduledKey = null;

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
     * Higher priority wins when several entries match.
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
    },

    /**
     * Enable the independent OLED pixel shift (burn-in protection).
     */
    burnInProtection: {
      check: 'Boolean',
      init: true
    },

    /**
     * Burn-in shift interval in ms.
     */
    burnInInterval: {
      check: 'Integer',
      init: 300000
    },

    /**
     * Burn-in shift radius in pixels.
     */
    burnInRadius: {
      check: 'Integer',
      init: 4
    },

    /**
     * Whether the burn-in shift should respect `prefers-reduced-motion`.
     */
    burnInRespectReducedMotion: {
      check: 'Boolean',
      init: true
    },

    /**
     * How often schedule rules are re-evaluated in ms.
     */
    scheduleCheckInterval: {
      check: 'Integer',
      init: 30000
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    DEFAULT_SCREENSAVER: 'clock',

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
     * @return {Object|null} `{ name, priority, from, to, values, standby, options }`
     */
    parseScreenSaverConfig(element) {
      if (!element) {
        return null;
      }
      let standby = element.getAttribute('standby');
      standby = standby === null || standby === '' ? null : parseInt(standby, 10);
      const priority = parseInt(element.getAttribute('priority'), 10);
      return {
        name: element.getAttribute('name') || cv.ui.screensaver.Manager.DEFAULT_SCREENSAVER,
        priority: isNaN(priority) ? 0 : priority,
        from: element.getAttribute('from') || null,
        to: element.getAttribute('to') || null,
        values: element.getAttribute('values'),
        standby: isNaN(standby) ? null : standby,
        options: cv.ui.screensaver.Manager.parseOptions(element.getAttribute('options'))
      };
    },

    /**
     * Read a `<burn-in>` configuration element. Burn-in protection is
     * deliberately independent of the screen savers.
     *
     * @param element {Element} the `<burn-in>` element
     * @return {Object|null} parsed burn-in settings
     */
    parseBurnInConfig(element) {
      if (!element) {
        return null;
      }
      const interval = element.getAttribute('interval');
      const radius = element.getAttribute('radius');
      return {
        burnIn: element.getAttribute('enabled') !== 'false',
        burnInInterval: interval === null ? null : parseFloat(interval),
        burnInRadius: radius === null ? null : parseInt(radius, 10),
        burnInRespectReducedMotion: element.getAttribute('respect-reduced-motion') !== 'false'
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
    __burnIn: null,
    __activeName: null,
    __reason: null,
    __idleTimer: null,
    __scheduleTimer: null,
    __attached: null,
    __activityHandler: null,
    __swallowUntil: null,
    __lastActivity: null,
    __userDismissed: null,
    __scheduledKey: null,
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

      const idleTime = parseInt(
        settings.idleTime !== undefined && settings.idleTime !== null
          ? settings.idleTime
          : cv.Config.standbyTime !== undefined && cv.Config.standbyTime !== null
            ? cv.Config.standbyTime
            : config.standbyTime,
        10
      );
      if (isNaN(idleTime) || idleTime <= 0) {
        // no (valid) timeout -> feature stays disabled
        this.destroy();
        return this;
      }
      this.setIdleTime(idleTime);

      // configured screen savers (array of entries)
      let entries = settings.configuredScreenSavers;
      if (entries === undefined || entries === null) {
        entries = config.screenSavers;
      }
      entries = Array.isArray(entries) ? entries.map(entry => Object.assign({}, entry)) : [];

      // apply URL/programmatic overrides for the clock values
      const clockValues =
        settings.values !== undefined && settings.values !== null
          ? settings.values
          : cv.Config.screensaverValues !== undefined && cv.Config.screensaverValues !== null
            ? cv.Config.screensaverValues
            : null;
      if (clockValues !== null) {
        const clock = entries.find(entry => entry.name === 'clock');
        if (clock) {
          clock.values = clockValues;
        } else {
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

      // independent burn-in protection
      let burnIn = settings.burnInProtection;
      if (burnIn === undefined || burnIn === null) {
        burnIn =
          cv.Config.burnIn !== undefined && cv.Config.burnIn !== null ? cv.Config.burnIn : config.burnIn;
      }
      this.setBurnInProtection(burnIn === undefined || burnIn === null ? true : burnIn === true || burnIn === 'true');

      let burnInInterval = settings.burnInInterval;
      if (burnInInterval === undefined || burnInInterval === null) {
        burnInInterval =
          cv.Config.burnInInterval !== undefined && cv.Config.burnInInterval !== null
            ? cv.Config.burnInInterval
            : config.burnInInterval;
      }
      this.setBurnInInterval(
        burnInInterval === undefined || burnInInterval === null
          ? 300000
          : Math.round(parseFloat(burnInInterval) * 1000)
      );

      let burnInRadius = settings.burnInRadius;
      if (burnInRadius === undefined || burnInRadius === null) {
        burnInRadius =
          cv.Config.burnInRadius !== undefined && cv.Config.burnInRadius !== null
            ? cv.Config.burnInRadius
            : config.burnInRadius;
      }
      this.setBurnInRadius(burnInRadius === undefined || burnInRadius === null ? 4 : parseInt(burnInRadius, 10));

      let respectReducedMotion = settings.burnInRespectReducedMotion;
      if (respectReducedMotion === undefined || respectReducedMotion === null) {
        respectReducedMotion =
          cv.Config.burnInRespectReducedMotion !== undefined && cv.Config.burnInRespectReducedMotion !== null
            ? cv.Config.burnInRespectReducedMotion
            : config.burnInRespectReducedMotion;
      }
      this.setBurnInRespectReducedMotion(!!respectReducedMotion);

      if (settings.scheduleCheckInterval != null) {
        this.setScheduleCheckInterval(settings.scheduleCheckInterval);
      }

      this.__enabled = true;
      this.__attachListeners();
      this._startScheduler();
      this._restartIdleTimer();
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
      name = name || this._resolveAutomaticScreenSaver();
      reason = reason || 'manual';
      entry = entry || this._findEntryForName(name);

      // validate before touching the DOM
      const saver = this._createScreenSaver(name);
      if (!saver) {
        this.warn('Unknown screen saver "' + name + '"');
        return this;
      }

      const wasVisible = this.__visible;
      if (wasVisible) {
        if (this.__activeName === name) {
          return this;
        }
        this._teardownSaver();
      } else {
        this.__createOverlay();
        this.__visible = true;
        document.body.classList.add('cv-screensaver-active');
      }
      this.__stopIdleTimer();

      saver.init(this._getSaverConfig(entry));
      saver.show(this.__contentEl);
      this.__saver = saver;
      this.__activeName = name;
      this.__reason = reason;
      if (this.__overlay) {
        // lets designs target a specific screen saver
        this.__overlay.setAttribute('data-screensaver', name);
      }
      if (!wasVisible) {
        // each screen saver may opt out of the blend-in
        this.__applyBlendIn(saver);
      }

      if (this.getBurnInProtection()) {
        const target = saver.getBurnInTarget();
        if (target) {
          this.__burnIn = new cv.util.PixelShift({
            interval: this.getBurnInInterval(),
            radius: this.getBurnInRadius()
          });
          this.__burnIn.attach(target, {
            respectReducedMotion: this.getBurnInRespectReducedMotion()
          });
        }
      }

      qx.event.message.Bus.dispatchByName('cv.screensaver.show', { name });
      return this;
    },

    /**
     * Hide the current screen saver.
     *
     * @return {cv.ui.screensaver.Manager} this
     */
    hide() {
      if (!this.__visible) {
        return this;
      }
      const wasName = this.__activeName;
      this._teardownSaver();
      this.__removeOverlay();
      this.__visible = false;
      this.__reason = null;
      document.body.classList.remove('cv-screensaver-active');

      if (this.__enabled) {
        this._restartIdleTimer();
      }
      qx.event.message.Bus.dispatchByName('cv.screensaver.hide', { name: wasName });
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
      this.__userDismissed = false;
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
      this.hide();
      this.__stopIdleTimer();
      this.__stopScheduler();
      this.__detachListeners();
      this.__scheduledKey = null;
      this.__userDismissed = false;
      return this;
    },

    /*
    -----------------------------------------------
      automatic selection / schedule
    -----------------------------------------------
    */

    /**
     * @return {String} the screen saver that should be shown right now
     */
    _resolveAutomaticScreenSaver() {
      const entry = this._selectConfiguredScreenSaver(new Date());
      return entry ? entry.name : this.getDefaultScreenSaver();
    },

    /**
     * Select the configured screen saver with the highest priority that is
     * eligible at the given point in time.
     *
     * @param date {Date} the point in time to check
     * @return {Object|null} the selected configured entry
     */
    _selectConfiguredScreenSaver(date) {
      const entries = this.getConfiguredScreenSavers() || [];
      let best = null;
      entries.forEach(entry => {
        // entries with from/to are only eligible inside their window
        if (entry.from && entry.to && !this._isRuleActive(entry, date)) {
          return;
        }
        // the lowest priority number wins
        if (!best || (entry.priority || 0) < (best.priority || 0)) {
          best = entry;
        }
      });
      return best;
    },

    /**
     * @param name {String} screen saver name
     * @return {Object|null} the highest priority configured entry for the name
     */
    _findEntryForName(name) {
      const entries = this.getConfiguredScreenSavers() || [];
      let best = null;
      entries.forEach(entry => {
        // the lowest priority number wins
        if (entry.name === name && (!best || (entry.priority || 0) < (best.priority || 0))) {
          best = entry;
        }
      });
      return best;
    },

    /**
     * @param rule {Object} rule with `from`/`to` date specs
     * @param now {Date} the point in time to check
     * @return {Boolean} true when `now` is inside the rule's window
     */
    _isRuleActive(rule, now) {
      if (!rule || !rule.from || !rule.to) {
        return false;
      }
      const yearless = /^\d{2}-\d{2}T\d{2}:\d{2}$/.test(rule.from);
      if (yearless) {
        // also check the window that started in the previous year (year wrap)
        for (const yearOffset of [0, -1]) {
          const year = now.getFullYear() + yearOffset;
          const from = this._parseDateSpec(rule.from, year);
          let to = this._parseDateSpec(rule.to, year);
          if (!from || !to) {
            continue;
          }
          if (to <= from) {
            to = new Date(to.getTime());
            to.setFullYear(to.getFullYear() + 1);
          }
          if (now >= from && now < to) {
            return true;
          }
        }
        return false;
      }
      const from = this._parseDateSpec(rule.from, now.getFullYear());
      const to = this._parseDateSpec(rule.to, now.getFullYear());
      return !!from && !!to && now >= from && now < to;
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
     * Re-evaluate the schedule. Called periodically and at startup.
     *
     * @param date {Date?} point in time (defaults to now)
     */
    _onScheduleTick(date) {
      if (!this.__enabled) {
        return;
      }
      date = date || new Date();
      const selected = this._selectConfiguredScreenSaver(date);
      const key = selected
        ? [selected.name, selected.priority || 0, selected.from || '', selected.to || ''].join('|')
        : null;
      if (key === this.__scheduledKey) {
        return;
      }
      this.__scheduledKey = key;
      this.__userDismissed = false;

      const hasWindow = selected && selected.from && selected.to;
      if (hasWindow) {
        // a scheduled window entry became active (highest priority) -> show it
        this.show(selected.name, 'scheduled', selected);
      } else if (this.__reason === 'scheduled') {
        // the scheduled entry ended -> fall back to the selected default or hide
        if (selected) {
          this.show(selected.name, 'idle', selected);
        } else {
          this.hide();
        }
      }
    },

    /**
     * Start the periodic schedule evaluation.
     */
    _startScheduler() {
      if (this.__scheduleTimer) {
        return;
      }
      this.__scheduleTimer = new qx.event.Timer(Math.max(1000, this.getScheduleCheckInterval()));
      this.__scheduleTimer.addListener('interval', () => this._onScheduleTick(new Date()));
      this.__scheduleTimer.start();
      // evaluate immediately so a currently active rule takes effect
      this._onScheduleTick(new Date());
    },

    /**
     * Stop the periodic schedule evaluation.
     */
    __stopScheduler() {
      if (this.__scheduleTimer) {
        this.__scheduleTimer.stop();
        this.__scheduleTimer = null;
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
      const values = entry && entry.values != null ? entry.values : this.getValues();
      if (values != null) {
        config.values = Array.isArray(values)
          ? values
          : cv.ui.screensaver.Manager.parseValues(values);
      }
      return config;
    },

    /**
     * Destroy the current saver and its burn-in protection.
     */
    _teardownSaver() {
      if (this.__burnIn) {
        this.__burnIn.detach();
        this.__burnIn = null;
      }
      if (this.__saver) {
        this.__saver.destroy();
        this.__saver = null;
      }
      if (this.__contentEl) {
        this.__contentEl.innerHTML = '';
      }
      this.__activeName = null;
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

    /**
     * (Re)start the idle countdown.
     */
    _restartIdleTimer() {
      if (!this.__enabled) {
        return;
      }
      const interval = Math.max(1, this.getIdleTime()) * 1000;
      if (!this.__idleTimer) {
        this.__idleTimer = new qx.event.Timer(interval);
        this.__idleTimer.addListener('interval', this._onIdle, this);
      } else {
        this.__idleTimer.setInterval(interval);
      }
      this.__idleTimer.restart();
    },

    /**
     * Stop the idle countdown.
     */
    __stopIdleTimer() {
      if (this.__idleTimer) {
        this.__idleTimer.stop();
      }
    },

    /**
     * Called by the idle timer when the timeout elapsed.
     */
    _onIdle() {
      if (this.__idleTimer) {
        this.__idleTimer.stop();
      }
      if (this.__visible) {
        return;
      }
      const entry = this._selectConfiguredScreenSaver(new Date());
      if (entry) {
        this.show(entry.name, 'idle', entry);
      } else {
        this.show(this.getDefaultScreenSaver(), 'idle');
      }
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

      if (type === 'mousemove' || type === 'wheel') {
        const now = Date.now();
        if (now - this.__lastActivity > 1000) {
          this.__lastActivity = now;
          this._restartIdleTimer();
        }
        return;
      }

      this._restartIdleTimer();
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
      // do not immediately re-show an actively scheduled screen saver
      this.__userDismissed = true;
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
