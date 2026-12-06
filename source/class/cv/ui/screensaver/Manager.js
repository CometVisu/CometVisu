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
 * - detect user inactivity and show the configured default screen saver,
 * - support multiple, pluggable screen savers ({@link #registerScreenSaver}),
 * - override the default by time based schedule rules (special days / events),
 * - actively show a scheduled screen saver when its time window starts,
 * - expose a small API so the active/default screen saver can later be changed
 *   by a group address (see PR #1574 `systemtrigger`).
 *
 * The manager owns the overlay shell, wake handling and the idle/schedule
 * timers. The actual content is provided by the screen savers. Burn-in (OLED
 * pixel shift) protection is a separate concern: the manager only attaches an
 * independent {@link cv.util.PixelShift} instance to the element returned by
 * the screen saver's `getBurnInTarget()`.
 *
 * Configuration (see {@link #init}):
 * - `idleTime`: seconds without interaction before the screen saver appears
 * - `defaultScreenSaver`: name of the default screen saver ("clock")
 * - `values`: list of `{ address, label }` for the clock screen saver
 * - `rules`: list of `{ name, from, to }` schedule overrides
 * - `burnInProtection`: enable the independent OLED pixel shift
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
    this.__scheduledSaver = null;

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
     * Name of the screen saver used when no schedule rule is active.
     */
    defaultScreenSaver: {
      check: 'String',
      init: 'clock'
    },

    /**
     * Values shown by the clock screen saver: `[{ address, label }]`.
     */
    values: {
      check: 'Array',
      init: []
    },

    /**
     * Screen saver specific options, e.g. `directory`, `delay`, `transition`
     * for the slideshow or `message` for fireworks.
     */
    options: {
      check: 'Object',
      init: {}
    },

    /**
     * Schedule overrides: `[{ name, from, to }]`. `from`/`to` are either
     * yearly recurring (`MM-DDTHH:mm`) or absolute (`YYYY-MM-DDTHH:mm`).
     */
    rules: {
      check: 'Array',
      init: []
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
     * Parse a `screensaver_values` list. Each entry is either a bare address or
     * an `address:label` pair, entries are separated by commas.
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
     * Parse a `screensaver_rules` string. Rules are separated by `;` and each
     * rule has the form `name@from..to`, e.g.
     * `fireworks@12-31T23:59..01-01T00:05`.
     *
     * @param input {String|Array} raw value from config or URL
     * @return {Array<Object>} list of `{ name, from, to }`
     */
    parseRules(input) {
      if (!input) {
        return [];
      }
      if (Array.isArray(input)) {
        return input;
      }
      return String(input)
        .split(';')
        .map(part => part.trim())
        .filter(Boolean)
        .map(part => {
          const at = part.indexOf('@');
          if (at === -1) {
            return null;
          }
          const name = part.substring(0, at).trim();
          const range = part.substring(at + 1).trim();
          const separator = range.indexOf('..');
          if (!name || separator === -1) {
            return null;
          }
          return {
            name,
            from: range.substring(0, separator).trim(),
            to: range.substring(separator + 2).trim()
          };
        })
        .filter(Boolean);
    },

    /**
     * Parse a `screensaver_options` string (`key=value;key=value`).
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
     * Read a `<screensaver>` configuration element (inside `<meta>` for the
     * pure structure or `<cv-meta>` for the tile structure) into a settings
     * object with the same keys as {@link cv.Config#configSettings}.
     *
     * @param element {Element} the `<screensaver>` element
     * @return {Object|null} parsed settings or null
     */
    parseConfig(element) {
      if (!element) {
        return null;
      }
      const config = {};
      const attribute = name => element.getAttribute(name);

      const standby = attribute('standby');
      if (standby !== null && standby !== '') {
        config.standbyTime = parseInt(standby, 10);
      }
      const defaultScreenSaver = attribute('default');
      if (defaultScreenSaver !== null) {
        config.screensaver = defaultScreenSaver;
      }
      const values = attribute('values');
      if (values !== null) {
        config.screensaverValues = values;
      }
      const rules = attribute('rules');
      if (rules !== null) {
        config.screensaverRules = rules;
      }
      const burnIn = attribute('burn-in');
      if (burnIn !== null) {
        config.screensaverBurnIn = burnIn === 'true';
      }
      const options = attribute('options');
      if (options !== null) {
        config.screensaverOptions = options;
      }
      return config;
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
    __scheduledSaver: null,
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

      let idleTime = settings.idleTime;
      if (idleTime === undefined || idleTime === null) {
        idleTime =
          cv.Config.standbyTime !== undefined && cv.Config.standbyTime !== null
            ? cv.Config.standbyTime
            : config.standbyTime;
      }
      idleTime = parseInt(idleTime, 10);
      if (isNaN(idleTime) || idleTime <= 0) {
        // no (valid) timeout -> feature stays disabled
        this.destroy();
        return this;
      }
      this.setIdleTime(idleTime);

      let defaultScreenSaver = settings.defaultScreenSaver;
      if (defaultScreenSaver === undefined || defaultScreenSaver === null) {
        defaultScreenSaver =
          cv.Config.screensaver !== undefined && cv.Config.screensaver !== null
            ? cv.Config.screensaver
            : config.screensaver;
      }
      this.setDefaultScreenSaver(
        defaultScreenSaver || cv.ui.screensaver.Manager.DEFAULT_SCREENSAVER
      );

      let rawValues = settings.values;
      if (rawValues === undefined || rawValues === null) {
        rawValues = this.__firstDefined([
          cv.Config.screensaverValues,
          config.screensaverValues,
          cv.Config.standbyValues,
          config.standbyValues
        ]);
      }
      this.setValues(
        Array.isArray(rawValues) ? rawValues : cv.ui.screensaver.Manager.parseValues(rawValues)
      );

      let rawOptions = settings.options;
      if (rawOptions === undefined || rawOptions === null) {
        rawOptions = this.__firstDefined([cv.Config.screensaverOptions, config.screensaverOptions]);
      }
      this.setOptions(
        rawOptions && typeof rawOptions === 'object'
          ? rawOptions
          : cv.ui.screensaver.Manager.parseOptions(rawOptions)
      );

      let rawRules = settings.rules;
      if (rawRules === undefined || rawRules === null) {
        rawRules = this.__firstDefined([cv.Config.screensaverRules, config.screensaverRules]);
      }
      this.setRules(
        Array.isArray(rawRules) ? rawRules : cv.ui.screensaver.Manager.parseRules(rawRules)
      );

      let burnIn = settings.burnInProtection;
      if (burnIn === undefined || burnIn === null) {
        burnIn = this.__firstDefined([cv.Config.screensaverBurnIn, config.screensaverBurnIn]);
      }
      this.setBurnInProtection(burnIn === undefined || burnIn === null ? true : burnIn === true || burnIn === 'true');

      if (settings.burnInInterval != null) {
        this.setBurnInInterval(settings.burnInInterval);
      }
      if (settings.burnInRadius != null) {
        this.setBurnInRadius(settings.burnInRadius);
      }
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
     * @return {cv.ui.screensaver.Manager} this
     */
    show(name, reason) {
      if (!this.__enabled) {
        return this;
      }
      name = name || this._resolveAutomaticScreenSaver();
      reason = reason || 'manual';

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

      saver.init(this._getSaverConfig(name));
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
          this.__burnIn.attach(target);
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
      return this.show(name, 'manual');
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
      this.__scheduledSaver = null;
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
      const rule = this._findActiveRule(new Date());
      return rule ? rule.name : this.getDefaultScreenSaver();
    },

    /**
     * @param date {Date} the point in time to check
     * @return {Object|null} the first active rule
     */
    _findActiveRule(date) {
      const rules = this.getRules();
      for (let i = 0; i < rules.length; i++) {
        if (this._isRuleActive(rules[i], date)) {
          return rules[i];
        }
      }
      return null;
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
      const rule = this._findActiveRule(date);
      const scheduled = rule ? rule.name : null;
      if (scheduled === this.__scheduledSaver) {
        return;
      }
      this.__scheduledSaver = scheduled;

      if (scheduled) {
        // a scheduled screen saver became active -> show it actively
        this.__userDismissed = false;
        this.show(scheduled, 'scheduled');
      } else if (this.__reason === 'scheduled') {
        // the scheduled screen saver ended -> hide it
        this.hide();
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
     * @param name {String} screen saver name
     * @return {Object} saver configuration
     */
    _getSaverConfig(name) {
      // generic saver options (slideshow directory, fireworks message, ...)
      const config = Object.assign({}, this.getOptions());
      if (name === 'clock') {
        config.values = this.getValues();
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
      const blendIn = !saver || typeof saver.shouldBlendIn !== 'function' || saver.shouldBlendIn();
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
      if (!this.__visible) {
        this.show(this._resolveAutomaticScreenSaver(), 'idle');
      }
    },

    /**
     * @param values {Array} list of candidate values
     * @return {variant} first value that is not null/undefined
     */
    __firstDefined(values) {
      for (let i = 0; i < values.length; i++) {
        if (values[i] !== undefined && values[i] !== null) {
          return values[i];
        }
      }
      return undefined;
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
