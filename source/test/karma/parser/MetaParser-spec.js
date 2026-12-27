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

describe('testing cv.parser.pure.MetaParser', () => {
  const settingsKeys = ['pluginsToLoad', 'stylesToLoad', 'scriptsToLoad', 'iconsFromConfig', 'mappings', 'stylings'];
  let parser;
  let saved;
  let testMode;
  let href;

  const meta = content => qx.xml.Document.fromString(`<pages><meta>${content}</meta></pages>`);

  beforeEach(() => {
    parser = new cv.parser.pure.MetaParser();
    const settings = cv.Config.configSettings;
    saved = settingsKeys.map(key => settings[key]);
    Object.assign(settings, {
      pluginsToLoad: [],
      stylesToLoad: [],
      scriptsToLoad: [],
      iconsFromConfig: [],
      mappings: {},
      stylings: {}
    });
    testMode = cv.Config.testMode;
    href = window.location.href;
  });

  afterEach(() => {
    settingsKeys.forEach((key, i) => (cv.Config.configSettings[key] = saved[i]));
    cv.Config.testMode = testMode;
    window.history.replaceState(null, '', href);
    delete cv.IconHandler.getInstance().debug().cvtest;
    parser.dispose();
  });

  it('should load files and plugins', () => {
    const xml = meta(
      '<plugins><plugin name="diagram"/><plugin/></plugins>' +
        '<files><file type="css">a.css</file><file type="js">b.js</file><file type="js" content="plugin">c.js</file>' +
        '<file type="png">d.png</file></files>'
    );
    parser.parseFiles(xml);
    const { stylesToLoad, scriptsToLoad, pluginsToLoad } = cv.Config.configSettings;

    expect(stylesToLoad).toEqual(['a.css']);
    expect(scriptsToLoad).toEqual(['b.js']);
    expect(pluginsToLoad).toEqual(['c.js']);
    expect(parser.parsePlugins(xml)).toEqual(['plugin-diagram']);
  });

  it('should add icons', () => {
    meta('<icons><icon-definition name="cvtest" uri="a.png" type="128" styling="width:5px"/></icons>')
      .querySelectorAll('icon-definition')
      .forEach(parser.parseIcons, parser);

    expect(cv.IconHandler.getInstance().get('cvtest', '128').uri).toBe('a.png');
    expect(cv.Config.configSettings.iconsFromConfig.length).toBe(1);
    expect(cv.Config.configSettings.iconsFromConfig[0]).toEqual(
      jasmine.objectContaining({ name: 'cvtest', styling: 'width:5px', flavour: undefined })
    );
  });

  describe('mappings', () => {
    const parse = content => {
      parser.parseMappings(meta(`<mappings><mapping name="test">${content}</mapping></mappings>`).querySelector('mapping'));
      return cv.Config.getMapping('test');
    };

    it('should support values and ranges', () => {
      const mapping = parse(
        '<entry value="0">off</entry><entry value="1" default="true"> on </entry>' +
          '<entry range_min="2" range_max="5.5">some</entry><entry range_min="6" range_max="9"><icon name="cvtest"/>many</entry>'
      );

      expect(mapping[0]).toBe('off');
      expect(mapping[1]).toBe('on');
      expect(mapping.defaultValue).toBe('1');
      expect(mapping.range[2]).toEqual([5.5, ['some']]);
      expect(mapping.range[6][0]).toBe(9);
      expect(mapping.range[6][1][0].definition.name).toBe('cvtest');
      expect(mapping.range[6][1][1]).toBe('many');
      expect(parse('<entry range_min="2" range_max="5" default="true">a</entry>').defaultValue).toBe(2);
    });

    it('should support formulas and a single entry for all values', () => {
      expect(parse('<formula>y = x * 2;</formula>').formula(4)).toBe(8);
      expect(parse('<entry>all</entry>')['*']).toBe('all');
    });
  });

  it('should read stylings', () => {
    parser.parseStylings(
      meta(
        '<stylings><styling name="test"><entry value="0">red</entry><entry value="1" default="true">green</entry>' +
          '<entry range_min="2" range_max="5">blue</entry></styling></stylings>'
      ).querySelector('styling')
    );

    expect(cv.Config.getStyling('test')).toEqual({
      0: 'red',
      1: 'green',
      defaultValue: '1',
      range: { 2: [5, 'blue'] },
      classnames: 'red green blue'
    });
  });

  describe('the status bar', () => {
    let footer;

    // the content of the footer for a visu with these URL parameters
    const parse = (status, search = '') => {
      window.history.replaceState(null, '', window.location.pathname + search);
      footer.innerHTML = '';
      parser.parseStatusBar(meta(`<statusbar>${status}</statusbar>`));
      return footer;
    };
    const status = (html, attributes = '') => `<status type="html" ${attributes}><![CDATA[${html}]]></status>`;
    const link = (href, attributes) => status(`<a href="${href}">Link</a>`, attributes);
    const href = element => element.querySelector('a').getAttribute('href');

    beforeEach(() => {
      footer = document.createElement('div');
      footer.className = 'footer';
      document.body.innerHTML = '';
      document.body.appendChild(footer);
    });

    it('should show the entries that fit to the mode', () => {
      const entries = ['edit', '!edit', 'testMode', '!testMode']
        .map(condition => status(`[${condition}]`, `condition="${condition}"`))
        .join('');
      cv.Config.testMode = true;

      expect(parse(entries).textContent).toBe('[!edit][testMode]');
      cv.Config.testMode = false;

      expect(parse(entries).textContent).toBe('[!edit][!testMode]');
    });

    it('should add the parameters of the URL to links', () => {
      const search = '?design=metal&config=test&a=$1';

      expect(href(parse(link('a.html'), search))).toBe('a.html');
      expect(href(parse(link('a.html', 'hrefextend="all"'), search))).toBe('a.html' + search);
      expect(href(parse(link('a.html', 'hrefextend="config"'), search))).toBe('a.html?config=test');
      expect(href(parse(link('a.html?b=c', 'hrefextend="config"'), search))).toBe('a.html?b=c&config=test');
    });

    it('should not extend links without a config in the URL', () => {
      expect(href(parse(link('a.html', 'hrefextend="config"'), '?design=metal'))).toBe('a.html');
      expect(href(parse(link('a.html?b=c', 'hrefextend="config"')))).toBe('a.html?b=c');
    });

    it('should support the actions of the manager', () => {
      const action = name => status(`<a cv-action="${name}">Link</a>`, 'hrefextend="action"');
      let element = parse(action('validate'), '?config=test').querySelector('a');

      expect(element.getAttribute('onclick')).toContain('.validateConfig(\'test\')');
      element = parse(action('edit'), '?config=test').querySelector('a');

      expect(element.getAttribute('href')).toMatch(/\?config=test&manager=1&open=visu_config_test\.xml$/);
      expect(element.getAttribute('onclick')).toBe('showManager(\'open\', \'visu_config_test.xml\'); return false;');
      element = parse(action('edit')).querySelector('a');

      expect(element.getAttribute('onclick')).toContain('\'visu_config.xml\'');
    });

    it('should replace links to the former tools', () => {
      const attributes = 'hrefextend="config"';
      let element = parse(link('manager.php', attributes), '?config=test').querySelector('a');

      expect(element.getAttribute('href')).toBe('?manager=1');
      expect(element.getAttribute('onclick')).toBe('showManager(); return false;');
      element = parse(link('check_config.php', attributes), '?config=test').querySelector('a');

      expect(element.getAttribute('onclick')).toContain('.validateConfig(\'test\')');
      element = parse(link('editor/', attributes), '?config=test').querySelector('a');

      expect(element.getAttribute('href')).toMatch(/\?config=test&manager=1&open=visu_config_test\.xml$/);
      element = parse(link('editor')).querySelector('a');

      expect(element.getAttribute('href')).toMatch(/&open=visu_config\.xml$/);
    });
  });

  it('should register notifications for states', () => {
    const register = spyOn(cv.core.notifications.Router.getInstance(), 'registerStateUpdateHandler');
    const notification = (attributes, condition) => `<state-notification ${attributes}>
        <title-template>Window {{ address }}</title-template><message-template><b>{{ value }}</b></message-template>
        <condition>${condition}</condition>
        <addresses value-mapping="OpenClose" address-mapping="Names">
          <address transform="OH:contact" mode="read">Window_A</address>
          <address transform="OH:contact" mode="read">Window_B</address>
        </addresses></state-notification>`;
    parser.parseStateNotifications(
      meta(
        '<notifications>' +
          notification(
            'name="windows" icon="window" icon-classes="big" severity="high" unique="true" skip-initial="false" target="popup"',
            'OPEN'
          ) +
          notification('deletable="false"', 'true') +
          notification('', 'false') +
          '</notifications>'
      )
    );
    const handlers = register.calls.mostRecent().args[0];

    expect(Object.keys(handlers)).toEqual(['Window_A', 'Window_B']);
    const [first, second, third] = handlers.Window_A;

    expect(first).toEqual(
      jasmine.objectContaining({
        topic: 'cv.state.windows',
        target: cv.ui.PopupHandler,
        severity: 'high',
        skipInitial: false,
        deletable: true,
        unique: true,
        valueMapping: 'OpenClose',
        addressMapping: 'Names',
        icon: 'window',
        iconClasses: 'big',
        condition: 'OPEN',
        titleTemplate: 'Window {{ address }}',
        messageTemplate: '<b>{{ value }}</b>'
      })
    );

    expect(first.addressConfig.transform).toBe('OH:contact');
    expect(second.target).toBe(cv.ui.NotificationCenter.getInstance());
    expect([second.condition, second.deletable, second.skipInitial]).toEqual([true, false, true]);
    expect(third.condition).toBeFalse();
  });

  describe('templates', () => {
    let requests;

    const templates = () => cv.parser.pure.WidgetParser.getTemplates();

    beforeEach(() => {
      requests = [];
      spyOn(qx.io.request, 'Xhr').and.callFake(function (url) {
        const request = {
          listeners: {},
          set() {},
          send() {},
          addListener: (type, listener) => (request.listeners[type] = listener),
          addListenerOnce: (type, listener) => (request.listeners[type] = listener),
          getUrl: () => url,
          fire(...types) {
            const event = { getTarget: () => ({ getResponseText: () => request.text }) };
            types.filter(type => request.listeners[type]).forEach(type => request.listeners[type](event));
          }
        };
        requests.push(request);
        return request;
      });
    });

    afterEach(() => {
      Object.keys(templates())
        .filter(name => name.startsWith('cvtest'))
        .forEach(name => delete templates()[name]);
    });

    it('should be read from the config and files', async () => {
      let done = false;
      const promise = parser
        .parse(
          meta(
            '<templates><template name="cvtest_a">\n  <text/>\n</template><template name="cvtest_b" ref="b.xml"/>' +
              '<template name="cvtest_c" ref="c.xml"/></templates>'
          )
        )
        .then(() => (done = true));

      expect(templates().cvtest_a).toBe('<root><text/></root>');
      await Promise.resolve();
      requests.forEach((request, i) => Object.assign(request, { text: `<info id="${i}"/>` }));
      requests[1].fire('success');
      await Promise.resolve();

      expect(done).toBeFalse();
      requests[0].fire('success');
      await promise;

      expect(templates().cvtest_b).toBe('<root><info id="0"/></root>');
      expect(templates().cvtest_c).toBe('<root><info id="1"/></root>');
    });

    [['statusError', 'fail'], ['error', 'fail']].forEach(events => {
      it(`should show an error if a file cannot be loaded (${events[0]})`, async () => {
        const dispatch = spyOn(cv.core.notifications.Router, 'dispatchMessage');
        const promise = parser.parseTemplates(meta('<templates><template name="cvtest" ref="a.xml"/></templates>'));
        requests[0].fire(...events);
        const result = await Promise.race([
          promise.catch(error => error),
          new Promise(resolve => {
            setTimeout(resolve, 50, 'still waiting');
          })
        ]);

        expect(result instanceof Error).toBeTrue();
        expect(dispatch).toHaveBeenCalledTimes(1);
        expect(dispatch.calls.mostRecent().args[1].message.toString()).toContain('a.xml');
      });
    });
  });
});
