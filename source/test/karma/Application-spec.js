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
