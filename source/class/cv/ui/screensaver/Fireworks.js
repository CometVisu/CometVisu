/* Fireworks.js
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
 * Placeholder for a "fireworks" screen saver, e.g. shown exactly at midnight on
 * New Year's Eve through a {@link cv.ui.screensaver.Manager} schedule rule.
 *
 * The actual animation is intentionally not implemented yet; this class only
 * proves that the framework can register and switch to arbitrary screen
 * savers. Once implemented it should render a full screen animation into the
 * provided container.
 *
 * Configuration (`screensaver_options`): `message` - the jubilee message shown
 * on the fireworks, e.g. "Happy New Year" or "Happy Birthday".
 */
qx.Class.define('cv.ui.screensaver.Fireworks', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  members: {
    // overridden
    _createContent() {
      // TODO(#1530 follow-up): implement the real fireworks animation.
      const root = document.createElement('div');
      root.className = 'cv-screensaver-fireworks';
      const label = document.createElement('div');
      label.className = 'cv-screensaver-fireworks-message';
      const message = this.getConfig().message;
      label.textContent = message ? String(message) : qx.locale.Manager.tr('Fireworks');
      root.appendChild(label);
      return root;
    },

    // overridden: a full screen animation does not need pixel shifting
    getBurnInTarget() {
      return null;
    }
  }
});
