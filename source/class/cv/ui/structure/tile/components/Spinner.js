/* Spinner.js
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
 * Shows a number value that can be increased and decreased by a defined step width.
 */
qx.Class.define('cv.ui.structure.tile.components.Spinner', {
  extend: cv.ui.structure.tile.components.AbstractComponent,

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    stepWidth: {
      check: 'Number',
      init: 1.0
    },

    /** Lowest value that is sent in the absolute mode */
    min: {
      check: 'Number',
      nullable: true,
      init: null
    },

    /** Highest value that is sent in the absolute mode */
    max: {
      check: 'Number',
      nullable: true,
      init: null
    },

    mode: {
      check: ['relative', 'absolute'],
      init: 'absolute'
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _showMissingValue: true,
    __decreaseElement: null,
    __increaseElement: null,
    __decreaseClickHandler: null,
    __increaseClickHandler: null,

    _init() {
      super._init();
      const element = this._element;
      if (element.hasAttribute('step-width')) {
        this.setStepWidth(parseFloat(element.getAttribute('step-width')));
      }
      const min = parseFloat(element.getAttribute('min'));
      this.setMin(isNaN(min) ? null : min);
      const max = parseFloat(element.getAttribute('max'));
      this.setMax(isNaN(max) ? null : max);
      if (element.hasAttribute('mode')) {
        this.setMode(element.getAttribute('mode'));
      }
      // init components
      let valueElement = element.querySelector(':scope > .value');
      if (!valueElement) {
        valueElement = document.createElement('label');
        valueElement.classList.add('value');
        valueElement.classList.add('primary');
        element.appendChild(valueElement);
      }
      // add increase / decrease buttons
      let decrease = element.querySelector(':scope > div.left.clickable');
      if (!decrease) {
        decrease = document.createElement('div');
        decrease.classList.add('clickable');
        decrease.classList.add('left');
        const decreaseIcon = document.createElement('cv-icon');
        decreaseIcon.classList.add('ri-arrow-down-s-line');
        decrease.appendChild(decreaseIcon);
        element.insertBefore(decrease, valueElement);
      }
      if (!this.__decreaseClickHandler) {
        this.__decreaseClickHandler = ev => this.onDecrease(ev);
      }
      decrease.removeEventListener('click', this.__decreaseClickHandler);
      decrease.addEventListener('click', this.__decreaseClickHandler);
      this.__decreaseElement = decrease;

      let increase = element.querySelector(':scope > div.right.clickable');
      if (!increase) {
        increase = document.createElement('div');
        increase.classList.add('clickable');
        increase.classList.add('right');
        const increaseIcon = document.createElement('cv-icon');
        increaseIcon.classList.add('ri-arrow-up-s-line');
        increase.appendChild(increaseIcon);
        element.appendChild(increase);
      }
      if (!this.__increaseClickHandler) {
        this.__increaseClickHandler = ev => this.onIncrease(ev);
      }
      increase.removeEventListener('click', this.__increaseClickHandler);
      increase.addEventListener('click', this.__increaseClickHandler);
      this.__increaseElement = increase;
    },

    _disconnected() {
      if (this.__decreaseElement && this.__decreaseClickHandler) {
        this.__decreaseElement.removeEventListener('click', this.__decreaseClickHandler);
      }
      if (this.__increaseElement && this.__increaseClickHandler) {
        this.__increaseElement.removeEventListener('click', this.__increaseClickHandler);
      }
      super._disconnected();
    },

    /**
     * @param step {Number}
     * @return {Number} the step itself in the relative mode, otherwise the new value within the allowed range
     */
    __getNewValue(step) {
      if (this.getMode() !== 'absolute') {
        return step;
      }
      let value = this.getValue() + step;
      if (this.getMax() !== null) {
        value = Math.min(value, this.getMax());
      }
      if (this.getMin() !== null) {
        value = Math.max(value, this.getMin());
      }
      // avoid results like 0.30000000000000004
      return parseFloat(value.toFixed(10));
    },

    onDecrease(ev) {
      const value = this.__getNewValue(-this.getStepWidth());
      ev.stopPropagation();
      this.__sendValue(value, 'decrease');
    },

    onIncrease(ev) {
      const value = this.__getNewValue(this.getStepWidth());
      ev.stopPropagation();
      this.__sendValue(value, 'increase');
    },

    _updateValue(mappedValue) {
      const target = this._element.querySelector('.value');
      if (target) {
        target.innerHTML = mappedValue;
      }
    },

    __sendValue(value, on) {
      const ev = new CustomEvent('sendState', {
        detail: {
          value: value,
          source: this
        }
      });

      this._writeAddresses
        .filter(addr => !addr.hasAttribute('on') || addr.getAttribute('on') === on)
        .forEach(address => address.dispatchEvent(ev));
    }
  },

  defer(QxClass) {
    customElements.define(
      cv.ui.structure.tile.Controller.PREFIX + 'spinner',
      class extends QxConnector {
        constructor() {
          super(QxClass);
        }
      }
    );
  }
});
