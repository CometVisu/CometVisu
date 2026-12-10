/* screensaver_custom.js (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

/**
 * Example of a custom screen saver that can be added to a CometVisu release
 * without building it.
 *
 * The file defines a screen saver named "hello" and registers it with the
 * screen saver manager. Reference it from the configuration:
 *
 *   Pure structure:
 *     <meta>
 *       <files>
 *         <file type="js" content="plugin">resource/config/screensaver_custom.js</file>
 *       </files>
 *     </meta>
 *
 *   Tile structure:
 *     <cv-meta>
 *       <cv-loader type="js" src="resource/config/screensaver_custom.js"/>
 *       <cv-screensaver name="hello" delay="60" message="Hello!"
 *                       values="1/2/3:Outside"/>
 *     </cv-meta>
 *
 * In the Pure structure, add the screen saver entry to <meta>:
 *
 *   <screensaver name="hello" delay="60" message="Hello!"
 *                values="1/2/3:Outside"/>
 */
qx.Class.define('cv.ui.screensaver.Hello', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  members: {
    __valueEl: null,
    __listeners: null,

    // overridden
    _createContent(container) {
      this.__listeners = [];
      const config = this.getConfig();
      const root = document.createElement('div');
      root.className = 'cv-screensaver-hello';

      const greeting = document.createElement('div');
      greeting.className = 'cv-screensaver-hello-greeting';
      greeting.textContent = config.message || 'Hello';
      root.appendChild(greeting);

      this.__valueEl = document.createElement('div');
      this.__valueEl.className = 'cv-screensaver-hello-value';
      root.appendChild(this.__valueEl);

      // config.values contains the entries of the values attribute and of the
      // <address>/<cv-address> children as { address, label, transform, backend }.
      const model = cv.data.Model.getInstance();
      for (const entry of Array.isArray(config.values) ? config.values : []) {
        if (!entry || !entry.address) {
          continue;
        }
        const update = () => {
          const state = model.getState(entry.address, entry.backend);
          const value = state === null || state === undefined
            ? ''
            : entry.transform ? cv.Transform.decode(entry, state) : state;
          this.__valueEl.textContent = (entry.label ? entry.label + ': ' : '') + value;
        };
        model.addUpdateListener(entry.address, update, this, entry.backend);
        this.__listeners.push({ address: entry.address, backend: entry.backend, update });
        update();
      }

      return root;
    },

    // overridden
    _onHide() {
      if (this.__listeners) {
        const model = cv.data.Model.getInstance();
        for (const { address, backend, update } of this.__listeners) {
          model.removeUpdateListener(address, update, this, backend);
        }
        this.__listeners = null;
      }
      this.__valueEl = null;
    }
  },

  // executed when this file is loaded
  defer(statics) {
    cv.ui.screensaver.Manager.getInstance().registerScreenSaver('hello', statics);
  }
});
