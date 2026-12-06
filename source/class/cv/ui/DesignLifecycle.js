/* DesignLifecycle.js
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
 * Documented lifecycle hooks for <code>design_setup.js</code> files.
 *
 * Design scripts can use these helpers instead of subscribing to internal
 * Bus event names directly. The helpers are thin wrappers around the existing
 * Bus events / DOM events and work for both the <code>pure</code> and the
 * <code>tile</code> structure.
 *
 * Example (inside <code>design_setup.js</code>):
 * <pre class="javascript">
 *   cv.ui.DesignLifecycle.onDesignInit(function () {
 *     // the DOM is ready
 *   });
 *   cv.ui.DesignLifecycle.onModeChange(function (mode) {
 *     // mode is 'light' or 'dark'
 *   });
 *   cv.ui.DesignLifecycle.onPageChange(function (page) {
 *     // page changed
 *   });
 *   cv.ui.DesignLifecycle.onResize(function () {
 *     // the window was resized
 *   });
 * </pre>
 *
 * Every hook returns a function that removes the listener again.
 */
qx.Class.define('cv.ui.DesignLifecycle', {
  type: 'static',

  statics: {
    /**
     * Register a callback that is called once when the design is fully
     * initialized (the DOM is ready). The callback is invoked on the
     * <code>setup.dom.finished</code> Bus event. If the DOM is already
     * finished, the callback is called asynchronously once.
     *
     * @param callback {Function} called with no arguments
     * @param context {Object?} value of <code>this</code> inside the callback
     * @return {Function} removes the listener
     */
    onDesignInit(callback, context) {
      let done = false;
      let timer = null;
      const handler = () => {
        if (done) {
          return;
        }
        done = true;
        qx.event.message.Bus.unsubscribe('setup.dom.finished', handler);
        callback.call(context);
      };

      if (cv.TemplateEngine.getInstance().isDomFinished()) {
        timer = qx.event.Timer.once(handler, null, 0);
        return () => {
          done = true;
          if (timer) {
            timer.stop();
            timer = null;
          }
          qx.event.message.Bus.unsubscribe('setup.dom.finished', handler);
        };
      }

      qx.event.message.Bus.subscribe('setup.dom.finished', handler);
      return () => {
        done = true;
        qx.event.message.Bus.unsubscribe('setup.dom.finished', handler);
      };
    },

    /**
     * Register a callback that is called whenever the user-visible page
     * changes. Works for the <code>pure</code> structure
     * (<code>path.pageChanged</code>) and the <code>tile</code> structure
     * (<code>cv.ui.structure.tile.currentPage</code>).
     *
     * @param callback {Function} called with the new page (path or element)
     * @param context {Object?} value of <code>this</code> inside the callback
     * @return {Function} removes the listener
     */
    onPageChange(callback, context) {
      const handler = msg => callback.call(context, msg.getData());
      qx.event.message.Bus.subscribe('path.pageChanged', handler);
      qx.event.message.Bus.subscribe('cv.ui.structure.tile.currentPage', handler);
      return () => {
        qx.event.message.Bus.unsubscribe('path.pageChanged', handler);
        qx.event.message.Bus.unsubscribe('cv.ui.structure.tile.currentPage', handler);
      };
    },

    /**
     * Register a callback that is called whenever the color mode changes.
     * The callback receives the new mode (<code>light</code> or
     * <code>dark</code>). This is based on the
     * <code>cv.design.modeChanged</code> Bus event.
     *
     * @param callback {Function} called with the new mode
     * @param context {Object?} value of <code>this</code> inside the callback
     * @return {Function} removes the listener
     */
    onModeChange(callback, context) {
      const handler = msg => callback.call(context, msg.getData());
      qx.event.message.Bus.subscribe('cv.design.modeChanged', handler);
      return () => {
        qx.event.message.Bus.unsubscribe('cv.design.modeChanged', handler);
      };
    },

    /**
     * Register a callback that is called on every window resize event.
     *
     * @param callback {Function} called with the resize event
     * @param context {Object?} value of <code>this</code> inside the callback
     * @return {Function} removes the listener
     */
    onResize(callback, context) {
      const handler = ev => callback.call(context, ev);
      window.addEventListener('resize', handler);
      return () => {
        window.removeEventListener('resize', handler);
      };
    }
  }
});
