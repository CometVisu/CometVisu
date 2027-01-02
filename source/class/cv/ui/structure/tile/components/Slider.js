/* Slider.js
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
 * Shows a range slider.
 */
qx.Class.define('cv.ui.structure.tile.components.Slider', {
  extend: cv.ui.structure.tile.components.AbstractComponent,

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    stepWidth: {
      check: 'Number',
      init: 5,
      apply: '_applyStepWidth'
    },

    min: {
      check: 'Number',
      init: 1,
      apply: '_applyMin'
    },

    max: {
      check: 'Number',
      init: 100,
      apply: '_applyMax'
    },

    showValue: {
      check: 'Boolean',
      init: true,
      apply: '_applyShowValue'
    },

    throttleInterval: {
      check: 'Number',
      init: 250,
      apply: '_applyThrottleInterval'
    },

    /**
     * When values are sent while the slider is operated:
     * <code>release</code> sends a single value on release,
     * <code>throttle</code> sends during the drag at most every
     * {@link #throttleInterval} ms and always the final value on release.
     */
    sendMode: {
      check: ['release', 'throttle'],
      init: 'throttle'
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _showMissingValue: true,
    __throttled: null,
    __input: null,
    __lastSentValue: undefined,
    __decreaseElement: null,
    __increaseElement: null,
    __inputHandler: null,
    __changeHandler: null,
    __decreaseClickHandler: null,
    __increaseClickHandler: null,

    _init() {
      super._init();
      const element = this._element;
      if (element.hasAttribute('throttle-interval')) {
        this.setThrottleInterval(parseInt(element.getAttribute('throttle-interval')));
      } else {
        this._applyThrottleInterval(this.getThrottleInterval());
      }

      // init components
      let input = element.querySelector(':scope > input');
      if (!input) {
        input = document.createElement('input');
        input.classList.add('slider');
        input.setAttribute('type', 'range');
        element.insertBefore(input, element.querySelector(':scope > .up'));
      }
      if (element.hasAttribute('send-mode')) {
        const sendMode = element.getAttribute('send-mode');
        if (sendMode === 'release' || sendMode === 'throttle') {
          this.setSendMode(sendMode);
        }
      }
      if (!this.__inputHandler) {
        this.__inputHandler = () => this.__onInputEvent();
      }
      if (!this.__changeHandler) {
        this.__changeHandler = () => this.__onChangeEvent();
      }
      input.oninput = this.__inputHandler;
      input.onchange = this.__changeHandler;
      this.__input = input;
      const stepWidth = parseFloat(element.getAttribute('step-width'));
      if (!isNaN(stepWidth)) {
        this.setStepWidth(stepWidth);
      }
      const min = parseFloat(element.getAttribute('min'));
      if (!isNaN(min)) {
        this.setMin(min);
      }
      const max = parseFloat(element.getAttribute('max'));
      if (!isNaN(max)) {
        this.setMax(max);
      }
      if (element.hasAttribute('hide-value') && element.getAttribute('hide-value') === 'true') {
        this.setShowValue(false);
      } else {
        this._applyShowValue(true);
      }

      const decreaseElement = element.querySelector(':scope > .decrease');
      if (decreaseElement) {
        if (!this.__decreaseClickHandler) {
          this.__decreaseClickHandler = () => this.onDecrease();
        }
        decreaseElement.removeEventListener('click', this.__decreaseClickHandler);
        decreaseElement.addEventListener('click', this.__decreaseClickHandler);
      }
      this.__decreaseElement = decreaseElement;
      const increaseElement = element.querySelector(':scope > .increase');
      if (increaseElement) {
        if (!this.__increaseClickHandler) {
          this.__increaseClickHandler = () => this.onIncrease();
        }
        increaseElement.removeEventListener('click', this.__increaseClickHandler);
        increaseElement.addEventListener('click', this.__increaseClickHandler);
      }
      this.__increaseElement = increaseElement;
    },

    _disconnected() {
      if (this.__input) {
        this.__input.oninput = null;
        this.__input.onchange = null;
      }
      if (this.__decreaseElement && this.__decreaseClickHandler) {
        this.__decreaseElement.removeEventListener('click', this.__decreaseClickHandler);
      }
      if (this.__increaseElement && this.__increaseClickHandler) {
        this.__increaseElement.removeEventListener('click', this.__increaseClickHandler);
      }
      if (this.__throttled) {
        this.__throttled.abort();
      }
      super._disconnected();
    },

    _applyThrottleInterval(value) {
      if (value > 0) {
        this.__throttled = cv.util.Function.throttle(this.onInput, value, { trailing: true }, this);
      } else {
        // no throttling, direct call
        this.__throttled = {
          call: () => this.onInput(),
          abort: () => {}
        };
      }
    },

    _applyMin(value) {
      if (this.__input) {
        this.__input.setAttribute('min', '' + value);
      }
    },

    _applyMax(value) {
      if (this.__input) {
        this.__input.setAttribute('max', '' + value);
      }
    },

    _applyStepWidth(value) {
      if (this.__input) {
        this.__input.setAttribute('step', '' + value);
      }
    },

    _applyShowValue(value) {
      let valueLabel = this._element.querySelector(':scope > label.value');
      if (value) {
        if (!valueLabel) {
          valueLabel = document.createElement('label');
          valueLabel.classList.add('value');
          valueLabel.classList.add('secondary');
          this._element.insertBefore(valueLabel, this._element.firstChild);
        }
      }
    },

    _updateValue(mappedValue, value) {
      if (this.__input) {
        this.__input.value = value;
      }
      if (this.isShowValue()) {
        let valueLabel = this._element.querySelector(':scope > label.value');
        if (valueLabel) {
          valueLabel.innerText = mappedValue;
        }
      }
    },

    onInput() {
        this.__lastSentValue = parseFloat(this.__input.value);
        this.__sendValue(this.__lastSentValue);
    },

      __onInputEvent() {
        if (this.getSendMode() === 'release') {
          // release mode only sends a single value when the interaction ends
          return;
        }
        this.__throttled.call();
      },

      __onChangeEvent() {
        // Always send the final value on release; abort a pending throttled call first.
        if (this.__throttled) {
          this.__throttled.abort();
        }
        if (parseFloat(this.__input.value) !== this.__lastSentValue) {
          this.onInput();
        }
      },

    onDecrease() {
      const value = this.getValue() - this.getStepWidth();
      this.__sendValue(this.__limitValue(value), 'decrease');
    },

    onIncrease() {
      const value = this.getValue() + this.getStepWidth();
      this.__sendValue(this.__limitValue(value), 'increase');
    },

    /**
     * Limit the value to the range of the slider
     * @param value {Number}
     * @return {Number}
     */
    __limitValue(value) {
      // 0-100 is the default range of the input element
      const min = parseFloat(this.__input.min || 0);
      const max = parseFloat(this.__input.max || 100);
      // avoid results like 0.30000000000000004
      return parseFloat(Math.min(max, Math.max(min, value)).toFixed(10));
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
      cv.ui.structure.tile.Controller.PREFIX + 'slider',
      class extends QxConnector {
        constructor() {
          super(QxClass);
        }
      }
    );
  }
});
