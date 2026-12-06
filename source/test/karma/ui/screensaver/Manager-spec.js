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
    cv.Config.standbyTime = null;
    cv.Config.screensaver = null;
    cv.Config.screensaverValues = null;
    cv.Config.screensaverRules = null;
    cv.Config.screensaverBurnIn = null;
    cv.Config.configSettings.standbyTime = undefined;
    cv.Config.configSettings.screensaver = undefined;
    cv.Config.configSettings.screensaverValues = undefined;
    cv.Config.configSettings.screensaverRules = undefined;
    cv.Config.configSettings.screensaverBurnIn = undefined;
  };

  const cleanDom = function () {
    document.querySelectorAll('#cv-screensaver-overlay').forEach(elem => elem.remove());
    document.body.classList.remove('cv-screensaver-active');
  };

  beforeEach(function () {
    manager = cv.ui.screensaver.Manager.getInstance();
    manager.destroy();
    resetConfig();
    cleanDom();
  });

  afterEach(function () {
    manager.destroy();
    resetConfig();
    cleanDom();
  });

  it('parses value lists with and without labels', function () {
    const values = cv.ui.screensaver.Manager.parseValues('1/2/3:Outside, 1/2/4 ,1/2/5:Inside');

    expect(values.length).toBe(3);
    expect(values[0]).toEqual({ address: '1/2/3', label: 'Outside' });
    expect(values[1]).toEqual({ address: '1/2/4', label: '' });
    expect(values[2]).toEqual({ address: '1/2/5', label: 'Inside' });
  });

  it('parses schedule rules', function () {
    const rules = cv.ui.screensaver.Manager.parseRules(
      'fireworks@12-31T23:59..01-01T00:05; clock@2027-06-01T08:00..2027-06-01T09:00'
    );

    expect(rules.length).toBe(2);
    expect(rules[0]).toEqual({ name: 'fireworks', from: '12-31T23:59', to: '01-01T00:05' });
    expect(rules[1].name).toBe('clock');
    expect(rules[1].from).toBe('2027-06-01T08:00');
  });

  it('parses saver options', function () {
    const options = cv.ui.screensaver.Manager.parseOptions('directory=media/slides;delay=10;shuffle');

    expect(options.directory).toBe('media/slides');
    expect(options.delay).toBe('10');
    expect(options.shuffle).toBe(true);
  });

  it('parses a <screensaver> meta element', function () {
    const xml = new DOMParser().parseFromString(
      '<pages><meta><screensaver standby="45" default="black" values="1/2/3:Outside" ' +
        'rules="fireworks@12-31T23:59..01-01T00:05" burn-in="false" options="message=Hi"/>' +
        '</meta><page/></pages>',
      'application/xml'
    );

    const config = cv.ui.screensaver.Manager.parseConfig(xml.querySelector('screensaver'));

    expect(config.standbyTime).toBe(45);
    expect(config.screensaver).toBe('black');
    expect(config.screensaverValues).toBe('1/2/3:Outside');
    expect(config.screensaverRules).toContain('fireworks');
    expect(config.screensaverBurnIn).toBe(false);
    expect(config.screensaverOptions).toBe('message=Hi');
  });

  it('registers all built-in screen savers', function () {
    expect(manager.getRegisteredScreenSavers()).toEqual(
      jasmine.arrayContaining(['clock', 'black', 'slideshow', 'snowfall', 'fireworks'])
    );
  });

  it('is disabled when no idle time is configured', function () {
    manager.init({ idleTime: 0 });

    expect(manager.isEnabled()).toBe(false);
    manager.show();
    expect(manager.isVisible()).toBe(false);
    expect(document.querySelector('#cv-screensaver-overlay')).toBeNull();
  });

  it('reads the timeout from config settings and prefers URL overrides', function () {
    cv.Config.configSettings.standbyTime = 30;
    manager.init();
    expect(manager.getIdleTime()).toBe(30);

    manager.destroy();
    cv.Config.standbyTime = 60;
    manager.init();
    expect(manager.getIdleTime()).toBe(60);
  });

  it('shows the default clock screen saver with live values', function () {
    cv.data.Model.getInstance().onUpdate('1/2/3', '21.5');
    manager.init({ idleTime: 45, values: [{ address: '1/2/3', label: 'Outside' }] });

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

  it('shows the screen saver when the idle timer fires', function () {
    manager.init({ idleTime: 45 });

    manager._onIdle();

    expect(manager.isVisible()).toBe(true);
  });

  it('actively shows a scheduled screen saver and hides it again at the end', function () {
    manager.init({
      idleTime: 45,
      rules: [{ name: 'fireworks', from: '12-24T20:00', to: '12-25T06:00' }]
    });

    manager._onScheduleTick(new Date(2026, 11, 24, 21, 0));

    expect(manager.isVisible()).toBe(true);
    expect(manager.getActiveScreenSaver()).toBe('fireworks');
    expect(document.querySelector('.cv-screensaver-fireworks')).not.toBeNull();

    manager._onScheduleTick(new Date(2026, 11, 25, 7, 0));

    expect(manager.isVisible()).toBe(false);
  });

  it('handles schedule rules that wrap around the new year', function () {
    manager.init({
      idleTime: 45,
      rules: [{ name: 'fireworks', from: '12-31T23:59', to: '01-01T00:05' }]
    });

    const active = manager._findActiveRule(new Date(2027, 0, 1, 0, 1));
    expect(active).not.toBeNull();
    expect(active.name).toBe('fireworks');

    expect(manager._findActiveRule(new Date(2026, 11, 31, 22, 0))).toBeNull();
  });

  it('exposes an API to trigger a screen saver (future GA hook)', function () {
    manager.init({ idleTime: 45 });

    manager.trigger('fireworks');
    expect(manager.getActiveScreenSaver()).toBe('fireworks');

    manager.setActiveScreenSaver('clock');
    expect(manager.getActiveScreenSaver()).toBe('clock');
  });

  it('allows registering additional screen savers', function () {
    function FakeSaver() {}
    FakeSaver.prototype.init = function () {};
    FakeSaver.prototype.show = function (container) {
      this.element = document.createElement('div');
      this.element.className = 'fake-saver';
      container.appendChild(this.element);
    };
    FakeSaver.prototype.hide = function () {};
    FakeSaver.prototype.destroy = function () {};
    FakeSaver.prototype.getBurnInTarget = function () {
      return null;
    };

    manager.init({ idleTime: 45 });
    manager.registerScreenSaver('fake', FakeSaver);

    expect(manager.getRegisteredScreenSavers()).toContain('fake');

    manager.trigger('fake');

    expect(manager.getActiveScreenSaver()).toBe('fake');
    expect(document.querySelector('.fake-saver')).not.toBeNull();
  });

  it('passes saver specific options to the saver', function () {
    manager.init({ idleTime: 45, options: { message: 'Happy Birthday' } });

    manager.trigger('fireworks');

    expect(document.querySelector('.cv-screensaver-fireworks-message').textContent).toBe(
      'Happy Birthday'
    );
  });

  it('blends in by default and exposes the saver name for designs', function () {
    manager.init({ idleTime: 45 });

    manager.show();

    const overlay = document.querySelector('#cv-screensaver-overlay');
    expect(overlay.getAttribute('data-screensaver')).toBe('clock');
    expect(overlay).not.toHaveClass('no-blend');
  });

  it('lets a screen saver opt out of the blend-in', function () {
    function NoBlendSaver() {}
    NoBlendSaver.prototype.init = function () {};
    NoBlendSaver.prototype.show = function (container) {
      container.appendChild(document.createElement('div'));
    };
    NoBlendSaver.prototype.hide = function () {};
    NoBlendSaver.prototype.destroy = function () {};
    NoBlendSaver.prototype.getBurnInTarget = function () {
      return null;
    };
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
      options: { images: 'a.jpg,b.jpg,c.jpg', delay: 5, transition: 'hard' }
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
    manager.init({ idleTime: 45, values: [{ address: '1/2/3', label: '' }] });
    manager.show();

    manager.destroy();

    expect(manager.isVisible()).toBe(false);
    expect(manager.isEnabled()).toBe(false);
    expect(document.querySelector('#cv-screensaver-overlay')).toBeNull();
    expect(document.body.classList.contains('cv-screensaver-active')).toBe(false);
  });
});
