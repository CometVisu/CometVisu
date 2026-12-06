/* SnowFall.js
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
 * Placeholder for a "snowfall" screen saver. The actual animation will be
 * specified and implemented later.
 */
qx.Class.define('cv.ui.screensaver.SnowFall', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  members: {
    // overridden
    _createContent() {
      // TODO: implement the real snowfall animation later.
      const root = document.createElement('div');
      root.className = 'cv-screensaver-snowfall';
      const label = document.createElement('div');
      label.className = 'cv-screensaver-snowfall-placeholder';
      label.textContent = qx.locale.Manager.tr('Snowfall');
      root.appendChild(label);
      return root;
    },

    // overridden: a full screen animation does not need pixel shifting
    getBurnInTarget() {
      return null;
    }
  }
});
