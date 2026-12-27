/* TemplateEngine-spec.js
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
 * Unit tests for the templateengine
 *
 * @author Tobias Bräutigam
 * @since 2016
 */
describe('just checking', function () {
  it('should be a singleton TemplateEngine object', function () {
    var engine1 = cv.TemplateEngine.getInstance();
    var engine2 = cv.TemplateEngine.getInstance();

    expect(engine1.classname).toEqual('cv.TemplateEngine');
    expect(engine1).toEqual(engine2);
  });
});

describe('testing the setup by the TemplateEngine', () => {
  const configKeys = ['clientDesign', 'clientStructure', 'configSettings', 'testMode', 'enableCache', 'loadedStructure'];
  let engine;
  let saved;
  let controller;
  let oldController;

  const parse = xml => new DOMParser().parseFromString(xml, 'text/xml');

  beforeEach(function () {
    saved = configKeys.map(key => cv.Config[key]);
    cv.Config.configSettings = Object.assign({}, cv.Config.configSettings, { clientDesign: '', structure: '' });
    Object.assign(cv.Config, { clientDesign: '', clientStructure: '', testMode: false });
    controller = {
      parseBackendSettings: jasmine.createSpy('parseBackendSettings').and.returnValue(false),
      parseSettings: jasmine.createSpy('parseSettings'),
      preParse: jasmine.createSpy('preParse').and.resolveTo(),
      createUI: jasmine.createSpy('createUI'),
      doScreenSave: jasmine.createSpy('doScreenSave'),
      getCurrentPage: () => null
    };
    oldController = cv.Application.structureController;
    cv.Application.structureController = controller;
    engine = this.createSingleton(cv.TemplateEngine);
  });

  afterEach(() => {
    engine.dispose();
    configKeys.forEach((key, i) => (cv.Config[key] = saved[i]));
    cv.Application.structureController = oldController;
    document.documentElement.removeAttribute('data-design');
  });

  describe('for a config', () => {
    let loader;

    const load = xml => {
      engine.setConfigSource(parse(xml));
      return engine.parse();
    };

    beforeEach(function () {
      loader = this.createSingleton(cv.util.ScriptLoader);
      spyOn(cv.util.ScriptLoader, 'getInstance').and.returnValue(loader);
      spyOn(loader, 'addStyles');
      spyOn(loader, 'addScripts');
      spyOn(engine, 'loadParts').and.resolveTo();
      spyOn(engine, 'generateManifest');
      spyOn(cv.io.BackendConnections, 'initBackendClients');
    });

    afterEach(() => loader.dispose());

    it('should detect the structure and the design', async () => {
      const getResult = async xml => {
        Object.assign(cv.Config.configSettings, { structure: '', clientDesign: '' });
        engine.loadParts.calls.reset();
        await load(xml);
        return [cv.Config.getDesignPath(), ...engine.loadParts.calls.allArgs().flat(2)];
      };

      expect(await getResult('<pages design="metal"/>')).toEqual(['designs/pure/metal', 'structure-pure']);
      expect(await getResult('<pages/>')).toEqual(['designs/pure/pure', 'structure-pure']);
      expect(await getResult('<config/>')).toEqual(['designs/tile/tile', 'structure-tile']);
      expect(await getResult('<config design="own"/>')).toEqual(['designs/tile/own', 'structure-tile']);
      expect(await getResult('<other design="tile"/>')).toEqual(['designs/tile/tile', 'structure-tile']);
      cv.Config.clientDesign = 'pitchblack';
      cv.Config.clientStructure = 'pure';

      expect(await getResult('<pages design="metal"/>')).toEqual(['designs/pure/pitchblack', 'structure-pure']);
    });

    it('should prepare everything for the design', async () => {
      await load('<pages design="metal"/>');
      const { scriptsToLoad, stylesToLoad } = cv.Config.configSettings;

      expect(document.documentElement.getAttribute('data-design')).toBe('metal');
      expect(scriptsToLoad).toEqual(['designs/pure/metal/design_setup.js']);
      expect(stylesToLoad.map(style => style.uri || style)).toEqual([
        'designs/pure/metal/basic.css',
        'designs/pure/metal/mobile.css',
        'designs/pure/metal/custom.css'
      ]);

      expect(controller.parseSettings).toHaveBeenCalledTimes(1);
      expect(controller.preParse).toHaveBeenCalledTimes(1);
      loader.fireEvent('stylesLoaded');

      expect(engine.generateManifest).toHaveBeenCalledTimes(1);
    });

    it('should only create the backends of structures that do not do that on their own', async () => {
      await load('<config/>');

      expect(cv.io.BackendConnections.initBackendClients).not.toHaveBeenCalled();
      controller.parseBackendSettings.and.returnValue(true);
      await load('<pages/>');

      expect(cv.io.BackendConnections.initBackendClients).toHaveBeenCalledTimes(1);
    });

    it('should use the default design when the one of the config does not exist', async () => {
      spyOn(engine, 'error');
      await load('<pages design="own"/>');
      loader._onFailed(new qx.event.type.Data().init({ script: 'designs/pure/own/design_setup.js?123' }));

      expect(loader.addScripts).toHaveBeenCalledOnceWith('designs/pure/pure/design_setup.js');
      expect(loader.addStyles.calls.mostRecent().args[0][0]).toBe('designs/pure/pure/basic.css');
    });

    it('should show an error when the structure cannot be loaded', async () => {
      const dispatch = spyOn(cv.core.notifications.Router, 'dispatchMessage');
      engine.loadParts.and.rejectWith(new Error('test'));

      await expectAsync(load('<pages/>')).toBeRejected();
      expect(dispatch).toHaveBeenCalledTimes(1);
      expect(dispatch.calls.mostRecent().args[1].message).toContain('test');
      expect(controller.parseSettings).not.toHaveBeenCalled();
    });
  });

  it('should only create a hash of the config for the cache', () => {
    cv.Config.enableCache = false;
    engine.setConfigSource(parse('<pages/>'));

    expect(engine.getConfigHash()).toBeNull();
    cv.Config.enableCache = true;
    engine.setConfigSource(parse('<pages design="metal"/>'));

    expect(engine.getConfigHash()).toEqual(jasmine.any(Number));
  });

  it('should create the visu when everything has been loaded', () => {
    spyOn(engine, 'startScreensaver');
    const xml = parse('<pages/>');
    engine.setConfigSource(xml);
    engine.setPartsLoaded(true);

    expect(controller.createUI).not.toHaveBeenCalled();
    engine.setScriptsLoaded(true);

    expect(controller.createUI).toHaveBeenCalledOnceWith(xml);
    expect(engine.getConfigSource()).toBeNull();
    expect(engine.startScreensaver).toHaveBeenCalledTimes(1);
  });

  it('should wait for the DOM', () => {
    spyOn(cv.io.BackendConnections, 'initSystemBackend');
    const callback = jasmine.createSpy('callback');
    const context = {};
    engine.executeWhenDomFinished(callback, context, 1, 2);

    expect(callback).not.toHaveBeenCalled();
    engine.setDomFinished(true);

    expect(callback).toHaveBeenCalledOnceWith(1, 2);
    expect(callback.calls.mostRecent().object).toBe(context);
    engine.executeWhenDomFinished(callback, context, 3);

    expect(callback.calls.mostRecent().args).toEqual([3]);
  });

  it('should start the screensaver', () => {
    cv.Config.configSettings.screensave_time = null;
    engine.startScreensaver();

    expect(engine.screensave).toBeUndefined();
    cv.Config.configSettings.screensave_time = 60;
    engine.startScreensaver();
    try {
      expect(engine.screensave.getInterval()).toBe(60000);
      expect(engine.screensave.isEnabled()).toBeTrue();
      engine.screensave.fireEvent('interval');

      expect(controller.doScreenSave).toHaveBeenCalledTimes(1);
    } finally {
      qx.event.Registration.removeListener(window, 'useraction', engine.screensave.restart, engine.screensave);
      engine.screensave.dispose();
    }
  });

  it('should highlight one widget', () => {
    document.body.innerHTML = '<div id="a"></div><div id="b"></div>';
    const [a, b] = document.body.children;
    engine.setHighlightedWidget('#a');

    expect(a).toHaveClass('highlightedWidget');
    engine.setHighlightedWidget('#b');

    expect(a).not.toHaveClass('highlightedWidget');
    expect(b).toHaveClass('highlightedWidget');
    engine.setHighlightedWidget('#c');
    engine.setHighlightedWidget(null);

    expect(b).not.toHaveClass('highlightedWidget');
  });

  it('should describe the web application', async () => {
    const link = document.createElement('link');
    link.id = 'app-manifest';
    document.body.appendChild(link);
    document.body.style.backgroundColor = 'rgb(1, 2, 3)';
    const defaults = JSON.stringify(cv.Config.defaultManifest);
    let blob;
    spyOn(URL, 'createObjectURL').and.callFake(object => {
      blob = object;
      return 'blob:cvtest';
    });
    try {
      engine.generateManifest();
      engine.generateManifest();
      const manifest = JSON.parse(await blob.text());

      expect(link.getAttribute('href')).toBe('blob:cvtest');
      expect(document.querySelector('#app-theme-color').getAttribute('content')).toBe('rgb(1, 2, 3)');
      expect(manifest.theme_color).toBe('rgb(1, 2, 3)');
      expect(manifest.start_url).toBe(window.location.origin + window.location.pathname + window.location.search);
      expect(manifest.icons[0].src.match(/http/g).length).toBe(1);
      expect(manifest.icons[0].src).toMatch(/\/resource\/icons\/comet_webapp_icon_android_36\.png$/);
      expect(JSON.stringify(cv.Config.defaultManifest)).toBe(defaults);
    } finally {
      document.body.style.backgroundColor = '';
      cv.Config.defaultManifest = JSON.parse(defaults);
      document.querySelector('#app-theme-color').remove();
    }
  });
});

describe('TemplateEngine.loadParts', function () {
  let originalTimeout;

  beforeEach(function () {
    originalTimeout = cv.Config.timeoutStructureLoad;
  });

  afterEach(function () {
    cv.Config.timeoutStructureLoad = originalTimeout;
  });

  it('does not reject a part load that completes before the safety timeout', async function () {
    const engine = cv.TemplateEngine.getInstance();
    let completePart;
    spyOn(qx.io.PartLoader, 'require').and.callFake(function (parts, callback, context) {
      if (parts.includes('test-slow-part')) {
        completePart = () => callback.call(context, ['complete']);
      }
    });

    const promise = engine.loadParts(['test-slow-part']);
    // The part completes before the configured safety timeout and must not
    // have failed the startup.
    await new Promise(resolve => setTimeout(resolve, 2500));
    expect(completePart).toBeDefined();
    completePart();

    await expectAsync(promise).toBeResolved();
  });

  it('rejects immediately when the part loader reports an error', async function () {
    const engine = cv.TemplateEngine.getInstance();
    spyOn(qx.io.PartLoader, 'require').and.callFake(function () {});

    const promise = engine.loadParts(['structure-pure']);
    qx.io.PartLoader.getInstance().fireDataEvent('partLoadingError', 'structure-pure');

    await expectAsync(promise).toBeRejectedWithError(/Failed to load part "structure-pure"/);
  });

  it('reports which part timed out', async function () {
    const engine = cv.TemplateEngine.getInstance();
    spyOn(qx.io.PartLoader, 'require').and.callFake(function () {});
    cv.Config.timeoutStructureLoad = 50;

    const promise = engine.loadParts(['test-timeout-part']);

    await expectAsync(promise).toBeRejectedWithError(/Timeout while loading part\(s\): test-timeout-part/);
  });
});
