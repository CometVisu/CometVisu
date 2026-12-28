/* IconHandler-spec.js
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
 * Unit tests for the database of icons
 */
describe('testing cv.IconHandler', () => {
  let handler;

  beforeEach(() => {
    handler = cv.IconHandler.getInstance();
  });

  afterEach(() => {
    handler
      .list()
      .filter(name => name.startsWith('cvtest'))
      .forEach(name => delete handler.debug()[name]);
  });

  it('should prefer the icon with the best match', () => {
    handler.insert('cvtest', 'a.png');
    handler.insert('cvtest', 'b.png', '128');
    handler.insert('cvtest', 'c.png', '128', 'potassium');
    handler.insert('cvtest', 'd.png', '128', 'potassium', 'red');

    expect(handler.list()).toContain('cvtest');
    expect(handler.get('cvtest').uri).toBe('a.png');
    expect(handler.get('cvtest', 'unknown', 'potassium', 'red').uri).toBe('a.png');
    expect(handler.get('cvtest', '128', 'unknown', 'red').uri).toBe('b.png');
    expect(handler.get('cvtest', '128', 'potassium', 'green').uri).toBe('c.png');
    expect(handler.get('cvtest', '128', 'potassium', 'red').uri).toBe('d.png');
    expect(handler.getURI('cvtest', '128')).toContain('b.png');
  });

  it('should follow redirects', () => {
    handler.insert('cvtest', 'a.png', '64', 'sodium', 'red');
    Object.assign(handler.debug().cvtest, { '*': '64', 128: '64/sodium' });
    handler.debug().cvtest['64']['*'] = 'sodium';
    handler.debug().cvtest['64'].sodium['*'] = 'red';

    expect(handler.get('cvtest').uri).toBe('a.png');
    expect(handler.get('cvtest', '128', 'potassium').uri).toBe('a.png');
  });

  it('should show unknown icons as text', () => {
    expect(handler.getIconElement('cvtest_unknown').textContent).toBe('[unknown]');
    expect(handler.getIconElement('cvtest_unknown', '*', '*', '*', '', '', true)).toBe('[unknown]');
  });

  it('should show an icon as unknown if it only exists for other colors, flavours or types', () => {
    handler.insert('cvtest_color', 'a.png', '*', '*', 'red');
    handler.insert('cvtest_flavour', 'a.png', '*', 'sodium');
    handler.insert('cvtest_type', 'a.png', '128');

    ['cvtest_color', 'cvtest_flavour', 'cvtest_type'].forEach(name => {
      expect(handler.getIconElement(name).textContent).toBe('[unknown]');
    });

    expect(handler.getIconElement('cvtest_color', '*', '*', 'red').getAttribute('src')).toContain('a.png');
  });

  describe('elements', () => {
    it('should be an image', () => {
      handler.insert('cvtest', 'a.png', '*', '*', '*', 'width:5px');
      const icon = handler.getIconElement('cvtest');

      expect(icon.localName).toBe('img');
      expect(icon.className).toBe('icon');
      expect(icon.getAttribute('src')).toContain('a.png');
      expect(icon.style.width).toBe('5px');
      // is only created once
      expect(handler.getIconElement('cvtest')).toBe(icon);
      expect(handler.getIconElement('cvtest', '*', '*', '*', '', '', true)).toContain('<img class="icon" src="');
    });

    it('should use the color for SVGs with an ID', () => {
      handler.insert('cvtest', 'a.svg#kuf');
      const red = handler.getIconElement('cvtest', '*', '*', 'red');
      const blue = handler.getIconElement('cvtest', '*', '*', 'blue');

      expect(red.localName).toBe('svg');
      expect(red.style.color).toBe('red');
      expect(blue.style.color).toBe('blue');
      expect(red.querySelector('use').getAttribute('href')).toContain('a.svg#kuf');
    });

    it('should not keep the style and class of another usage', () => {
      handler.insert('cvtest', 'a.png');
      const custom = handler.getIconElement('cvtest', '*', '*', '*', 'width:5px', 'big');
      const plain = handler.getIconElement('cvtest');

      expect(custom.style.width).toBe('5px');
      expect(custom.className).toBe('icon custom_big');
      expect(plain.style.width).toBe('');
      expect(plain.className).toBe('icon');
      expect(handler.getIconElement('cvtest', '*', '*', '*', '', 'small').className).toBe('icon custom_small');
    });

    it('should be created by a function', () => {
      spyOn(cv.util.ScriptLoader, 'includeStylesheet');
      handler.insert('cvtest', 'light_light', '*', '*', '*', undefined, 'svgKUF');
      window.cvTestIcon = uri => () => document.createTextNode(uri);
      handler.insert('cvtest_global', 'a', '*', '*', '*', undefined, 'cvTestIcon');
      delete window.cvTestIcon;

      expect(handler.getIconElement('cvtest').className).toBe('icon knxuf-light_light');
      expect(handler.getIconElement('cvtest_global').textContent).toBe('a');
    });
  });

  it('should provide sources for the widgets of the manager', () => {
    spyOn(cv.util.ScriptLoader, 'includeStylesheet');
    handler.insert('cvtest_png', 'a.png');
    handler.insert('cvtest_svg', 'a.svg#kuf');
    handler.insert('cvtest_kuf', 'light_light', '*', '*', '*', undefined, 'svgKUF');
    handler.insert('cvtest_canvas', 'data:,', '*', '*', '*', undefined, 'recolorNonTransparent');

    expect(handler.getIconSource('cvtest_png')).toMatch(/a\.png$/);
    expect(handler.getIconSource('cvtest_svg', 'preview')).toMatch(/^<svg class="preview"><use href=".*a\.svg#kuf"/);
    expect(handler.getIconSource('cvtest_kuf')).toBe('<i class="knxuf-light_light icon"></i>');
    expect(handler.getIconSource('cvtest_canvas')).toBe('');
  });
});
