/* ContainerState-spec.js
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
 * Unit tests for the normalized state attributes on the pure
 * <code>.widget_container</code> (#1537)
 */
describe('testing the pure widget container state attributes', function () {
  it('should expose the confirmed state of a switch on the container', function () {
    const widget = this.createTestElement('switch', {}, '<label>Test</label>');
    const container = widget.getDomElement();

    expect(container.classList.contains('widget_container')).toBeTruthy();

    widget.update('12/7/37', 1);

    expect(container.getAttribute('data-state')).toBe(String(widget.getBasicValue()));
    expect(container.getAttribute('data-pending')).toBe('false');
    expect(container.hasAttribute('data-value')).toBeTruthy();

    const firstState = container.getAttribute('data-state');

    widget.update('12/7/37', 0);

    expect(container.getAttribute('data-state')).toBe(String(widget.getBasicValue()));
    expect(container.getAttribute('data-state')).not.toBe(firstState);
  });

  it('should expose the value of an info widget on the container', function () {
    const widget = this.createTestElement('info');
    const container = widget.getDomElement();

    widget.update('12/7/37', 1);

    expect(container.hasAttribute('data-state')).toBeTruthy();
    expect(container.hasAttribute('data-value')).toBeTruthy();
    expect(container.getAttribute('data-pending')).toBe('false');
  });

  it('should not touch the existing styling classes', function () {
    const widget = this.createTestElement('switch', {}, '<label>Test</label>');
    const actor = widget.getActor();

    widget.update('12/7/37', 1);

    expect(actor).toHaveClass('switchPressed');
  });
});
