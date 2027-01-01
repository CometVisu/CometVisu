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
 * - `delay`: seconds without interaction before an individual saver appears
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
    this.__triggered = new Map();
    this.__addressListeners = [];

    this.__registry = {};
    this.__registry[cv.ui.screensaver.Manager.DEFAULT_SCREENSAVER] = cv.ui.screensaver.Clock;
    this.__registry.black = cv.ui.screensaver.Black;
    this.__registry.slideshow = cv.ui.screensaver.SlideShow;
    this.__registry.video = cv.ui.screensaver.Video;
    this.__registry.snowfall = cv.ui.screensaver.SnowFall;
    this.__registry.fireworks = cv.ui.screensaver.Fireworks;
    this.__registry.scary = cv.ui.screensaver.Scary;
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
     * Collect all screen saver entries of a meta element.
     * Recognises both the Pure `<screensaver>` and the Tile `<cv-screensaver>`
     * elements so both structures share the same configuration parser.
     *
     * @param metaElement {Element?} the `<meta>` / `<cv-meta>` element
     * @return {Array<Object>} configured screen saver entries
     */
    parseConfig(metaElement) {
      if (!metaElement) {
        return [];
      }
      return Array.from(
        metaElement.querySelectorAll(':scope > screensaver, :scope > cv-screensaver')
      ).map(element => this.parseScreenSaverConfig(element));
    },

    /**
     * Read a `<screensaver>` configuration element into a configured saver
     * entry. Works for the Pure `<screensaver>`/`<address>` and the Tile
     * `<cv-screensaver>`/`<cv-address>` markup.
     *
     * @param element {Element} the screen saver element
     * @return {Object|null} `{ name, priority, from, to, values, delay, message, options }`
     */
    parseScreenSaverConfig(element) {
      if (!element) {
        return null;
      }
      const delay = parseFloat(element.getAttribute('delay'));
      const priority = parseInt(element.getAttribute('priority'), 10);
      const name = element.getAttribute('name') || cv.ui.screensaver.Manager.DEFAULT_SCREENSAVER;
      const darken = parseFloat(element.getAttribute('darken'));
      const countdownAttr = element.getAttribute('countdown');
      const countdown = countdownAttr !== null && ['true', '1'].includes(countdownAttr.toLowerCase())
        ? 10
        : Math.max(0, parseFloat(countdownAttr) || 0);
      const controls = {};
      const valueAddresses = [];
      const from = element.getAttribute('from') || null;
      const to = element.getAttribute('to') || null;
      const validSpec = /^(\d{2}:\d{2}|\d{2}-\d{2}T\d{2}:\d{2}|\d{4}-\d{2}-\d{2}T\d{2}:\d{2})$/;
      if ((from && !validSpec.test(from)) || (to && !validSpec.test(to))) {
        const detail = 'from="' + (from || '') + '" to="' + (to || '') + '"';
        qx.log.Logger.error(this, 'Invalid screen saver time window: ' + detail);
        if (cv.core.notifications?.Router) {
          cv.core.notifications.Router.dispatchMessage('cv.config.error', {
            topic: 'cv.config.error',
            title: qx.locale.Manager.tr('Invalid screen saver time window'),
            severity: 'urgent',
            unique: true,
            message: qx.locale.Manager.tr(
              'The screen saver time window %1 is invalid. Use HH:mm, MM-DDTHH:mm or YYYY-MM-DDTHH:mm.',
              detail)
          });
        }
      }
      for (const child of element.children) {
        const roleAttribute = { address: 'variant', 'cv-address': 'target' }[child.localName];
        const role = roleAttribute && child.getAttribute(roleAttribute);
        const address = child.textContent.trim();
        if (!role || !address || ['write', 'disable'].includes(child.getAttribute('mode'))) {
          continue;
        }
        const reading = {
          address,
          backend: child.getAttribute('backend'),
          transform: child.getAttribute('transform') || 'raw',
          selector: child.getAttribute('selector'),
          ignoreError: child.getAttribute('ignore-error') === 'true'
        };
        if (role === 'enable' || role === 'trigger') {
          controls[role + 'Address'] = reading;
        } else {
          // value address for the clock and for custom screen savers
          valueAddresses.push({ ...reading, label: role });
        }
      }
      return {
        name,
        priority: isNaN(priority) ? 0 : priority,
        from,
        to,
        values: element.getAttribute('values'),
        valueAddresses,
        message: element.getAttribute('message'),
        delay: isNaN(delay) ? null : delay,
        darken: isNaN(darken) ? null : darken,
        countdown,
        button: ['true', '1'].includes(element.getAttribute('button')),
        ...controls,
        whitelist: element.getAttribute('whitelist'),
        blacklist: element.getAttribute('blacklist'),
        options: cv.ui.screensaver.Manager.parseOptions(element.getAttribute('options'))
      };
    },

    registerAddresses(entries) {
      const model = cv.data.Model.getInstance();
      for (const { enableAddress, triggerAddress, valueAddresses = [] } of entries) {
        for (const reading of [enableAddress, triggerAddress, ...valueAddresses]) {
          if (reading) {
            model.addAddress(reading.address, 'cv-screensaver', reading.backend);
          }
        }
      }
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
    __addressListeners: null,
    __startButton: null,
    __darkenEl: null,
    __countdownTimer: null,
    __countdownEl: null,
    __countdownEntry: null,
    __countdownStart: null,
    __triggered: null,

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
        if (cv.Config.screensaver === false || (!entries.length && (settings.idleTime === null || settings.idleTime === undefined))) {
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

      // Apply programmatic overrides for the clock values.
      const clockValues = settings.values;
      if (clockValues !== null && clockValues !== undefined) {
        for (const clock of entries.filter(entry => entry.name === 'clock')) {
          clock.values = clockValues;
        }
        if (!entries.length && settings.idleTime !== null && settings.idleTime !== undefined) {
          entries.push({ name: 'clock', priority: 0, values: clockValues });
        }
      }
      this.setConfiguredScreenSavers(entries);

      // A window that is already open when the Visu loads had its `from` time
      // pass earlier, so it must not trigger immediately. Marking it as
      // triggered makes only the normal idle delay apply inside the window.
      const loadedAt = Date.now();
      for (const entry of entries) {
        if (entry.from && entry.to) {
          const window = this.__getRuleWindow(entry, new Date(loadedAt));
          if (window && window.start <= loadedAt) {
            this.__triggered.set(entry, window.start);
          }
        }
      }

      // fallback default name
      let defaultScreenSaver = settings.defaultScreenSaver ?? config.screensaver;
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
      const rawOptions = settings.options ?? config.screensaverOptions;
      this.setOptions(
        rawOptions && typeof rawOptions === 'object'
          ? rawOptions
          : cv.ui.screensaver.Manager.parseOptions(rawOptions)
      );

      this.__enabled = true;
      this.__attachListeners();
      this.__subscribeAddresses();
      qx.event.message.Bus.subscribe('setup.dom.finished', this.__evaluate, this);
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
      if (entry ? !this.__isEntryEnabled(entry) : this.getConfiguredScreenSavers().some(candidate => candidate.name === name)) {
        return this;
      }

      this.__endCountdown();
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
      if (entry && entry.from && entry.to) {
        const window = this.__getRuleWindow(entry, new Date());
        if (window) {
          this.__triggered.set(entry, window.start);
        }
      }
      this.__applyDarken(entry);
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
     * @param {Boolean} [resetIdle=true] Whether to reset the idle timer after hiding.
     * @return {cv.ui.screensaver.Manager} this
     */
    hide(resetIdle = true) {
      if (!this.__visible) {
        return this;
      }
      const wasName = this.__activeName;
      // dismissing a running countdown keeps the actual saver scheduled for
      // the window start instead of showing the countdown again immediately.
      if (resetIdle && this.__countdownEntry) {
        this.__dismissed.set(this.__countdownEntry, this.__countdownStart);
      }
      this.__endCountdown();
      if (resetIdle && this.__activeEntry && this.__getDelay(this.__activeEntry) === 0) {
        // A zero-delay entry must not re-appear right after it was dismissed.
        // Remember when it was dismissed; __getSelection falls back to the
        // default idle delay for the re-start and never suppresses it forever.
        this.__dismissed.set(this.__activeEntry, Date.now());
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
      if (entries.length && !entries.some(entry => this.__isEntryEnabled(entry))) {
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
      this.__swallowUntil = 0;
      clearTimeout(this.__timer);
      this.__timer = null;
      this.__detachListeners();
      this.__removeStartButton();
      qx.event.message.Bus.unsubscribe('setup.dom.finished', this.__evaluate, this);
      const model = cv.data.Model.getInstance();
      for (const { address, backend, callback } of this.__addressListeners) {
        model.removeUpdateListener(address, callback, this, backend);
      }
      this.__addressListeners.length = 0;
      this.__dismissed.clear();
      this.__triggered.clear();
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

    __isEntryEnabled(entry) {
      const control = entry.enableAddress;
      return (!control || this.__isOn(control, cv.data.Model.getInstance().getState(control.address, control.backend))) &&
        (cv.Config.screensaver === true ||
          cv.util.ClientFilter.isAllowed(cv.Config.clientID, entry.whitelist, entry.blacklist));
    },

    __isOn(control, value) {
        return value !== null && value !== undefined && /^(true|on|0*1|0x0*1)$/i.test(String(cv.Transform.decode(control, value)).trim());
    },

    __subscribeAddresses() {
      const model = cv.data.Model.getInstance();
      const subscribe = (control, callback) => {
        if (control) {
          const { address } = control;
          const backend = control.backend || model.getDefaultBackendName();
          model.addUpdateListener(address, callback, this, backend);
          this.__addressListeners.push({ address, backend, callback });
        }
      };
      for (const entry of this.getConfiguredScreenSavers()) {
        subscribe(entry.enableAddress, this.__evaluate);
        subscribe(entry.triggerAddress, (address, value) => {
          if (this.__isOn(entry.triggerAddress, value) && this.__isAvailableNow(entry, new Date())) {
            this.show(entry.name, 'triggered', entry);
          }
        });
      }
    },

    __isAvailableNow(entry, date) {
      if (!entry || !this.__isEntryEnabled(entry)) {
        return false;
      }
      if (entry.from && entry.to) {
        const window = this.__getRuleWindow(entry, date);
        return !!window && window.start <= date;
      }
      return true;
    },

    __removeStartButton() {
      if (this.__startButton) {
        this.__startButton.parentElement?.classList.remove('cv-screensaver-control-bar');
        this.__startButton.remove();
        this.__startButton = null;
      }
    },

    __updateStartButton(entry) {
      const bar = document.querySelector('#top > .nav_path')?.parentElement ??
        document.querySelector('body > header cv-breadcrumbs') ?? document.querySelector('body > header');
      if (!entry?.button || !bar) {
        this.__removeStartButton();
        return;
      }
      if (this.__startButton?.parentElement !== bar) {
        this.__removeStartButton();
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'cv-screensaver-start';
        button.setAttribute('aria-label', qx.locale.Manager.tr('Start screen saver'));
        button.setAttribute('title', qx.locale.Manager.tr('Start screen saver'));
        const iconHtml = cv.IconHandler.getInstance().getIconElement(
          'audio_play', null, null, null, '', '', true);
        button.innerHTML = iconHtml || '';
        button.firstElementChild?.setAttribute('aria-hidden', 'true');
        button.addEventListener('click', () => {
          const current = this.__getSelection(new Date(), -Infinity, true).entry;
          if (current?.button) {
            this.show(current.name, 'triggered', current);
          }
        });
        bar.classList.add('cv-screensaver-control-bar');
        bar.appendChild(button);
        this.__startButton = button;
      }
    },

    __getDelay(entry) {
      return entry.delay ?? (entry.from && entry.to ? 0 : this.getIdleTime());
    },

    /**
     * @param entry {Object} configured entry
     * @return {Number} countdown seconds (0 when disabled)
     */
    __countdownSeconds(entry) {
      const raw = entry?.countdown;
      if (raw === true || raw === 'true') {
        return 10;
      }
      const value = parseFloat(raw);
      return Number.isFinite(value) ? Math.max(0, value) : 0;
    },

    __getSelection(date, idleSince, ignoreDismissal = false, useCountdown = true) {
      const now = date.getTime();
      let entry = null;
      let next = Infinity;
      for (const candidate of this.getConfiguredScreenSavers()) {
        if (!this.__isEntryEnabled(candidate)) {
          continue;
        }
        const scheduled = candidate.from && candidate.to;
        const window = scheduled ? this.__getRuleWindow(candidate, date) : null;
        const delay = this.__getDelay(candidate);
        if (!Number.isFinite(delay) || delay < 0 || (scheduled && !window)) {
          continue;
        }
        const end = window?.end ?? Infinity;
        // a scheduled entry with a countdown becomes eligible before the
        // window opens so the countdown can run up to the `from` time.
        const countdownMs = useCountdown && scheduled ? this.__countdownSeconds(candidate) * 1000 : 0;
        const countdownStart = window ? window.start - countdownMs : -Infinity;
        const dismissed = ignoreDismissal ? -Infinity : (this.__dismissed.get(candidate) ?? -Infinity);
        const triggered = !!window && this.__triggered.get(candidate) === window.start;
        let available;
        if (window && countdownMs > 0 && now < window.start) {
          // the pre-window countdown is driven by the `from` time, not inactivity
          available = Math.max(countdownStart, dismissed);
        } else if (window && !triggered) {
          // the `from` time triggers the entry once, regardless of the delay
          available = Math.max(window.start, dismissed);
        } else {
          // inside the window the normal idle delay applies again (re-start)
          let restartDelay = delay;
          if (delay === 0 && !ignoreDismissal && this.__dismissed.has(candidate)) {
            // a zero-delay entry (scheduled, or an explicit delay="0") would
            // otherwise re-appear the moment it was dismissed; use the
            // default idle delay for the re-start
            restartDelay = this.getIdleTime();
          }
          available = Math.max(idleSince + restartDelay * 1000, window?.start ?? -Infinity, dismissed);
        }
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
        if (!this.__isEntryEnabled(entry)) {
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
     *
     * @param {Object} rule Configured time window with <code>from</code> and <code>to</code>.
     * @param {Date} now Reference time used to resolve the window.
     */
    __getRuleWindow(rule, now) {
      if (!rule.from || !rule.to) {
        return null;
      }
      if (/^\d{2}:\d{2}$/.test(rule.from) && /^\d{2}:\d{2}$/.test(rule.to)) {
        return this.__getDailyRuleWindow(rule, now);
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
     * Daily window from `HH:mm` to `HH:mm`. An end before the start crosses
     * midnight. Returns the running occurrence or the next upcoming one.
     *
     * @param rule {Object} time window with HH:mm `from` and `to`
     * @param now {Date} reference time
     * @return {Object|null} `{ start, end }` in milliseconds
     */
    __getDailyRuleWindow(rule, now) {
      const fromTime = this._parseTimeSpec(rule.from);
      const toTime = this._parseTimeSpec(rule.to);
      if (!fromTime || !toTime) {
        return null;
      }
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      for (const offset of [-1, 0, 1, 2]) {
        const start = new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset,
          fromTime[0], fromTime[1], 0, 0);
        let end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset,
          toTime[0], toTime[1], 0, 0);
        if (end <= start) {
          end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
        }
        if (end > now) {
          return { start: start.getTime(), end: end.getTime() };
        }
      }
      return null;
    },

    /**
     * @param spec {String} `HH:mm`
     * @return {Array<Number>|null} `[hours, minutes]`
     */
    _parseTimeSpec(spec) {
      const match = /^(\d{2}):(\d{2})$/.exec(spec);
      return match ? [+match[1], +match[2]] : null;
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
      const buttonSelection = this.getConfiguredScreenSavers().some(candidate => candidate.button)
        ? this.__getSelection(date, -Infinity, true, false) : { entry: null, next: Infinity };
      this.__updateStartButton(buttonSelection.entry);

      // A countdown runs from `countdown` seconds before a time window up to
      // the window's `from` time; the saver itself then starts at the window.
      if (entry) {
        const window = entry.from && entry.to ? this.__getRuleWindow(entry, date) : null;
        const countdownMs = this.__countdownSeconds(entry) * 1000;
        if (window && countdownMs > 0 && now >= window.start - countdownMs && now < window.start) {
          this.__beginCountdown(entry, window.start);
          this.__timer = setTimeout(
            () => this.__evaluate(), Math.min(Math.ceil(window.start - now), 2147483647));
          return;
        }
      }
      this.__endCountdown();

      const fallbackAt = this.__lastActivity + this.getIdleTime() * 1000;
      const useFallback = !this.getConfiguredScreenSavers().length;
      const wakeAt = useFallback && fallbackAt > now ? fallbackAt : Math.min(next, buttonSelection.next);
      if (Number.isFinite(wakeAt)) {
        this.__timer = setTimeout(() => this.__evaluate(), Math.min(Math.ceil(wakeAt - now), 2147483647));
      }

      const scheduled = entry?.from && entry?.to;
      const activeAllowed = !this.__activeEntry || this.__isEntryEnabled(this.__activeEntry);
      if (!scheduled && activeAllowed &&
          (this.__reason === 'manual' ||
            (this.__reason === 'triggered' && this.__isAvailableNow(this.__activeEntry, date)))) {
        return;
      }
      if (entry) {
        this.show(entry.name, scheduled ? 'scheduled' : 'idle', entry);
      } else if (useFallback && fallbackAt <= now) {
        this.show(this.getDefaultScreenSaver(), 'idle');
      } else if (this.__visible) {
        // keep an already shown scheduled saver until its window ends or the
        // user dismisses it; only then does the idle delay decide a re-start.
        const activeWindow = this.__activeEntry?.from && this.__activeEntry?.to
          ? this.__getRuleWindow(this.__activeEntry, date) : null;
        const keepVisible = activeWindow && activeWindow.start <= now && now < activeWindow.end;
        if (!keepVisible) {
          this.hide(false);
        }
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
      if (entry?.message !== null && entry?.message !== undefined) {
        config.message = entry.message;
      }
      const values = entry?.values ?? this.getValues();
      if (entry?.valueAddresses?.length || (typeof values === 'string' && values.includes('${'))) {
        config.values = entry?.valueAddresses || [];
        config.valueTemplate = typeof values === 'string' ? values : null;
      } else if (values !== null && values !== undefined) {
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
     * Apply the optional `darken` attribute of the current entry. The layer is
     * a sibling of the content so it also dims savers with transformed roots.
     *
     * @param entry {Object?} configured entry providing the `darken` attribute
     */
    __applyDarken(entry) {
      this.__removeDarken();
      const percent = parseFloat(entry?.darken);
      if (!this.__overlay || !Number.isFinite(percent) || percent <= 0) {
        return;
      }
      const fraction = Math.min(percent, 100) / 100;
      const layer = document.createElement('div');
      layer.className = 'cv-screensaver-darken';
      layer.setAttribute('aria-hidden', 'true');
      layer.style.backgroundColor = 'rgba(0, 0, 0, ' + fraction + ')';
      this.__overlay.appendChild(layer);
      this.__darkenEl = layer;
    },

    /**
     * Remove the optional darkening layer.
     */
    __removeDarken() {
      if (this.__darkenEl) {
        this.__darkenEl.remove();
        this.__darkenEl = null;
      }
    },

    /**
     * Show a countdown up to the start of a scheduled time window. Used for
     * entries with a `countdown` attribute so the saver starts exactly at the
     * window's `from` time.
     *
     * @param entry {Object} configured entry with the `countdown` attribute
     * @param startTime {Number} window start in milliseconds
     */
    __beginCountdown(entry, startTime) {
      if (this.__countdownEntry === entry && this.__countdownStart === startTime && this.__countdownEl) {
        return;
      }
      this.__endCountdown();
      let created = false;
      if (!this.__overlay) {
        this.__createOverlay();
        document.body.classList.add('cv-screensaver-active');
        created = true;
      }
      this.__visible = true;
      this.__countdownEntry = entry;
      this.__countdownStart = startTime;
      // replace any saver that may already be visible
      if (this.__saver) {
        this._teardownSaver();
      } else if (this.__contentEl) {
        this.__contentEl.innerHTML = '';
      }
      if (this.__overlay) {
        this.__overlay.setAttribute('data-screensaver', 'countdown');
      }
      this.__applyDarken(entry);
      const element = document.createElement('div');
      element.className = 'cv-screensaver-countdown';
      element.setAttribute('role', 'timer');
      this.__contentEl.appendChild(element);
      this.__countdownEl = element;
      const update = () => {
        const remaining = Math.max(0, Math.ceil((this.__countdownStart - Date.now()) / 1000));
        element.textContent = String(remaining);
      };
      update();
      this.__countdownTimer = window.setInterval(update, 250);
      if (created) {
        this.__applyBlendIn(null);
      }
    },

    /**
     * Stop the countdown timer and remove its element.
     */
    __endCountdown() {
      if (this.__countdownTimer) {
        window.clearInterval(this.__countdownTimer);
        this.__countdownTimer = null;
      }
      if (this.__countdownEl) {
        this.__countdownEl.remove();
        this.__countdownEl = null;
      }
      this.__countdownEntry = null;
      this.__countdownStart = null;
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
      this.__endCountdown();
      if (this.__overlay && this.__overlay.parentNode) {
        this.__overlay.parentNode.removeChild(this.__overlay);
      }
      this.__overlay = null;
      this.__contentEl = null;
      this.__darkenEl = null;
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
