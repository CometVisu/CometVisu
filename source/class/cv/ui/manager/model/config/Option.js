/* Option.js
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
 * Simple config entry.
 */
qx.Class.define('cv.ui.manager.model.config.Option', {
  extend: qx.core.Object,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  /**
   * @param key {String}
   * @param value {String|var} other values than strings, e.g. the directories of the slideshow, are edited as JSON
   */
  construct(key, value) {
    super();
    this.__isJson = typeof value !== 'string';
    this.setKey(key);
    this.setValue(this.__isJson ? JSON.stringify(value) : value);
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    // sent whenever the options key or value has been changed
    change: 'qx.event.type.Event'
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    key: {
      check: 'String',
      init: '',
      event: 'changeKey',
      apply: '_applyChange'
    },

    value: {
      check: 'String',
      init: '',
      event: 'changeValue',
      apply: '_applyChange'
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __isJson: false,

    /**
     * @return {Boolean} true if nothing has been entered yet
     */
    isEmpty() {
      return !this.getKey() && !this.getValue();
    },

    /**
     * @return {String|var} the value as it has to be saved
     * @throws {SyntaxError} if it has to be JSON, but is not valid
     */
    getSavedValue() {
      return this.__isJson ? JSON.parse(this.getValue()) : this.getValue();
    },

    _applyChange() {
      this.fireEvent('change');
    }
  }
});
