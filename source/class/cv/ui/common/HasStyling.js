/* HasStyling.js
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

qx.Mixin.define('cv.ui.common.HasStyling', {
  /*
  ******************************************************
    PROPERTIES
  ******************************************************
  */
  properties: {
    styling: {
      check: 'String',
      init: null,
      nullable: true
    }
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    applyStyling(value) {
      const sty = cv.Config.getStyling(this.getStyling());
      if (sty) {
        let e;
        this.getDomElement()
          .querySelectorAll('.actor')
          .forEach(function (element) {
            if (element.querySelector('.value') && e === undefined) {
              e = element;
            }
          });
        if (e) {
          e.classList.remove.apply(e.classList, sty.classnames.split(' ')); // remove only styling classes
          if (!this._findValue(value, false, e, sty) && sty.defaultValue !== undefined) {
            this._findValue(sty.defaultValue, true, e, sty);
          }
        }
      }
    },

    _findValue(value, findExact, element, styling) {
      if (undefined === value) {
        return false;
      }
      if (styling[value]) {
        // fixed value
        element.classList.add.apply(element.classList, styling[value].split(' '));

        return true;
      }

      const range = styling.range;
      if (findExact && range[value]) {
        element.classList.add.apply(element.classList, range[value][1].split(' '));

        return true;
      }
      const valueFloat = parseFloat(value);
      for (let min in range) {
        if (min > valueFloat) {
          continue;
        }
        if (range[min][0] < valueFloat) {
          continue;
        } // check max
        element.classList.add.apply(element.classList, range[min][1].split(' '));

        return true;
      }

      return false;
    },

    /**
     * Expose a normalized state on the outermost <code>.widget_container</code>
     * so that designs can style whole cards without relying on the deep
     * <code>.actor</code> classes. This is additive: the existing
     * <code>switchPressed</code>/<code>styling</code>/<code>custom_*</code>
     * classes stay untouched.
     */
    updateContainerState() {
      if (typeof this.getContainerElement !== 'function') {
        return;
      }
      const container = this.getContainerElement();
      if (!container) {
        return;
      }
      const isPrimitive = v => v === null || ['string', 'number', 'boolean'].indexOf(typeof v) >= 0;
      const state = typeof this.getBasicValue === 'function' ? this.getBasicValue() : undefined;
      if (isPrimitive(state)) {
        container.setAttribute('data-state', String(state));
      }
      const value = typeof this.getValue === 'function' ? this.getValue() : undefined;
      if (isPrimitive(value)) {
        container.setAttribute('data-value', String(value));
      }
      if (!container.hasAttribute('data-pending')) {
        container.setAttribute('data-pending', 'false');
      }
    }
  }
});
