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
        // the templates have been replaced by their content
        .filter(address => !address.closest('templates'))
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
    const getButtons = doc =>
      Array.from(doc.querySelectorAll('cv-button > cv-address')).map(address => [
        address.textContent,
        address.getAttribute('value')
      ]);

    const getSlots = widget =>
      Array.from(widget.querySelectorAll('cv-address')).map(address => [
        address.getAttribute('slot'),
        address.textContent,
        address.getAttribute('mode'),
        address.getAttribute('value')
      ]);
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
      // the default value of the pure structure
      expect(
        (await convertPage(`<trigger>${ADDRESS}</trigger>`)).querySelector('cv-address').getAttribute('value')
      ).toBe('0');
    });

    it('should use the mapping of a trigger for its icon and label', async () => {
      const doc = await convertPage(
        `<trigger value="1" mapping="Shutter">${ADDRESS}</trigger>`,
        `<mappings><mapping name="Shutter"><entry value="0">Up</entry>
        <entry value="1"><icon name="fts_shutter"/>Down</entry></mapping></mappings>`
      );

      expect(doc.querySelector('cv-switch > cv-icon[slot="icon"]').textContent).toBe('knxuf-fts_shutter');
      expect(doc.querySelector('cv-switch > span[slot="primaryLabel"]').textContent).toBe('Down');
    });

    it('should add two buttons for a trigger with a long click', async () => {
      const doc = await convertPage(
        `<trigger value="1" shortvalue="0" shorttime="300"><label>Lamp</label>
          <address transform="DPT:1.001" variant="button">1/1/1</address>
          <address transform="DPT:1.001" variant="short">1/1/2</address></trigger>
        <trigger value="1" shortvalue="1" shorttime="300">${ADDRESS}</trigger>`
      );

      expect(getButtons(doc)).toEqual([
        ['1/1/2', '0'],
        ['1/1/1', '1']
      ]);
      // there is no difference between both clicks
      expect(doc.querySelectorAll('cv-switch').length).toBe(1);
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

    it('should convert a slide', async () => {
      const getRange = async slide => {
        const slider = (await convertPage(slide)).querySelector('cv-widget > cv-tile > cv-slider');
        return ['min', 'max', 'step-width'].map(name => slider.getAttribute(name));
      };

      expect(
        await getRange('<slide min="5" max="30" step="2"><address transform="DPT:9">1/1/1</address></slide>')
      ).toEqual(['5', '30', '2']);
      // limits of the data type
      expect(await getRange('<slide><address transform="DPT:5.001">1/1/1</address></slide>')).toEqual([
        '0',
        '100',
        '1'
      ]);
    });

    it('should convert an absolute infotrigger to a spinner', async () => {
      const doc = await convertPage(
        `<infotrigger change="absolute" upvalue="1" downvalue="-1" shortupvalue="0.1" shortdownvalue="-0.1"
          shorttime="500" min="7" max="30" format="%.1f"><label>Target</label>${ADDRESS}</infotrigger>`
      );
      const spinner = doc.querySelector('cv-tile > cv-spinner');

      // a normal click is a short one
      expect(spinner.getAttribute('step-width')).toBe('0.1');
      expect(spinner.getAttribute('min')).toBe('7');
      expect(spinner.getAttribute('max')).toBe('30');
      expect(doc.querySelector('cv-row > label').textContent).toBe('Target');
    });

    it('should convert a relative infotrigger to buttons', async () => {
      const doc = await convertPage(
        `<infotrigger upvalue="1" downvalue="0" uplabel="Louder" downlabel="-">
          <address transform="DPT:16.000" variant="display">1/1/1</address>
          <address transform="DPT:1.001" variant="button">1/1/2</address></infotrigger>`
      );

      expect(getButtons(doc)).toEqual([
        ['1/1/2', '0'],
        ['1/1/2', '1']
      ]);
      const [down, up] = doc.querySelectorAll('cv-button');

      expect(down.hasAttribute('name')).toBeFalse();
      expect(up.getAttribute('name')).toBe('Louder');
      expect(doc.querySelector('cv-value > cv-address').textContent).toBe('1/1/1');
      expect(doc.querySelector('cv-value > cv-address').getAttribute('mode')).toBe('read');
    });

    it('should convert widgets that move a shutter', async () => {
      let doc = await convertPage(
        `<infotrigger upvalue="0" downvalue="1"><address transform="DPT:5.001" mode="read">1/1/1</address>
        <address transform="DPT:1.008" mode="write">1/1/2</address></infotrigger>`
      );

      expect(getSlots(doc.querySelector('cv-shutter'))).toEqual([
        ['downAddress', '1/1/2', 'write', '1'],
        ['upAddress', '1/1/2', 'write', '0'],
        ['positionAddress', '1/1/1', 'read', null]
      ]);

      doc = await convertPage(
        `<multitrigger><address transform="OH:rollershutter">Item</address>
        <buttons><button>UP</button><button>STOP</button><button>DOWN</button></buttons></multitrigger>`
      );

      expect(getSlots(doc.querySelector('cv-shutter'))).toEqual([
        ['downAddress', 'Item', 'write', 'DOWN'],
        ['stopAddress', 'Item', 'write', 'STOP'],
        ['upAddress', 'Item', 'write', 'UP'],
        ['positionAddress', 'Item', 'read', null]
      ]);
    });

    it('should convert multitrigger and toggle to a selection', async () => {
      const getOptions = doc =>
        Array.from(doc.querySelectorAll('cv-select > cv-option')).map(option => [
          option.getAttribute('key'),
          option.textContent.trim()
        ]);
      const mappings = `<mappings><mapping name="Mode"><entry value="a">Auto</entry><entry value="b">Day</entry>
        <entry value="*">?</entry></mapping>
        <mapping name="Icons"><entry value="ON"><icon name="a_on"/></entry>
        <entry value="OFF"><icon name="a_off"/></entry></mapping></mappings>`;

      expect(
        getOptions(
          await convertPage(
            `<multitrigger mapping="Mode">${ADDRESS}<buttons><button label="x">a</button>
            <button label="Night">c</button>
            <button>d</button></buttons></multitrigger>`,
            mappings
          )
        )
      ).toEqual([
        ['a', 'Auto'],
        ['c', 'Night'],
        ['d', 'd']
      ]);
      expect(getOptions(await convertPage(`<toggle mapping="Mode">${ADDRESS}</toggle>`, mappings))).toEqual([
        ['a', 'Auto'],
        ['b', 'Day']
      ]);

      const widget = (await convertPage(`<toggle mapping="Icons">${ADDRESS}</toggle>`, mappings)).querySelector(
        'cv-switch'
      );

      expect(widget.getAttribute('mapping')).toBe('Icons');
      expect(widget.getAttribute('on-value')).toBe('ON');
      expect(widget.getAttribute('off-value')).toBe('OFF');

      // it would not do anything
      expect(getComments(await convertPage(`<toggle>${ADDRESS}</toggle>`))).toContain('<toggle');
    });

    it('should convert a text', async () => {
      const doc = await convertPage('<text><label><icon name="a_b"/>Hello</label></text><text><label/></text>');

      expect(doc.querySelectorAll('p').length).toBe(1);
      expect(doc.querySelector('p > label > cv-icon').textContent).toBe('knxuf-a_b');
    });

    it('should link to the correct page', async () => {
      const doc = await convertPage(
        `<page name="A"><page name="Light"/></page>
        <page name="B"><page name="Light"/>
          <pagejump target="Light"><label>near</label></pagejump>
          <pagejump target="Light" path="Start/A"><label>path</label></pagejump></page>
        <pagejump target="B" name="named"/><pagejump target="missing"/>`
      );
      const getTarget = label => {
        const link = Array.from(doc.querySelectorAll('cv-link')).find(node => node.textContent.trim() === label);
        const page = doc.querySelector(`cv-page[id="${link.getAttribute('href').substring(1)}"]`);
        return [page.parentElement.getAttribute('name'), page.getAttribute('name')];
      };

      expect(getTarget('near')).toEqual(['B', 'Light']);
      expect(getTarget('path')).toEqual(['A', 'Light']);
      expect(getTarget('named')).toEqual([null, 'B']);
      expect(getComments(doc)).toContain('target="missing"');
    });

    it('should show the info of a link next to it', async () => {
      const doc = await convertPage(
        `<page name="A"/><pagejump target="A"><widgetinfo><info>${ADDRESS}</info></widgetinfo></pagejump>`
      );

      expect(doc.querySelector('cv-widget-pair > cv-link')).not.toBeNull();
      expect(doc.querySelector('cv-widget-pair > cv-info')).not.toBeNull();
    });

    it('should render templates', async () => {
      const doc = await convertPage(
        `<template name="Light"><value name="address">1/2/3</value><value name="label">A &amp; B</value></template>
        <template name="Missing"/>`,
        `<templates><template name="Light"><switch><label>{{{ label }}}</label>
        <address transform="DPT:1.001">{{ address }}</address></switch></template>
        <template name="Unused"><info/></template></templates>`
      );

      expect(doc.querySelector('cv-switch > cv-address').textContent).toBe('1/2/3');
      expect(doc.querySelector('cv-switch > span').textContent).toBe('A & B');
      const comments = getComments(doc);

      expect(comments).toContain('name="Unused"');
      expect(comments).toContain('name="Missing"');
      expect(comments).not.toContain('name="Light"');
    });

    it('should not combine widgets that are not allowed in a pair', async () => {
      const doc = await convertPage(
        `<infoaction><widgetinfo><info>${ADDRESS}</info></widgetinfo><widgetaction>
        <infotrigger upvalue="0" downvalue="1"><address transform="DPT:1.008">1/1/2</address></infotrigger>
        </widgetaction></infoaction>`
      );

      expect(doc.querySelector('cv-widget-pair')).toBeNull();
      expect(doc.querySelector('cv-page > cv-info')).not.toBeNull();
      expect(doc.querySelector('cv-page > cv-shutter')).not.toBeNull();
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

    it('should convert images and websites', async () => {
      const doc = await convertPage(
        `<image src="a.png" refresh="10" crop-top="5px"><label>Door</label></image><image src="b.png" height="300px"/>
        <web src="c.html" height="200"><label>Site</label></web><web src="e.html"><address>1/1/8</address></web>
        <image src="d.png"><address transform="DPT:16.001">1/1/9</address></image>`
      );
      const images = Array.from(doc.querySelectorAll('cv-tile > cv-image'));

      expect(images.map(image => image.getAttribute('src'))).toEqual(['a.png', 'b.png']);
      expect(images[0].getAttribute('refresh')).toBe('10');
      expect(doc.querySelector('cv-widget > header > label').textContent).toBe('Door');
      expect(images.map(image => image.closest('cv-widget').getAttribute('size'))).toEqual(['2x1', '2x2']);
      expect(doc.querySelector('cv-web').getAttribute('style')).toBe('width: 100%; max-width: 100%; height: 200px;');
      expect(doc.querySelector('p > label').textContent).toBe('Site');
      // the address sends the URL of the image
      expect(getComments(doc)).toContain('d.png');
      expect(getComments(doc)).toContain('1/1/8');
      expect(converter.getReport().map(({ type, label }) => [type, label])).toEqual([
        ['image', 'Door'],
        ['web', 'e.html'],
        ['image', 'd.png']
      ]);
    });

    it('should convert a colorchooser', async () => {
      const address = variant => `<address transform="DPT:5.001" variant="${variant}">1/1/1</address>`;
      const doc = await convertPage(
        `<colorchooser controls="box" r_x="0.5"><label>Lamp</label>${address('r')}${address('RGB-g')}</colorchooser>
        <colorchooser>${address('other')}</colorchooser>`
      );
      const colors = doc.querySelectorAll('cv-color');

      expect(colors.length).toBe(1);
      expect(['controls', 'r_x', 'title'].map(name => colors[0].getAttribute(name))).toEqual(['box', '0.5', 'Lamp']);
      expect(Array.from(colors[0].querySelectorAll('cv-address')).map(node => node.getAttribute('variant'))).toEqual([
        'RGB-r',
        'RGB-g'
      ]);
      expect(getComments(doc)).toContain('variant="other"');
    });

    it('should convert a gauge', async () => {
      const doc = await convertPage(
        `<gauge type="Radial" titleString="Power" unitString="%" minValue="-5" maxValue="30" lcdDecimals="1"
          valueColor="GREEN">${ADDRESS}<address transform="DPT:9" variant="trend">1/1/2</address></gauge>
        <gauge type="Odometer" unitString="kWh">${ADDRESS}</gauge><gauge type="Horizon">${ADDRESS}</gauge>`
      );
      const [radial, odometer] = doc.querySelectorAll('cv-info');
      const progress = radial.querySelector('cv-round-progress');

      expect(radial.getAttribute('format')).toBe('%.1f %%');
      expect(['min', 'max', 'foreground-color'].map(name => progress.getAttribute(name))).toEqual([
        '-5',
        '30',
        'green'
      ]);
      expect(radial.querySelectorAll('cv-address').length).toBe(1);
      expect(radial.querySelector('span').textContent).toBe('Power');
      expect(odometer.getAttribute('format')).toBe('%.0f kWh');
      expect(odometer.querySelector('cv-round-progress')).toBeNull();
      expect(getComments(doc)).toContain('type="Horizon"');
      // nothing gets lost
      expect(getComments(doc)).toContain('1/1/2');
      expect(converter.getReport().map(({ message }) => message === null)).toEqual([false, true]);
    });

    it('should convert plugins', async () => {
      const doc = await convertPage(
        `<link text="Site" href="https://www.cometvisu.org" newWindow="true"/>
        <openweathermap appid="id" q="Berlin" icon-set="design"/><openweathermap q="Berlin"/>
        <rsslog src="plugins/rsslog/rsslog.php" limit="5" filter="a"/><rsslog src="other.php"/>`
      );
      const list = doc.querySelector('cv-list');

      expect(doc.querySelector('cv-link').getAttribute('target')).toBe('_blank');
      expect(doc.querySelectorAll('cv-plugin > openweathermap').length).toBe(1);
      expect(doc.querySelectorAll('cv-list').length).toBe(1);
      expect(list.querySelector('model').getAttribute('parameters')).toBe('filter=a,limit=5');
      expect(list.querySelector('template > li').textContent).toMatch(/\$\{published\|.+\$\{title\}.*\$\{content\}/s);
      expect(getComments(doc)).toContain('other.php');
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

  describe('diagrams', () => {
    const getSources = doc => Array.from(doc.querySelectorAll('dataset')).map(node => node.getAttribute('src'));

    const convertInflux = (attributes, content = '') =>
      convertPage(`<diagram><influx measurement="db/temp" field="f" ${attributes}>${content}</influx></diagram>`);

    it('should convert a diagram', async () => {
      const doc = await convertPage(
        `<diagram series="week" popup="true" refresh="300"><label>Room</label>
          <axis unit="%" decimals="0" min="0" max="100">a</axis>
          <rrd yaxis="a" color="#ff0000" label="One" steps="true" fill="true">one</rrd>
          <rrd yaxis="a" color="rgb(1 2 3)" style="bars" resolution="60" consolidationFunction="MAX">sub/two</rrd>
        </diagram>`,
        '',
        'backend="knxd"'
      );
      const chart = doc.querySelector('cv-widget[size="2x1"] > cv-tile > cv-chart');
      const axis = chart.querySelector('y-axis');
      const [one, two] = chart.querySelectorAll('dataset');

      expect(['title', 'series', 'refresh', 'allow-fullscreen'].map(name => chart.getAttribute(name))).toEqual([
        'Room',
        'week',
        '300',
        'true'
      ]);
      expect(['format', 'min', 'max'].map(name => axis.getAttribute(name))).toEqual(['%.0f %%', '0', '100']);
      expect(getSources(doc)).toEqual(['rrd://one?ds=AVERAGE&res=1800', 'rrd://sub%2Ftwo?ds=MAX&res=60']);
      expect(['title', 'color', 'curve', 'show-area', 'chart-type'].map(name => one.getAttribute(name))).toEqual([
        'One',
        '#ff0000',
        'step',
        'true',
        'line'
      ]);
      // this color is not valid in the tile structure
      expect(two.getAttribute('color')).toMatch(/^#[\da-f]{6}$/);
      expect(two.getAttribute('chart-type')).toBe('bar');
      expect(converter.getReport()).toEqual([]);
    });

    it('should use the persistence service of openHAB', async () => {
      const doc = await convertPage('<diagram><rrd>Item</rrd></diagram>', '', 'backend="openhab"');

      expect(getSources(doc)).toEqual(['openhab://Item']);
    });

    it('should add one diagram for each axis', async () => {
      const doc = await convertPage(
        `<diagram title="Room"><axis label="Temperature" unit="°C">a</axis><axis unit="%">b</axis>
          <axis unit="%">c</axis>
          <rrd yaxis="a">one</rrd><rrd yaxis="b">two</rrd><rrd yaxis="c">three</rrd><rrd>four</rrd></diagram>`
      );
      const charts = Array.from(doc.querySelectorAll('cv-chart'));

      expect(charts.map(chart => chart.getAttribute('title'))).toEqual(['Room - Temperature', 'Room - %']);
      expect(charts.map(chart => chart.querySelectorAll('dataset').length)).toEqual([2, 2]);
      expect(converter.getReport().length).toBe(1);
    });

    it('should choose a time range that contains the old one', async () => {
      const getSeries = async attributes =>
        (await convertPage(`<diagram ${attributes}><rrd>a</rrd></diagram>`))
          .querySelector('cv-chart')
          .getAttribute('series');

      expect(await getSeries('')).toBe('day');
      expect(await getSeries('series="fullday"')).toBe('day');
      expect(await getSeries('series="hour" period="24"')).toBe('day');
      expect(await getSeries('series="day" period="7"')).toBe('week');
      expect(await getSeries('series="day" period="30"')).toBe('month');
      expect(await getSeries('series="custom" seriesStart="end-1week"')).toBe('week');
      expect(converter.getReport()).toEqual([]);

      expect(await getSeries('series="day" period="2"')).toBe('week');
      expect(converter.getReport().length).toBe(1);
      expect(await getSeries('series="year" period="5"')).toBe('year');
      expect(converter.getReport().length).toBe(1);
    });

    it('should convert the access to an InfluxDB', async () => {
      expect(getSources(await convertInflux('consolidationFunction="MAX" resolution="600"'))).toEqual([
        'flux://db/temp/f?ag-every=600s&ag-fn=max'
      ]);
      expect(converter.getReport().map(({ page }) => page)).toEqual(['', '']);
      // the best resolution for bars is chosen by the chart
      expect(getSources(await convertInflux('style="bars"'))).toEqual(['flux://db/temp/f?ag-fn=mean']);
    });

    it('should write a query if the source is not sufficient for the InfluxDB', async () => {
      const getQuery = async (attributes, content) => {
        const doc = await convertInflux(`resolution="60" ${attributes}`, content);

        expect(getSources(doc)[0]).toMatch(/^flux:\/\/inline#\d+$/);
        return doc
          .querySelector('dataset')
          .textContent.trim()
          .split('\n')
          .map(line => line.trim());
      };

      expect(
        await getQuery(
          'scaling="2" offset="-3600"',
          `<and><tag key="room" operator="=" value="a&quot;b"/><or><tag key="x" operator="!=" value="1"/>
          <tag key="y" operator="=~" value="/^z/"/></or></and>`
        )
      ).toEqual([
        'from(bucket: "db")',
        '|> range($$RANGE$$)',
        '|> filter(fn: (r) => r._measurement == "temp" and r._field == "f")',
        '|> filter(fn: (r) => (r["room"] == "a\\"b" and (r["x"] != "1" or r["y"] =~ /^z/)))',
        '|> aggregateWindow(every: 60s, fn: mean)',
        '|> map(fn: (r) => ({r with _value: float(v: r._value) * 2.0}))',
        '|> timeShift(duration: -3600s)'
      ]);
      expect((await getQuery('consolidationFunction="DIFFERENCE_MAX"')).slice(3)).toEqual([
        '|> aggregateWindow(every: 60s, fn: max)',
        '|> difference()'
      ]);
      expect((await getQuery('consolidationFunction="DERIVATIVE_PERCENTILE_25"')).slice(3)).toEqual([
        '|> aggregateWindow(every: 60s, fn: (column, tables=<-) => tables |> quantile(q: 0.25, column: column))',
        '|> derivative(unit: 60s)'
      ]);
    });

    it('should not allow values to change the query for the InfluxDB', async () => {
      const getFilter = async tag => {
        const query = (await convertInflux('resolution="60"', tag)).querySelector('dataset').textContent;
        return /\(r\) => (r\[.*)\)$/m.exec(query)[1];
      };
      const getValue = async (value, operator = '=') =>
        (await getFilter(`<tag key="x" operator="${operator}" value="${value}"/>`)).substring('r["x"] == '.length);

      // strings
      expect(await getValue('a&quot;) |> to(bucket: &quot;b')).toBe('"a\\") |> to(bucket: \\"b"');
      expect(await getValue('a\\&quot;b')).toBe('"a\\\\\\"b"');
      const expression = ['$', '{r.y}'].join('');

      expect(await getValue(`$5 ${expression} \\${expression}`)).toBe(`"$5 \\${expression} \\\\\\${expression}"`);
      expect(await getFilter('<tag key="a&quot;b" value="1"/>')).toBe('r["a\\"b"] == "1"');
      // regular expressions
      expect(await getValue('/^a\\/b\\d/', '=~')).toBe('/^a\\/b\\d/');
      expect(await getValue('a/ or true or r.x =~ /b', '=~')).toBe('/a\\/ or true or r.x =~ \\/b/');
      expect(await getValue('a\\', '!~')).toBe('/a\\\\/');
      expect(await getValue('', '=~')).toBe('/(?:)/');
      // operators and functions
      expect(await getFilter('<tag key="x" operator="== 1 or" value="1"/>')).toBe('r["x"] == "1"');
      expect(await getFilter('<tag key="x" operator="&gt;=" value="1"/>')).toBe('r["x"] >= "1"');
      expect(getSources(await convertInflux('consolidationFunction="max) |> to(bucket: 1"'))[0]).toContain('ag-fn=mean');
    });

    it('should keep unsupported lines as a comment', async () => {
      let doc = await convertPage('<diagram><rrd>a</rrd><iobroker>state</iobroker></diagram>');

      expect(getSources(doc).length).toBe(1);
      expect(doc.querySelector('cv-chart').innerHTML).toContain('<iobroker>state');

      doc = await convertPage('<diagram><iobroker>state</iobroker></diagram><diagram/>');

      expect(doc.querySelector('cv-widget')).toBeNull();
      expect(getComments(doc)).toContain('<iobroker>state');
    });

    it('should convert a value with a diagram', async () => {
      const content = '<label>Outside</label><axis unit="°C">a</axis><rrd yaxis="a">temp</rrd>';
      const doc = await convertPage(
        `<diagram_info format="%.1f" series="month">${content}${ADDRESS}</diagram_info>
        <diagram_info>${content}</diagram_info>`
      );
      const charts = doc.querySelectorAll('cv-status-chart');

      expect(charts.length).toBe(1);
      expect(['format', 'y-format', 'series'].map(name => charts[0].getAttribute(name))).toEqual([
        '%.1f',
        '%.1f °C',
        'month'
      ]);
      expect(charts[0].querySelector('dataset').getAttribute('slot')).toBe('dataset');
      expect(charts[0].querySelector('span[slot="title"]').textContent).toBe('Outside');
    });
  });

  describe('report', () => {
    it('should contain where the problems are', async () => {
      await convertPage(
        `<page name="Bath"><unknown><label>Lamp</label></unknown></page>
        <image src="a.png" crop-top="1px"/>`,
        '<notifications/>'
      );
      const report = converter.getReport();

      expect(report.map(({ type, label, page }) => [type, label, page])).toEqual([
        ['notifications', '', ''],
        ['unknown', 'Lamp', 'Start / Bath'],
        ['image', 'a.png', 'Start']
      ]);
      expect(report.map(({ message }) => typeof message)).toEqual(['object', 'object', 'string']);
    });

    it('should only be about the last conversion', async () => {
      await convertPage('<unknown/>');
      await convertPage('');

      expect(converter.getReport()).toEqual([]);
    });
  });
});
