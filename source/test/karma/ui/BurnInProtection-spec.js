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
    cv.Config.burnInInterval = null;
    cv.Config.burnInRadius = null;
    cv.Config.burnInRespectReducedMotion = null;
    cv.Config.burnInTarget = null;
    cv.Config.burnInWhitelist = null;
    cv.Config.burnInBlacklist = null;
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

  it('shifts the configured visu content element', function () {
    burnIn.init({
      enabled: true,
      interval: 120,
      radius: 2,
      respectReducedMotion: false,
      targetSelector: '#cv-test-main'
    });

    expect(burnIn.isEnabled()).toBe(true);
    expect(burnIn.isActive()).toBe(true);
    expect(burnIn.getTarget()).toBe(target);
    expect(burnIn.getInterval()).toBe(120000);
    expect(burnIn.getRadius()).toBe(2);
    expect(burnIn.getPixelShift().isActive()).toBe(true);
  });

  it('detaches from the visu content when destroyed', function () {
    burnIn.init({ enabled: true, targetSelector: '#cv-test-main' });
    expect(burnIn.isActive()).toBe(true);

    burnIn.destroy();

    expect(burnIn.isActive()).toBe(false);
    expect(target.style.transform).toBe('');
  });
});
