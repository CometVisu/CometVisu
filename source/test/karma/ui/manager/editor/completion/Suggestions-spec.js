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

describe('the suggestions of the text editor', () => {
  let completion;
  let oldMonaco;
  let provider;
  let schemas;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    schemas = {};
    await Promise.all(
      ['visu_config.xsd', 'visu_config_tile.xsd'].map(name => {
        const schema = new cv.ui.manager.model.Schema('/source/resource/' + name);
        schemas[name] = schema;
        // the test server has no /resource path
        const loadXml = schema.loadXml;
        schema.loadXml = path => loadXml.call(schema, '/source/' + path);
        return new Promise(resolve => {
          schema.onLoaded(resolve);
        });
      })
    );
  });

  afterAll(() => Object.values(schemas).forEach(schema => schema.dispose()));

  beforeEach(() => {
    oldMonaco = window.monaco;
    window.monaco = {
      languages: { CompletionItemKind: { EnumMember: 1, Field: 2, Property: 3, Value: 4, Variable: 5 } }
    };
    spyOn(cv.ui.manager.model.Schema, 'getInstance').and.callFake(name => Promise.resolve(schemas[name]));
    completion = new cv.ui.manager.editor.completion.Config();
    provider = cv.ui.manager.editor.data.Provider.getInstance();
  });

  afterEach(() => {
    completion.dispose();
    window.monaco = oldMonaco;
  });

  /**
   * @param xml {String} the cursor is at the position of the |
   * @return {Promise<String[]>} labels of the suggestions
   */
  const suggest = async xml => {
    const model = {
      uri: 'cv://visu_config_test.xml',
      getValue: () => xml.replace('|', ''),
      getValueInRange: () => xml.substring(0, xml.indexOf('|'))
    };
    const { suggestions } = await completion.getProvider().provideCompletionItems(model, { lineNumber: 1, column: 1 });
    return suggestions.map(({ label }) => label);
  };

  describe('in a pure config', () => {
    const pure = (content, meta = '', end = '') =>
      '<pages xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ' +
      `xsi:noNamespaceSchemaLocation="../visu_config.xsd" design="metal"><meta>${meta}</meta><page name="Start">${content}${end}`;

    it('should contain the allowed elements', async () => {
      const elements = await suggest(pure('<|'));

      expect(elements).toContain('switch');
      expect(elements).toContain('page');
      expect(elements).not.toContain('mapping');
      expect(await suggest(pure('<group name="a"><switch><|'))).toEqual(
        jasmine.arrayWithExactContents(['layout', 'label', 'address'])
      );
    });

    it('should contain the attributes of an element and their values', async () => {
      expect(await suggest(pure('<switch |'))).toContain('on_value');
      expect(await suggest(pure('<text align="|'))).toContain('center');
      expect(await suggest(pure('<text align="left" flavour="|'))).not.toContain('center');
    });

    it('should contain the names that are defined in the config', async () => {
      const meta =
        '<mappings><mapping name="OnOff"/></mappings><stylings><styling name="RedGreen"/></stylings>' +
        '<templates><template name="room"><text>{{ title }}{{{ content }}}</text></template></templates>';

      expect(await suggest(pure('<switch mapping="|', meta))).toEqual(['OnOff']);
      expect(await suggest(pure('<switch styling="|', meta))).toEqual(['RedGreen']);
      expect(await suggest(pure('<template name="room"><value name="|', meta))).toEqual(['title', 'content']);
    });

    it('should use the data of the server', async () => {
      const entries = [{ label: 'entry' }];
      ['getInfluxDBs', 'getInfluxDBFields', 'getInfluxDBTags', 'getInfluxDBValues', 'getAddresses', 'getRrds'].forEach(
        name => spyOn(provider, name).and.resolveTo(entries)
      );
      const chart = '<plugins/><diagram><axis/>';
      const influx = '<influx measurement="cv/power" authentication="a" ';

      expect(await suggest(pure(`${chart}<influx measurement="|`))).toEqual(['entry']);
      expect(provider.getInfluxDBs.calls.mostRecent().args.slice(0, 2)).toEqual(['monaco', {}]);
      expect(await suggest(pure(`${chart}${influx}field="|`))).toEqual(['entry']);
      const [, , element] = provider.getInfluxDBFields.calls.mostRecent().args;

      expect(element.getAttribute('measurement')).toBe('cv/power');
      expect(await suggest(pure(`${chart}${influx}><tag key="|`))).toEqual(['entry']);
      expect(await suggest(pure(`${chart}${influx}><tag key="room" value="|`))).toEqual(['entry']);
      const [, , tag] = provider.getInfluxDBValues.calls.mostRecent().args;

      expect(tag.getAttribute('key')).toBe('room');
      expect(tag.closest('influx').getAttribute('measurement')).toBe('cv/power');
      expect(await suggest(pure('<switch><address>|'))).toEqual(['entry']);
      expect(await suggest(pure(`${chart}<rrd>|`))).toEqual(['entry']);
    });

    it('should offer designs, plugins and transforms', async () => {
      expect(
        await suggest('<pages xsi:noNamespaceSchemaLocation="../visu_config.xsd" design="|"><page/></pages>')
      ).toContain('metal');

      expect(await suggest(pure('<switch><address transform="|'))).toContain('DPT:1.001');
      expect(await suggest(pure('', '<plugins><plugin name="|'))).toContain('diagram');
    });

    it('should close the last opened element', async () => {
      expect(await suggest(pure('<group name="a"><text/></|'))).toEqual(['group']);
    });
  });

  describe('in a tile config', () => {
    const tile = (content, meta = '') =>
      '<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ' +
      `xsi:noNamespaceSchemaLocation="../visu_config_tile.xsd"><cv-meta>${meta}</cv-meta><main>` +
      `<cv-page id="start" name="Start">${content}`;

    it('should contain elements, attributes and their values', async () => {
      expect(await suggest(tile('<|'))).toContain('cv-switch');
      expect(await suggest(tile('<cv-switch |'))).toContain('mapping');
      expect(await suggest(tile('<cv-switch><cv-address slot="|'))).toEqual(['address', 'tileAddress']);
    });

    it('should contain the names that are defined in the config', async () => {
      const meta = '<cv-mapping name="OnOff"></cv-mapping><cv-styling name="button"></cv-styling>';

      expect(await suggest(tile('<cv-switch mapping="|', meta))).toEqual(['OnOff']);
      expect(await suggest(tile('<cv-switch styling="|', meta))).toEqual(['button']);
    });

    it('should use the addresses of the backend', async () => {
      spyOn(provider, 'getAddresses').and.resolveTo([{ label: '1/1/1' }]);

      expect(await suggest(tile('<cv-switch><cv-address slot="address" backend="knxd">|'))).toEqual(['1/1/1']);
      expect(provider.getAddresses.calls.mostRecent().args[2]).toBe('knxd');
    });
  });

  it('should not fail without any content', async () => {
    expect(await suggest('|')).toEqual([]);
    await completion.setStructure('tile');

    expect(completion.provideTileCompletionItems({ getValue: () => '', getValueInRange: () => '' }, {})).toEqual({
      suggestions: []
    });
  });
});
