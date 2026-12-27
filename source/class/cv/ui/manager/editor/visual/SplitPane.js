/* SplitPane.js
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
 * Split pane whose second widget has a fixed width, the first one gets the remaining space. It tells when the user has
 * changed that width.
 */
qx.Class.define('cv.ui.manager.editor.visual.SplitPane', {
  extend: qx.ui.splitpane.Pane,

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** The user has moved the splitter, data is the new width of the second widget */
    resizeByUser: 'qx.event.type.Data'
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __moved: false,

    // overridden
    _onPointerDown(ev) {
      this.__moved = false;
      // After a click in the preview its iframe has the focus. Getting it back later would end the capturing of the
      // pointer.
      window.focus();
      super._onPointerDown(ev);
    },

    // overridden
    _onPointerMove(ev) {
      if (this._isActiveDragSession()) {
        this.__moved = true;
      }
      super._onPointerMove(ev);
    },

    // overridden
    _finalizeSizes() {
      // the sizes of the last time would be used after a click
      if (!this.__moved) {
        return;
      }
      super._finalizeSizes();
      const [first, second] = this.getChildren();
      first.resetWidth();
      this.fireDataEvent('resizeByUser', second.getWidth());
    }
  }
});
