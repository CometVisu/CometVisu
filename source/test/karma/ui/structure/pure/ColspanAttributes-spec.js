/* ColspanAttributes-spec.js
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
 * Unit tests for the semantic grid attributes on pure widget containers (#1536)
 */
describe('testing the pure structure grid data attributes', function () {
  it('should emit data-colspan* and data-rowspan for child widgets', function () {
    const group = this.createTestElement(
      'group',
      {},
      '<text><layout colspan="3" colspan-s="2" colspan-m="4" rowspan="2"/></text>'
    );
    const container = group
      .getDomElement()
      .querySelector('.group .clearfix > .widget_container');

    expect(container).not.toBeNull();
    expect(container.getAttribute('data-colspan')).toBe('3');
    expect(container.getAttribute('data-colspan-s')).toBe('2');
    expect(container.getAttribute('data-colspan-m')).toBe('4');
    expect(container.getAttribute('data-rowspan')).toBe('2');
  });

  it('should emit the default colspan attributes for widgets without layout', function () {
    const group = this.createTestElement('group', {}, '<text/>');
    const container = group
      .getDomElement()
      .querySelector('.group .clearfix > .widget_container');

    expect(container).not.toBeNull();
    expect(container.getAttribute('data-colspan')).toBe('6');
    expect(container.getAttribute('data-colspan-s')).toBeTruthy();
    expect(container.getAttribute('data-colspan-m')).toBeTruthy();
    expect(container.hasAttribute('data-rowspan')).toBeFalsy();
  });

  it('should emit data-colspan="0" for auto span', function () {
    const group = this.createTestElement('group', {}, '<text><layout colspan="0"/></text>');
    const container = group
      .getDomElement()
      .querySelector('.group .clearfix > .widget_container');

    expect(container).not.toBeNull();
    expect(container.getAttribute('data-colspan')).toBe('0');
  });

  it('should keep the existing container classes (legacy compatibility)', function () {
    const group = this.createTestElement(
      'group',
      {},
      '<text><layout colspan="3" rowspan="2"/></text>'
    );
    const container = group
      .getDomElement()
      .querySelector('.group .clearfix > .widget_container');

    expect(container.classList.contains('widget_container')).toBeTruthy();
    expect(container.classList.contains('rowspan2')).toBeTruthy();
  });

  it('should emit data-colspan* for groups as well', function () {
    const group = this.createTestElement(
      'group',
      {},
      '<group name="inner"><layout colspan="4" colspan-s="6"/><text/></group>'
    );
    const inner = group
      .getDomElement()
      .querySelector('.group .clearfix > .widget_container');

    expect(inner).not.toBeNull();
    expect(inner.getAttribute('data-colspan')).toBe('4');
    expect(inner.getAttribute('data-colspan-s')).toBe('6');
  });
});
