/* MetaParser-spec.js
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
 * Unit tests for meta hosted widgets (systemtrigger)
 */
describe('testing meta systemtrigger parsing', function () {
  afterEach(function () {
    cv.ui.structure.WidgetFactory.clear();
  });

  it('should instantiate a systemtrigger from meta', function () {
    const xml = qx.xml.Document.fromString(
      '<pages lib_version="10"><meta>' +
        '<systemtrigger target="page" select="openings">' +
        '<address transform="DPT:5.010" mode="readwrite">1/2/3</address>' +
        '</systemtrigger></meta><page name="Start"></page></pages>'
    );
    const parser = new cv.parser.pure.MetaParser();

    parser.parseSystemTriggers(xml);

    const instance = cv.ui.structure.WidgetFactory.getInstanceById('_meta_systemtrigger_0', true);
    expect(instance).not.toBeNull();
    expect(instance.getTarget()).toBe('page');
    expect(instance.getSelect()).toBe('openings');
  });
});
