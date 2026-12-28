/* HasStyling-spec.js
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
 * Unit tests for the styling of widgets
 */
describe('testing the styling mixin', () => {
  const parse = xml => {
    const element = new DOMParser().parseFromString(xml, 'application/xml').documentElement;
    new cv.parser.pure.MetaParser().parseStylings(element);
  };
  const createInfo = (test, styling) => {
    const widget = test.createTestElement('info', { styling }, '', '1/1/1', { transform: 'OH:number' });
    const getClasses = value => {
      widget.applyStyling(value);
      const classes = Array.from(widget.getDomElement().querySelector('.actor').classList);
      return ['a', 'b', 'c', 'd'].filter(name => classes.includes(name));
    };
    return getClasses;
  };

  it('should use the classes of a value', function () {
    parse(`<styling name="cvtest1"><entry value="0">a</entry><entry value="1">b c</entry>
      <entry value="other" default="true">d</entry></styling>`);
    const getClasses = createInfo(this, 'cvtest1');

    expect(getClasses('0')).toEqual(['a']);
    // the others are removed
    expect(getClasses(1)).toEqual(['b', 'c']);
    expect(getClasses('5')).toEqual(['d']);
    expect(getClasses(undefined)).toEqual(['d']);
  });

  it('should use the classes of a range', function () {
    parse(`<styling name="cvtest2"><entry range_min="-10" range_max="0" default="true">a</entry>
      <entry range_min="0.5" range_max="20.5">b</entry></styling>`);
    const getClasses = createInfo(this, 'cvtest2');

    expect(getClasses(-5)).toEqual(['a']);
    expect(getClasses('20.5')).toEqual(['b']);
    expect(getClasses(0.5)).toEqual(['b']);
    // default
    expect(getClasses(30)).toEqual(['a']);
  });

  it('should ignore unknown stylings', function () {
    expect(createInfo(this, 'unknown')(1)).toEqual([]);
  });
});
