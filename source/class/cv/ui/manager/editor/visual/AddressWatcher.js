/* AddressWatcher.js
 *
 * copyright (c) 2026, Christian Mayer and the CometVisu contributors.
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
 * Tells the current value of an address, no matter if the config already uses it. The values come from the preview, because
 * only that one is connected to the backends of the edited config. Nothing is ever written.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.AddressWatcher', {
  extend: qx.core.Object,

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** There is a new value, data is the state like it has been received from the backend */
    change: 'qx.event.type.Data'
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __stop: null,
    __counter: 0,

    /**
     * Watch another address
     * @param win {Window|null} window of the preview
     * @param address {String}
     * @param backend {String?} name of the backend, empty for the default one
     */
    watch(win, address, backend) {
      this.stop();
      const Model = win && win.cv && win.cv.data && win.cv.data.Model;
      if (!Model || !address) {
        return;
      }
      const id = this.__counter;
      const model = Model.getInstance();
      const backendName = backend || model.getDefaultBackendName();
      const listener = (path, state) => {
        if (id === this.__counter) {
          this.fireDataEvent('change', state);
        }
      };
      // updates are ignored if the address is not registered, the listener subscribes it
      model.addAddress(address, 'visual-editor', backendName);
      model.addUpdateListener(address, listener, null, backendName);
      this.__stop = () => model.removeUpdateListener(address, listener, null, backendName);
      const state = model.getState(address, backendName);
      if (state !== undefined) {
        listener(address, state);
        return;
      }
      const client = win.cv.io.BackendConnections.getClient(backendName);
      if (client && typeof client.readState === 'function') {
        client.readState(address).then(value => {
          if (value !== null && model.getState(address, backendName) === undefined) {
            // The preview needs it too. The backend only sends changes for addresses that are added later.
            model.onUpdate(address, value, backendName);
          }
        });
      }
    },

    /**
     * Do not send events for the last address anymore
     */
    stop() {
      this.__counter++;
      if (this.__stop) {
        this.__stop();
        this.__stop = null;
      }
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this.stop();
  }
});
