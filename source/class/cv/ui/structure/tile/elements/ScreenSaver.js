/* ScreenSaver.js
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

qx.Class.define('cv.ui.structure.tile.elements.ScreenSaver', {
  extend: cv.ui.structure.tile.elements.AbstractCustomElement,

  statics: {
    __entries: new Map(),
    __updateScheduled: false,

    setEntry(component, entry) {
      if (entry) {
        this.__entries.set(component, entry);
      } else {
        this.__entries.delete(component);
      }

      if (this.__updateScheduled) {
        return;
      }
      this.__updateScheduled = true;
      if (cv.TemplateEngine.getInstance().isDomFinished()) {
        window.queueMicrotask(() => this.__updateManager());
      } else {
        // Start listening before the backends publish their initial states.
        qx.event.message.Bus.subscribe('setup.dom.finished.before', this.__updateManager, this);
      }
    },

    __updateManager() {
      qx.event.message.Bus.unsubscribe('setup.dom.finished.before', this.__updateManager, this);
      this.__updateScheduled = false;
      cv.ui.screensaver.Manager.getInstance().init({
        configuredScreenSavers: Array.from(this.__entries.values())
      });
    }
  },

  members: {
    _init() {
      const entry = cv.ui.screensaver.Manager.parseScreenSaverConfig(this._element);
      cv.ui.structure.tile.elements.ScreenSaver.setEntry(this, entry);
    },

    _disconnected() {
      cv.ui.structure.tile.elements.ScreenSaver.setEntry(this, null);
    }
  },

  defer(Clazz) {
    customElements.define(
      cv.ui.structure.tile.Controller.PREFIX + 'screensaver',
      class extends QxConnector {
        constructor() {
          super(Clazz);
        }
      }
    );
  }
});
