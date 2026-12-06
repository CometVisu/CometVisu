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
 * OLED burn-in protection for the visu content.
 *
 * This is NOT related to the screen savers. It periodically shifts the whole
 * visu content (by default the main content area, `#main` for the pure
 * structure and `main` for the tile structure) by a few pixels to prevent
 * image retention on panels that are on 24/7. The actual shifting is done by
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
    this.__retrySubscribed = false;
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
     * CSS selector of the element that should be shifted (the visu content).
     */
    targetSelector: {
      check: 'String',
      init: '#main, main'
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
    __retrySubscribed: null,

    /**
     * Configure and enable the burn-in protection. Reads the settings from
     * {@link cv.Config} when not given explicitly.
     *
     * @param settings {Object?} optional overrides
     * @return {cv.ui.BurnInProtection} this
     */
    init(settings) {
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
        this.destroy();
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
      this.setTargetSelector(targetSelector || '#main, main');

      const target = this._resolveTarget();
      if (!target) {
        this.warn('Burn-in target not found: ' + this.getTargetSelector());
        // the DOM may not be complete yet -> retry once
        if (!this.__retrySubscribed) {
          this.__retrySubscribed = true;
          const retry = () => {
            qx.event.message.Bus.unsubscribe('setup.dom.finished', retry, this);
            this.__retrySubscribed = false;
            if (!this.__target) {
              this.init(settings);
            }
          };
          qx.event.message.Bus.subscribe('setup.dom.finished', retry, this);
        }
        return this;
      }

      this.__target = target;
      this.__pixelShift = new cv.util.PixelShift({
        interval: this.getInterval(),
        radius: this.getRadius()
      });
      this.__pixelShift.attach(target, { respectReducedMotion: this.getRespectReducedMotion() });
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
      if (this.__pixelShift) {
        this.__pixelShift.detach();
        this.__pixelShift = null;
      }
      this.__target = null;
      this.setEnabled(false);
      return this;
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
