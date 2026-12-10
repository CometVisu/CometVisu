/* PixelShift.js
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
 * Reusable OLED burn-in protection.
 *
 * Periodically shifts a DOM element by a few pixels through a small cycle of
 * offsets so static content does not burn into an OLED/LCD panel. This is a
 * standalone utility and completely independent of the screen saver framework;
 * any element can be protected by calling {@link #attach}.
 *
 * The shift is disabled when the user prefers reduced motion.
 */
qx.Class.define('cv.util.PixelShift', {
  extend: qx.core.Object,

  construct() {
    super();
    this.__index = 0;
    this.__offset = { x: 0, y: 0 };
    this.__timer = null;
    this.__element = null;
    this.__reducedMotionOverride = null;
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    /**
     * Interval in ms between two shifts.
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
     * When true `prefers-reduced-motion: reduce` disables shifting.
     */
    respectReducedMotion: {
      check: 'Boolean',
      init: true
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    /**
     * Waypoints in the shift cycle (multiplied by the radius).
     * Consecutive waypoints share one coordinate.
     */
    POSITIONS: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
      [0, -1]
    ]
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __index: null,
    __offset: null,
    __timer: null,
    __element: null,
    __reducedMotionOverride: null,

    /**
     * Start shifting the given element.
     *
     * @param element {Element} DOM element to shift
     * @param options {Object?} optional `{ interval, radius, respectReducedMotion }`
     * @return {cv.util.PixelShift} this
     */
    attach(element, options) {
      options = options || {};
        if (options.interval !== null && options.interval !== undefined) {
          this.setInterval(options.interval);
        }
        if (options.radius !== null && options.radius !== undefined) {
          this.setRadius(options.radius);
        }
        if (options.respectReducedMotion !== null && options.respectReducedMotion !== undefined) {
        this.setRespectReducedMotion(options.respectReducedMotion);
      }

      this.detach();
      this.__element = element || null;
      this.__index = 1;
      this._applyShift(0, 0);

      if (this.__element) {
        this.__timer = new qx.event.Timer(Math.max(1000, this.getInterval()));
        this.__timer.addListener('interval', this.rotate, this);
        this.__timer.start();
      }
      return this;
    },

    /**
     * Stop shifting and reset the element transform.
     *
     * @return {cv.util.PixelShift} this
     */
    detach() {
      if (this.__timer) {
        this.__timer.stop();
        this.__timer = null;
      }
      if (this.__element) {
        this.__element.style.transform = '';
      }
      this.__element = null;
      this.__offset = { x: 0, y: 0 };
      return this;
    },

    /**
     * @return {Boolean} true while an element is being shifted
     */
    isActive() {
      return this.__element !== null;
    },

    /**
     * Advance to the next shift position.
     *
     * @return {cv.util.PixelShift} this
     */
    rotate() {
      if (!this.__element) {
        return this;
      }
      if (this.getRespectReducedMotion() && this._isReducedMotion()) {
        this.__index = 1;
        this._applyShift(0, 0);
        return this;
      }
      const positions = cv.util.PixelShift.POSITIONS;
      const radius = Math.max(0, this.getRadius());
      const [waypointX, waypointY] = positions[this.__index];
      const targetX = waypointX * radius;
      const targetY = waypointY * radius;
      const { x, y } = this.__offset;
      const nextX = x + Math.sign(targetX - x);
      const nextY = nextX === x ? y + Math.sign(targetY - y) : y;
      this._applyShift(nextX, nextY);
      if (nextX === targetX && nextY === targetY) {
        this.__index = (this.__index + 1) % positions.length;
      }
      return this;
    },

    /**
     * @return {Object} current offset `{ x, y }` in pixels
     */
    getOffset() {
      return { x: this.__offset.x, y: this.__offset.y };
    },

    /**
     * @return {String} current inline transform
     */
    getTransform() {
      return this.__element ? this.__element.style.transform : '';
    },

    /**
     * Override the reduced motion detection (used by tests).
     *
     * @param value {Boolean|null} true/false to force, null to detect
     */
    setReducedMotionOverride(value) {
      this.__reducedMotionOverride = value;
    },

    /**
     * @return {Boolean} true when the user prefers reduced motion
     */
    _isReducedMotion() {
      if (this.__reducedMotionOverride !== null) {
        return this.__reducedMotionOverride;
      }
      return (
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    },

    /**
     * @param dx {Number} horizontal shift in pixels
     * @param dy {Number} vertical shift in pixels
     */
    _applyShift(dx, dy) {
      this.__offset = { x: dx, y: dy };
      if (this.__element) {
        this.__element.style.transform =
          dx === 0 && dy === 0 ? '' : 'translate(' + this.__offset.x + 'px, ' + this.__offset.y + 'px)';
      }
    }
  }
});
