/* BurnInProtection-spec.js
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
 * OLED burn-in protection applies to the visu content (not the screen savers).
 */
describe('testing the OLED burn-in protection of the visu content', function () {
  let burnIn;
  let target;

  const resetConfig = function () {
    const settings = cv.Config.configSettings;
    cv.Config.burnIn = null;
    settings.burnIn = undefined;
    settings.burnInInterval = undefined;
    settings.burnInRadius = undefined;
    settings.burnInRespectReducedMotion = undefined;
    settings.burnInTarget = undefined;
    settings.burnInWhitelist = undefined;
    settings.burnInBlacklist = undefined;
  };

  beforeEach(function () {
    burnIn = cv.ui.BurnInProtection.getInstance();
    burnIn.destroy();
    resetConfig();
    cv.Config.clientID = null;
    target = document.createElement('div');
    target.id = 'cv-test-main';
    document.body.appendChild(target);
  });

  afterEach(function () {
    burnIn.destroy();
    resetConfig();
    cv.Config.clientID = null;
    target.remove();
  });

  it('parses a <burn-in> element including the target', function () {
    const xml = new DOMParser().parseFromString(
      '<pages><meta><burn-in enabled="true" interval="120" radius="2" ' +
        'respect-reduced-motion="false" target="#foo"/></meta><page/></pages>',
      'application/xml'
    );

    const config = cv.ui.BurnInProtection.parseConfig(xml.querySelector('burn-in'));

    expect(config.burnIn).toBe(true);
    expect(config.burnInInterval).toBe(120);
    expect(config.burnInRadius).toBe(2);
    expect(config.burnInRespectReducedMotion).toBe(false);
    expect(config.burnInTarget).toBe('#foo');
  });

  it('respects the client whitelist/blacklist', function () {
    cv.Config.clientID = 'mobile-1';

    burnIn.init({ enabled: true, targetSelector: '#cv-test-main', whitelist: 'panel-*' });
    expect(burnIn.isActive()).toBe(false);

    burnIn.init({ enabled: true, targetSelector: '#cv-test-main', whitelist: 'mobile-*' });
    expect(burnIn.isActive()).toBe(true);

    burnIn.init({ enabled: true, targetSelector: '#cv-test-main', blacklist: 'mobile-*' });
    expect(burnIn.isActive()).toBe(false);
  });

  it('stays disabled when it is not configured', function () {
    burnIn.init();

    expect(burnIn.isEnabled()).toBe(false);
    expect(burnIn.isActive()).toBe(false);
    expect(burnIn.getTarget()).toBeNull();
  });

  it('uses the URL switch for this client and keeps the configured shift settings', function () {
    cv.Config.clientID = 'panel';
    Object.assign(cv.Config.configSettings, {
      burnIn: true,
      burnInBlacklist: 'panel',
      burnInInterval: 2,
      burnInRadius: 3,
      burnInTarget: '#cv-test-main'
    });
    burnIn.init();
    expect(burnIn.isActive()).toBe(false);

    cv.Config.burnIn = true;
    burnIn.init({ enabled: false });
    expect(burnIn.isActive()).toBe(true);
    expect(burnIn.getInterval()).toBe(2000);
    expect(burnIn.getRadius()).toBe(3);

    cv.Config.burnIn = false;
    burnIn.init({ enabled: true });
    expect(burnIn.isActive()).toBe(false);
  });

  it('shifts the configured visu content element', function () {
    const xml = new DOMParser().parseFromString(
      '<burn-in interval="2" radius="2" respect-reduced-motion="false" target="#cv-test-main"/>',
      'application/xml'
    );
    Object.assign(cv.Config.configSettings, cv.ui.BurnInProtection.parseConfig(xml.documentElement));
    const timer = spyOn(window, 'setInterval').and.callThrough();
    burnIn.init();

    expect(burnIn.isEnabled()).toBe(true);
    expect(burnIn.isActive()).toBe(true);
    expect(burnIn.getTarget()).toBe(target);
    expect(burnIn.getInterval()).toBe(2000);
    expect(burnIn.getRadius()).toBe(2);
    expect(burnIn.getPixelShift().isActive()).toBe(true);
    expect(timer).toHaveBeenCalledWith(jasmine.any(Function), 2000);
    timer.calls.mostRecent().args[0]();
    expect(target.style.transform).toBe('translate(1px, 0px)');
  });

  it('insets and shifts the whole viewport by default', function () {
    const header = document.createElement('header');
    const footer = document.createElement('footer');
    const scrollArea = document.createElement('main');
    header.style.cssText = 'position: fixed; top: 0; left: 0';
    footer.style.cssText = 'position: fixed; bottom: 0; right: 0';
    scrollArea.style.cssText = 'width: 40px; height: 40px; overflow: scroll';
    document.body.append(header, scrollArea, footer);

    try {
      burnIn.init({ enabled: true, radius: 4, respectReducedMotion: false });
      expect(burnIn.getTarget()).toBe(document.body);
      const viewport = document.documentElement;
      const body = document.body.getBoundingClientRect();
      expect(body.left).toBe(4);
      expect(body.top).toBe(4);
      expect(body.width).toBe(viewport.clientWidth - 8);
      expect(body.height).toBe(viewport.clientHeight - 8);
      expect(getComputedStyle(viewport).backgroundColor).toBe('rgb(0, 0, 0)');

      const before = [header, scrollArea, footer].map(element => element.getBoundingClientRect());
      burnIn.getPixelShift()?.rotate();
      [header, scrollArea, footer].forEach((element, index) => {
        expect(element.getBoundingClientRect().left).toBe(before[index].left + 1);
        expect(element.getBoundingClientRect().top).toBe(before[index].top);
      });

      burnIn.destroy();
      expect(viewport.classList.contains('cv-burn-in-viewport')).toBe(false);
      expect(document.body.style.transform).toBe('');
    } finally {
      header.remove();
      footer.remove();
      scrollArea.remove();
    }
  });

  it('detaches from the visu content when destroyed', function () {
    burnIn.init({ enabled: true, targetSelector: '#cv-test-main' });
    expect(burnIn.isActive()).toBe(true);

    burnIn.destroy();

    expect(burnIn.isActive()).toBe(false);
    expect(target.style.transform).toBe('');
  });

  it('stops the previous timer when reinitialized', function () {
    const timer = spyOn(window, 'setInterval').and.callThrough();
    const clearTimer = spyOn(window, 'clearInterval').and.callThrough();
    burnIn.init({ enabled: true, interval: 2, targetSelector: '#cv-test-main' });
    const previousTimer = timer.calls.mostRecent().returnValue;

    burnIn.init({ enabled: true, interval: 3, targetSelector: '#cv-test-main' });

    expect(clearTimer).toHaveBeenCalledWith(previousTimer);
    expect(timer).toHaveBeenCalledWith(jasmine.any(Function), 3000);
    // Keep the test isolated even on implementations that leak the old timer.
    window.clearInterval(previousTimer);
  });

  it('suspends the viewport shift until the screen saver closes', function () {
    const manager = cv.ui.screensaver.Manager.getInstance();
    try {
      burnIn.init({ enabled: true, radius: 4, respectReducedMotion: false });
      burnIn.getPixelShift().rotate();
      expect(document.body.style.transform).toBe('translate(1px, 0px)');

      manager.init({ idleTime: 45 });
      manager.trigger('black');
      expect(burnIn.isActive()).toBe(false);
      expect(document.documentElement.classList.contains('cv-burn-in-viewport')).toBe(false);
      expect(document.body.style.transform).toBe('');

      manager.hide();
      expect(burnIn.isActive()).toBe(true);
      expect(document.documentElement.classList.contains('cv-burn-in-viewport')).toBe(true);
    } finally {
      manager.destroy();
    }
  });
});
