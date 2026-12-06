/* SystemTrigger.js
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
 * 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA
 */

/**
 * Invisible bridge between a backend address (e.g. a KNX group address) and a
 * system target.
 *
 * It lets a group address switch the design, the light/dark theme or the
 * current page. The incoming value can either be the plain name (e.g.
 * "metal") or a number that is mapped to a name through the
 * <code>select</code> attribute (e.g. select="pure,metal,discreet" maps
 * 0 to pure, 1 to metal and 2 to discreet). Changes of the target made
 * elsewhere in the UI are sent back to the address (as the mapped number if
 * <code>select</code> is set).
 *
 * @widgetexample
 * <systemtrigger target="design" select="pure,metal,discreet">
 *   <address transform="DPT:5.010" mode="readwrite">1/2/3</address>
 * </systemtrigger>
 */
qx.Class.define('cv.ui.structure.pure.SystemTrigger', {
  extend: cv.ui.structure.pure.AbstractWidget,
  include: [cv.ui.common.Update, cv.ui.common.Operate],

  /*
  ******************************************************
    PROPERTIES
  ******************************************************
  */
  properties: {
    /**
     * System target that is controlled: the design, the light/dark theme or
     * the current page.
     */
    target: {
      check: ['design', 'theme', 'page'],
      init: 'design'
    },

    /**
     * Optional comma separated list of names. When set, the numeric address
     * value is used as index into this list, and a name is sent back as its
     * index.
     */
    select: {
      check: 'String',
      nullable: true,
      init: null
    }
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    /** last value we applied to / received from the target */
    __lastTargetValue: null,

    // overridden: the widget is invisible
    getDomString() {
      return '<div class="widget systemtrigger" style="display:none"></div>';
    },

    // overridden
    _onDomReady() {
      super._onDomReady();
      if (this.getTarget() === 'theme') {
        cv.data.Model.getInstance().addUpdateListener('theme', this.__onThemeChange, this, 'system');
      } else if (this.getTarget() === 'page') {
        qx.event.message.Bus.subscribe('path.pageChanged', this.__onPageChange, this);
      }
    },

    /**
     * Parse the select list into an array of names.
     * @return {String[]} the select options
     */
    __getSelectOptions() {
      const select = this.getSelect();
      return select
        ? select
            .split(',')
            .map(item => item.trim())
            .filter(item => item !== '')
        : [];
    },

    /**
     * Convert an incoming address value to the value used for the target.
     * Numbers are used as index into the select list (when present), all
     * other values are used as plain names.
     *
     * @param raw {var} decoded address value
     * @return {String|null} the target value or null when it cannot be mapped
     */
    __toTargetValue(raw) {
      if (raw === null || raw === undefined) {
        return null;
      }
      const options = this.__getSelectOptions();
      if (options.length) {
        const text = String(raw).trim();
        const index = typeof raw === 'number' ? raw : /^-?\d+$/.test(text) ? parseInt(text, 10) : NaN;
        if (!Number.isNaN(index)) {
          return options[index] !== undefined ? options[index] : null;
        }
      }
      return String(raw);
    },

    // overridden
    _update(address, data) {
      const value = this.__toTargetValue(this.applyTransform(address, data));
      if (value === null || value === undefined || value === '') {
        return;
      }
      this.__applyTarget(value);
    },

    /**
     * Apply a value to the configured system target.
     * @param value {String} target value
     */
    __applyTarget(value) {
      value = String(value);
      this.__lastTargetValue = value;
      const system = cv.io.BackendConnections.getClient('system');
      if (!system) {
        return;
      }
      if (this.getTarget() === 'page') {
        system.write('nav:current-page', value);
      } else {
        system.write(this.getTarget(), value);
      }
    },

    /**
     * Send a target change back to the address (mapped to its index when a
     * select list is configured).
     * @param value {String} target value
     */
    __sendToAddress(value) {
      value = String(value);
      let out = value;
      const options = this.__getSelectOptions();
      if (options.length) {
        const index = options.indexOf(value);
        if (index === -1) {
          return;
        }
        out = index;
      }
      this.__lastTargetValue = value;
      this.sendToBackend(out, address => cv.data.Model.isWriteAddress(address));
    },

    __onThemeChange(address, theme) {
      if (theme === this.__lastTargetValue) {
        return;
      }
      this.__sendToAddress(theme);
    },

    __onPageChange(ev) {
      const page = ev.getData();
      if (page === this.__lastTargetValue) {
        return;
      }
      this.__sendToAddress(page);
    },

    // overridden
    destruct() {
      cv.data.Model.getInstance().removeUpdateListener('theme', this.__onThemeChange, this, 'system');
      qx.event.message.Bus.unsubscribe('path.pageChanged', this.__onPageChange, this);
      super.destruct();
    }
  },

  defer(statics) {
    cv.ui.structure.WidgetFactory.registerClass('systemtrigger', statics);
  }
});
