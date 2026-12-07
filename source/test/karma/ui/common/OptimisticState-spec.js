/* OptimisticState-spec.js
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
 * Unit tests for the shared optimistic state contract (#1531)
 */
describe('testing the optimistic state mixin', function () {
  let target;
  let widget;

  beforeEach(function () {
    qx.Class.define('cv.test.OptimisticFakeWidget', {
      extend: qx.core.Object,
      include: [cv.ui.common.MOptimisticState],
      members: {
        _target: null,
        _confirmedValue: 'off',
        appliedValues: null,
        getStateTargetElement() {
          return this._target;
        },
        setTarget(value) {
          this._target = value;
        },
        getConfirmedValue() {
          return this._confirmedValue;
        },
        setConfirmedValue(value) {
          this._confirmedValue = value;
        },
        applyConfirmedValue(value) {
          if (!this.appliedValues) {
            this.appliedValues = [];
          }
          this.appliedValues.push(value);
        }
      }
    });

    target = document.createElement('div');
    widget = new cv.test.OptimisticFakeWidget();
    widget.setTarget(target);
    jasmine.clock().install();
  });

  afterEach(function () {
    jasmine.clock().uninstall();
    widget.dispose();
  });

  it('should set data-pending on begin and clear it on confirm', function () {
    widget.beginCommand('on');

    expect(target.getAttribute('data-pending')).toBe('true');
    expect(target.hasAttribute('data-error')).toBeFalsy();

    widget.confirmCommand();

    expect(target.getAttribute('data-pending')).toBe('false');
    expect(target.hasAttribute('data-error')).toBeFalsy();
  });

  it('should rember the last confirmed value while pending', function () {
    widget.setConfirmedValue('off');
    widget.beginCommand('on');
    widget.setConfirmedValue('on');

    expect(widget.getLastConfirmedValue()).toBe('off');
  });

  it('should set the error state and revert after the acknowledgement timeout', function () {
    widget.setConfirmedValue('off');
    widget.beginCommand('on');

    jasmine.clock().tick(widget.getAckTimeout() + 1);

    expect(target.getAttribute('data-pending')).toBe('false');
    expect(target.getAttribute('data-error')).toBe('true');
    expect(widget.appliedValues).toEqual(['off']);
  });

  it('should clear the error state on the next command', function () {
    widget.beginCommand('on');
    jasmine.clock().tick(widget.getAckTimeout() + 1);

    expect(target.getAttribute('data-error')).toBe('true');

    widget.beginCommand('off');

    expect(target.hasAttribute('data-error')).toBeFalsy();
    expect(target.getAttribute('data-pending')).toBe('true');
  });

  it('should not time out after confirmation', function () {
    widget.beginCommand('on');
    widget.confirmCommand();

    jasmine.clock().tick(widget.getAckTimeout() + 1);

    expect(target.getAttribute('data-error')).toBeFalsy();
    expect(widget.appliedValues).toBeFalsy();
  });

  it('should honor the configured acknowledgement timeout', function () {
    const previous = cv.Config.ackTimeout;
    cv.Config.ackTimeout = 500;
    widget.beginCommand('on');

    jasmine.clock().tick(400);

    expect(target.getAttribute('data-pending')).toBe('true');

    jasmine.clock().tick(200);

    expect(target.getAttribute('data-pending')).toBe('false');
    expect(target.getAttribute('data-error')).toBe('true');

    cv.Config.ackTimeout = previous;
  });
});
