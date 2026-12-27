/* PureToTileConverter-spec.js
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
 * Unit tests for the conversion of a pure to a tile config
 */
describe('testing cv.util.PureToTileConverter', () => {
  const DEMOS = ['2d3d', 'demo', 'demo_flat', 'demo_testmode', 'demorss', 'empty', 'gauge', 'metal', 'responsive'];
  const ADDRESS = '<address transform="DPT:1.001" mode="readwrite" variant="">1/1/1</address>';
  let converter;
  let worker;

  beforeAll(() => {
    worker = new Worker('/source/resource/manager/worker.js');
    // act like there is no schema for custom widgets in the config folder, it only exists if a user has created it
    worker.postMessage([
      'eval',
      `const { open } = XMLHttpRequest.prototype;
      XMLHttpRequest.prototype.open = function (method, url, ...args) {
        return open.call(this, method, url.replace('config/custom_visu_config.xsd', 'config/missing.xsd'), ...args);
      };`
    ]);
  });

  afterAll(() => worker.terminate());

  beforeEach(() => {
    converter = new cv.util.PureToTileConverter();
  });

  afterEach(() => converter.dispose());

  const validate = content =>
    new Promise((resolve, reject) => {
      worker.onerror = reject;
      worker.onmessage = ev => resolve(ev.data[1]);
      worker.postMessage(['validateXmlConfig', 1, content, true]);
    });

  const parse = source => new DOMParser().parseFromString(source, 'text/xml');

  /**
   * Convert a config, it always has to be valid
   */
  const convert = async source => {
    const [error, content] = converter.convert(source);

    expect(error).toBe('');
    expect(await validate(content)).toBeTrue();
    return parse(content);
  };

  const convertPage = (content, meta = '', attributes = '') =>
    convert(`<pages lib_version="10" ${attributes}><meta>${meta}</meta><page name="Start">${content}</page></pages>`);

  const getComments = doc => {
    const comments = [];
    const iterator = doc.createNodeIterator(doc, NodeFilter.SHOW_COMMENT);
    let node;
    while ((node = iterator.nextNode())) {
      comments.push(node.textContent);
    }
    return comments.join('\n');
  };

  DEMOS.forEach(name => {
    it(`should convert the demo config "${name}" without losing pages or addresses`, async () => {
      const source = await (await fetch(`/source/resource/demo/visu_config_${name}.xml`)).text();
      const pure = parse(source);
      const tile = await convert(source);
      const addresses = Array.from(tile.querySelectorAll('cv-address')).map(address => address.textContent);
      const comments = getComments(tile);

      expect(tile.querySelectorAll('cv-page').length).toBe(pure.querySelectorAll('page').length);
      const lost = Array.from(pure.querySelectorAll('address'))
        .map(address => address.textContent.trim())
        .filter(address => !addresses.includes(address) && !comments.includes(address));

      expect(lost).toEqual([]);
    });
  });

  it('should only convert configs of the pure structure', () => {
    const [error, content] = converter.convert('<config version="1"><main/></config>');

    expect(error.toString()).not.toBe('');
    expect(content).toBe('');
  });

  it('should not change the source', () => {
    const source = parse(`<pages lib_version="9"><page name="Start" ga="1/2/3">${ADDRESS}</page></pages>`);
    const before = source.documentElement.outerHTML;
    converter.convert(source);

    expect(source.documentElement.outerHTML).toBe(before);
  });

  it('should upgrade old configs first', async () => {
    const doc = await convert('<pages lib_version="9"><page name="Start" ga="1/2/3"/></pages>');

    expect(getComments(doc)).toContain('<systemtrigger');
  });

  describe('pages and groups', () => {
    it('should show the first two levels of pages side by side', async () => {
      const doc = await convertPage('<page name="A"><page name="B"/></page><page name="C"/>');
      const getName = page => page.getAttribute('name');

      expect(Array.from(doc.querySelectorAll('main > cv-page')).map(getName)).toEqual(['Start', 'A', 'C']);
      expect(getName(doc.querySelector('cv-page > cv-page'))).toBe('B');
    });

    it('should convert groups with nowidget', async () => {
      const doc = await convertPage(`<group nowidget="true" name="Light"><switch>${ADDRESS}</switch></group>`);

      expect(doc.querySelector('cv-group[name="Light"] > cv-switch > cv-address').textContent).toBe('1/1/1');
    });

    it('should move pages out of groups', async () => {
      const doc = await convertPage(
        `<page name="A"><group name="Links"><page name="B"/></group>
        <group name="Mixed"><page name="C"/><info>${ADDRESS}</info></group></page>`
      );
      const nested = doc.querySelectorAll('cv-page[name="A"] > cv-page');

      expect(Array.from(nested).map(page => page.getAttribute('name'))).toEqual(['B', 'C']);
      // it would be empty
      expect(doc.querySelector('cv-group[name="Links"]')).toBeNull();
      expect(doc.querySelector('cv-group[name="Mixed"] > cv-info')).not.toBeNull();
    });
  });

  describe('meta area', () => {
    it('should add the configured backends', async () => {
      const doc = await convertPage(
        `<info>${ADDRESS}</info><info><address transform="OH:number">Item</address></info>`,
        '',
        'backend="oh2,default" backend-openhab-url="/rest/" username="me" password="secret"'
      );
      const [openhab, knxd, ...others] = doc.querySelectorAll('cv-meta > cv-backend');

      expect(others).toEqual([]);
      expect(openhab.getAttribute('type')).toBe('openhab');
      expect(openhab.hasAttribute('name')).toBeFalse();
      expect(openhab.getAttribute('uri')).toBe('/rest/');
      expect(openhab.getAttribute('username')).toBe('me');
      expect(openhab.getAttribute('password')).toBe('secret');
      expect(knxd.getAttribute('type')).toBe('knxd');
      expect(knxd.getAttribute('name')).toBe('knxd');
      expect(knxd.hasAttribute('username')).toBeFalse();

      // only addresses that do not use the default one need the name of the backend
      const [first, second] = doc.querySelectorAll('cv-address');

      expect(first.getAttribute('backend')).toBe('knxd');
      expect(second.hasAttribute('backend')).toBeFalse();
    });

    it('should find the backend by the data types if none is configured', async () => {
      const doc = await convert(`<pages lib_version="10"><page name="Start"><info>${ADDRESS}</info></page></pages>`);

      expect(doc.querySelectorAll('cv-backend').length).toBe(1);
      expect(doc.querySelector('cv-backend').getAttribute('type')).toBe('knxd');
    });

    it('should convert mappings, stylings and files', async () => {
      const doc = await convertPage(
        '',
        `<mappings>
          <mapping name="Icons"><entry value="0"><icon name="control_off"/></entry></mapping>
          <mapping name="Mixed"><entry value="0">Off <icon name="a_b"/><icon name="c_d"/></entry></mapping>
          <mapping name="Formula"><formula>y = x * 2;</formula></mapping>
        </mappings>
        <stylings><styling name="Temp"><entry range_min="0" range_max="18">blue</entry></styling></stylings>
        <files><file type="css">my.css</file><file type="js" content="plugin">my-plugin</file></files>`
      );

      expect(doc.querySelector('cv-mapping[name="Icons"] > entry').textContent).toBe('knxuf-control_off');
      expect(doc.querySelectorAll('cv-mapping[name="Mixed"] > entry > cv-icon').length).toBe(2);
      expect(doc.querySelector('cv-mapping[name="Formula"] > formula').textContent).toBe('y = x * 2;');
      const range = doc.querySelector('cv-styling[name="Temp"] > entry');

      expect(range.getAttribute('range-min')).toBe('0');
      expect(range.getAttribute('range-max')).toBe('18');
      expect(doc.querySelectorAll('cv-loader').length).toBe(1);
      expect(doc.querySelector('cv-loader').getAttribute('src')).toBe('my.css');
      expect(getComments(doc)).toContain('my-plugin');
    });
  });

  describe('widgets', () => {
    it('should convert a switch', async () => {
      const doc = await convertPage(
        `<switch on_value="ON" off_value="OFF" bind_click_to_widget="false">
          <label><icon name="light_light"/>Lamp</label>${ADDRESS}</switch>`
      );
      const widget = doc.querySelector('cv-switch');

      expect(widget.getAttribute('on-value')).toBe('ON');
      expect(widget.getAttribute('off-value')).toBe('OFF');
      expect(widget.getAttribute('whole-tile')).toBe('false');
      const address = widget.querySelector('cv-address');

      expect(address.getAttributeNames().sort()).toEqual(['mode', 'slot', 'transform']);
      expect(widget.querySelector('span > cv-icon').textContent).toBe('knxuf-light_light');
      expect(widget.querySelector('span').textContent).toContain('Lamp');
    });

    it('should convert a trigger', async () => {
      const doc = await convertPage(`<trigger value="5" format="%d">${ADDRESS}</trigger>`);
      const address = doc.querySelector('cv-switch > cv-address');

      expect(address.getAttribute('value')).toBe('5');
      expect(address.getAttribute('mode')).toBe('write');
    });

    it('should convert a pushbutton', async () => {
      const getEvents = async content => {
        const doc = await convertPage(content);
        return Array.from(doc.querySelectorAll('cv-switch > cv-address')).map(address => [
          address.textContent,
          address.getAttribute('on'),
          address.getAttribute('value')
        ]);
      };

      expect(await getEvents(`<pushbutton downValue="2">${ADDRESS}</pushbutton>`)).toEqual([
        ['1/1/1', 'down', '2'],
        ['1/1/1', 'up', '0']
      ]);
      expect(
        await getEvents(
          `<pushbutton><address transform="DPT:1" variant="up">1/1/2</address>
          <address transform="DPT:1" variant="down">1/1/3</address></pushbutton>`
        )
      ).toEqual([
        ['1/1/2', 'up', '0'],
        ['1/1/3', 'down', '1']
      ]);
    });

    it('should show the icon of an info', async () => {
      const doc = await convertPage(
        `<info format="%.1f"><label>Outside</label>${ADDRESS}</info>
        <info format="%.1f"><label><icon name="temp_outside"/>Outside</label>${ADDRESS}</info>`
      );

      expect(doc.querySelector('cv-info > span').textContent).toBe('Outside');
      const status = doc.querySelector('cv-status');

      expect(status.getAttribute('format')).toBe('%.1f');
      expect(status.querySelector('cv-icon').textContent).toBe('knxuf-temp_outside');
      expect(status.querySelector('span').textContent).toBe('Outside');
    });

    it('should show the value of an info as icon if its mapping has some', async () => {
      const doc = await convertPage(
        `<info mapping="Icons"><label>Window</label>${ADDRESS}</info>`,
        '<mappings><mapping name="Icons"><entry value="0"><icon name="fts_window"/></entry></mapping></mappings>'
      );
      const value = doc.querySelector('cv-widget > cv-tile > cv-value');

      expect(value.getAttribute('mapping')).toBe('Icons');
      expect(value.querySelector('cv-icon')).not.toBeNull();
      expect(doc.querySelector('cv-row > label').textContent).toBe('Window');
    });

    it('should convert an infoaction', async () => {
      const action = content => `<widgetaction>${content}</widgetaction>`;
      const info = `<label>Lamp</label><widgetinfo><info>${ADDRESS}</info></widgetinfo>`;
      let doc = await convertPage(`<infoaction>${info}${action(`<switch>${ADDRESS}</switch>`)}</infoaction>`);

      expect(doc.querySelector('cv-widget-pair > cv-info > span').textContent).toBe('Lamp');
      expect(doc.querySelector('cv-widget-pair > cv-switch')).not.toBeNull();

      // a pair always needs two widgets
      doc = await convertPage(`<infoaction>${info}${action(`<unknown>${ADDRESS}</unknown>`)}</infoaction>`);

      expect(doc.querySelector('cv-widget-pair')).toBeNull();
      expect(doc.querySelector('cv-page > cv-info')).not.toBeNull();
      expect(getComments(doc)).toContain('<unknown');
    });

    it('should keep everything else as a comment', async () => {
      const doc = await convertPage(
        `<unknown title="a--b---c"><!-- nested --><address>1/2/3</address></unknown>
        <switch><label>none</label></switch>`
      );
      const comments = getComments(doc);

      expect(comments).toContain('<unknown title="a-&#45;b-&#45;-c">');
      expect(comments).toContain('1/2/3');
      expect(doc.querySelector('cv-switch')).toBeNull();
      expect(comments).toContain('<label>none</label>');
    });
  });
});
