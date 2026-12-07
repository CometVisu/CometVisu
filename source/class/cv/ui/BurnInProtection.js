/* BurnInProtection.js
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
 * OLED burn-in protection for the visu viewport.
 *
 * It periodically shifts the whole viewport by one pixel inside a black
 * border to prevent image retention on panels that are on 24/7.
 * The actual shifting is done by
 * the independent {@link cv.util.PixelShift} utility.
 *
 * Configured through a `<burn-in>` element in the meta section (or the
 * `burn_in*` URL parameters).
 */
qx.Class.define('cv.ui.BurnInProtection', {
  extend: qx.core.Object,
  type: 'singleton',

  construct() {
    super();
    this.__pixelShift = null;
    this.__target = null;
    this.__onMotionPreferenceChange = () => this.__syncProtection();
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    /**
     * Whether the burn-in protection is enabled.
     */
    enabled: {
      check: 'Boolean',
      init: false
    },

    /**
     * Interval between two shifts in ms.
     */
    interval: {
      check: 'Integer',
      init: 300000
    },

    /**
     * Maximum shift in pixels.
     */
    radius: {
      check: 'Integer',
      init: 4
    },

    /**
     * Whether to disable shifting when the user prefers reduced motion.
     */
    respectReducedMotion: {
      check: 'Boolean',
      init: true
    },

    /**
     * CSS selector of the element that should be shifted.
     */
    targetSelector: {
      check: 'String',
      init: 'body'
    },

    /**
     * Comma separated client ID whitelist patterns. When set, burn-in is only
     * active on matching clients.
     */
    whitelist: {
      check: 'String',
      nullable: true,
      init: null
    },

    /**
     * Comma separated client ID blacklist patterns. Matching clients never get
     * burn-in protection.
     */
    blacklist: {
      check: 'String',
      nullable: true,
      init: null
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    /**
     * Read a `<burn-in>` configuration element.
     *
     * @param element {Element} the `<burn-in>` element
     * @return {Object|null} parsed settings
     */
    parseConfig(element) {
      if (!element) {
        return null;
      }
      const interval = element.getAttribute('interval');
      const radius = element.getAttribute('radius');
      const target = element.getAttribute('target');
      return {
        burnIn: element.getAttribute('enabled') !== 'false',
        burnInInterval: interval === null ? null : parseFloat(interval),
        burnInRadius: radius === null ? null : parseInt(radius, 10),
        burnInRespectReducedMotion: element.getAttribute('respect-reduced-motion') !== 'false',
        burnInTarget: target || null,
        burnInWhitelist: element.getAttribute('whitelist'),
        burnInBlacklist: element.getAttribute('blacklist')
      };
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __pixelShift: null,
    __target: null,
    __retry: null,
    __motionPreference: null,
    __onMotionPreferenceChange: null,

    /**
     * Configure and enable the burn-in protection. Reads the settings from
     * {@link cv.Config} when not given explicitly.
     *
     * @param settings {Object?} optional overrides
     * @return {cv.ui.BurnInProtection} this
     */
    init(settings) {
      this.destroy();
      settings = settings || {};
      const config = cv.Config.configSettings || {};
      const firstDefined = (...values) => {
        for (const value of values) {
          if (value !== undefined && value !== null) {
            return value;
          }
        }
        return undefined;
      };

      let enabled = firstDefined(settings.enabled, cv.Config.burnIn, config.burnIn);
      enabled = enabled === undefined || enabled === null ? false : enabled === true || enabled === 'true';
      this.setEnabled(enabled);
      if (!enabled) {
        return this;
      }

      this.setWhitelist(firstDefined(settings.whitelist, cv.Config.burnInWhitelist, config.burnInWhitelist) || null);
      this.setBlacklist(firstDefined(settings.blacklist, cv.Config.burnInBlacklist, config.burnInBlacklist) || null);
      if (!cv.util.ClientFilter.isAllowed(cv.Config.clientID, this.getWhitelist(), this.getBlacklist())) {
        // not meant for this client (e.g. a non-OLED touch panel)
        this.destroy();
        return this;
      }

      const interval = firstDefined(settings.interval, cv.Config.burnInInterval, config.burnInInterval);
      this.setInterval(interval === undefined || interval === null ? 300000 : Math.round(parseFloat(interval) * 1000));

      const radius = firstDefined(settings.radius, cv.Config.burnInRadius, config.burnInRadius);
      this.setRadius(radius === undefined || radius === null ? 4 : parseInt(radius, 10));

      let respect = firstDefined(
        settings.respectReducedMotion,
        cv.Config.burnInRespectReducedMotion,
        config.burnInRespectReducedMotion
      );
      respect = respect === undefined || respect === null ? true : respect === true || respect === 'true';
      this.setRespectReducedMotion(respect);

      const targetSelector = firstDefined(
        settings.targetSelector,
        cv.Config.burnInTarget,
        config.burnInTarget
      );
      this.setTargetSelector(targetSelector || 'body');

      const target = this._resolveTarget();
      if (!target) {
        this.warn('Burn-in target not found: ' + this.getTargetSelector());
        // the DOM may not be complete yet -> retry once
        this.__retry = () => this.init(settings);
        qx.event.message.Bus.subscribe('setup.dom.finished', this.__retry, this);
        return this;
      }

      this.__target = target;
      this.__pixelShift = new cv.util.PixelShift();
      if (target === document.body && this.getRadius() > 0) {
        if (this.getRespectReducedMotion() && typeof window.matchMedia === 'function') {
          this.__motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
          this.__motionPreference.addEventListener('change', this.__onMotionPreferenceChange);
        }
      }
      qx.event.message.Bus.subscribe('cv.screensaver.show', this.__syncProtection, this);
      qx.event.message.Bus.subscribe('cv.screensaver.hide', this.__syncProtection, this);
      this.__syncProtection();
      return this;
    },

    /**
     * @return {Boolean} true while a visu content element is being shifted
     */
    isActive() {
      return !!this.__pixelShift && this.__pixelShift.isActive();
    },

    /**
     * @return {Element|null} the shifted visu content element
     */
    getTarget() {
      return this.__target;
    },

    /**
     * @return {cv.util.PixelShift|null} the underlying shift utility
     */
    getPixelShift() {
      return this.__pixelShift;
    },

    /**
     * Disable and release everything.
     *
     * @return {cv.ui.BurnInProtection} this
     */
    destroy() {
      if (this.__retry) {
        qx.event.message.Bus.unsubscribe('setup.dom.finished', this.__retry, this);
        this.__retry = null;
      }
      if (this.__motionPreference) {
        this.__motionPreference.removeEventListener('change', this.__onMotionPreferenceChange);
        this.__motionPreference = null;
      }
      if (this.__pixelShift) {
        qx.event.message.Bus.unsubscribe('cv.screensaver.show', this.__syncProtection, this);
        qx.event.message.Bus.unsubscribe('cv.screensaver.hide', this.__syncProtection, this);
        this.__pixelShift.detach();
        this.__pixelShift = null;
      }
      this.__target = null;
      this.__updateViewport(false);
      this.setEnabled(false);
      return this;
    },

    __syncProtection() {
      const active = !document.body.classList.contains('cv-screensaver-active') && !this.__motionPreference?.matches;
      if (active && !this.__pixelShift.isActive()) {
        this.__pixelShift.attach(this.__target, {
          interval: this.getInterval(),
          radius: this.getRadius(),
          respectReducedMotion: this.getRespectReducedMotion()
        });
      } else if (!active && this.__pixelShift.isActive()) {
        this.__pixelShift.detach();
      }
      this.__updateViewport(active && this.__target === document.body && this.getRadius() > 0);
    },

    __updateViewport(active) {
      const root = document.documentElement;
      if (active === root.classList.contains('cv-burn-in-viewport')) {
        return;
      }
      if (active) {
        root.style.setProperty('--cv-burn-in-radius', this.getRadius() + 'px');
      } else {
        root.style.removeProperty('--cv-burn-in-radius');
      }
      root.classList.toggle('cv-burn-in-viewport', active);
      window.dispatchEvent(new Event('resize'));
    },

    /**
     * @return {Element|null} the resolved target element
     */
    _resolveTarget() {
      try {
        return document.querySelector(this.getTargetSelector());
      } catch (e) {
        return null;
      }
    }
  }
});
