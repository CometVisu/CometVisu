/* DeviceAttributes.js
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
 * Kiosk mode and device ergonomics attributes (#1533).
 *
 * Exposes normalized attributes on the document root so that designs can
 * react to the device class and the input type:
 * <ul>
 *   <li><code>data-device="panel|tablet|mobile"</code></li>
 *   <li><code>data-input="touch|pointer"</code></li>
 *   <li><code>data-kiosk="true"</code> (when kiosk mode is enabled)</li>
 * </ul>
 *
 * The values can be forced via URL parameters (<code>device</code>,
 * <code>input</code>, <code>kiosk</code>), stored in {@link cv.Config}.
 */
qx.Class.define('cv.ui.DeviceAttributes', {
  type: 'static',

  statics: {
    /**
     * Maximum screen width (in px) that is still considered a tablet.
    __kioskHandler: null,

    __touchCapable: null,

    /**
     * Classify the device by the given viewport width.
     *
     * @param width {Number} viewport width in px
     * @return {String} <code>mobile</code>, <code>tablet</code> or <code>panel</code>
     */
    getDeviceType(width) {
      if (width <= cv.Config.maxMobileScreenWidth) {
        return 'mobile';
      }
      if (width <= cv.Config.maxTabletScreenWidth) {
        return 'tablet';
      }
      return 'panel';
    },

    /**
     * @param width {Number?} viewport width, defaults to the current window width
     * @return {Boolean} whether the device is classified as mobile
     */
    isMobile(width) {
      return cv.ui.DeviceAttributes.resolveDevice(width) === 'mobile';
    },

    /**
     * @return {Boolean} whether the current device is touch capable
     */
    isTouchCapable() {
      if (cv.ui.DeviceAttributes.__touchCapable === null) {
        cv.ui.DeviceAttributes.__touchCapable =
          'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
      }
      return cv.ui.DeviceAttributes.__touchCapable;
    },

    /**
     * Resolve the device type, honoring the URL overrides
     * (<code>device</code> and the legacy <code>forceDevice=mobile</code>).
     *
     * @param width {Number?} viewport width, defaults to the current window width
     * @return {String} <code>panel</code>, <code>tablet</code> or <code>mobile</code>
     */
    resolveDevice(width) {
      if (cv.Config.forcedDevice) {
        return cv.Config.forcedDevice;
      }
      if (cv.Config.mobileDevice === true) {
        return 'mobile';
      }
      return cv.ui.DeviceAttributes.getDeviceType(width || window.innerWidth);
    },

    /**
     * Resolve the input type, honoring the URL override.
     *
     * @return {String} <code>touch</code> or <code>pointer</code>
     */
    resolveInput() {
      return cv.Config.forcedInput || (cv.ui.DeviceAttributes.isTouchCapable() ? 'touch' : 'pointer');
    },

    /**
     * Apply the device/input attributes (and optionally kiosk mode).
     *
     * @param options {Object?} optional overrides <code>{device, input, kiosk}</code>
     * @param target {HTMLElement?} target element, defaults to the document root
     * @return {Object} the applied <code>{device, input}</code> values
     */
    apply(options, target) {
      options = options || {};
      target = target || document.documentElement;
      const device = options.device || cv.ui.DeviceAttributes.resolveDevice();
      const input = options.input || cv.ui.DeviceAttributes.resolveInput();
      target.setAttribute('data-device', device);
      target.setAttribute('data-input', input);
      if (options.kiosk !== undefined) {
        cv.ui.DeviceAttributes.enableKiosk(options.kiosk);
      }
      return { device, input };
    },

    /**
     * Enable or disable kiosk mode: removes the browser context menu and
     * disables text selection.
     *
     * @param enabled {Boolean} whether kiosk mode should be active
     */
    enableKiosk(enabled) {
      const root = document.documentElement;
      if (enabled) {
        root.setAttribute('data-kiosk', 'true');
        root.classList.add('kiosk');
        root.style.userSelect = 'none';
        root.style.webkitUserSelect = 'none';
        if (!cv.ui.DeviceAttributes.__kioskHandler) {
          cv.ui.DeviceAttributes.__kioskHandler = ev => {
            ev.preventDefault();
            ev.stopPropagation();
          };
          document.addEventListener('contextmenu', cv.ui.DeviceAttributes.__kioskHandler, true);
        }
      } else {
        root.removeAttribute('data-kiosk');
        root.classList.remove('kiosk');
        root.style.userSelect = '';
        root.style.webkitUserSelect = '';
        if (cv.ui.DeviceAttributes.__kioskHandler) {
          document.removeEventListener('contextmenu', cv.ui.DeviceAttributes.__kioskHandler, true);
          cv.ui.DeviceAttributes.__kioskHandler = null;
        }
      }
    },

    /**
     * Apply settings read from the root element of the configuration file
     * (currently only <code>kiosk</code>). Shared by both structures.
     *
     * @param root {Element?} the root element of the configuration
     */
    applySettings(root) {
      if (root && root.getAttribute('kiosk') === 'true') {
        cv.ui.DeviceAttributes.enableKiosk(true);
      }
    },

    /**
     * Recompute and apply the device/input attributes (e.g. on resize).
     */
    refresh() {
      cv.ui.DeviceAttributes.apply();
    },

    /**
     * Apply the configured values (URL parameters) once at startup.
     */
    init() {
      cv.ui.DeviceAttributes.apply({ kiosk: cv.Config.kiosk === true });
    }
  }
});
