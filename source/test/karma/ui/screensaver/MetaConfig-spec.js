/* MetaConfig-spec.js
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
 * The screen saver configuration is not page related and therefore lives in
 * the meta section (<meta> for pure, <cv-meta> for tile). Burn-in protection
 * has its own element there.
 */
describe('testing the screen saver meta configuration', function () {
  it('finds multiple screensaver entries in the pure meta section', function () {
    const xml = new DOMParser().parseFromString(
      '<pages design="pure"><meta>' +
        '<screensaver name="clock" priority="0" standby="45"/>' +
        '<screensaver name="fireworks" priority="10" from="12-31T23:59" to="01-01T00:05"/>' +
        '</meta><page/></pages>',
      'application/xml'
    );

    const elements = cv.TemplateEngine.getInstance()._findScreensaverConfigs(xml.documentElement);

    expect(elements.length).toBe(2);
    expect(elements[0].getAttribute('name')).toBe('clock');
    expect(elements[1].getAttribute('priority')).toBe('10');
  });

  it('finds the screensaver entries in the tile cv-meta section', function () {
    const xml = new DOMParser().parseFromString(
      '<config><cv-meta><screensaver name="slideshow" priority="5"/></cv-meta><main/></config>',
      'application/xml'
    );

    const elements = cv.TemplateEngine.getInstance()._findScreensaverConfigs(xml.documentElement);

    expect(elements.length).toBe(1);
    expect(elements[0].getAttribute('name')).toBe('slideshow');
  });

  it('finds the independent burn-in element', function () {
    const xml = new DOMParser().parseFromString(
      '<pages design="pure"><meta><burn-in interval="120" radius="2"/></meta><page/></pages>',
      'application/xml'
    );

    const element = cv.TemplateEngine.getInstance()._findBurnInConfig(xml.documentElement);

    expect(element).not.toBeNull();
    expect(element.getAttribute('interval')).toBe('120');
  });

  it('returns empty results when nothing is configured', function () {
    const xml = new DOMParser().parseFromString('<pages design="pure"><meta/><page/></pages>', 'application/xml');
    const instance = cv.TemplateEngine.getInstance();

    expect(instance._findScreensaverConfigs(xml.documentElement)).toEqual([]);
    expect(instance._findBurnInConfig(xml.documentElement)).toBeNull();
  });

  it('configures screensaver and burn-in from the tile cv-meta section', function () {
    const xml = new DOMParser().parseFromString(
      '<config><cv-meta>' +
        '<screensaver name="clock" priority="5" standby="45" values="1/2/3:Outside"/>' +
        '<burn-in enabled="true" interval="120" radius="2" target="#test-main"/>' +
        '</cv-meta><main/></config>',
      'application/xml'
    );
    const instance = cv.TemplateEngine.getInstance();
    const manager = cv.ui.screensaver.Manager.getInstance();
    const burnIn = cv.ui.BurnInProtection.getInstance();
    const settings = cv.Config.configSettings;
    const entries = instance
      ._findScreensaverConfigs(xml.documentElement)
      .map(element => cv.ui.screensaver.Manager.parseScreenSaverConfig(element));

    const target = document.createElement('div');
    target.id = 'test-main';
    document.body.appendChild(target);

    manager.destroy();
    burnIn.destroy();
    settings.screenSavers = entries;
    settings.standbyTime = entries[0].standby;
    Object.assign(
      settings,
      cv.ui.BurnInProtection.parseConfig(instance._findBurnInConfig(xml.documentElement))
    );

    manager.init();
    burnIn.init();

    expect(manager.getIdleTime()).toBe(45);
    expect(manager.getConfiguredScreenSavers().length).toBe(1);
    // burn-in protects the visu content (here the explicit test target)
    expect(burnIn.isActive()).toBe(true);
    expect(burnIn.getInterval()).toBe(120000);
    expect(burnIn.getRadius()).toBe(2);
    expect(burnIn.getTarget()).toBe(target);

    manager.destroy();
    burnIn.destroy();
    target.remove();
    settings.screenSavers = undefined;
    settings.standbyTime = undefined;
    settings.burnIn = undefined;
    settings.burnInInterval = undefined;
    settings.burnInRadius = undefined;
    settings.burnInRespectReducedMotion = undefined;
    settings.burnInTarget = undefined;
  });
});
