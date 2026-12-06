/* MOptimisticState.js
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
 * Shared optimistic state contract for widgets (#1531).
 *
 * When the user sends a command the widget marks itself as
 * <code>pending</code> on its host element (<code>data-pending="true"</code>).
 * As soon as the backend acknowledges the command (a state update arrives)
 * the pending flag is cleared. If no acknowledgement arrives within the
 * configurable timeout, the widget shows an error
 * (<code>data-error="true"</code>) and reverts to the last confirmed value.
 *
 * The mixin is intentionally free of DOM structure knowledge: classes define
 * <code>getStateTargetElement()</code> (where the attributes are written),
 * <code>getConfirmedValue()</code> and <code>applyConfirmedValue()</code>.
 */
qx.Mixin.define('cv.ui.common.MOptimisticState', {
  /*
  ******************************************************
    PROPERTIES
  ******************************************************
  */
  properties: {
    /**
     * True while a command has been sent but not yet acknowledged.
     */
    ackPending: {
      check: 'Boolean',
      init: false,
      apply: '_applyAckState'
    },

    /**
     * True when the last command was not acknowledged in time.
     */
    ackError: {
      check: 'Boolean',
      init: false,
      apply: '_applyAckState'
    },

    /**
     * True while a motor/actor is moving (reserved, opt-in per widget).
     */
    ackMoving: {
      check: 'Boolean',
      init: false,
      apply: '_applyAckState'
    }
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    _ackTimer: null,
    _lastConfirmedValue: undefined,
    _hasLastConfirmed: false,

    /**
     * The currently confirmed value (implemented by the including class).
     * @return {var}
     */
    // getConfirmedValue() is provided by the including class

    /**
     * Re-apply a confirmed value to the UI (implemented by the including class).
     * @param value {var} the last confirmed value
     */
    // applyConfirmedValue() is provided by the including class

    /**
     * @return {Number} the acknowledgement timeout in ms
     */
    getAckTimeout() {
      const element =
        this._element || (typeof this.getDomElement === 'function' ? this.getDomElement() : null);
      if (element && element.getAttribute) {
        const attribute = element.getAttribute('ack-timeout');
        if (attribute !== null && !isNaN(parseInt(attribute, 10))) {
          return parseInt(attribute, 10);
        }
      }
      return typeof cv.Config.ackTimeout === 'number' ? cv.Config.ackTimeout : 3000;
    },

    /**
     * @return {var} the value that was confirmed when the pending command was
     *   started. Used to revert the UI on timeout.
     */
    getLastConfirmedValue() {
      return this._lastConfirmedValue;
    },

    /**
     * Start the pending state for a command that was sent to the backend.
     *
     * @param value {var} the value that was sent
     */
    beginCommand(value) {
      if (!this.isAckPending()) {
        this._lastConfirmedValue = this.getConfirmedValue();
        this._hasLastConfirmed = true;
      }
      this.setAckError(false);
      this.setAckPending(true);
      this._startAckTimer();
    },

    /**
     * The backend acknowledged the command.
     */
    confirmCommand() {
      if (!this.isAckPending()) {
        return;
      }
      this._stopAckTimer();
      this.setAckPending(false);
      this.setAckError(false);
      this._lastConfirmedValue = this.getConfirmedValue();
      this._hasLastConfirmed = true;
    },

    /**
     * The command was not acknowledged in time: revert and show an error.
     */
    failCommand() {
      this._stopAckTimer();
      this.setAckPending(false);
      if (this._hasLastConfirmed) {
        this.applyConfirmedValue(this._lastConfirmedValue);
      }
      this.setAckError(true);
    },

    _startAckTimer() {
      this._stopAckTimer();
      const timeout = this.getAckTimeout();
      if (timeout > 0) {
        this._ackTimer = setTimeout(() => {
          this._ackTimer = null;
          this.failCommand();
        }, timeout);
      }
    },

    _stopAckTimer() {
      if (this._ackTimer) {
        clearTimeout(this._ackTimer);
        this._ackTimer = null;
      }
    },

    _applyAckState() {
      const target = this.getStateTargetElement();
      if (target) {
        target.setAttribute('data-pending', this.isAckPending() ? 'true' : 'false');
        if (this.isAckError()) {
          target.setAttribute('data-error', 'true');
        } else {
          target.removeAttribute('data-error');
        }
        if (this.isAckMoving()) {
          target.setAttribute('data-moving', 'true');
        } else {
          target.removeAttribute('data-moving');
        }
      }
      // tile components mirror their state to the enclosing <cv-tile>
      if (typeof this._syncTileState === 'function') {
        this._syncTileState();
      }
    }
  }
});
