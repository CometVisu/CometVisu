/* OptimisticState-spec.js (pure)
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
 * Integration tests for the optimistic state contract in the pure structure
 */
describe('testing the optimistic state of a pure switch', function () {
  afterEach(function () {
    jasmine.clock().uninstall();
  });

  it('should be pending after a command and confirmed after an update', function () {
    const widget = this.createTestElement('switch', {}, '<label>Test</label>');
    const container = widget.getDomElement();

    widget.update('12/7/37', 0);
    widget.sendToBackend(widget.getActionValue());

    expect(container.getAttribute('data-pending')).toBe('true');

    widget.update('12/7/37', 1);

    expect(container.getAttribute('data-pending')).toBe('false');
    expect(container.hasAttribute('data-error')).toBeFalsy();
  });

  it('should show an error when the acknowledgement times out', function () {
    jasmine.clock().install();
    const widget = this.createTestElement('switch', {}, '<label>Test</label>');
    const container = widget.getDomElement();

    widget.update('12/7/37', 0);
    const confirmedState = container.getAttribute('data-state');

    widget.sendToBackend(widget.getActionValue());

    jasmine.clock().tick(widget.getAckTimeout() + 1);

    expect(container.getAttribute('data-pending')).toBe('false');
    expect(container.getAttribute('data-error')).toBe('true');
    // the confirmed state is kept when reverting
    expect(container.getAttribute('data-state')).toBe(confirmedState);
  });
});
