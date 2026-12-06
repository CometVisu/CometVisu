/* MetaConfig-spec.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General
 * Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

/**
 * The screen saver configuration is not page related and therefore lives in
 * the meta section (<meta> for pure, <cv-meta> for tile).
 */
describe('testing the screen saver meta configuration', function () {
  it('finds the screensaver element in the pure meta section', function () {
    const xml = new DOMParser().parseFromString(
      '<pages design="pure"><meta><screensaver standby="45" default="black"/></meta><page/></pages>',
      'application/xml'
    );

    const element = cv.TemplateEngine.getInstance()._findScreensaverConfig(xml.documentElement);

    expect(element).not.toBeNull();
    expect(element.getAttribute('standby')).toBe('45');
    expect(element.getAttribute('default')).toBe('black');
  });

  it('finds the screensaver element in the tile cv-meta section', function () {
    const xml = new DOMParser().parseFromString(
      '<config><cv-meta><screensaver standby="30" default="slideshow"/></cv-meta><main/></config>',
      'application/xml'
    );

    const element = cv.TemplateEngine.getInstance()._findScreensaverConfig(xml.documentElement);

    expect(element).not.toBeNull();
    expect(element.getAttribute('standby')).toBe('30');
    expect(element.getAttribute('default')).toBe('slideshow');
  });

  it('returns null when no screensaver element is configured', function () {
    const xml = new DOMParser().parseFromString('<pages design="pure"><meta/><page/></pages>', 'application/xml');

    expect(cv.TemplateEngine.getInstance()._findScreensaverConfig(xml.documentElement)).toBeNull();
  });
});
