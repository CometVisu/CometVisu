/* Manager-spec.js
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
 * Unit tests for the generic screen saver framework (#1530).
 */
describe('testing the screen saver manager', function () {
  let manager;

  const resetConfig = function () {
    cv.Config.screensaver = null;
    cv.Config.burnIn = null;
    const settings = cv.Config.configSettings;
    settings.screensaver = undefined;
    settings.screensaverValues = undefined;
    settings.screensaverOptions = undefined;
    settings.screenSavers = undefined;
    settings.burnIn = undefined;
  };

  const cleanDom = function () {
    document.querySelectorAll('#cv-screensaver-overlay').forEach(elem => elem.remove());
    document.body.classList.remove('cv-screensaver-active');
  };

  beforeEach(function () {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 7, 12));
    manager = cv.ui.screensaver.Manager.getInstance();
    manager.destroy();
    resetConfig();
    cv.Config.clientID = null;
    cleanDom();
  });

  afterEach(function () {
    manager.destroy();
    jasmine.clock().uninstall();
    resetConfig();
    cv.Config.clientID = null;
    cleanDom();
  });

  it('parses value lists with and without labels', function () {
    const values = cv.ui.screensaver.Manager.parseValues('1/2/3:Outside, 1/2/4 ,1/2/5:Inside');

    expect(values.length).toBe(3);
    expect(values[0]).toEqual({ address: '1/2/3', label: 'Outside' });
    expect(values[1]).toEqual({ address: '1/2/4', label: '' });
    expect(values[2]).toEqual({ address: '1/2/5', label: 'Inside' });
  });

  it('parses saver options', function () {
    const options = cv.ui.screensaver.Manager.parseOptions('directory=media/slides;delay=10;shuffle');

    expect(options.directory).toBe('media/slides');
    expect(options.delay).toBe('10');
    expect(options.shuffle).toBe(true);
  });

  it('uses the configured clock values', function () {
    manager.init({ configuredScreenSavers: [{ name: 'clock', values: '1/2/3:Outside' }] });
    manager.trigger('clock');

    expect(document.querySelector('.cv-screensaver-label').textContent).toBe('Outside');
  });

  for (const [element, alias] of [['address', 'variant'], ['cv-address', 'target']]) {
    it('renders and updates decoded clock readings from ' + element + ' elements', function () {
      const SaverManager = cv.ui.screensaver.Manager;
      const model = cv.data.Model.getInstance();
      const xml = new DOMParser().parseFromString(
        '<screensaver name="clock" values="Outside: &#36;{outside} °C / Inside: &#36;{inside} °C">' +
          '<' + element + ' ' + alias + '="outside" transform="DPT:9.001" mode="read" backend="clock-test">1/2/3</' + element + '>' +
          '<' + element + ' ' + alias + '="inside" transform="DPT:9.001" mode="read">1/2/4</' + element + '>' +
          '<' + element + ' ' + alias + '="trigger" transform="DPT:1.001" mode="read">1/2/5</' + element + '>' +
        '</screensaver>', 'application/xml');
      const config = SaverManager.parseScreenSaverConfig(xml.documentElement);
      const addAddress = spyOn(model, 'addAddress').and.callThrough();

      SaverManager.registerAddresses([config]);

      expect(addAddress).toHaveBeenCalledWith('1/2/3', 'cv-screensaver', 'clock-test');
      expect(addAddress).toHaveBeenCalledWith('1/2/4', 'cv-screensaver', null);
      expect(addAddress).toHaveBeenCalledWith('1/2/5', 'cv-screensaver', null);

      model.setState('1/2/3', '0064', 'clock-test');
      model.setState('1/2/4', undefined);
      manager.init({ configuredScreenSavers: [config] });
      manager.trigger('clock');

      const values = document.querySelector('.cv-screensaver-values');

      expect(values?.textContent).toBe('Outside: 1 °C / Inside:  °C');
      model.onUpdate('1/2/3', '0000');

      expect(values?.textContent).toBe('Outside: 1 °C / Inside:  °C');
      model.onUpdate('1/2/4', '00c8');

      expect(values?.textContent).toBe('Outside: 1 °C / Inside: 2 °C');
      manager.hide();

      expect(model.getStateListener('clock-test')['1/2/3']).toBeUndefined();
      model.setState('1/2/3', undefined, 'clock-test');
      model.setState('1/2/4', undefined);
    });
  }

  it('parses a <screensaver> element including priority', function () {
    const xml = new DOMParser().parseFromString(
      '<pages><meta><screensaver name="fireworks" priority="7" from="12-31T23:59" to="01-01T00:05" ' +
        'delay="45" darken="40" values="1/2/3:Outside" options="message=Hi"/></meta><page/></pages>',
      'application/xml'
    );

    const config = cv.ui.screensaver.Manager.parseScreenSaverConfig(xml.querySelector('screensaver'));

    expect(config.name).toBe('fireworks');
    expect(config.priority).toBe(7);
    expect(config.from).toBe('12-31T23:59');
    expect(config.to).toBe('01-01T00:05');
    expect(config.delay).toBe(45);
    expect(config.darken).toBe(40);
    expect(config.values).toBe('1/2/3:Outside');
    expect(config.options.message).toBe('Hi');
  });

  it('reports an invalid time window as a config error', function () {
    const dispatch = spyOn(cv.core.notifications.Router, 'dispatchMessage');
    const xml = new DOMParser().parseFromString(
      '<screensaver name="fireworks" from="1x8:19" to="19:05"/>',
      'application/xml'
    );

    cv.ui.screensaver.Manager.parseScreenSaverConfig(xml.documentElement);

    expect(dispatch).toHaveBeenCalled();

    const payload = dispatch.calls.mostRecent().args[1];

    expect(payload.topic).toBe('cv.config.error');

    expect(payload.severity).toBe('urgent');
  });

  it('collects value addresses for custom screen savers', function () {
    const xml = new DOMParser().parseFromString(
      '<screensaver name="my">' +
        '<address variant="outside" transform="DPT:9.001" mode="read">1/2/3</address>' +
        '<address variant="enable" transform="DPT:1.001" mode="read">1/2/4</address>' +
      '</screensaver>',
      'application/xml'
    );

    const config = cv.ui.screensaver.Manager.parseScreenSaverConfig(xml.documentElement);

    expect(config.valueAddresses.length).toBe(1);
    expect(config.valueAddresses[0].address).toBe('1/2/3');
    expect(config.valueAddresses[0].label).toBe('outside');
    expect(config.valueAddresses[0].transform).toBe('DPT:9.001');
    expect(config.enableAddress.address).toBe('1/2/4');
  });

  it('registers all built-in screen savers', function () {
    expect(manager.getRegisteredScreenSavers()).toEqual(
      jasmine.arrayContaining(['clock', 'black', 'slideshow', 'video', 'snowfall', 'fireworks', 'scary'])
    );
  });

  it('shows a start button only while its configured entry is eligible', function () {
    jasmine.clock().mockDate(new Date(2026, 9, 31, 19, 59, 59));
    const bar = document.createElement('div');
    bar.id = 'top';
    bar.innerHTML = '<div class="nav_path">Home</div>';
    document.body.prepend(bar);
    try {
      manager.init({ configuredScreenSavers: [
        { name: 'clock', delay: 600, priority: 10 },
        { name: 'black', delay: 600, priority: 0, button: true, from: '10-31T20:00', to: '10-31T20:01' }
      ] });
      const button = () => bar.querySelector('.cv-screensaver-start');

      expect(button()).toBeNull();
      jasmine.clock().tick(1000);

      expect(button()).not.toBeNull();

      expect(button()?.querySelector('.icon')).not.toBeNull();

      button()?.click();

      expect(manager.getActiveScreenSaver()).toBe('black');
      jasmine.clock().tick(60000);

      expect(button()).toBeNull();
    } finally {
      bar.remove();
    }
  });

  for (const [structure, tag, role] of [['Pure', 'address', 'variant'], ['Tile', 'cv-address', 'target']]) {
    it(`uses ${structure} address elements to enable and trigger an individual screen saver`, function () {
      const model = cv.data.Model.getInstance();
      const enable = 'screensaver-' + structure + '-enable';
      const trigger = 'screensaver-' + structure + '-trigger';
      const backend = 'screensaver-test';
      model.setState(enable, '00', backend);
      const xml = new DOMParser().parseFromString(
        `<screensaver xmlns="http://www.w3.org/1999/xhtml" name="black" delay="600">
           <${tag} ${role}="enable" transform="DPT:1.001" mode="read" backend="${backend}">${enable}</${tag}>
           <${tag} ${role}="trigger" transform="DPT:1.001" mode="read" backend="${backend}">${trigger}</${tag}>
         </screensaver>`, 'application/xml'
      );
      manager.init({ configuredScreenSavers: [
        cv.ui.screensaver.Manager.parseScreenSaverConfig(xml.documentElement)
      ] });

      model.onUpdate(trigger, '01', backend);

      expect(manager.isVisible()).toBe(false);
      model.onUpdate(enable, '01', backend);

      expect(manager.isVisible()).toBe(false);
      model.onUpdate(trigger, '01');

      expect(manager.isVisible()).toBe(false);
      model.onUpdate(trigger, '01', backend);

      expect(manager.getActiveScreenSaver()).toBe('black');
      model.onUpdate(enable, '00', backend);

      expect(manager.isVisible()).toBe(false);
      manager.destroy();
      model.onUpdate(enable, '01', backend);
      model.onUpdate(trigger, '01', backend);

      expect(manager.isVisible()).toBe(false);
    });
  }

  it('starts on the first ON telegram when a trigger address has no cached state', function () {
    manager.init({ configuredScreenSavers: [
      { name: 'black', delay: 600, triggerAddress: { address: 'screensaver-uncached-test-trigger', transform: 'raw' } }
    ] });

    expect(manager.isVisible()).toBe(false);
    cv.data.Model.getInstance().onUpdate('screensaver-uncached-test-trigger', 'ON');

    expect(manager.getActiveScreenSaver()).toBe('black');
  });

  it('is disabled when no idle time is configured', function () {
    manager.init({ idleTime: 0 });

    expect(manager.isEnabled()).toBe(false);
    manager.show();

    expect(manager.isVisible()).toBe(false);
    expect(document.querySelector('#cv-screensaver-overlay')).toBeNull();
  });

  it('does not activate a screen saver with URL settings alone', function () {
    cv.Config.screensaver = true;

    manager.init();
    jasmine.clock().tick(60000);

    expect(manager.isEnabled()).toBe(false);
    expect(manager.isVisible()).toBe(false);
  });

  it('runs configured screen savers with the default timeout and respects client filters', function () {
    cv.Config.configSettings.screenSavers = [
      { name: 'black', whitelist: 'panel-*', blacklist: 'panel-kitchen' }
    ];
    for (const clientID of ['phone', 'panel-kitchen', 'panel-hall']) {
      cv.Config.clientID = clientID;
      manager.init();

      expect(manager.isEnabled()).toBe(true);
      jasmine.clock().tick(45000);

      expect(manager.isVisible()).toBe(clientID === 'panel-hall');
    }

    expect(manager.getActiveScreenSaver()).toBe('black');
  });

  it('lets the URL disable a configured screen saver for this client', function () {
    cv.Config.configSettings.screenSavers = [{ name: 'black' }];
    manager.init();
    jasmine.clock().tick(45000);

    expect(manager.isVisible()).toBe(true);

    cv.Config.screensaver = false;
    manager.init();
    manager.trigger('black');

    expect(manager.isEnabled()).toBe(false);
    expect(manager.isVisible()).toBe(false);
  });

  it('opts the client into all configured screen savers with the URL switch', function () {
    cv.Config.clientID = 'panel';
    cv.Config.screensaver = true;
    cv.Config.configSettings.screenSavers = [
      { name: 'clock', delay: 1, priority: 10, blacklist: 'panel' },
      { name: 'black', delay: 2, priority: 0, whitelist: 'another-panel' }
    ];
    manager.init();

    jasmine.clock().tick(1000);

    expect(manager.getActiveScreenSaver()).toBe('clock');
    jasmine.clock().tick(1000);

    expect(manager.getActiveScreenSaver()).toBe('black');
  });

  it('shows the default clock screen saver with live values', function () {
    cv.data.Model.getInstance().onUpdate('1/2/3', '21.5');
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [{ name: 'clock', priority: 0, values: '1/2/3:Outside' }]
    });

    manager.show();

    expect(manager.isVisible()).toBe(true);
    expect(manager.getActiveScreenSaver()).toBe('clock');
    const root = document.querySelector('#cv-screensaver-overlay');

    expect(root).not.toBeNull();
    expect(document.body.classList.contains('cv-screensaver-active')).toBe(true);
    expect(root.querySelector('.cv-screensaver-time').textContent.length).toBeGreaterThan(0);
    expect(root.querySelector('.cv-screensaver-label').textContent).toBe('Outside');

    cv.data.Model.getInstance().onUpdate('1/2/3', '23.0');

    expect(root.querySelector('.cv-screensaver-value-text').textContent).toBe('23.0');
  });

  it('dims the whole screen with the darken attribute for any screen saver', function () {
    manager.init({
      configuredScreenSavers: [
        { name: 'black', priority: 0, darken: 35 },
        { name: 'clock', priority: 1 }
      ]
    });

    manager.trigger('black');

    const overlay = document.querySelector('#cv-screensaver-overlay');
    const layer = overlay.querySelector('.cv-screensaver-darken');

    expect(layer).not.toBeNull();
    expect(layer.style.backgroundColor).toBe('rgba(0, 0, 0, 0.35)');
    // a sibling of the content, so it also covers savers with transformed roots
    expect(layer.parentElement).toBe(overlay);

    manager.trigger('clock');

    expect(document.querySelector('#cv-screensaver-overlay .cv-screensaver-darken')).toBeNull();
  });

  it('shows the screen saver when the idle timer fires', function () {
    manager.init({ idleTime: 45 });

    jasmine.clock().tick(45000);

    expect(manager.isVisible()).toBe(true);
  });

  it('switches screen savers as each entry reaches its own idle time', function () {
    jasmine.clock().mockDate(new Date(2026, 11, 31, 23, 50));
    const xml = new DOMParser().parseFromString(
      '<meta><screensaver name="clock" delay="30" priority="20"/>' +
        '<screensaver name="black" delay="300" priority="10"/></meta>',
      'application/xml'
    );
    cv.Config.configSettings.screenSavers = Array.from(
      xml.documentElement.children, cv.ui.screensaver.Manager.parseScreenSaverConfig
    );
    manager.init();

    jasmine.clock().tick(29999);

    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(1);

    expect(manager.getActiveScreenSaver()).toBe('clock');
    jasmine.clock().tick(269999);

    expect(manager.getActiveScreenSaver()).toBe('clock');
    jasmine.clock().tick(1);

    expect(manager.getActiveScreenSaver()).toBe('black');
  });

  it('starts a zero-delay entry at midnight even after recent input', function () {
    jasmine.clock().mockDate(new Date(2026, 11, 31, 23, 59, 50));
    cv.Config.configSettings.screenSavers = [
      { name: 'clock', delay: 30, priority: 20 },
      { name: 'black', delay: 300, priority: 10 },
      { name: 'fireworks', delay: 0, priority: 0, from: '01-01T00:00', to: '01-01T00:05' }
    ];
    manager.init();

    jasmine.clock().tick(9999);
    window.dispatchEvent(new KeyboardEvent('keydown'));

    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(1);

    expect(manager.getActiveScreenSaver()).toBe('fireworks');

    // delay 0 means no waiting time: the entry is back right away
    window.dispatchEvent(new KeyboardEvent('keydown'));

    expect(manager.getActiveScreenSaver()).toBe('fireworks');
  });

  it('selects the configured screen saver with the highest priority', function () {
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'clock', priority: 100 },
        { name: 'slideshow', priority: 50, from: '12-24T20:00', to: '12-25T06:00' },
        { name: 'fireworks', priority: 10, from: '12-24T22:00', to: '12-24T23:00' }
      ]
    });

    const select = date => manager._selectConfiguredScreenSaver(date);

    expect(select(new Date(2026, 11, 24, 12, 0)).name).toBe('clock');
    expect(select(new Date(2026, 11, 24, 21, 0)).name).toBe('slideshow');
    expect(select(new Date(2026, 11, 24, 22, 30)).name).toBe('fireworks');
    expect(select(new Date(2026, 11, 25, 0, 0)).name).toBe('slideshow');
  });

  it('filters configured screen savers by client whitelist/blacklist', function () {
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'clock', priority: 100, whitelist: 'panel-*' },
        { name: 'black', priority: 10, whitelist: 'mobile-*' }
      ]
    });
    const select = () => manager._selectConfiguredScreenSaver(new Date(2026, 11, 24, 12, 0));

    cv.Config.clientID = 'panel-1';

    expect(select().name).toBe('clock');

    cv.Config.clientID = 'mobile-2';

    expect(select().name).toBe('black');

    cv.Config.clientID = 'other';

    expect(select()).toBeNull();

    // a filtered entry cannot be triggered manually on a non-matching client
    manager.trigger('clock');

    expect(manager.isVisible()).toBe(false);
  });

  it('actively shows a scheduled screen saver and falls back to the default', function () {
    jasmine.clock().mockDate(new Date(2026, 11, 24, 19, 59, 50));
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'clock', priority: 100 },
        { name: 'fireworks', priority: 10, from: '12-24T20:00', to: '12-24T20:01' }
      ]
    });

    jasmine.clock().tick(10000);

    expect(manager.isVisible()).toBe(true);
    expect(manager.getActiveScreenSaver()).toBe('fireworks');
    expect(document.querySelector('.cv-screensaver-fireworks')).not.toBeNull();

    jasmine.clock().tick(60000);

    expect(manager.isVisible()).toBe(true);
    expect(manager.getActiveScreenSaver()).toBe('clock');
  });

  it('handles schedule windows that wrap around the new year', function () {
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'clock', priority: 100 },
        { name: 'fireworks', priority: 10, from: '12-31T23:59', to: '01-01T00:05' }
      ]
    });

    const active = manager._selectConfiguredScreenSaver(new Date(2027, 0, 1, 0, 1));

    expect(active.name).toBe('fireworks');

    const inactive = manager._selectConfiguredScreenSaver(new Date(2026, 11, 31, 22, 0));

    expect(inactive.name).toBe('clock');
  });

  it('updates the visible saver when the schedule selects another entry with the same name', function () {
    jasmine.clock().mockDate(new Date(2020, 11, 24, 19, 59));
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'fireworks', priority: 100, message: 'Default' },
        {
          name: 'fireworks',
          priority: 10,
          from: '2020-12-24T20:00',
          to: '2020-12-24T20:01',
          message: 'Holiday'
        }
      ]
    });

    const message = () => document.querySelector('.cv-screensaver-fireworks-message').textContent;
    jasmine.clock().tick(45000);

    expect(message()).toBe('Default');
    jasmine.clock().tick(15000);

    expect(message()).toBe('Holiday');
    jasmine.clock().tick(60000);

    expect(message()).toBe('Default');
  });

  it('exposes an API to trigger a screen saver (future GA hook)', function () {
    manager.init({ idleTime: 45 });

    manager.trigger('fireworks');

    expect(manager.getActiveScreenSaver()).toBe('fireworks');

    manager.setActiveScreenSaver('clock');

    expect(manager.getActiveScreenSaver()).toBe('clock');
  });

  it('allows registering additional screen savers', function () {
    /**
     *
     */
    function FakeSaver() {}
    FakeSaver.prototype.init = function () {};
    FakeSaver.prototype.show = function (container) {
      this.element = document.createElement('div');
      this.element.className = 'fake-saver';
      container.appendChild(this.element);
    };
    FakeSaver.prototype.hide = function () {};
    FakeSaver.prototype.destroy = function () {};
    FakeSaver.prototype.shouldBlendIn = function () {
      return true;
    };

    manager.init({ idleTime: 45 });
    manager.registerScreenSaver('fake', FakeSaver);

    expect(manager.getRegisteredScreenSavers()).toContain('fake');

    manager.trigger('fake');

    expect(manager.getActiveScreenSaver()).toBe('fake');
    expect(document.querySelector('.fake-saver')).not.toBeNull();
  });

  it('passes the message attribute separately from saver options', function () {
    const xml = new DOMParser().parseFromString(
      '<screensaver name="fireworks" message="Happy Birthday" options="message=Ignored"/>',
      'application/xml'
    );
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [cv.ui.screensaver.Manager.parseScreenSaverConfig(xml.documentElement)]
    });

    manager.trigger('fireworks');

    expect(document.querySelector('.cv-screensaver-fireworks-message').textContent).toBe('Happy Birthday');
    expect(getComputedStyle(document.getElementById('cv-screensaver-overlay')).backgroundColor).toBe(
      'rgba(0, 0, 0, 0)'
    );
  });

  it('runs a countdown before the time window and starts the saver at the from time', function () {
    jasmine.clock().mockDate(new Date(2026, 11, 31, 23, 59, 50));
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'clock', priority: 100 },
        { name: 'fireworks', priority: 0, from: '01-01T00:00', to: '01-01T00:05', countdown: 10, delay: 0 }
      ]
    });

    expect(manager.isVisible()).toBe(true);
    expect(document.querySelector('.cv-screensaver-countdown')?.textContent).toBe('10');
    expect(document.querySelector('.cv-screensaver-fireworks')).toBeNull();

    jasmine.clock().tick(4000);

    expect(document.querySelector('.cv-screensaver-countdown')?.textContent).toBe('6');

    jasmine.clock().tick(6000);

    expect(document.querySelector('.cv-screensaver-countdown')).toBeNull();
    expect(document.querySelector('.cv-screensaver-fireworks')).not.toBeNull();
    expect(manager.getActiveScreenSaver()).toBe('fireworks');
  });

  it('shows a scheduled saver immediately when its window is already open', function () {
    jasmine.clock().mockDate(new Date(2027, 0, 1, 0, 1));
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'fireworks', priority: 0, from: '01-01T00:00', to: '01-01T00:05', countdown: 10 }
      ]
    });

    expect(document.querySelector('.cv-screensaver-countdown')).toBeNull();
    expect(document.querySelector('.cv-screensaver-fireworks')).not.toBeNull();
    expect(manager.getActiveScreenSaver()).toBe('fireworks');
  });

  it('supports daily HH:mm time windows', function () {
    jasmine.clock().mockDate(new Date(2026, 11, 9, 18, 4, 50));
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'clock', priority: 100 },
        { name: 'fireworks', priority: 0, from: '18:05', to: '19:05', countdown: 10, delay: 0 }
      ]
    });

    expect(document.querySelector('.cv-screensaver-countdown')?.textContent).toBe('10');

    jasmine.clock().tick(10000);

    expect(document.querySelector('.cv-screensaver-countdown')).toBeNull();
    expect(document.querySelector('.cv-screensaver-fireworks')).not.toBeNull();
  });

  it('starts a scheduled countdown regardless of the idle delay', function () {
    jasmine.clock().mockDate(new Date(2026, 11, 9, 18, 4, 50));
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'fireworks', priority: 0, from: '18:05', to: '19:05', countdown: 10, delay: 600 }
      ]
    });

    expect(document.querySelector('.cv-screensaver-countdown')?.textContent).toBe('10');
  });

  it('respects the idle delay when re-starting within a time window', function () {
    jasmine.clock().mockDate(new Date(2026, 11, 9, 18, 4, 50));
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'fireworks', priority: 0, from: '18:05', to: '19:05', countdown: 10, delay: 15 }
      ]
    });

    // the countdown ends at the window start, the saver still waits for its
    // delay after the last input
    jasmine.clock().tick(10000);

    expect(manager.isVisible()).toBe(false);

    jasmine.clock().tick(5000);

    expect(manager.getActiveScreenSaver()).toBe('fireworks');

    manager.hide();

    expect(manager.isVisible()).toBe(false);

    jasmine.clock().tick(14000);

    expect(manager.isVisible()).toBe(false);

    jasmine.clock().tick(2000);

    expect(manager.isVisible()).toBe(true);
    expect(manager.getActiveScreenSaver()).toBe('fireworks');
  });

  it('waits for the idle delay when loading inside an open window', function () {
    jasmine.clock().mockDate(new Date(2026, 11, 9, 18, 30, 0));
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'fireworks', priority: 0, from: '18:05', to: '19:05', countdown: 10, delay: 15 }
      ]
    });

    // `from` already passed when the Visu loaded, so it must not trigger now
    expect(manager.isVisible()).toBe(false);

    jasmine.clock().tick(14000);

    expect(manager.isVisible()).toBe(false);

    jasmine.clock().tick(2000);

    expect(manager.isVisible()).toBe(true);
    expect(manager.getActiveScreenSaver()).toBe('fireworks');
  });

  it('blends in by default and exposes the saver name for designs', function () {
    manager.init({ idleTime: 45 });

    manager.show();

    const overlay = document.querySelector('#cv-screensaver-overlay');

    expect(overlay.getAttribute('data-screensaver')).toBe('clock');
    expect(overlay).not.toHaveClass('no-blend');
  });

  it('covers the notification center badge with the screen saver', function () {
    const center = document.createElement('div');
    center.id = 'notification-center';
    center.style.left = '100px';
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = '1';
    center.appendChild(badge);
    document.body.appendChild(center);

    try {
      const { left, top } = badge.getBoundingClientRect();

      expect(document.elementFromPoint(left + 25, top + 25)).toBe(badge);
      manager.init({ idleTime: 45 });
      manager.trigger('black');

      expect(document.elementFromPoint(left + 25, top + 25).closest('.cv-screensaver-overlay')).not.toBeNull();
    } finally {
      center.remove();
    }
  });

  it('leaves the visu visible behind the snowfall', function () {
    manager.init({ idleTime: 45 });
    manager.trigger('snowfall');

    const overlay = document.getElementById('cv-screensaver-overlay');

    expect(getComputedStyle(overlay).backgroundColor).toBe('rgba(0, 0, 0, 0.24)');
    expect(getComputedStyle(overlay).cursor).not.toBe('none');
  });

  it('lets a screen saver opt out of the blend-in', function () {
    /**
     *
     */
    function NoBlendSaver() {}
    NoBlendSaver.prototype.init = function () {};
    NoBlendSaver.prototype.show = function (container) {
      container.appendChild(document.createElement('div'));
    };
    NoBlendSaver.prototype.hide = function () {};
    NoBlendSaver.prototype.destroy = function () {};
    NoBlendSaver.prototype.shouldBlendIn = function () {
      return false;
    };

    manager.init({ idleTime: 45 });
    manager.registerScreenSaver('noblend', NoBlendSaver);
    manager.trigger('noblend');

    const overlay = document.querySelector('#cv-screensaver-overlay');

    expect(overlay).toHaveClass('no-blend');
    expect(overlay).toHaveClass('cv-screensaver-visible');
  });

  it('can show the black and snowfall savers', function () {
    manager.init({ idleTime: 45 });

    manager.trigger('black');

    expect(manager.getActiveScreenSaver()).toBe('black');
    expect(document.querySelector('.cv-screensaver-black')).not.toBeNull();

    manager.trigger('snowfall');

    expect(manager.getActiveScreenSaver()).toBe('snowfall');
    expect(document.querySelector('.cv-screensaver-snowfall')).not.toBeNull();
  });

  it('shows a slideshow from an explicit image list', function () {
    manager.init({
      idleTime: 45,
      configuredScreenSavers: [
        { name: 'slideshow', priority: 0, options: { images: 'a.jpg,b.jpg,c.jpg', delay: 5, transition: 'hard' } }
      ]
    });

    manager.trigger('slideshow');

    expect(manager.getActiveScreenSaver()).toBe('slideshow');
    const root = document.querySelector('.cv-screensaver-slideshow');

    expect(root).not.toBeNull();
    expect(root).toHaveClass('hard');
    const slides = root.querySelectorAll('.cv-screensaver-slide');

    expect(slides.length).toBe(2);
    expect(['a.jpg', 'b.jpg', 'c.jpg']).toContain(slides[0].getAttribute('src'));
  });

  it('wakes on pointerdown and consumes the following tap', function () {
    manager.init({ idleTime: 45 });
    manager.show();

    const down = new Event('pointerdown', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(down);

    expect(manager.isVisible()).toBe(false);
    expect(down.defaultPrevented).toBe(true);

    const click = new Event('click', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
  });

  it('wakes on keydown and consumes the key', function () {
    manager.init({ idleTime: 45 });
    manager.show();

    const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);

    expect(manager.isVisible()).toBe(false);
    expect(event.defaultPrevented).toBe(true);
  });

  it('wakes on keyboard shortcuts without swallowing them', function () {
    manager.init({ idleTime: 45 });
    manager.show();

    const event = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);

    expect(manager.isVisible()).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  });

  it('cleans up its DOM and listeners when destroyed', function () {
    manager.init({ idleTime: 45, values: '1/2/3' });
    manager.show();

    manager.destroy();

    expect(manager.isVisible()).toBe(false);
    expect(manager.isEnabled()).toBe(false);
    expect(document.querySelector('#cv-screensaver-overlay')).toBeNull();
    expect(document.body.classList.contains('cv-screensaver-active')).toBe(false);
  });

  it('waits the configured delay again after a dismissal', function () {
    manager.init({
      idleTime: 5,
      configuredScreenSavers: [{ name: 'snowfall', priority: 0, delay: 30 }]
    });

    // the manager idle time (5 s) does not replace the saver's own delay
    jasmine.clock().tick(5000);
    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(24999);
    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(1);
    expect(manager.isVisible()).toBe(true);
    expect(manager.getActiveScreenSaver()).toBe('snowfall');

    // a dismissal waits the same delay again
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(29999);
    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(1);
    expect(manager.isVisible()).toBe(true);

    // user activity restarts the wait
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(10000);
    document.body.dispatchEvent(new Event('mousemove', { bubbles: true }));
    jasmine.clock().tick(29999);
    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(1);
    expect(manager.isVisible()).toBe(true);
    expect(manager.getActiveScreenSaver()).toBe('snowfall');
  });

  it('waits the configured delay for the first and repeated display inside a time window', function () {
    jasmine.clock().mockDate(new Date(2026, 11, 7, 21, 59, 50));
    manager.init({
      idleTime: 5,
      configuredScreenSavers: [{ name: 'snowfall', priority: 0, from: '22:00', to: '06:00', delay: 30 }]
    });

    // the window opens at 22:00, but the last input was at 21:59:50
    jasmine.clock().tick(11000); // 22:00:01
    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(18999); // 22:00:19.999
    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(1); // 22:00:20 -> 30 s without input
    expect(manager.isVisible()).toBe(true);
    expect(manager.getActiveScreenSaver()).toBe('snowfall');

    // a dismissal waits the same delay again
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(29999);
    expect(manager.isVisible()).toBe(false);
    jasmine.clock().tick(1);
    expect(manager.isVisible()).toBe(true);
    expect(manager.getActiveScreenSaver()).toBe('snowfall');

    // the end of the window hides the saver
    jasmine.clock().tick(8 * 3600 * 1000 - 50000);
    expect(manager.isVisible()).toBe(false);
  });
});
