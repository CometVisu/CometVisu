/* Application-spec.js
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

describe('cv.Application backend environment check', function () {
  const key = 'cv.custom_visu_config_xsd_missing';
  let app;
  let success;
  let originalConfig;
  let ignored;

  beforeEach(function () {
    app = qx.core.Init.getApplication();
    originalConfig = {
      testMode: cv.Config.testMode,
      loadManager: cv.Config.loadManager,
      enableCache: cv.Config.enableCache
    };
    ignored = localStorage.getItem(key);
    localStorage.removeItem(key);
    cv.Config.testMode = false;
    cv.Config.loadManager = false;
    cv.Config.enableCache = true;

    const xhr = {
      set() {},
      addListenerOnce(event, callback) {
        if (event === 'success') {
          success = callback;
        }
      },
      addListener() {},
      send() {}
    };
    spyOn(qx.io.request, 'Xhr').and.returnValue(xhr);
    spyOn(app, 'setManagerChecked');
    spyOn(app, 'setServerHasPhpSupport');
    spyOn(app, 'setServerPhpVersion');
    spyOn(app, 'setServer');
    spyOn(cv.TemplateEngine.getInstance(), 'isDomFinished').and.returnValue(false);
    spyOn(cv.core.notifications.Router, 'dispatchMessage');
    spyOn(qx.event.message.Bus, 'subscribe');
  });

  afterEach(function () {
    Object.assign(cv.Config, originalConfig);
    if (ignored === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, ignored);
    }
  });

  const checkEnvironment = (missing, environment = {}) => {
    app._checkBackend();
    success({
      getTarget() {
        return {
          getResponse() {
            return {
              phpversion: '8.3.0',
              PHP_VERSION_ID: 80300,
              required_php_version: '>=8.0',
              SERVER_SOFTWARE: 'test',
              custom_visu_config_xsd_missing: missing,
              ...environment
            };
          }
        };
      }
    });
  };

  it('completes the backend check when the Sentry core bundle is blocked', function () {
    const originalSentry = window.Sentry;
    const originalSentryEnabled = cv.Config.sentryEnabled;
    window.Sentry = { rewriteFramesIntegration() {} };
    try {
      cv.Config.enableErrorReporting(true);
      checkEnvironment(false, {
        server_release: 'test',
        server_branch: 'develop',
        server_id: 'test-server'
      });

      expect(app.setManagerChecked).toHaveBeenCalledWith(true);
    } finally {
      window.Sentry = originalSentry;
      cv.Config.sentryEnabled = originalSentryEnabled;
    }
  });

  it('dispatches immediately when starting directly in the manager', function () {
    cv.Config.loadManager = true;
    checkEnvironment(true);

    expect(cv.core.notifications.Router.dispatchMessage).toHaveBeenCalledWith(
      'cv.info.custom_visu_config_xsd_missing', jasmine.objectContaining({target: 'popup'})
    );

    expect(qx.event.message.Bus.subscribe).not.toHaveBeenCalledWith(
      'setup.dom.finished', jasmine.any(Function), app
    );
  });

  it('creates a popup with both actions without a structure DOM', function () {
    cv.Config.loadManager = true;
    cv.core.notifications.Router.dispatchMessage.and.callThrough();
    const popup = cv.ui.PopupHandler.getPopup();
    try {
      checkEnvironment(true);

      const element = popup.getCurrentDomElement();

      expect(element).not.toBeNull();
      expect(element.parentNode).toBe(document.body);
      expect(element.querySelector('button.ignore')).not.toBeNull();
      expect(element.querySelector('button.copy')).not.toBeNull();
    } finally {
      if (!popup.isClosed()) {
        popup.close();
      }
    }
  });

  it('waits for the structure DOM during normal startup', function () {
    checkEnvironment(true);

    expect(cv.core.notifications.Router.dispatchMessage).not.toHaveBeenCalled();
    expect(qx.event.message.Bus.subscribe).toHaveBeenCalledWith(
      'setup.dom.finished', jasmine.any(Function), app
    );
    qx.event.message.Bus.subscribe.calls.mostRecent().args[1]();

    expect(cv.core.notifications.Router.dispatchMessage).toHaveBeenCalledWith(
      'cv.info.custom_visu_config_xsd_missing', jasmine.objectContaining({target: 'popup'})
    );
  });

  it('dispatches immediately when the structure DOM is already ready', function () {
    cv.TemplateEngine.getInstance().isDomFinished.and.returnValue(true);
    checkEnvironment(true);

    expect(cv.core.notifications.Router.dispatchMessage).toHaveBeenCalled();
  });

  it('does not notify when the schema exists or was ignored', function () {
    cv.Config.loadManager = true;
    checkEnvironment(false);
    localStorage.setItem(key, 'true');
    checkEnvironment(true);

    expect(cv.core.notifications.Router.dispatchMessage).not.toHaveBeenCalled();
  });
});

describe('cv.util.ConfigLoader load errors', function () {
  it('signals a failed load after reporting the error', function () {
    const loader = new cv.util.ConfigLoader();
    const onError = jasmine.createSpy('onError');
    spyOn(loader, 'error');
    spyOn(cv.core.notifications.Router, 'dispatchMessage');
    spyOn(qx.core.Init.getApplication(), 'block');
    loader.addListener('loadError', onError);
    try {
      loader.configError('parsererror');

      expect(cv.core.notifications.Router.dispatchMessage).toHaveBeenCalled();
      expect(onError).toHaveBeenCalled();
    } finally {
      loader.dispose();
    }
  });
});

describe('cv.Application manager-first startup', function () {
  let app;
  let engine;
  let oldLoadManager;
  let loaders;

  beforeEach(function () {
    app = qx.core.Init.getApplication();
    engine = cv.TemplateEngine.getInstance();
    oldLoadManager = cv.Config.loadManager;
    cv.Config.loadManager = true;
    loaders = [];
    spyOn(engine, 'getConfigSource').and.returnValue(null);
    spyOn(engine, 'isDomFinished').and.returnValue(false);
    spyOn(qx.bom.History.getInstance(), 'addToHistory');
    spyOn(cv.util, 'ConfigLoader').and.callFake(function () {
      const loader = {
        addListenerOnce(event, callback) {
          this.onError = callback;
        },
        load(callback) {
          this.onSuccess = callback;
        }
      };
      loaders.push(loader);
      return loader;
    });
  });

  afterEach(function () {
    if (loaders.length && loaders[loaders.length - 1].onError) {
      loaders[loaders.length - 1].onError();
    }
    cv.Config.loadManager = oldLoadManager;
  });

  it('loads the configured visualization once when the manager is left', function () {
    app._applyInManager(false);
    app._applyInManager(false);

    expect(loaders.length).toBe(1);
    expect(loaders[0].onSuccess).toEqual(jasmine.any(Function));
  });

  it('starts loading when the manager visibility changes', function () {
    spyOn(app, 'block');
    app.setInManager(true);
    app.setInManager(false);

    expect(loaders.length).toBe(1);
  });

  it('allows another attempt after loading fails', function () {
    app._applyInManager(false);
    loaders[0].onError();
    app._applyInManager(false);

    expect(loaders.length).toBe(2);
  });

  it('bootstraps the loaded configuration and does not reload it', function () {
    const xml = new DOMParser().parseFromString('<config/>', 'text/xml');
    spyOn(app, 'bootstrap').and.callFake(function () {
      engine.getConfigSource.and.returnValue(xml);
    });
    app._applyInManager(false);
    loaders[0].onSuccess(xml);
    app._applyInManager(false);

    expect(app.bootstrap).toHaveBeenCalledOnceWith(xml);
    expect(loaders.length).toBe(1);
  });

  it('does not load a configuration when the visualization is already present', function () {
    engine.getConfigSource.and.returnValue(new DOMParser().parseFromString('<config/>', 'text/xml'));
    app._applyInManager(false);

    expect(loaders.length).toBe(0);
  });

  it('does not load the configuration again when the manager is left another time', function () {
    // the source is not kept after the visu has been created
    engine.isDomFinished.and.returnValue(true);
    app._applyInManager(false);

    expect(loaders.length).toBe(0);
  });

  it('does not start a second load when leaving the manager during normal startup', function () {
    cv.Config.loadManager = false;
    app._loadConfig();
    const querySelector = document.querySelector.bind(document);
    spyOn(document, 'querySelector').and.callFake(function (selector) {
      return selector === '#main.loading' ? document.body : querySelector(selector);
    });
    app._applyInManager(false);

    expect(loaders.length).toBe(1);
  });

  it('can hide and toggle an existing manager instance', function () {
    const oldManager = cv.ui.manager;
    const manager = {
      getVisible() {
        return true;
      },
      setVisible: jasmine.createSpy('setVisible')
    };
    cv.ui.manager = {
      Main: {
        $$instance: manager,
        getInstance: jasmine.createSpy('getInstance').and.returnValue(manager)
      }
    };
    spyOn(app, 'isManagerDisabled').and.returnValue(false);
    spyOn(qx.io.PartLoader, 'require').and.callFake(function (parts, callback, context) {
      callback.call(context, ['complete']);
    });
    try {
      app.hideManager();
      app.showManager();

      expect(manager.setVisible).toHaveBeenCalledTimes(2);
      expect(manager.setVisible).toHaveBeenCalledWith(false);
    } finally {
      if (oldManager === undefined) {
        delete cv.ui.manager;
      } else {
        cv.ui.manager = oldManager;
      }
    }
  });

  it('keeps the existing manager DOM when the structure is loaded', function () {
    const body = document.createElement('div');
    const manager = document.createElement('div');
    manager.id = 'manager';
    body.appendChild(manager);
    const oldController = cv.Application.structureController;
    const oldCacheUsed = cv.Config.cacheUsed;
    cv.Config.cacheUsed = false;
    cv.Application.structureController = {
      getHtmlStructure() {
        return '<main id="visu"></main>';
      },
      updateSentryScope() {}
    };
    const querySelector = document.querySelector.bind(document);
    spyOn(document, 'querySelector').and.callFake(function (selector) {
      return selector === 'body' ? body : querySelector(selector);
    });
    try {
      app._applyStructureLoaded();

      expect(body.querySelector('#visu')).not.toBeNull();
      expect(body.querySelector('#manager')).toBe(manager);
    } finally {
      document.querySelector.and.callFake(querySelector);
      cv.Application.structureController = oldController;
      cv.Config.cacheUsed = oldCacheUsed;
    }
  });
});

describe('cv.Application build identification', function () {
  it('reports the CometVisu version and the git short hash', function () {
    const info = cv.Application.getVersionInfo();

    expect(info).toContain('CometVisu ' + cv.Version.VERSION);
    expect(info).toContain('(' + cv.Version.REV.substring(0, 7) + ')');
  });

  it('reports only the version when no revision is known', function () {
    const originalRevision = cv.Version.REV;
    try {
      cv.Version.REV = '';

      expect(cv.Application.getVersionInfo()).toBe('CometVisu ' + cv.Version.VERSION);
    } finally {
      cv.Version.REV = originalRevision;
    }
  });
});

describe('cv.Application global error popup', function () {
  it('shows the build identification less intense below the error message', function () {
    const showPopup = spyOn(cv.ui.PopupHandler, 'showPopup');

    qx.event.GlobalError.handleError(new Error('unit test error'));

    expect(showPopup).toHaveBeenCalled();
    const attributes = showPopup.calls.mostRecent().args[1];
    // the info must not be part of the pre-formatted stack trace so it can be
    // rendered separately (smaller and less intense)
    expect(attributes.content).toContain('</pre><div class="cv-version-info">');
    expect(attributes.content).toContain(cv.Application.getVersionInfo());
    expect(attributes.closable).toBeFalsy();
  });

  it('can be closed in the manager, a reload would discard unsaved changes', function () {
    const showPopup = spyOn(cv.ui.PopupHandler, 'showPopup');
    spyOn(qx.core.Init.getApplication(), 'isInManager').and.returnValue(true);

    qx.event.GlobalError.handleError(new Error('unit test error'));

    expect(showPopup.calls.mostRecent().args[1].closable).toBeTrue();
  });
});

describe('cv.Application uncaught exception handling', function () {
  it('extracts the exception from a window error event', function () {
    const error = new Error('uncaught test error');
    const event = new ErrorEvent('error', { error, message: error.message });

    expect(cv.Application._getUncaughtError(event)).toBe(error);
  });

  it('ignores error events without an exception, e.g. failed resource loads', function () {
    // cross-origin errors only contain "Script error." and no exception object
    const event = new ErrorEvent('error', { message: 'Script error.' });

    expect(cv.Application._getUncaughtError(event)).toBeNull();
  });
});

describe('switching between the visu and its editor', function () {
  let app;
  let engine;
  let controller;
  let oldController;
  let oldConfig;

  beforeEach(function () {
    app = qx.core.Init.getApplication();
    engine = cv.TemplateEngine.getInstance();
    oldController = cv.Application.structureController;
    oldConfig = { configSuffix: cv.Config.configSuffix, loadedStructure: cv.Config.loadedStructure };
    cv.Config.configSuffix = 'test';
    controller = {
      getCurrentPageId: () => 'kitchen',
      hasPage: id => ['kitchen', 'bath'].includes(id),
      scrollToPage: jasmine.createSpy('scrollToPage')
    };
    cv.Application.structureController = controller;
    spyOn(app, 'hideManager');
    spyOn(app, 'isManagerDisabled').and.returnValue(false);
    spyOn(engine, 'isDomFinished').and.returnValue(true);
    spyOn(qx.bom.History.getInstance(), 'addToHistory');
    spyOn(cv.util.Location, 'replaceAndReload');
    spyOn(cv.util.Location, 'getHref').and.returnValue('http://localhost/cv/?config=test#manager');
  });

  afterEach(function () {
    cv.Application.structureController = oldController;
    Object.assign(cv.Config, oldConfig);
  });

  it('opens the current config at the current page', function () {
    const manager = jasmine.createSpyObj('manager', ['setVisible', 'editConfig']);
    spyOn(app, '_requireManager').and.callFake(callback => callback(manager, true));

    app.editConfig();

    expect(manager.setVisible).toHaveBeenCalledOnceWith(true);
    expect(manager.editConfig).toHaveBeenCalledOnceWith('test', 'kitchen');
  });

  it('explains why the manager cannot be used', function () {
    app.isManagerDisabled.and.returnValue(true);
    spyOn(app, 'showManager');
    spyOn(app, '_requireManager');

    app.editConfig();

    expect(app.showManager).toHaveBeenCalledTimes(1);
    expect(app._requireManager).not.toHaveBeenCalled();
  });

  it('only shows the visu again when nothing has been changed', function () {
    app.showVisu('bath', false);

    expect(app.hideManager).toHaveBeenCalledTimes(1);
    expect(controller.scrollToPage).toHaveBeenCalledOnceWith('bath');
    expect(qx.bom.History.getInstance().addToHistory).toHaveBeenCalledWith('bath');
    expect(cv.util.Location.replaceAndReload).not.toHaveBeenCalled();
  });

  it('stays on a page that only exists in the changed config', function () {
    app.showVisu('new', false);

    expect(controller.scrollToPage).not.toHaveBeenCalled();
  });

  it('loads a changed config and shows the page of the editor', function () {
    app.showVisu('new', true);

    expect(cv.util.Location.replaceAndReload).toHaveBeenCalledOnceWith('http://localhost/cv/?config=test#new');
  });

  it('keeps the page of the visu when the editor does not know it', function () {
    app.showVisu(null, true);

    expect(cv.util.Location.replaceAndReload).toHaveBeenCalledOnceWith('http://localhost/cv/?config=test#kitchen');
  });

  it('does not open the manager again after loading', function () {
    cv.util.Location.getHref.and.returnValue('http://localhost/cv/?config=test&manager=1&open=visu_config.xml#manager');
    app.showVisu('bath', true);

    expect(cv.util.Location.replaceAndReload).toHaveBeenCalledOnceWith('http://localhost/cv/?config=test#bath');
  });

  it('leaves the loading to the application when there is no visu yet', function () {
    engine.isDomFinished.and.returnValue(false);
    spyOn(engine, 'getConfigSource').and.returnValue(null);
    app.showVisu('bath', true);

    expect(app.hideManager).toHaveBeenCalledTimes(1);
    expect(cv.util.Location.replaceAndReload).not.toHaveBeenCalled();
  });
});

describe('cv.Application errors', () => {
  let dispatch;

  const handle = error => {
    qx.event.GlobalError.handleError(error);
    return dispatch.calls.mostRecent().args[1];
  };

  beforeEach(() => {
    dispatch = spyOn(cv.core.notifications.Router, 'dispatchMessage');
  });

  it('should show the message as text', () => {
    const { message } = handle(new Error('<img src="x"> & more'));

    expect(message).toContain('&lt;img src=&quot;x&quot;&gt; &amp; more');
    expect(message).not.toContain('<img');
  });

  it('should show errors that are no exceptions', () => {
    expect(handle(null).message).toContain('Error');
    expect(handle('just a text').message).toContain('just a text');
    expect(handle(new qx.core.WindowError('test', 'a.js', 12)).message).toContain('a.js line 12');
    expect(handle(new qx.core.GlobalError(new Error('original'), [])).message).toContain('Error: original');
  });

  it('should summarize repeated lines of the stack trace', () => {
    spyOn(qx.dev.StackTrace, 'getStackTraceFromError').and.returnValue(['a', 'b', 'b', 'b', 'c', 'c', 'd', 'e', 'e']);
    const { message } = handle(new Error('test'));

    expect(message).toContain('\n\ta\n\tb [repeated 3 times]\n\tc [repeated 2 times]\n\td\n\te [repeated 2 times]\n');
  });

  it('should limit the length of the stack trace', () => {
    spyOn(qx.dev.StackTrace, 'getStackTraceFromError').and.returnValue(['a'.repeat(3000)]);

    expect(handle(new Error('test')).message).toContain('Stacktrace has been cut off');
    qx.dev.StackTrace.getStackTraceFromError.and.throwError('test');
    const error = new Error('test');
    error.stack = 'b'.repeat(3000);
    const { message } = handle(error);

    expect(message).toContain('Stacktrace has been cut off');
    expect(message).toContain('b'.repeat(2000));
    expect(message).not.toContain('b'.repeat(2001));
  });

  it('should reload with the selected options', () => {
    const { reporting } = cv.Config;
    cv.Config.reporting = false;
    try {
      const { actions } = handle(new Error('test'));
      const setHref = spyOn(cv.util.Location, 'setHref');
      const popup = document.createElement('div');
      popup.className = 'popup';
      popup.innerHTML = '<input type="checkbox" id="enableReporting"/><div><button></button></div>';
      document.body.appendChild(popup);
      const reload = () => {
        actions.link.find(({ type }) => type === 'reload').action({ getTarget: () => popup.querySelector('button') });
        return setHref.calls.mostRecent().args[0];
      };

      expect(actions.optionGroup.options.map(({ name }) => name)).toContain('enableReporting');
      expect(reload()).not.toContain('reporting=true');
      popup.querySelector('#enableReporting').checked = true;

      expect(reload()).toContain('reporting=true');
    } finally {
      cv.Config.reporting = reporting;
    }
  });

  describe('with a source map', () => {
    let sourceMap;
    let count = 0;

    const generated = window.location.origin + '/cvtest/';

    // get the message after the stack trace has been mapped
    const getMapped = async (lines, original) => {
      window.sourceMap = {
        SourceMapConsumer: class {
          constructor() {
            this.originalPositionFor = original;
          }
        }
      };
      const error = new Error('test');
      error.stack = ['Error: test', ...lines].join('\n');
      const { topic } = handle(error);
      const initial = dispatch.calls.count();
      for (let i = 0; i < 20 && dispatch.calls.count() === initial; i++) {
        await new Promise(resolve => {
          setTimeout(resolve, 5);
        });
      }
      const [lastTopic, { message }] = dispatch.calls.mostRecent().args;

      expect(lastTopic).toBe(topic);
      return cv.util.String.htmlStringToDomElement(`<div>${message}</div>`).textContent.split('Mapped Stack:\n')[1];
    };

    // every test needs new files, the maps are cached
    const file = () => `${generated}${count++}.js`;

    beforeEach(() => {
      ({ sourceMap } = window);
      spyOn(window, 'fetch').and.callFake(async () => ({ ok: true, json: async () => ({}) }));
    });

    afterEach(() => {
      if (sourceMap) {
        window.sourceMap = sourceMap;
      } else {
        delete window.sourceMap;
      }
    });

    it('should show the original positions', async () => {
      const url = file();
      const sources = ['/a/source/class/cv/A.js', '/node_modules/@qooxdoo/framework/source/class/qx/B.js', '/c/C.js'];
      const mapped = await getMapped(
        [`    at Object.run (${url}:1:10)`, `    at ${url}:2:20`, `call@${url}:3:30`, '    at eval (eval at a, <anonymous>)'],
        ({ line, column }) => ({ source: sources[line - 1], line: line * 100, column, name: line === 3 ? 'original' : null })
      );

      expect(mapped).toContain('\tObject.run (cv/A.js:100:10)\n\toriginal (c/C.js:300:30)');
      expect(mapped).not.toContain('qx/B.js');
      expect(window.fetch.calls.allArgs().filter(([mapUrl]) => mapUrl.includes('/cvtest/'))).toEqual([[url + '.map']]);
    });

    it('should show the framework if there is nothing else', async () => {
      const mapped = await getMapped([`    at ${file()}:1:1`], () => ({ source: 'qx/B.js', line: 5, column: null }));

      expect(mapped).toContain('Only framework-internal frames could be resolved:\n\t<anonymous> (cvtest/qx/B.js:5)');
    });

    it('should show the generated position without a map', async () => {
      window.fetch.and.callFake(async () => ({ ok: false, status: 404 }));

      expect(await getMapped([`    at run (${file()}:12:34)`], () => null)).toMatch(
        /^No sourcemap entries .*:\n\trun \(cvtest\/\d+\.js:12:34\)/
      );
    });
  });
});

describe('cv.Application checking the server', () => {
  const configKeys = ['testMode', 'loadManager', 'enableCache'];
  const properties = ['managerDisabled', 'managerDisabledReason', 'managerChecked', 'serverHasPhpSupport',
    'serverPhpVersion', 'server', 'servedByOpenhab'];
  let app;
  let saved;
  let request;

  // the result of the check
  const check = (response, event = 'success') => {
    properties.forEach(name => app.reset(name));
    app._checkBackend();
    const listener = request.listeners[event];
    if (listener) {
      listener({ getTarget: () => ({ getResponse: () => response }) });
    }
    return [app.isManagerChecked(), app.isManagerDisabled(), app.isServerHasPhpSupport()];
  };

  beforeEach(() => {
    app = qx.core.Init.getApplication();
    saved = [configKeys.map(key => cv.Config[key]), properties.map(name => app.get(name))];
    Object.assign(cv.Config, { testMode: false, loadManager: false });
    spyOn(qx.io.request, 'Xhr').and.callFake(function (url) {
      const listeners = {};
      const addListener = (type, listener) => (listeners[type] = listener);
      request = { url, listeners, addListener, addListenerOnce: addListener, set() {}, send: jasmine.createSpy('send') };
      return request;
    });
    spyOn(app, 'error');
  });

  afterEach(() => {
    configKeys.forEach((key, i) => (cv.Config[key] = saved[0][i]));
    properties.forEach((name, i) => app.set(name, saved[1][i]));
  });

  it('should disable the manager without PHP', () => {
    expect(check('<?php echo "test";')).toEqual([true, true, false]);
    expect(app.getManagerDisabledReason().toString()).toContain('PHP');
    expect(check('Warning: test')).toEqual([true, true, false]);
    expect(check(null)).toEqual([true, true, false]);
  });

  it('should disable the manager when the request fails', () => {
    // e.g. an answer that cannot be parsed
    expect(check(null, 'fail')).toEqual([true, true, false]);
  });

  it('should compare the version of PHP', () => {
    const isEnabled = (version, constraint) => {
      check({ PHP_VERSION_ID: version, phpversion: 'x', required_php_version: constraint });

      expect(app.isManagerChecked()).toBeTrue();
      return !app.isManagerDisabled();
    };
    const expectVersions = (constraint, enabled, disabled) => {
      enabled.forEach(version => expect(isEnabled(version, constraint)).withContext(version + constraint).toBeTrue());
      disabled.forEach(version => expect(isEnabled(version, constraint)).withContext(version + constraint).toBeFalse());
    };
    expectVersions('^7.4 || ^8.0', [70400, 70433, 80000, 80399], [70333, 90000]);
    expectVersions('^8.1.5', [80105, 80200], [80104, 90000]);
    expectVersions('>=8.1', [80100, 90000], [80099]);
    expectVersions('>8.1.2', [80103], [80102]);
    expectVersions('<8.1', [80099], [80100, 80150]);
    expectVersions('<=8.1.2', [80102], [80103]);
    expectVersions('>=7.4 <8.1', [70400, 80099], [70399, 80100]);
    expectVersions('>=7.4, <8', [70400], [80000]);
    expectVersions('~8.1', [80100, 80300], [80099, 90000]);
    expectVersions('~8.1.2', [80102, 80199], [80101, 80200]);
  });

  it('should ask openHAB in another way', () => {
    app.setServedByOpenhab(false);
    app._checkBackend();

    expect(request.url).toMatch(/\/environment\.php$/);
    app.setServedByOpenhab(true);
    app._checkBackend();

    expect(request.url).toMatch(/\/environment$/);
  });

  it('should not be necessary in the test mode', () => {
    cv.Config.testMode = true;
    request = null;
    properties.forEach(name => app.reset(name));
    app._checkBackend();

    expect(request).toBeNull();
    expect([app.isManagerChecked(), app.isManagerDisabled(), app.isServerHasPhpSupport()]).toEqual([true, false, true]);
  });
});

describe('cv.Application validating a config', () => {
  let app;
  let dispatch;
  let validate;

  const settled = () =>
    new Promise(resolve => {
      setTimeout(resolve, 0);
    });

  beforeEach(() => {
    app = qx.core.Init.getApplication();
    dispatch = spyOn(cv.core.notifications.Router, 'dispatchMessage');
    validate = spyOn(cv.data.FileWorker.getInstance(), 'validateConfig');
    spyOn(app, 'showManager');
  });

  it('should show the result', async () => {
    validate.and.resolveTo(true);
    app.validateConfig('');
    await settled();

    expect(validate.calls.mostRecent().args[0]).toMatch(/\/visu_config\.xml$/);
    const [start, end, result] = dispatch.calls.allArgs().map(([, message]) => message);

    expect(start.target).toBe('toast');
    expect(end.condition).toBeFalse();
    expect(result.target).toBe('popup');
    expect(result.message.toString()).toContain('default');
  });

  it('should open the config with errors in the editor', async () => {
    spyOn(qx.log.Logger, 'error');
    validate.and.resolveTo([{}, {}]);
    app.validateConfig('test');
    await settled();

    expect(validate.calls.mostRecent().args[0]).toMatch(/\/visu_config_test\.xml$/);
    const { message, actions } = dispatch.calls.mostRecent().args[1];

    expect(message.toString()).toContain('test');
    actions.link[0].action();
    const [action, { file, handler, handlerOptions }] = app.showManager.calls.mostRecent().args;

    expect(action).toBe('openWith');
    expect(file).toBe('visu_config_test.xml');
    expect(handler).toBe('cv.ui.manager.editor.Source');
    expect(handlerOptions).toEqual({ jumpToError: true });
  });

  it('should show the changes of an upgrade in the open manager', () => {
    const received = [];
    qx.event.message.Bus.subscribe('cv.manager.openWith', ev => received.push(ev.getData()));
    spyOn(app, 'isInManager').and.returnValue(true);
    app.showConfigErrors(null, { upgradeVersion: true });

    expect(app.showManager).not.toHaveBeenCalled();
    expect(received.length).toBe(1);
    expect(received[0].file).toBe('visu_config.xml');
    expect(received[0].handler).toBe('cv.ui.manager.editor.Diff');
  });
});

describe('cv.Application', () => {
  const configKeys = ['configSettings', 'pluginsToLoad', 'testMode', 'cacheUsed', 'lazyLoading', 'enableCache',
    'clientDesign', 'clientStructure', 'useServiceWorker', 'treePath'];
  let app;
  let saved;

  const settled = () =>
    new Promise(resolve => {
      setTimeout(resolve, 20);
    });

  beforeEach(() => {
    app = qx.core.Init.getApplication();
    saved = configKeys.map(key => cv.Config[key]);
    cv.Config.configSettings = Object.assign({}, cv.Config.configSettings, {
      pluginsToLoad: [],
      stylesToLoad: [],
      scriptsToLoad: [],
      structure: 'pure'
    });
    cv.Config.pluginsToLoad = [];
  });

  afterEach(() => configKeys.forEach((key, i) => (cv.Config[key] = saved[i])));

  it('should create the client for a backend', () => {
    const { cvTestMode } = window;
    const clients = [];
    const create = (...args) => {
      const client = cv.Application.createClient(...args);
      clients.push(client);
      return client;
    };
    window.cvTestMode = false;
    cv.Config.testMode = false;
    try {
      expect(create('simulated')).toBeInstanceOf(cv.io.Mockup);
      expect(create('knxd', '/cgi-bin/l')).toBeInstanceOf(cv.io.Client);
      expect(create('mqtt', 'ws://localhost/')).toBeInstanceOf(cv.io.mqtt.Client);
      expect(create('iobroker', 'ws://localhost/')).toBeInstanceOf(cv.io.iobroker.Client);
      expect(cv.Config.configSettings.pluginsToLoad).toEqual([]);
      expect(create('openhab', '/rest/cv/l/')).toBeInstanceOf(cv.io.openhab.Rest);
      expect(clients[4].getBackendUrl().toString()).toMatch(/\/rest\/$/);
      expect(cv.Config.configSettings.pluginsToLoad).toEqual(['plugin-openhab']);
      cv.Config.testMode = true;

      expect(create('knxd')).toBeInstanceOf(cv.io.Mockup);
    } finally {
      window.cvTestMode = cvTestMode;
      clients.forEach(client => client.dispose());
    }
  });

  it('should register commands for the console', () => {
    const command = () => {};
    cv.Application.registerConsoleCommand('cvtestCommand', command, 'does nothing');
    cv.Application.registerConsoleCommand('cvtestCommand', () => {}, 'is ignored');
    try {
      expect(window.cvtestCommand).toBe(command);
      expect(cv.Application.consoleCommands.pop()).toBe('cvtestCommand() - does nothing');
    } finally {
      delete window.cvtestCommand;
    }
  });

  it('should stop the clients when it is closed', () => {
    const client = { terminate: jasmine.createSpy('terminate') };
    spyOn(cv.io.BackendConnections, 'getClients').and.returnValue({ main: client });
    spyOn(app, 'setActive');
    app.close();

    expect(client.terminate).toHaveBeenCalledTimes(1);
    expect(app.setActive).toHaveBeenCalledOnceWith(false);
  });

  it('should explain why there is no manager', () => {
    const dispatch = spyOn(cv.core.notifications.Router, 'dispatchMessage');
    spyOn(app, 'isManagerDisabled').and.returnValue(true);
    spyOn(app, 'getManagerDisabledReason').and.returnValue('test');
    app.showManager();

    expect(dispatch.calls.mostRecent().args[1].message).toBe('test');
  });

  it('should react to the history of the browser', () => {
    const history = qx.bom.History.getInstance();
    const onHistoryRequest = spyOn(cv.Application.structureController, 'onHistoryRequest');
    const isInManager = spyOn(app, 'isInManager').and.returnValue(false);
    spyOn(app, 'showManager');
    spyOn(app, 'hideManager');
    history.fireDataEvent('request', 'id_1_');

    expect(onHistoryRequest).toHaveBeenCalledOnceWith('id_1_');
    history.fireDataEvent('request', 'manager');

    expect(app.showManager).toHaveBeenCalledTimes(1);
    isInManager.and.returnValue(true);
    history.fireDataEvent('request', 'manager');

    expect(app.hideManager).not.toHaveBeenCalled();
    history.fireDataEvent('request', 'id_1_');

    expect(app.hideManager).toHaveBeenCalledTimes(1);
  });

  describe('service worker', () => {
    let serviceWorker;

    beforeEach(() => {
      serviceWorker = {
        register: jasmine.createSpy('register'),
        getRegistrations: jasmine.createSpy('getRegistrations'),
        ready: Promise.resolve({ active: { postMessage: jasmine.createSpy('ready') } })
      };
      Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });
    });

    afterEach(() => delete navigator.serviceWorker);

    it('should be configured', async () => {
      cv.Config.useServiceWorker = true;
      const active = { postMessage: jasmine.createSpy('active') };
      serviceWorker.register.and.resolveTo({ scope: '/', active });
      app.registerServiceWorker();
      await settled();

      expect(active.postMessage.calls.mostRecent().args[0].command).toBe('configure');
      serviceWorker.register.and.resolveTo({ scope: '/' });
      app.registerServiceWorker();
      await settled();

      expect((await serviceWorker.ready).active.postMessage).toHaveBeenCalledTimes(1);
      const error = spyOn(app, 'error');
      serviceWorker.register.and.rejectWith(new Error('test'));
      app.registerServiceWorker();
      await settled();

      expect(error).toHaveBeenCalledTimes(1);
    });

    it('should be removed when it is not used anymore', async () => {
      cv.Config.useServiceWorker = false;
      const registration = { unregister: jasmine.createSpy('unregister') };
      serviceWorker.getRegistrations.and.resolveTo([registration]);
      app.registerServiceWorker();
      await settled();

      expect(registration.unregister).toHaveBeenCalledTimes(1);
    });
  });

  describe('loading files', () => {
    let engine;
    let loader;

    beforeEach(function () {
      engine = this.createSingleton(cv.TemplateEngine);
      loader = this.createSingleton(cv.util.ScriptLoader);
      spyOn(cv.TemplateEngine, 'getInstance').and.returnValue(engine);
      spyOn(cv.util.ScriptLoader, 'getInstance').and.returnValue(loader);
      spyOn(loader, 'addStyles');
      spyOn(loader, 'addScripts');
      spyOn(engine, 'loadParts').and.resolveTo();
      spyOn(engine, 'setupUI');
      // for the parts that use the originals after the test
      cv.TemplateEngine.getInstance.and.returnValue(engine);
    });

    afterEach(async () => {
      await settled();
      document.body.classList.remove('loading', 'loading-styles');
      engine.dispose();
      loader.dispose();
    });

    it('should show that styles are loading', () => {
      app.loadStyles();
      app.loadScripts();

      expect(loader.addStyles).not.toHaveBeenCalled();
      expect(loader.addScripts).not.toHaveBeenCalled();
      cv.Config.configSettings.stylesToLoad = ['a.css'];
      cv.Config.configSettings.scriptsToLoad = ['a.js'];
      app.loadStyles();
      app.loadScripts();

      expect(loader.addStyles).toHaveBeenCalledOnceWith(['a.css']);
      expect(loader.addScripts).toHaveBeenCalledOnceWith(['a.js']);
      expect(document.body).toHaveClass('loading-styles');
      loader.fireEvent('stylesLoaded');

      expect(document.body).not.toHaveClass('loading-styles');
    });

    it('should finish without plugins', () => {
      app.loadPlugins();

      expect(loader.isAllQueued()).toBeTrue();
      expect(engine.loadParts).not.toHaveBeenCalled();
    });

    it('should load the plugins that are parts', async () => {
      cv.Config.configSettings.pluginsToLoad = ['plugin-diagram'];
      cv.Config.pluginsToLoad = ['plugin-diagram', 'plugin-rss'];
      app.loadPlugins();

      expect(engine.loadParts).toHaveBeenCalledOnceWith(['plugin-diagram', 'plugin-rss']);
      expect(loader.addScripts).not.toHaveBeenCalled();
      await settled();

      expect(loader.isAllQueued()).toBeTrue();
    });

    it('should load other plugins after the structure', async () => {
      cv.Config.configSettings.pluginsToLoad = ['plugin-cvtest', 'path/own.js', 'plugin-diagram'];
      const structureLoaded = spyOn(app, 'getStructureLoaded').and.returnValue(false);
      app.loadPlugins();

      expect(engine.loadParts).toHaveBeenCalledOnceWith(['plugin-diagram']);
      expect(loader.addScripts).not.toHaveBeenCalled();
      structureLoaded.and.returnValue(true);
      app.fireDataEvent('changeStructureLoaded', true);
      const scripts = [cv.Application.getRelativeResourcePath() + 'plugins/cvtest/index.js', 'path/own.js'];

      expect(loader.addScripts).toHaveBeenCalledOnceWith(scripts);
      expect(loader.isAllQueued()).toBeFalse();
      engine.setPartsLoaded(true);
      await settled();

      expect(loader.isAllQueued()).toBeTrue();
      loader.resetAllQueued();
      loader.addScripts.calls.reset();
      app.loadPlugins();

      expect(loader.addScripts).toHaveBeenCalledOnceWith(scripts);
      expect(loader.isAllQueued()).toBeTrue();
    });

    describe('for a config', () => {
      let xml;
      let isCached;

      beforeEach(() => {
        xml = new DOMParser().parseFromString('<pages/>', 'text/xml');
        isCached = app._isCached;
        cv.Config.enableCache = true;
        cv.Config.cacheUsed = false;
        spyOn(engine, 'parse').and.resolveTo();
        spyOn(app, 'loadPlugins');
        spyOn(app, 'loadStyles');
        spyOn(app, 'loadScripts');
        spyOn(cv.ConfigCache, 'dump');
        spyOn(cv.ConfigCache, 'clear');
        spyOn(cv.ConfigCache, 'isValid');
        spyOn(cv.io.BackendConnections, 'initBackendClients');
        spyOn(cv.ui.structure.WidgetFactory, 'createInstance');
      });

      afterEach(() => {
        app._isCached = isCached;
      });

      it('should fill the cache when the visu is ready', async () => {
        app._isCached = false;
        await app.bootstrap(xml);

        expect(engine.parse).toHaveBeenCalledTimes(1);
        expect(app.loadPlugins).toHaveBeenCalledTimes(1);
        expect(app.isReady()).toBeTrue();
        expect(cv.ConfigCache.dump).not.toHaveBeenCalled();
        qx.event.message.Bus.dispatchByName('setup.dom.finished');

        expect(cv.ConfigCache.dump).toHaveBeenCalledOnceWith(xml, engine.getConfigHash());
        spyOn(engine, 'isDomFinished').and.returnValue(true);
        await app.bootstrap(xml);

        expect(cv.ConfigCache.dump).toHaveBeenCalledTimes(2);
        cv.Config.enableCache = false;
        await app.bootstrap(xml);

        expect(cv.ConfigCache.dump).toHaveBeenCalledTimes(2);
      });

      it('should not use an outdated cache', async () => {
        app._isCached = true;
        cv.ConfigCache.isValid.and.resolveTo(false);
        const reset = spyOn(cv.data.Model.getInstance(), 'resetWidgetDataModel');
        await app.bootstrap(xml);

        expect(cv.ConfigCache.clear).toHaveBeenCalledTimes(1);
        expect(reset).toHaveBeenCalledTimes(1);
        expect(engine.parse).toHaveBeenCalledTimes(1);
      });

      it('should use the cache', async () => {
        app._isCached = true;
        cv.ConfigCache.isValid.and.resolveTo(true);
        cv.data.Model.getInstance().setWidgetData('id_', { $$type: 'page' });
        spyOn(cv.Application.structureController, 'getInitialPageId').and.resolveTo('id_1_');
        await app.bootstrap(xml);
        await settled();

        expect(engine.parse).not.toHaveBeenCalled();
        expect(engine.loadParts).toHaveBeenCalledOnceWith(['structure-pure']);
        expect(app.loadPlugins).toHaveBeenCalledTimes(1);
        expect(app.loadStyles).toHaveBeenCalledOnceWith();
        expect(cv.Config.cacheUsed).toBeTrue();
        expect(cv.io.BackendConnections.initBackendClients).toHaveBeenCalledTimes(1);
        engine.setReady(true);
        await settled();

        expect(cv.ui.structure.WidgetFactory.createInstance.calls.mostRecent().args[0]).toBe('page');
        expect(cv.Config.treePath).toBe('id_1_');
      });

      it('should use another design with the cache', async () => {
        app._isCached = true;
        cv.ConfigCache.isValid.and.resolveTo(true);
        cv.Config.clientDesign = 'metal';
        Object.assign(cv.Config.configSettings, {
          clientDesign: 'pure',
          stylesToLoad: ['designs/pure/pure/basic.css', { uri: 'designs/pure/pure/mobile.css', media: 'a' }, 'own.css'],
          scriptsToLoad: ['designs/pure/pure/design_setup.js', 'own.js']
        });
        await app.bootstrap(xml);

        expect(app.loadStyles).toHaveBeenCalledOnceWith([
          'designs/pure/metal/basic.css',
          { uri: 'designs/pure/metal/mobile.css', media: 'a' },
          'own.css'
        ]);

        expect(app.loadScripts).toHaveBeenCalledOnceWith(['designs/pure/metal/design_setup.js', 'own.js']);
      });
    });
  });
});
