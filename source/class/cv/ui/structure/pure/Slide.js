/* Slide.js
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
 * Adds a horizontal slider to the visu. This can be used, for example, to dim a light or change temperature values.
 *
 * @author Christian Mayer
 * @since 2012
 */
qx.Class.define('cv.ui.structure.pure.Slide', {
  extend: cv.ui.structure.pure.AbstractWidget,
  include: [cv.ui.common.Operate, cv.ui.common.Update],

  /*
  ******************************************************
    CONSTRUCTOR
  ******************************************************
  */
  construct(props) {
    super(props);
    this.__animator = new cv.util.LimitedRateUpdateAnimator(this.__updateHandlePosition, this);

    this.__pageSizeListener = cv.ui.structure.pure.layout.ResizeHandler.states.addListener('changePageSizeInvalid', () => {
      // Quick fix for issue https://github.com/CometVisu/CometVisu/issues/1369
      // make sure that the `__invalidateScreensize` is delayed so that
      // reading the available spaces is valid.
      // Just to be sure, wait for two frames
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          // the animator does not exist anymore, when the slider has been removed in the meantime
          if (this.__animator) {
            this.__invalidateScreensize();
          }
        });
      });
    });
    this.__lastBusValue = {};
  },
  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    cv.ui.structure.pure.layout.ResizeHandler.states.removeListenerById(this.__pageSizeListener);
    if (this.__throttled) {
      this.__throttled.abort();
    }
    this.__finishDrag();
    if (this.__button && this.__boundKeyDown) {
      this.__button.removeEventListener('keydown', this.__boundKeyDown);
    }
    this.__pageSizeListener = null;
    this.__button = null;
  },

  /*
  ******************************************************
    PROPERTIES
  ******************************************************
  */
  properties: {
    min: {
      check: 'Number',
      init: 0
    },

    max: {
      check: 'Number',
      init: 100
    },

    step: {
      check: 'Number',
      init: 0.5
    },

    showInvalidValues: {
      check: 'Boolean',
      init: false
    },

    /**
     * Deprecated: use {@link #sendMode} instead. Kept for backward compatibility;
     * when <code>true</code> it behaves like <code>sendMode = "release"</code>.
     */
    sendOnFinish: {
      check: 'Boolean',
      init: false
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
    },

    /**
     * Minimum time in milliseconds between two values sent in
     * <code>throttle</code> mode. A value of 0 sends without throttling.
     */
    throttleInterval: {
      check: 'Number',
      init: 250,
      apply: '_applyThrottleInterval'
    },

    /**
     * Orientation of the slider.
     */
    orientation: {
      check: ['horizontal', 'vertical'],
      init: 'horizontal',
      apply: '_applyOrientation'
    }
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    __lastBusValue: null,
    __animator: null,
    __button: undefined, // cache for DOM element
    __range: undefined, // cache for DOM element
    __actorWidth: undefined,
    __actorHeight: undefined,
    __buttonWidth: undefined,
    __buttonHeight: undefined,
    __pageSizeListener: undefined,
    __throttled: null,
    __drag: null, // active gesture state
    __confirmedValue: undefined, // latest acknowledged / confirmed value
    __originRatio: 0,
    __boundKeyDown: null,
    __initialized: false,

    // overridden
    _getInnerDomString() {
      const placeholder = this.getFormat() === '' ? '' : '-';
      const vertical = this.getOrientation() === 'vertical';
      const orientationClass = vertical ? 'ui-slider-vertical' : 'ui-slider-horizontal';
      const ariaOrientation = vertical ? 'vertical' : 'horizontal';
      return (
        `
        <div class="actor ui-slider ${orientationClass} ui-widget ui-widget-content ui-corner-all">
          <div class="ui-slider-divisions" aria-hidden="true"></div>
          <div class="ui-slider-range value" style="margin-left: 0px; width: 0px;"></div>
          <div class="ui-slider-mark" aria-hidden="true"></div>
          <button class="ui-slider-handle ui-state-default ui-corner-all" draggable="false" unselectable="true" role="slider" tabindex="0" aria-orientation="${ariaOrientation}" style="transform: translate3d(0px, 0px, 0px);">` +
        placeholder +
        `</button>
        </div>
        <span class="ui-slider-value" aria-hidden="true"></span>
      `
      );
    },

    // overridden
    _onDomReady() {
      super._onDomReady();
      if (this.__initialized) {
        return;
      }
      this.__initialized = true;

      this.__createThrottled();
      this.__boundKeyDown = this.__boundKeyDown || (event => this._onKeyDown(event));

      const actor = this.getActor();
      if (actor) {
        actor.addEventListener('pointerdown', this);
      }
      this.__cacheElements();
      this.__applyOrientation();
      if (this.__button) {
        this.__button.addEventListener('keydown', this.__boundKeyDown);
        const label = typeof this.getLabel === 'function' ? this.getLabel() : '';
        if (label) {
          this.__button.setAttribute('aria-label', label);
        }
        this.__updateAria();
      }
    },

    /**
     * @return {boolean} whether a single command should be sent on release only
     */
    __isReleaseMode() {
      return this.getSendOnFinish() || this.getSendMode() === 'release';
    },

    __createThrottled() {
      if (this.__throttled) {
        this.__throttled.abort();
      }
      const interval = this.getThrottleInterval();
      if (interval > 0) {
        this.__throttled = cv.util.Function.throttle(this.__onChangeValue, interval, { trailing: true }, this);
      } else {
        this.__throttled = {
          call: value => this.__onChangeValue(value),
          abort: () => {}
        };
      }
    },

    _applyThrottleInterval() {
      if (this.__initialized) {
        this.__createThrottled();
      }
    },

    _applyOrientation() {
      if (this.__initialized) {
        this.__applyOrientation();
        this.__invalidateScreensize();
      }
    },

    __applyOrientation() {
      const actor = this.__actorElement();
      if (!actor) {
        return;
      }
      const vertical = this.getOrientation() === 'vertical';
      actor.classList.toggle('ui-slider-vertical', vertical);
      actor.classList.toggle('ui-slider-horizontal', !vertical);
      const button = this.__button || actor.querySelector('button');
      if (button) {
        button.setAttribute('aria-orientation', vertical ? 'vertical' : 'horizontal');
      }
    },

    /**
     * Signed coordinate along the slider axis, increasing towards the maximum.
     * @param event {PointerEvent}
     * @return {Number}
     * @private
     */
    __axisPos(event) {
      return this.getOrientation() === 'vertical' ? -event.clientY : event.clientX;
    },

    _update(address, data) {
      const transform = this.getAddress()[address].transform;
      if (this.__lastBusValue[transform] === data) {
        // internal state unchanged -> also do nothing
        return;
      }
      this.__lastBusValue = {}; // forget all other transforms as they might not be valid anymore
      this.__lastBusValue[transform] = data;

      const value = cv.Transform.decode(this.getAddress()[address], data);
      const realValue = this.__quantize(value);

      if (this.__drag) {
        // A newer confirmed value arrives mid-gesture: keep the preview, but
        // remember the state to restore on cancellation.
        this.__confirmedValue = realValue;
        return;
      }
      this.__confirmedValue = realValue;
      // animate when visible, otherwise jump to the target value
      this.__setSliderTo(value, !this.isVisible());
    },

    /**
     * Quantise a raw value to the configured limits and step.
     * @param value {Number} raw value
     * @return {Number} the allowed value
     * @private
     */
    __quantize(value) {
      const min = this.getMin();
      const max = this.getMax();
      let step = this.getStep();
      if (step === 0 || Math.abs((max - min) / step) > 10000) {
        // limit too small step size - it's not necessary to have more than
        // 10000 steps for the range as even the biggest screen doesn't have
        // that many pixels
        step = (max - min) / 10000;
      }
      let realValue = Math.min(Math.max(value, min), max);
      if (!this.getShowInvalidValues()) {
        // map to closest allowed value
        const stepValue = Math.round((realValue - min) / step) * step + min;
        // use max when the value is greater than the middle point between the
        // biggest allowed step and the maximum
        const maxSwitchValue = (Math.floor((max - min) / step) * step + min + max) / 2;
        realValue = realValue < maxSwitchValue ? stepValue : max;
      }
      return realValue;
    },

    /**
     * The currently displayed value (falls back to the confirmed value or min).
     * @return {Number}
     * @private
     */
    __currentValue() {
      const basic = this.getBasicValue();
      if (typeof basic === 'number' && !Number.isNaN(basic)) {
        return basic;
      }
      if (typeof this.__confirmedValue === 'number') {
        return this.__confirmedValue;
      }
      return this.getMin();
    },

    /**
     * The the internal slider state and its handle and displayed value
     * @param value {Number} The new value
     * @param instant {Boolean} Animate or instant change
     * @param relaxDisplay {Boolean} Let the handle move to an unstable position
     *   to give visual feedback that something does happen during interaction
     * @returns {Number} The real value that is respecting the configured restraints
     * @private
     */
    __setSliderTo(value, instant, relaxDisplay = false) {
      const min = this.getMin();
      const max = this.getMax();
      let step = this.getStep();
      if (step === 0 || Math.abs((max - min) / step) > 10000) {
        step = (max - min) / 10000;
      }
      let realValue = Math.min(Math.max(value, min), max);

      if (!this.getShowInvalidValues()) {
        const stepValue = Math.round((realValue - min) / step) * step + min;
        const maxSwitchValue = (Math.floor((max - min) / step) * step + min + max) / 2;
        realValue = realValue < maxSwitchValue ? stepValue : max;
      }

      let ratio = max === min ? 0 : (realValue - min) / (max - min);

      if (relaxDisplay) {
        const valueRatio = max === min ? 0 : (Math.min(Math.max(value, min), max) - min) / (max - min);
        const delta = ratio - valueRatio;
        const stepCount = (max - min) / step;
        const factor = (2 * stepCount) ** 3;
        ratio -= Math.min(factor * delta ** 4, Math.abs(delta)) * Math.sign(delta);
      }

      // store it to be able to suppress sending of unchanged data
      this.setBasicValue(realValue);

      let displayValue;
      if (this.getFormat() !== '') {
        // #2: map it to a value the user wants to see
        displayValue = this.applyMapping(realValue);

        // #3: format it in a way the user understands the value
        displayValue = this.applyFormat(undefined, displayValue);
        this.setValue(displayValue);

        this.applyStyling(realValue);

        const button = this.getDomElement().querySelector('button');
        if (button) {
          button.replaceChildren(); // delete anything inside
          this.defaultValue2DOM(displayValue, button);
        }

        // A stationary readout lets designs move the value off the moving
        // handle so a finger can never hide the reading. Hidden by default,
        // shown by designs that use it.
        const readout = this.getDomElement().querySelector('.ui-slider-value');
        if (readout) {
          readout.replaceChildren();
          const parts = /^([+\-−]?\d[\d.,]*)(\s*)([^\d\s:].*)$/.exec(String(displayValue));
          if (parts) {
            readout.appendChild(document.createTextNode(parts[1]));
            const unit = document.createElement('span');
            unit.className = 'cv-unit';
            unit.textContent = (parts[2] || ' ') + parts[3];
            readout.appendChild(unit);
          } else {
            readout.textContent = displayValue;
          }
        }
      }

      this.__updateAria(realValue, displayValue);
      this.__animator.setTo(ratio, instant);
      return realValue;
    },

    __updateAria(realValue, displayValue) {
      const button = this.__button || (this.getDomElement() && this.getDomElement().querySelector('button'));
      if (!button) {
        return;
      }
      const min = this.getMin();
      const max = this.getMax();
      const current = realValue !== undefined ? realValue : this.__currentValue();
      button.setAttribute('aria-valuemin', String(min));
      button.setAttribute('aria-valuemax', String(max));
      button.setAttribute('aria-valuenow', String(current));
      if (displayValue !== undefined && displayValue !== null) {
        button.setAttribute('aria-valuetext', String(displayValue).replace(/\s+/g, ' ').trim());
      }
    },

    __cacheElements() {
      if (!this.__button) {
        const element = this.getDomElement();
        this.__button = element ? element.querySelector('button') : null;
        this.__range = element ? element.querySelector('.ui-slider-range') : null;
      }
    },

    __actorElement() {
      const element = this.getDomElement ? this.getDomElement() : null;
      return element ? element.querySelector('.actor') : null;
    },

    __updateHandlePosition(ratio) {
      this.__cacheElements();
      if (this.__button === null || this.__button === undefined) {
        // most likely reason: the widget / DOM tree was deleted (e.g. due to
        // browsing to a new page or during unit tests)
        this._disposeObjects('__animator');
        return;
      }
      const vertical = this.getOrientation() === 'vertical';
      const actorLength = this.__getActorLength();
      const length = actorLength >= 1e10 ? 0 : ratio * actorLength;
      if (vertical) {
        const buttonHeight = this.__button.getBoundingClientRect().height;
        const offset = (actorLength >= 1e10 ? 0 : (1 - ratio) * actorLength) - buttonHeight / 2;
        this.__button.style.transform = 'translate3d(0px, ' + offset + 'px, 0px)';
        if (this.__range) {
          this.__range.style.height = length + 'px';
        }
      } else {
        // The handle contains the current value, so its width changes with every
        // value of a different length ("-" -> "100 %"). A cached width would put
        // the centre of the handle next to the value position instead of on it,
        // hence it has to be measured on each update.
        this.__buttonWidth = this.__button.getBoundingClientRect().width;
        this.__button.style.transform = 'translate3d(' + (length - this.__buttonWidth / 2) + 'px, 0px, 0px)';
        if (this.__range) {
          this.__range.style.width = length + 'px';
        }
      }
    },

    __invalidateScreensize() {
      const min = this.getMin();
      const max = this.getMax();
      this.__actorWidth = undefined; // invalidate cached values
      this.__actorHeight = undefined;
      this.__animator.setTo(max === min ? 0 : (this.__currentValue() - min) / (max - min), true);
    },

    handleEvent(event) {
      switch (event.type) {
        case 'pointerdown':
          this.__onPointerDown(event);
          break;

        case 'pointermove':
          this.__applyMove(event);
          break;

        case 'pointerup':
          this.__onPointerUp(event);
          break;

        case 'pointercancel':
        case 'lostpointercapture':
          // the browser has taken over, e.g. to scroll the page
          this.__cancelDrag();
          break;
      }
    },

    /**
     * Begin a gesture: remember the pointer, starting value and grab offset.
     * Never commits or sends anything here.
     * @param event {PointerEvent}
     * @private
     */
    __onPointerDown(event) {
      if (this.__drag) {
        return;
      }
      if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) {
        return;
      }
      this.__cacheElements();
      const actor = event.currentTarget;
      const vertical = this.getOrientation() === 'vertical';
      const boundingRect = actor.getBoundingClientRect();
      const length = this.__getActorLength();
      if (!(length > 0) || length >= 1e10) {
        return;
      }
      const trackStart = vertical
        ? -boundingRect.bottom
        : boundingRect.left + parseFloat(window.getComputedStyle(actor).paddingLeft || 0);
      const min = this.getMin();
      const max = this.getMax();
      const current = this.__currentValue();
      const ratio = max === min ? 0 : (current - min) / (max - min);
      const centre = trackStart + ratio * length;
      const pointerStart = this.__axisPos(event);
      // The handle's hit target is 44 px wide, so contact within 22 px of its
      // centre grabs the handle and preserves the finger's offset.
      const grip = Math.abs(centre - pointerStart) <= 22;
      const origin = typeof this.__confirmedValue === 'number' ? this.__confirmedValue : current;

      this.__drag = {
        pointerId: event.pointerId,
        grip,
        startX: event.clientX,
        startY: event.clientY,
        startAxis: pointerStart,
        trackStart,
        length,
        startValue: current,
        origin,
        next: current,
        lock: false
      };
      this.__originRatio = max === min ? 0 : (origin - min) / (max - min);

      // Only take over touch gestures while the control is actively dragged:
      // the perpendicular axis is left to the browser so the page can still scroll.
      actor.style.touchAction = vertical ? 'pan-x' : 'pan-y';

      document.addEventListener('pointermove', this);
      document.addEventListener('pointerup', this);
      document.addEventListener('pointercancel', this);
      document.addEventListener('lostpointercapture', this);
      try {
        if (actor.setPointerCapture) {
          actor.setPointerCapture(event.pointerId);
        }
      } catch (e) {
        // synthetic pointer or capture already released
      }
      if (this.__button && this.__button.focus) {
        try {
          this.__button.focus({ preventScroll: true });
        } catch (e) {
          this.__button.focus();
        }
      }
    },

    /**
     * Recognise horizontal intent after 6 CSS px and preview the value without
     * committing it. Vertical motion cancels the gesture and yields to scrolling.
     * @param event {PointerEvent}
     * @param isRelease {Boolean?} fold the release position without sending
     * @private
     */
    __applyMove(event, isRelease = false) {
      const drag = this.__drag;
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      const vertical = this.getOrientation() === 'vertical';
      const primary = vertical ? dy : dx;
      const secondary = vertical ? dx : dy;

      if (!drag.lock) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) {
          return;
        }
        if (Math.abs(primary) <= Math.abs(secondary)) {
          // clear perpendicular intent -> yield to page scrolling
          this.__cancelDrag();
          return;
        }
        drag.lock = true;
        this.__showOriginMark();
      }

      const min = this.getMin();
      const max = this.getMax();
      let raw;
      if (drag.grip) {
        // preserve the finger's original offset from the handle centre
        raw = drag.startValue + ((this.__axisPos(event) - drag.startAxis) / drag.length) * (max - min);
      } else {
        raw = min + ((this.__axisPos(event) - drag.trackStart) / drag.length) * (max - min);
      }
      drag.next = this.__quantize(raw);
      this.__setSliderTo(raw, true);

      if (!isRelease && !this.__isReleaseMode()) {
        this.__throttled.call(drag.next);
      }
    },

    /**
     * Release: commit exactly once. A stationary handle tap leaves the value
     * unchanged; a deliberate bare-track tap seeks; send-on-finish only sends
     * when the quantised value differs from the starting value.
     * @param event {PointerEvent}
     * @private
     */
    __onPointerUp(event) {
      if (!this.__drag || this.__drag.pointerId !== event.pointerId) {
        return;
      }
      // Fold the release coordinates into the gesture (handles a quick flick).
      // Stay silent here; the release logic below flushes the final value once.
      this.__applyMove(event, true);
      const drag = this.__drag;
      if (!drag) {
        return; // cancelled by perpendicular intent during the move
      }
      const min = this.getMin();
      const max = this.getMax();
      let value;
      if (drag.lock || drag.grip) {
        value = drag.next;
      } else {
        // deliberate bare-track tap: seek on release
        value = min + ((this.__axisPos(event) - drag.trackStart) / drag.length) * (max - min);
      }
      const quantized = this.__quantize(value);
      const changed = quantized !== drag.origin;
      const lastSent = drag.lastSent;
      this.__finishDrag();

      this.__confirmedValue = quantized;
      this.__setSliderTo(quantized, true);
      // Always send the final value on release. In release mode only a changed
      // value produces a command. In throttle mode the final value is flushed
      // when it differs from the last value already sent during the drag (or
      // nothing was sent yet), so a stationary tap stays silent and a drag that
      // returns to its origin still corrects a previously sent intermediate value.
      if (this.__throttled) {
        this.__throttled.abort();
      }
      if (this.__isReleaseMode()) {
        if (changed) {
          this.__onChangeValue(quantized);
        }
      } else if (quantized !== lastSent && (changed || lastSent !== undefined)) {
        this.__onChangeValue(quantized);
      }
    },

    /**
     * Abort the gesture, cancel queued transmissions and restore the latest
     * confirmed state without inventing a compensating write.
     * @private
     */
    __cancelDrag() {
      const drag = this.__drag;
      if (!drag) {
        return;
      }
      const restore =
        typeof this.__confirmedValue === 'number' ? this.__confirmedValue : drag.origin;
      this.__finishDrag();
      if (this.__throttled) {
        this.__throttled.abort();
      }
      this.__setSliderTo(restore, true);
    },

    __finishDrag() {
      const drag = this.__drag;
      this.__drag = null;
      document.removeEventListener('pointermove', this);
      document.removeEventListener('pointerup', this);
      document.removeEventListener('pointercancel', this);
      document.removeEventListener('lostpointercapture', this);
      const actor = this.__actorElement();
      if (actor) {
        actor.classList.remove('cv-adjusting');
        actor.style.touchAction = '';
        try {
          if (
            drag &&
            actor.releasePointerCapture &&
            actor.hasPointerCapture &&
            actor.hasPointerCapture(drag.pointerId)
          ) {
            actor.releasePointerCapture(drag.pointerId);
          }
        } catch (e) {
          // ignore
        }
      }
    },

    __showOriginMark() {
      const actor = this.__actorElement();
      if (!actor) {
        return;
      }
      const mark = actor.querySelector('.ui-slider-mark');
      if (mark) {
        mark.style.left = this.__originRatio * 100 + '%';
      }
      actor.classList.add('cv-adjusting');
    },

    /**
     * Keyboard operation: arrow keys step by the configured step, Home/End jump
     * to the limits and Escape cancels an active gesture.
     * @param event {KeyboardEvent}
     * @private
     */
    _onKeyDown(event) {
      if (event.key === 'Escape') {
        if (this.__drag) {
          this.__cancelDrag();
        }
        return;
      }
      const min = this.getMin();
      const max = this.getMax();
      let step = this.getStep();
      if (step === 0 || Math.abs((max - min) / step) > 10000) {
        step = (max - min) / 10000;
      }
      const directions = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };
      let target;
      if (event.key === 'Home') {
        target = min;
      } else if (event.key === 'End') {
        target = max;
      } else if (Object.prototype.hasOwnProperty.call(directions, event.key)) {
        target = this.__currentValue() + directions[event.key] * step;
      } else {
        return;
      }
      event.preventDefault();
      if (this.__drag) {
        return;
      }
      this.__commitValue(this.__quantize(Math.min(Math.max(target, min), max)));
    },

    __commitValue(quantized) {
      const changed = quantized !== this.__confirmedValue;
      this.__confirmedValue = quantized;
      this.__setSliderTo(quantized, true);
      if (changed) {
        this.__onChangeValue(quantized);
      }
    },

    __onChangeValue(value) {
      if (this.__drag) {
        this.__drag.lastSent = value;
      }
      this.__lastBusValue = this.sendToBackend(value, false, this.__lastBusValue);
    },

    __getActorLength() {
      const vertical = this.getOrientation() === 'vertical';
      const stale = vertical
        ? this.__actorHeight === undefined || this.__buttonHeight === undefined
        : this.__actorWidth === undefined || this.__buttonWidth === undefined;
      if (stale) {
        if (cv.ui.structure.pure.layout.ResizeHandler.states.isPageSizeInvalid()) {
          return 1e10; // a no valid value that doesn't break other calculations
        }
        // the slider might be used before it has received a value
        this.__cacheElements();
        const actor = this.__actorElement();
        if (!actor) {
          return 1e10;
        }
        const actorStyles = window.getComputedStyle(actor);
        if (vertical) {
          this.__actorHeight = parseFloat(actorStyles.getPropertyValue('height'));
          this.__buttonHeight = this.__button
            ? parseFloat(window.getComputedStyle(this.__button).getPropertyValue('height'))
            : 0;
          if (this.__range) {
            this.__range.style.marginBottom = '-' + actorStyles.getPropertyValue('padding-bottom');
            this.__range.style.borderRadius = actorStyles.getPropertyValue('border-radius');
          }
        } else {
          this.__actorWidth = parseFloat(actorStyles.getPropertyValue('width'));
          this.__buttonWidth = this.__button
            ? parseFloat(window.getComputedStyle(this.__button).getPropertyValue('width'))
            : 0;
          if (this.__range) {
            this.__range.style.marginLeft = '-' + actorStyles.getPropertyValue('padding-left');
            this.__range.style.borderRadius = actorStyles.getPropertyValue('border-radius');
          }
        }
      }
      return vertical ? this.__actorHeight : this.__actorWidth;
    }
  },

  defer(statics) {
    cv.ui.structure.WidgetFactory.registerClass('slide', statics);
  }
});
