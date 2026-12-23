/* Config-spec.js
 * Copyright (c) 2026, Christian Mayer and the CometVisu contributors.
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

describe('testing the completion of the config editor', () => {
  let schema;
  let completion;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    schema = new cv.ui.manager.model.Schema('/source/resource/visu_config_tile.xsd');
    // the test server has no /resource path
    const loadXml = schema.loadXml;
    schema.loadXml = path => loadXml.call(schema, '/source/' + path);
    await new Promise(resolve => {
      schema.onLoaded(resolve);
    });
  });

  afterAll(() => {
    schema.dispose();
  });

  beforeEach(async () => {
    spyOn(cv.ui.manager.model.Schema, 'getInstance').and.resolveTo(schema);
    completion = new cv.ui.manager.editor.completion.Config();
    await completion.setStructure('tile');
  });

  afterEach(() => {
    completion.dispose();
  });

  const slots = widget => {
    const address = completion.findElementByPath(['config', 'main', 'cv-page', 'cv-group', widget, 'cv-address']);
    return address.getAllowedAttributes().slot.getEnumeration();
  };

  it('should find the definition of an element by its path', () => {
    // cv-address is defined differently in every widget
    expect(slots('cv-switch')).toEqual(['address', 'tileAddress']);
    expect(slots('cv-shutter')).toContain('stopAddress');
    expect(slots('cv-dimmer')).toContain('brightnessAddress');
    expect(slots('cv-dimmer')).not.toContain('stopAddress');

    expect(completion.findElementByPath([])).toBeNull();
    expect(completion.findElementByPath(['pages', 'page'])).toBeNull();
    expect(completion.findElementByPath(['config', 'main', 'unknown', 'cv-switch'])).toBeNull();
  });

  it('should suggest elements as often as they are allowed', () => {
    expect(completion.isItemAvailable('a', Number.POSITIVE_INFINITY, ['a', 'a'])).toBeTrue();
    expect(completion.isItemAvailable('a', 'unbounded', ['a'])).toBeTrue();
    expect(completion.isItemAvailable('a', undefined, [])).toBeTrue();
    expect(completion.isItemAvailable('a', undefined, ['a'])).toBeFalse();
    expect(completion.isItemAvailable('a', 2, ['a'])).toBeTrue();
    expect(completion.isItemAvailable('a', '2', ['a', 'a'])).toBeFalse();
  });
});
