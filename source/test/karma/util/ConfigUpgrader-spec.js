/* ConfigUpgrader-spec.js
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
 * Unit tests for the pure 9 -> 10 config upgrade (legacy page ga -> systemtrigger)
 */
describe('testing cv.util.ConfigUpgrader pure 9 -> 10', function () {
  let upgrader;

  beforeEach(function () {
    upgrader = new cv.util.ConfigUpgrader();
  });

  it('should convert a legacy page ga to a systemtrigger', function () {
    const source =
      '<pages lib_version="9"><page name="Start"></page>' +
      '<page name="Alarm" ga="1/2/3"></page></pages>';

    const [err, result] = upgrader.upgrade(source);

    expect(err).toBeNull();
    expect(result.documentElement.getAttribute('lib_version')).toBe('10');

    const trigger = result.querySelector('meta > systemtrigger');
    expect(trigger).not.toBeNull();
    expect(trigger.getAttribute('target')).toBe('page');
    expect(trigger.getAttribute('select')).toBe('Alarm');
    expect(trigger.getAttribute('value')).toBe('1');
    expect(trigger.querySelector('address').textContent).toBe('1/2/3');
    expect(trigger.querySelector('address').getAttribute('transform')).toBe('DPT:1.001');
    expect(result.querySelector('page[name="Alarm"]').hasAttribute('ga')).toBe(false);
  });

  it('should keep per-client trigger values by emitting one trigger per entry', function () {
    const source =
      '<pages lib_version="9"><page name="Start"></page>' +
      '<page name="Alarm" ga="1/2/3" clients="floor_basement:0, floor_ground:1"></page></pages>';

    const [, result] = upgrader.upgrade(source);

    const triggers = result.querySelectorAll('meta > systemtrigger');
    expect(triggers.length).toBe(2);
    expect(triggers[0].getAttribute('whitelist')).toBe('floor_basement');
    expect(triggers[0].getAttribute('value')).toBe('0');
    expect(triggers[1].getAttribute('whitelist')).toBe('floor_ground');
    expect(triggers[1].getAttribute('value')).toBe('1');
  });

  it('should not add a whitelist for the wildcard client', function () {
    const source =
      '<pages lib_version="9"><page name="Start"></page>' +
      '<page name="Alarm" ga="1/2/3" clients="*:1"></page></pages>';

    const [, result] = upgrader.upgrade(source);

    const triggers = result.querySelectorAll('meta > systemtrigger');
    expect(triggers.length).toBe(1);
    expect(triggers[0].hasAttribute('whitelist')).toBe(false);
    expect(triggers[0].getAttribute('value')).toBe('1');
  });

  it('should assign a placeholder name to a page without a name', function () {
    const source =
      '<pages lib_version="9"><page name="Start"></page>' +
      '<page ga="1/2/3"></page></pages>';

    const [, result] = upgrader.upgrade(source);

    const pages = result.querySelectorAll('page');
    expect(pages[1].getAttribute('name')).toBe('page0');
    const trigger = result.querySelector('meta > systemtrigger');
    expect(trigger.getAttribute('select')).toBe('page0');
  });
});

describe('testing cv.util.ConfigUpgrader', () => {
  let upgrader;

  const upgrade = source => {
    const [error, doc, log] = upgrader.upgrade(source);

    expect(error).toBeNull();
    return { doc, log, xml: doc.documentElement.outerHTML };
  };

  beforeEach(() => {
    upgrader = new cv.util.ConfigUpgrader();
  });

  afterEach(() => upgrader.dispose());

  describe('the version', () => {
    it('should be upgraded step by step', () => {
      const { doc, log } = upgrade(
        '<pages lib_version="7"><meta><plugins> <plugin name="gweather"/> <plugin name="colorchooser"/></plugins></meta>' +
          '<page name="Start" ga="1/2/3"><multitrigger button1value="1"/></page></pages>'
      );

      expect(doc.documentElement.getAttribute('lib_version')).toBe('' + cv.Version.LIBRARY_VERSION_PURE);
      expect(doc.querySelector('plugin')).toBeNull();
      expect(doc.querySelector('multitrigger > buttons > button').textContent).toBe('1');
      expect(doc.querySelector('meta > systemtrigger')).not.toBeNull();
      expect(log.length).toBe(4);
    });

    it('should not change a config that is up to date', () => {
      const pure = `<pages lib_version="${cv.Version.LIBRARY_VERSION_PURE}"><page name="Start"/></pages>`;
      const tile = `<config version="${cv.Version.LIBRARY_VERSION_TILE}"><main/></config>`;

      [pure, tile].forEach(source => {
        const { xml, log } = upgrade(source);

        expect(xml).toBe(source);
        expect(log).toEqual([]);
      });
    });

    it('should only be changed if there is nothing to convert', () => {
      const { xml, log } = upgrade('<pages lib_version="7"><page name="Start"><text/></page></pages>');

      expect(xml).toBe(`<pages lib_version="${cv.Version.LIBRARY_VERSION_PURE}"><page name="Start"><text/></page></pages>`);
      expect(log).toEqual([]);
    });

    it('should change a document that is already parsed', () => {
      const source = new DOMParser().parseFromString('<pages lib_version="9"><page name="Start"/></pages>', 'text/xml');

      expect(upgrade(source).doc).toBe(source);
      expect(source.documentElement.getAttribute('lib_version')).toBe('' + cv.Version.LIBRARY_VERSION_PURE);
    });

    it('should be reported when it is too old', () => {
      const [error, doc] = upgrader.upgrade('<pages lib_version="6"><page name="Start"/></pages>');

      expect(error.toString()).toBe('Upgrader from version 6 not implemented');
      expect(doc.documentElement.getAttribute('lib_version')).toBe('6');
    });

    it('should be reported when it is unknown', () => {
      // otherwise the upgrade would seem to be successful, but the config could still not be loaded
      ['<pages><page/></pages>', '<pages lib_version="x"/>', '<config><main/></config>'].forEach(source => {
        const [error, doc] = upgrader.upgrade(source);

        expect(error && error.toString()).toBe('The version of the config file is unknown');
        expect(doc.documentElement.outerHTML).toBe(source);
      });
    });
  });

  it('should not upgrade a config with syntax errors', () => {
    ['<pages lib_version="9"><page name="Start"></pages>', 'no xml', ''].forEach(source => {
      const [error] = upgrader.upgrade(source);

      expect(error && error.toString()).toBe('Invalid config file!');
    });
  });

  describe('obsolete plugins', () => {
    it('should be removed together with their indentation', () => {
      const { xml, log } = upgrade(`<pages lib_version="7"><meta>
  <plugins>
    <plugin name="diagram"/>
    <plugin name="gweather"/>
    <plugin name="colorchooser"/>
    <plugin name="clock"/>
  </plugins>
</meta></pages>`);

      expect(xml).toBe(`<pages lib_version="${cv.Version.LIBRARY_VERSION_PURE}"><meta>
  <plugins>
    <plugin name="diagram"/>
    <plugin name="clock"/>
  </plugins>
</meta></pages>`);

      expect(log).toEqual([
        'removed 1 \'plugin\'-nodes with obsolete plugin (gweather)',
        'removed 1 \'plugin\'-nodes with obsolete plugin (colorchooser)'
      ]);
    });

    it('should be removed from a config without indentation', () => {
      const { xml } = upgrade(
        '<pages lib_version="7"><meta><plugins><plugin name="gweather"/><plugin name="diagram"/></plugins></meta></pages>'
      );

      expect(xml).toContain('<plugins><plugin name="diagram"/></plugins>');

      expect(
        upgrade('<pages lib_version="8"><meta><plugins><plugin name="colorchooser"/></plugins></meta></pages>').xml
      ).toContain('<plugins/>');
    });
  });

  describe('the buttons of a multitrigger', () => {
    it('should become elements', () => {
      const { xml, log } = upgrade(`<pages lib_version="8">
  <page name="Start">
    <multitrigger showstatus="true" button2value="b" button1label="A &amp; B" button1value="a">
      <label>Test</label>
    </multitrigger>
  </page>
</pages>`);

      expect(xml).toContain(`
    <multitrigger showstatus="true">
      <label>Test</label>
      <buttons>
        <button label="A &amp; B">a</button>
        <button>b</button>
      </buttons>
    </multitrigger>
`);

      expect(log).toEqual(['converted 1 \'multitrigger\'-nodes to new button configuration']);
    });

    it('should keep their order', () => {
      const ids = [10, 1, 11, 2, 9];
      const attributes = ids.map(id => `button${id}value="${id}"`).join(' ');
      const { doc } = upgrade(`<pages lib_version="8"><page><multitrigger ${attributes}/></page></pages>`);

      expect(Array.from(doc.querySelectorAll('button')).map(button => button.textContent)).toEqual([
        '1',
        '2',
        '9',
        '10',
        '11'
      ]);
    });

    it('should not be changed if they are elements already', () => {
      const trigger = '<multitrigger><buttons><button label="A">a</button></buttons></multitrigger>';
      const { xml, log } = upgrade(`<pages lib_version="8"><page>${trigger}</page></pages>`);

      expect(xml).toContain(trigger);
      expect(log).toEqual([]);
    });
  });

  describe('the page switch by the bus', () => {
    const triggers = (attributes, meta = '') =>
      Array.from(
        upgrade(
          `<pages lib_version="9">${meta}<page name="Start"><page name="Alarm" ${attributes}/></page></pages>`
        ).doc.querySelectorAll('meta > systemtrigger')
      );

    it('should use the existing meta element and the transform', () => {
      const [trigger, ...others] = triggers(
        'ga="1/2/3" transform="DPT:5.010" clients="tablet : 3"',
        '<meta><plugins/></meta>'
      );

      expect(others).toEqual([]);
      expect(trigger.parentNode.firstElementChild.localName).toBe('plugins');
      expect(trigger.ownerDocument.querySelectorAll('meta').length).toBe(1);
      expect(trigger.getAttribute('whitelist')).toBe('tablet');
      expect(trigger.getAttribute('value')).toBe('3');
      expect(trigger.querySelector('address').getAttribute('transform')).toBe('DPT:5.010');
      const page = trigger.ownerDocument.querySelector('page[name="Alarm"]');

      expect(Array.from(page.attributes).map(({ name }) => name)).toEqual(['name']);
    });

    it('should react to every value for clients without one', () => {
      const [first, second, ...others] = triggers('ga="1/2/3" clients="tablet, , visu-*:1"');

      expect(others).toEqual([]);
      expect(first.getAttribute('whitelist')).toBe('tablet');
      expect(first.hasAttribute('value')).toBeFalse();
      expect(second.getAttribute('whitelist')).toBe('visu-*');
      expect(second.getAttribute('value')).toBe('1');
    });

    it('should be dropped without an address', () => {
      const { xml, log } = upgrade(
        '<pages lib_version="9"><page name="Start" ga="" transform="DPT:1.001" clients="tablet"/></pages>'
      );

      expect(xml).toBe(`<pages lib_version="${cv.Version.LIBRARY_VERSION_PURE}"><page name="Start"/></pages>`);
      expect(log).toEqual([]);
    });

    it('should not use the name of another page as placeholder', () => {
      const { doc } = upgrade(
        '<pages lib_version="9"><page name="page0"><page ga="1/2/3"/><page ga="1/2/4"/><page name="page2"/></page></pages>'
      );

      expect(Array.from(doc.querySelectorAll('page')).map(page => page.getAttribute('name'))).toEqual([
        'page0',
        'page1',
        'page3',
        'page2'
      ]);

      expect(Array.from(doc.querySelectorAll('systemtrigger')).map(node => node.getAttribute('select'))).toEqual([
        'page1',
        'page3'
      ]);
    });
  });
});
