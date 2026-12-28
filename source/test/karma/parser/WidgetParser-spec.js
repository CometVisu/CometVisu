/* WidgetParser-spec.js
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
 * Unit tests for the basics of parsing widgets of the pure structure
 */
describe('testing cv.parser.pure.WidgetParser', () => {
  const parser = cv.parser.pure.WidgetParser;
  const parse = xml => qx.xml.Document.fromString(xml).documentElement;

  describe('templates', () => {
    const names = [];

    const render = (template, content) => {
      parser.addTemplate('cvtest', `<root>${template}</root>`);
      names.push('cvtest');
      const page = parse(`<page>${content}</page>`);
      parser.renderTemplates(page);
      return page.innerHTML;
    };

    afterEach(() => names.forEach(name => delete parser.getTemplates()[name]));

    it('should be replaced by their content', () => {
      expect(
        render(
          '<text><label>{{ title }}</label></text>{{#more}}<break/>{{{ more }}}{{/more}}<line/>',
          '<info/><template name="cvtest"><value name="title">A</value><value name="more"><image/></value></template><web/>'
        )
      ).toBe('<info/><text><label>A</label></text><break/><image/><line/><web/>');
    });

    it('should keep unknown templates', () => {
      expect(render('<text/>', '<template name="cvtest_unknown"/>')).toBe('<template name="cvtest_unknown"/>');
    });

    it('should be removed if they have no content', () => {
      expect(render('{{#show}}<text/>{{/show}}', '<info/><template name="cvtest"/><web/>')).toBe('<info/><web/>');
    });
  });

  it('should use the handler for unknown widgets as fallback', () => {
    expect(parser.getHandler('TEXT')).toBe(cv.parser.pure.widgets.Text);
    expect(parser.getHandler('cvtest')).toBe(cv.parser.pure.widgets.Unknown);
  });

  it('should parse the content of custom elements', () => {
    const data = parser.parse(parse('<custom><text><label>A</label></text></custom>'), 'id_0', null, 'text');

    expect(data.$$type).toBe('text');
    expect(data.path).toBe('id_0');
  });

  it('should parse layouts', () => {
    const layout = parser.parseLayout(parse('<layout x="1px" y="2%" colspan-m="3"/>'), { width: '5px', x: '9px' });

    expect(layout).toEqual({ x: '1px', y: '2%', width: '5px', 'colspan-m': '3' });
    expect(parser.parseLayout(null)).toEqual({});
    expect(parser.extractLayout(layout, '2d')).toBe('position:absolute;left:1px;top:2%;width:5px;');
    expect(parser.extractLayout({ height: '1em' }, 'text')).toBe('height:1em;');
  });

  it('should calculate the columns for smaller screens', () => {
    const getColspans = attributes => {
      parser.parse(parse(`<text><layout ${attributes}/></text>`), 'id_0', null, 'text');
      const { colspan, colspanM, colspanS } = cv.data.Model.getInstance().getWidgetData('id_0');
      return [colspan, colspanM, colspanS];
    };

    expect(getColspans('')).toEqual([6, 6, 12]);
    expect(getColspans('colspan="2"')).toEqual([2, 4, 6]);
    expect(getColspans('colspan="0"')).toEqual([0, 0, 0]);
    expect(getColspans('colspan="2" colspan-m="3" colspan-s="5"')).toEqual([2, 3, 5]);
  });

  describe('addresses', () => {
    let testMode;
    let model;

    const makeList = (addresses, ...args) => parser.makeAddressList(parse(`<text>${addresses}</text>`), 'id_0', ...args);

    beforeEach(() => {
      model = cv.data.Model.getInstance();
      testMode = [cv.Config.testMode, window.cvTestMode];
      spyOn(model, 'addAddress');
    });

    afterEach(() => {
      [cv.Config.testMode, window.cvTestMode] = testMode;
    });

    it('should contain all settings', () => {
      const list = makeList(
        '<address transform="DPT:1.001" mode="read" format-pos="2" qos="1" retain="true" ignore-error="true" selector="a">1/2/3</address>' +
          '<address transform="DPT:1.001" mode="write" variant="x">1/2/4</address>' +
          '<address transform="DPT:1.001" mode="disable">1/2/5</address><address transform="DPT:1.001">1/2/6</address>',
        (src, transform, mode, variant) => [src !== '1/2/6', variant]
      );

      expect(list['1/2/3']).toEqual(
        jasmine.objectContaining({ mode: 1, formatPos: 2, qos: 1, retain: true, ignoreError: true, selector: 'a' })
      );

      expect(list['1/2/4']).toEqual(jasmine.objectContaining({ mode: 2, variantInfo: 'x', formatPos: 1, retain: false }));
      expect(list['1/2/5'].mode).toBe(0);
      expect(list['1/2/6'].mode).toBe(3);
      // only the ones that are read
      expect(model.addAddress.calls.allArgs().map(([address]) => address)).toEqual(['1/2/3']);
    });

    it('should belong to a backend', () => {
      cv.Config.testMode = false;
      window.cvTestMode = false;
      const list = makeList(
        '<address transform="DPT:1.001">a</address><address transform="OH:switch">b</address>' +
          '<address transform="MQTT:string">c</address><address transform="raw">d</address>' +
          '<address transform="raw" backend="other">e</address>'
      );
      const defaultName = model.getDefaultBackendName();

      expect(Object.values(list).map(({ backendType }) => backendType)).toEqual([
        'knxd',
        'openhab',
        'mqtt',
        defaultName,
        defaultName
      ]);

      expect(model.addAddress.calls.allArgs().map(args => args[2])).toEqual([
        'knxd',
        'openhab',
        'mqtt',
        defaultName,
        'other'
      ]);

      model.addAddress.calls.reset();
      makeList('<address transform="raw">a</address>', undefined, true);

      expect(model.addAddress).not.toHaveBeenCalled();
    });

    it('should be merged when they only differ in the mode', () => {
      const error = spyOn(qx.log.Logger, 'error');

      expect(
        makeList(
          '<address transform="DPT:1.001" mode="read">a</address><address transform="DPT:1.001" mode="write">a</address>'
        ).a.mode
      ).toBe(3);

      expect(error).not.toHaveBeenCalled();
      makeList('<address transform="DPT:1.001" mode="read">a</address><address transform="DPT:5" mode="write">a</address>');

      expect(error).toHaveBeenCalledTimes(1);
    });

    it('should be complete', () => {
      const error = spyOn(qx.log.Logger, 'error');

      expect(makeList('<address>a</address><address transform="DPT:1.001"/>')).toEqual({});
      expect(error).toHaveBeenCalledTimes(2);
    });
  });

  it('should read the settings for refreshing', () => {
    const getRefresh = attributes => {
      parser.parseBasicElement(parse('<image/>'), 'id_0', null, 'text');
      parser.parseRefresh(parse(`<image ${attributes}/>`), 'id_0', true);
      const { refresh, cachecontrol } = cv.data.Model.getInstance().getWidgetData('id_0');
      return [refresh, cachecontrol];
    };

    expect(getRefresh('')).toEqual([0, 'full']);
    expect(getRefresh('refresh="5" cachecontrol="weak"')).toEqual([5000, 'weak']);
    expect(getRefresh('cachecontrol="false"')).toEqual([0, 'none']);
    expect(getRefresh('cachecontrol="true"')).toEqual([0, 'full']);
  });
});
