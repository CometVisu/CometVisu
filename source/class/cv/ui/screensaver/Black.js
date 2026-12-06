/* Black.js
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
 * Simple screen saver that just shows a black screen.
 *
 * It has no moving parts, so there is nothing to protect from burn-in.
 */
qx.Class.define('cv.ui.screensaver.Black', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  members: {
    // overridden
    _createContent() {
      const root = document.createElement('div');
      root.className = 'cv-screensaver-black';
      return root;
    },

    // overridden: a black screen does not need pixel shifting
    getBurnInTarget() {
      return null;
    }
  }
});
