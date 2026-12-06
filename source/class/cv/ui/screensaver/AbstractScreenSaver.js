/* AbstractScreenSaver.js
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
 * Base class for screen savers. Subclasses only need to implement
 * {@link #_createContent}; the base class handles mounting/unmounting the
 * content and forwards the burn-in target.
 */
qx.Class.define('cv.ui.screensaver.AbstractScreenSaver', {
  extend: qx.core.Object,
  implement: cv.ui.screensaver.IScreenSaver,
  type: 'abstract',

  construct() {
    super();
    this.__content = null;
    this.__config = {};
  },

  members: {
    __content: null,
    __config: null,

    /**
     * @param config {Object} saver specific configuration
     */
    init(config) {
      this.__config = config || {};
    },

    /**
     * @return {Object} saver specific configuration
     */
    getConfig() {
      return this.__config;
    },

    /**
     * Render the content into the container.
     *
     * @param container {Element} element to render into
     */
    show(container) {
      const content = this._createContent(container);
      if (content) {
        this.__content = content;
        container.appendChild(content);
      }
    },

    /**
     * Remove the rendered content.
     */
    hide() {
      this._onHide();
      if (this.__content && this.__content.parentNode) {
        this.__content.parentNode.removeChild(this.__content);
      }
      this.__content = null;
    },

    /**
     * Release everything.
     */
    destroy() {
      this.hide();
      this.__config = {};
    },

    /**
     * @return {Element|null} element that should be protected against burn-in
     */
    getBurnInTarget() {
      return this.__content;
    },

    /**
     * @return {Boolean} true when the overlay should blend (fade) in
     */
    shouldBlendIn() {
      return true;
    },

    /**
     * @return {Element|null} the rendered content root
     */
    getContent() {
      return this.__content;
    },

    /**
     * Create the screen saver content. Must be implemented by subclasses.
     *
     * @param container {Element} element the content will be added to
     * @return {Element|null} content root
     */
    _createContent(container) {
      return null;
    },

    /**
     * Called before the content is removed. Subclasses stop timers and
     * subscriptions here.
     */
    _onHide() {}
  }
});
