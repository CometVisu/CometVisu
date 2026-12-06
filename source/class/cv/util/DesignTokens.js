/* DesignTokens.js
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
 * Central access to the design tokens (CSS custom properties) for plugins (#1539).
 *
 * Designs expose their colors and dimensions as CSS custom properties on the
 * document root. Plugins that render into a canvas, SVG or a chart library
 * cannot use CSS directly, so they read the effective values through this
 * singleton. The contract is intentionally small:
 *
 * <ul>
 *   <li>{@link #token} reads a value from the <code>--cv-plugin-*</code>
 *       namespace (or an explicit <code>--custom-property</code> name) and
 *       falls back to a neutral default when the design does not define it.</li>
 *   <li>{@link #palette} returns the five theme series colors used by charts.</li>
 *   <li>{@link #onModeChange} registers a callback that is invoked whenever the
 *       light/dark mode changes, so canvas/chart plugins can re-render.</li>
 * </ul>
 *
 * The computed values are cached per color mode. A mode change (the
 * <code>cv.design.modeChanged</code> Bus event) clears the cache before the
 * callbacks are invoked, so a re-render always sees the new values.
 *
 * The token contract is documented in <code>designs/designglobals.css</code>
 * and in the manual. Existing plugins keep their hard-coded defaults as the
 * fallback, so nothing changes until a design opts in by defining the tokens.
 */
qx.Class.define('cv.util.DesignTokens', {
  extend: qx.core.Object,
  type: 'singleton',

  /**
   * Create the singleton and prepare the token cache.
   */
  construct() {
    super();
    this.__cache = {};
    this.__subscribers = [];
    this.__cacheMode = this.__currentMode();
    this.__lastNotifiedMode = this.__cacheMode;
    this.__installModeObserver();
  },

  /*
  ******************************************************
    STATICS
  ******************************************************
  */
  statics: {
    /** The prefix of the general plugin token namespace. */
    PREFIX: '--cv-plugin-',

    /** The prefix of the shared chart token namespace. */
    CHART_PREFIX: '--cv-chart-',

    /** The default chart series palette, identical to the historical flot colors. */
    DEFAULT_PALETTE: ['#edc240', '#afd8f8', '#cb4b4b', '#4da74d', '#9440ed']
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    __cache: null,
    __cacheMode: null,
    __lastNotifiedMode: null,
    __observer: null,
    __subscribers: null,

    /**
     * Read a raw CSS custom property from the document root.
     *
     * @param name {String} the full custom property name, including <code>--</code>
     * @param fallback {var?} value returned when the property is not defined
     * @return {var} the computed value or the fallback
     */
    get(name, fallback) {
      if (!name) {
        return fallback;
      }
      // Invalidate the cache when the color mode changed without anybody
      // listening for the Bus event (e.g. a design switched data-theme).
      this.__syncMode();
      if (Object.prototype.hasOwnProperty.call(this.__cache, name)) {
        const cached = this.__cache[name];
        return cached === '' ? fallback : cached;
      }

      let value = '';
      if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && document.documentElement) {
        // Force a style recalculation first: a custom property that was changed
        // earlier in the same task (e.g. by a theme change) is otherwise not
        // visible through getComputedStyle yet.
        this.__flushStyle();
        value = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      }
      this.__cache[name] = value;
      return value === '' ? fallback : value;
    },

    /**
     * Force the browser to recalculate the styles. Reading a layout property is
     * the reliable, side-effect free way to do this.
     *
     * @return {Number} the current height of the document element
     * @private
     */
    __flushStyle() {
      return document.documentElement.offsetHeight;
    },

    /**
     * The current color mode as signalled by the <code>data-theme</code>
     * attribute on the document root.
     *
     * @return {String} <code>light</code> or <code>dark</code>
     * @private
     */
    __currentMode() {
      return document.documentElement && document.documentElement.getAttribute('data-theme') === 'dark'
        ? 'dark'
        : 'light';
    },

    /**
     * Drop the cache when the mode changed since it was filled.
     * @private
     */
    __syncMode() {
      const mode = this.__currentMode();
      if (mode !== this.__cacheMode) {
        this.__cache = {};
        this.__cacheMode = mode;
      }
    },

    /**
     * Watch the <code>data-theme</code> attribute and dispatch the
     * <code>cv.design.modeChanged</code> Bus event when it changes. This makes
     * the mode detection self-contained: it works for both structures and does
     * not depend on a particular theme implementation dispatching the event.
     *
     * @private
     */
    __installModeObserver() {
      if (typeof MutationObserver === 'undefined' || !document.documentElement) {
        return;
      }
      this.__observer = new MutationObserver(() => {
        this.__notify(this.__currentMode());
      });
      this.__observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    },

    /**
     * Invalidate the cache and notify the registered listeners once per mode
     * change.
     *
     * @param mode {String} the new mode
     * @private
     */
    __notify(mode) {
      // Always invalidate the cache: an explicit mode event means the design
      // colors may have changed even when the mode label stayed the same.
      this.__cache = {};
      this.__cacheMode = mode;
      if (mode === this.__lastNotifiedMode) {
        return;
      }
      this.__lastNotifiedMode = mode;
      this.__subscribers.slice().forEach(entry => entry.callback.call(entry.context, mode));
    },

    /**
     * Read a plugin design token from the <code>--cv-plugin-*</code> namespace.
     * When the given name already starts with <code>--</code> it is treated as
     * a full custom property name.
     *
     * @param name {String} the token name, e.g. <code>grid-color</code>
     * @param fallback {var?} value returned when the token is not defined
     * @return {var} the computed value or the fallback
     */
    token(name, fallback) {
      if (!name) {
        return fallback;
      }
      const full = name.indexOf('--') === 0 ? name : cv.util.DesignTokens.PREFIX + name;
      return this.get(full, fallback);
    },

    /**
     * Read a shared chart token from the <code>--cv-chart-*</code> namespace.
     * Use this for every chart/diagram plugin (diagram, diagram2,
     * powerspectrum) so a design only has to theme the charts once.
     *
     * @param name {String} the token name, e.g. <code>grid-color</code>
     * @param fallback {var?} value returned when the token is not defined
     * @return {var} the computed value or the fallback
     */
    chart(name, fallback) {
      if (!name) {
        return fallback;
      }
      const full = name.indexOf('--') === 0 ? name : cv.util.DesignTokens.CHART_PREFIX + name;
      return this.get(full, fallback);
    },

    /**
     * Read a token and interpret it as a number. Returns the fallback when the
     * token is missing or not numeric.
     *
     * @param name {String} the token name
     * @param fallback {Number?} value returned when the token is not numeric
     * @return {Number} the parsed number or the fallback
     */
    number(name, fallback) {
      const value = parseFloat(this.token(name, ''));
      return Number.isFinite(value) ? value : fallback;
    },

    /**
     * The theme palette for chart series. Falls back to the historical flot
     * colors for every entry a design does not define.
     *
     * @return {Array} five colors
     */
    palette() {
      return cv.util.DesignTokens.DEFAULT_PALETTE.map((def, i) => this.chart('series-' + (i + 1), def));
    },

    /**
     * Whether the document is currently rendered in dark mode. Designs signal
     * this through the <code>data-theme</code> attribute on the root element.
     *
     * @return {Boolean} true when the dark mode is active
     */
    isDark() {
      return this.__currentMode() === 'dark';
    },

    /**
     * Register a callback that is invoked whenever the light/dark mode changes.
     * The callback receives the new mode (<code>light</code> or
     * <code>dark</code>). The token cache is cleared before the callback runs.
     *
     * Every registration owns its own Bus subscription, so this keeps working
     * even when the Bus is reset (for example between Karma specs).
     *
     * @param callback {Function} the callback
     * @param context {Object?} value of <code>this</code> inside the callback
     * @return {Function} removes the listener
     */
    onModeChange(callback, context) {
      const entry = { callback, context };
      this.__subscribers.push(entry);
      // Also follow the Bus event when a theme implementation dispatches it
      // explicitly, so notifications stay synchronous with that event. The
      // observer and this handler share __notify(), which de-duplicates.
      const handler = msg => this.__notify(msg.getData());
      qx.event.message.Bus.subscribe('cv.design.modeChanged', handler);
      return () => {
        const index = this.__subscribers.indexOf(entry);
        if (index > -1) {
          this.__subscribers.splice(index, 1);
        }
        qx.event.message.Bus.unsubscribe('cv.design.modeChanged', handler);
      };
    },

    /**
     * Forget all cached token values. Useful in tests and when a design changed
     * its tokens without a mode change.
     *
     * @return {String} the current mode
     */
    refresh() {
      this.__cache = {};
      const mode = this.__currentMode();
      this.__cacheMode = mode;
      this.__lastNotifiedMode = mode;
      return mode;
    }
  }
});
