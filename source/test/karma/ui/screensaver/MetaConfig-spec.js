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

describe('testing the screen saver meta configuration', function () {
  it('reads screen savers and burn-in from Pure meta settings', function () {
    const xml = new DOMParser().parseFromString(
      '<pages design="pure"><meta>' +
        '<screensaver name="clock" delay="45"/>' +
        '<screensaver name="fireworks" priority="10"/>' +
        '<burn-in interval="120" radius="2"/>' +
        '</meta><page/></pages>',
      'application/xml'
    );
    const settings = cv.Config.configSettings;
    cv.Config.configSettings = {};
    try {
      cv.ui.structure.pure.Controller.getInstance().parseSettings(xml);

      expect(cv.Config.configSettings.screenSavers.map(entry => entry.name)).toEqual(['clock', 'fireworks']);
      expect(cv.Config.configSettings.screenSavers[0].delay).toBe(45);
      expect(cv.Config.configSettings.burnIn.interval).toBe(120);
      expect(cv.Config.configSettings.burnIn.radius).toBe(2);
    } finally {
      cv.Config.configSettings = settings;
    }
  });

  describe('in Tile', function () {
    let container;
    let engine;
    let manager;
    let burnIn;
    let oldDomFinished;
    let oldScreenSaverOverride;
    let oldBurnInOverride;

    function attachConfig() {
      const xml = new DOMParser().parseFromString(
        '<config xmlns="http://www.w3.org/1999/xhtml"><cv-meta>' +
          '<cv-screensaver name="clock" priority="5" delay="45"/>' +
          '<cv-screensaver name="black" priority="10" delay="60">' +
            '<cv-address target="trigger" mode="read" backend="tile-meta-test">tile-saver-trigger</cv-address>' +
          '</cv-screensaver>' +
          '<cv-burn-in interval="120" radius="2" respect-reduced-motion="false" target="#tile-meta-target"/>' +
          '</cv-meta><main id="tile-meta-target"/></config>',
        'application/xml'
      );
      container.append(...xml.documentElement.children);
      qx.event.message.Bus.dispatchByName('setup.dom.finished.before');
      engine.setDomFinished(true);
    }

    beforeEach(function () {
      engine = cv.TemplateEngine.getInstance();
      manager = cv.ui.screensaver.Manager.getInstance();
      burnIn = cv.ui.BurnInProtection.getInstance();
      oldDomFinished = engine.isDomFinished();
      oldScreenSaverOverride = cv.Config.screensaver;
      oldBurnInOverride = cv.Config.burnIn;
      cv.Config.screensaver = null;
      cv.Config.burnIn = null;
      engine.setDomFinished(false);
      container = document.createElement('div');
      document.body.appendChild(container);
    });

    afterEach(async function () {
      container.remove();
      await Promise.resolve();
      manager.destroy();
      burnIn.destroy();
      cv.Config.screensaver = oldScreenSaverOverride;
      cv.Config.burnIn = oldBurnInOverride;
      engine.setDomFinished(oldDomFinished);
    });

    it('starts connected components and releases them on removal', async function () {
      attachConfig();

      expect(manager.getConfiguredScreenSavers().map(entry => entry.name)).toEqual(['clock', 'black']);
      expect(manager.getConfiguredScreenSavers()[0].delay).toBe(45);
      const model = cv.data.Model.getInstance();
      expect(model.getAddresses('tile-meta-test')).toContain('tile-saver-trigger');
      model.onUpdate('tile-saver-trigger', 'ON', 'tile-meta-test');
      expect(manager.getActiveScreenSaver()).toBe('black');
      manager.hide(false);
      expect(burnIn.isActive()).toBe(true);
      expect(burnIn.getInterval()).toBe(120000);
      expect(burnIn.getRadius()).toBe(2);
      expect(burnIn.getTarget()).toBe(container.querySelector('main'));

      container.querySelector('cv-screensaver[name="black"]').remove();
      container.querySelector('cv-burn-in').remove();
      await Promise.resolve();

      expect(manager.getConfiguredScreenSavers().map(entry => entry.name)).toEqual(['clock']);
      model.onUpdate('tile-saver-trigger', 'ON', 'tile-meta-test');
      expect(manager.isVisible()).toBe(false);
      expect(burnIn.isActive()).toBe(false);
    });

    it('honors URL overrides that disable both features', function () {
      cv.Config.screensaver = false;
      cv.Config.burnIn = false;
      attachConfig();

      expect(manager.isEnabled()).toBe(false);
      expect(burnIn.isActive()).toBe(false);
    });
  });
});
