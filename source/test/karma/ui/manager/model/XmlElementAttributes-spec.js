/*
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

describe('testing special characters in the attributes of config elements', () => {
  const VALUES = ['tr(\'start\')', 'Doors & "Windows"', '`a` < b > c', '&amp;', 'a&quot;b', 'ü 100%'];
  let schema;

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

  const parse = content => new DOMParser().parseFromString(content, 'text/xml');
  const createElement = node => {
    let schemaElement = schema.getElementNode('config');
    for (const name of ['main', 'cv-page', 'cv-group']) {
      schemaElement = schemaElement.getSchemaElementForElementName(name);
    }
    const element = new cv.ui.manager.model.XmlElement(node, schemaElement, null);
    element.load();
    return element;
  };

  it('should not change values that are set again', () => {
    for (const value of VALUES) {
      const doc = parse('<cv-group open="true"/>');
      const node = doc.documentElement;
      node.setAttribute('name', value);
      const element = createElement(node);

      expect(element.setAttribute('name', element.getAttribute('name')).changed).withContext(value).toBeFalse();
      expect(node.getAttribute('name')).toBe(value);
    }
  });

  it('should save the values that have been entered', () => {
    for (const value of VALUES) {
      const doc = parse('<cv-group open="true"/>');
      const element = createElement(doc.documentElement);
      element.setAttribute('name', value);

      const saved = parse(cv.util.Prettifier.xml(doc));

      expect(saved.documentElement.getAttribute('name')).toBe(value);
    }
  });
});
