/*
 * Copyright (c) 2026, Christian Mayer and the CometVisu contributors.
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
 * Unit tests for loading the config file
 */
describe('testing cv.util.ConfigLoader', () => {
  const savedKeys = ['configSuffix', 'libraryCheck', 'server', 'configServer', 'configETag', 'testMode', 'forceReload'];
  let OriginalXhr;
  let saved;
  let requests;
  let loader;
  let app;
  let callback;
  let notify;

  /**
   * Request that is answered by the test
   */
  class FakeXhr {
    constructor(url) {
      this.url = url;
      this.listeners = {};
      this.userData = {};
      this.sent = [];
      requests.push(this);
    }

    set(options) {
      this.options = options;
    }

    addListener(type, listener) {
      this.listeners[type] = listener;
    }

    addListenerOnce(type, listener) {
      this.addListener(type, listener);
    }

    getUserData(key) {
      return this.userData[key];
    }

    setUserData(key, value) {
      this.userData[key] = value;
    }

    getUrl() {
      return this.url;
    }

    setUrl(url) {
      this.url = url;
    }

    send() {
      this.sent.push(this.url);
    }

    getResponseText() {
      return this.text;
    }

    getResponse() {
      return this.asText ? this.text : new DOMParser().parseFromString(this.text, 'text/xml');
    }

    getResponseHeader(name) {
      return this.headers[name] ?? null;
    }

    getTransport() {
      return { status: this.status };
    }

    respond(text, headers = {}) {
      this.text = text;
      this.headers = headers;
      this.listeners.success({ getTarget: () => this });
    }

    fail(status) {
      this.status = status;
      this.listeners.statusError({ getTarget: () => this });
    }
  }

  const pure = (content = '', version = cv.Version.LIBRARY_VERSION_PURE) =>
    `<?xml version="1.0"?><pages lib_version="${version}">${content}</pages>`;
  const lastMessage = () => notify.calls.mostRecent().args[1];

  beforeEach(() => {
    saved = {};
    savedKeys.forEach(key => (saved[key] = cv.Config[key]));
    Object.assign(cv.Config, { configSuffix: null, libraryCheck: true, testMode: false });
    OriginalXhr = qx.io.request.Xhr;
    qx.io.request.Xhr = FakeXhr;
    requests = [];
    app = {
      block: jasmine.createSpy('block'),
      showManager: jasmine.createSpy('showManager'),
      resetStructureLoaded: () => {} // used by the global cleanup
    };
    spyOn(qx.core.Init, 'getApplication').and.returnValue(app);
    notify = spyOn(cv.core.notifications.Router, 'dispatchMessage');
    callback = jasmine.createSpy('callback');
    loader = new cv.util.ConfigLoader();
    spyOn(loader, 'error');
  });

  afterEach(() => {
    if (!loader.isDisposed()) {
      loader.dispose();
    }
    qx.io.request.Xhr = OriginalXhr;
    Object.assign(cv.Config, saved);
  });

  it('should load the config with the given name', () => {
    const context = {};
    cv.Config.configSuffix = 'test';
    loader.load(callback, context);

    expect(requests[0].url).toContain('resource/config/visu_config_test.xml');
    requests[0].respond(pure('<page name="Start"/>'), { Server: 'Apache', 'Last-Modified': 'today' });

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.calls.mostRecent().object).toBe(context);
    expect(callback.calls.mostRecent().args[0].querySelector('page').getAttribute('name')).toBe('Start');
    expect(cv.Config.configServer).toBe('Apache');
    expect(cv.Config.configETag).toBe('today');
    expect(loader.isDisposed()).toBeTrue();
    expect(notify).not.toHaveBeenCalled();
  });

  it('should create HTML elements for the tile structure', () => {
    [true, false].forEach(asText => {
      loader = new cv.util.ConfigLoader();
      loader.load(callback);
      const request = requests[requests.length - 1];
      request.asText = asText;
      request.respond(`<config version="${cv.Version.LIBRARY_VERSION_TILE}"><cv-page id="start"/></config>`);
      const page = callback.calls.mostRecent().args[0].querySelector('cv-page');

      expect(page.namespaceURI).toBe('http://www.w3.org/1999/xhtml');
    });

    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('should use the demo config as fallback', () => {
    const loadError = jasmine.createSpy('loadError');
    loader.addListener('loadError', loadError);
    loader.load(callback);
    requests[0].fail(404);

    expect(requests.length).toBe(1);
    expect(requests[0].sent.length).toBe(2);
    expect(requests[0].sent[1]).toContain('resource/demo/visu_config.xml');
    expect(notify).not.toHaveBeenCalled();
    requests[0].respond(pure());

    expect(callback).toHaveBeenCalledTimes(1);
    expect(loadError).not.toHaveBeenCalled();
  });

  it('should offer the manager when there is no config', () => {
    const loadError = jasmine.createSpy('loadError');
    loader.addListener('loadError', loadError);
    loader.load(callback);
    requests[0].fail(404);
    requests[0].fail(404);

    expect(callback).not.toHaveBeenCalled();
    expect(loadError).toHaveBeenCalledTimes(1);
    expect(app.block).toHaveBeenCalledOnceWith(false);
    expect(lastMessage().message).toContain('resource/config/visu_config.xml');
    expect(lastMessage().message).toContain('resource/demo/visu_config.xml');
    lastMessage().actions.link[0].action();

    expect(app.showManager).toHaveBeenCalledTimes(1);
  });

  it('should replace includes by their content', () => {
    loader.load(callback);
    requests[0].respond(pure('<page name="Start"><include src="config/part.xml"/><text/></page>'));

    expect(callback).not.toHaveBeenCalled();
    expect(requests[1].url).toMatch(/resource\/config\/part\.xml$/);
    requests[1].respond('<switch/><info/>');

    expect(callback).toHaveBeenCalledTimes(1);
    const page = callback.calls.mostRecent().args[0].querySelector('page');

    expect(Array.from(page.children).map(child => child.nodeName)).toEqual(['switch', 'info', 'text']);
  });

  it('should report a missing include', () => {
    loader.load(callback);
    requests[0].respond(pure('<include src="/part.xml"/>'));
    requests[1].fail(404);

    expect(callback).not.toHaveBeenCalled();
    expect(lastMessage().message).toContain('/part.xml');
  });

  it('should not use a config with errors', () => {
    loader.load(callback);
    requests[0].respond('<pages><page></pages>');

    expect(callback).not.toHaveBeenCalled();
    expect(lastMessage().message).toContain('Invalid config file!');
  });

  it('should check the version of the library', () => {
    loader.load(callback);
    requests[0].respond(pure('', cv.Version.LIBRARY_VERSION_PURE - 1));

    expect(callback).not.toHaveBeenCalled();
    expect(lastMessage().message).toContain('wrong library version');
    expect(lastMessage().message).toContain('libraryCheck=false');

    // no version at all
    loader.load(callback);
    requests[1].respond('<pages/>');

    expect(callback).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledTimes(2);

    // wildcard for screenshots
    loader.load(callback);
    requests[2].respond(pure('', 0));

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('should ignore the version on demand', () => {
    cv.Config.libraryCheck = false;
    loader.load(callback);
    requests[0].respond(pure('', 1));

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('should not execute code from the name of the config', () => {
    window.showConfigErrorsTest = jasmine.createSpy('showConfigErrors');
    ['x%27);window.hacked=true;(%27', 'x\');window.hacked=true;(\'', 'x");window.hacked=true;("', 'x"><b>'].forEach(name => {
      cv.Config.configSuffix = name;
      loader.load(callback);
      requests[requests.length - 1].respond(pure('', 1));
      const div = document.createElement('div');
      div.innerHTML = lastMessage().message;

      expect(div.querySelector('b')).toBeNull();
      // this is what the browser does, when the link is clicked
      const href = div.querySelector('a').getAttribute('href');
      const code = decodeURIComponent(href.substring(href.indexOf(':') + 1));
      new Function(code.replace('showConfigErrors(', 'window.showConfigErrorsTest('))();

      expect(window.hacked).toBeUndefined();
      expect(window.showConfigErrorsTest.calls.mostRecent().args).toEqual([name, { upgradeVersion: true }]);
    });
    delete window.showConfigErrorsTest;
    delete window.hacked;
  });

  describe('backend configured by the server', () => {
    const load = headers => {
      loader = new cv.util.ConfigLoader();
      spyOn(loader, 'error');
      loader.load(callback);
      requests[requests.length - 1].respond(pure(), headers);
      return cv.Config.server;
    };

    it('should use the type of the first URL', () => {
      expect(load({})).toEqual({});
      expect(load({ 'X-CometVisu-Backend-KNXD-Url': '/cgi-bin/' })).toEqual({
        backend: 'knxd',
        backendKnxdUrl: '/cgi-bin/'
      });

      expect(load({ 'X-CometVisu-Backend-MQTT-Url': 'ws://mqtt' })).toEqual({
        backend: 'mqtt',
        backendMQTTUrl: 'ws://mqtt'
      });

      expect(load({ 'X-CometVisu-Backend-IoBroker-Url': 'ws://iobroker' })).toEqual({
        backend: 'iobroker',
        backendIoBrokerUrl: 'ws://iobroker'
      });

      expect(load({ 'X-CometVisu-Backend-OpenHAB-Url': '/rest/' })).toEqual({
        backend: 'openhab',
        backendOpenHABUrl: '/rest/'
      });
    });

    it('should prefer the given names', () => {
      const server = load({
        'X-CometVisu-Backend-Name': 'openhab,knxd',
        'X-CometVisu-Backend-KNXD-Url': '/cgi-bin/',
        'X-CometVisu-Backend-OpenHAB-Url': '/rest/'
      });

      expect(server).toEqual({ backend: 'openhab,knxd', backendKnxdUrl: '/cgi-bin/', backendOpenHABUrl: '/rest/' });
    });

    it('should support the deprecated login URL', () => {
      const server = load({ 'X-CometVisu-Backend-LoginUrl': '/rest/cv' });

      expect(server.backend).toBe('openhab');
      expect(server.backendOpenHABUrl).toBe('/rest/cv/');
      expect(loader.error).toHaveBeenCalledTimes(1);
    });
  });
});
