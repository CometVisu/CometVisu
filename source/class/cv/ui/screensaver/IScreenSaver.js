/* IScreenSaver.js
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
 * Contract for a screen saver implementation.
 *
 * The {@link cv.ui.screensaver.Manager} owns the overlay shell, idle/schedule
 * handling and wake handling. A screen saver only renders its content into the
 * element handed to {@link #show} and owns its own timers/subscriptions.
 *
 * Burn-in protection is intentionally not part of this interface. The manager
 * attaches an independent {@link cv.util.PixelShift} instance to the element
 * returned by {@link #getBurnInTarget} (or skips it when null is returned).
 */
qx.Interface.define('cv.ui.screensaver.IScreenSaver', {
  members: {
    /**
     * @param config {Object} saver specific configuration
     */
    init(config) {},

    /**
     * Render the screen saver content.
     *
     * @param container {Element} element to render into
     */
    show(container) {},

    /**
     * Remove the rendered content and stop all timers/subscriptions.
     */
    hide() {},

    /**
     * Release everything.
     */
    destroy() {},

    /**
     * @return {Element|null} element that should be protected against burn-in
     */
    getBurnInTarget() {},

    /**
     * Whether the overlay should blend (fade) in when shown. Most screen
     * savers want this, but a saver may opt out.
     *
     * @return {Boolean} true to fade in
     */
    shouldBlendIn() {}
  }
});
