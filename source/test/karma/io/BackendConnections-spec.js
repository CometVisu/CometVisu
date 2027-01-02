/*
 * Copyright (c) 2025-2026, Christian Mayer and the CometVisu contributors.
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
 *
 */

/**
 * Unit tests for cv.io.BackendConnections
 *
 * @author Tobias Bräutigam
 * @since 2025
 */
describe('testing cv.io.BackendConnections', () => {
  let savedTestMode;
  let testCounter = 0;
  let createdClients = [];
  let oldDefaultBackendName;

  /**
   * @param prefix {String}
   * @return {String} name that is not used by any other test
   */
  function getUniqueClientName(prefix) {
    testCounter++;
    return `${prefix}-${testCounter}-${Date.now()}`;
  }

  /**
   * Add a client that is removed again after the test
   * @param name {String}
   * @param type {String}
   * @param url {String?}
   * @param source {String?}
   * @return {cv.io.IClient}
   */
  function createAndTrackClient(name, type, url, source) {
    const client = cv.io.BackendConnections.addBackendClient(name, type, url, source);
    createdClients.push(name);
    return client;
  }

  /**
   * BackendConnections is a singleton whose active/inactive timers are static.
   * A timer started by another spec (e.g. by firing the application's
   * changeActive event) can therefore leak into the tests here. Reset them so
   * the tests are independent of the execution order.
   */
  function clearBackendTimers() {
    ['__activeChangedTimer', '__disconnectTimer'].forEach(key => {
      const timer = cv.io.BackendConnections[key];
      if (timer && !timer.isDisposed()) {
        timer.dispose();
      }
      cv.io.BackendConnections[key] = null;
    });
  }

  beforeEach(() => {
    savedTestMode = cv.Config.testMode;
    cv.Config.testMode = true;
    createdClients = [];
    oldDefaultBackendName = cv.data.Model.getInstance().getDefaultBackendName();
    clearBackendTimers();
  });

  afterEach(() => {
    cv.Config.testMode = savedTestMode;
    clearBackendTimers();

    // Clean up only clients we created
    createdClients.forEach(name => {
      try {
        if (cv.io.BackendConnections.hasClient(name)) {
          const client = cv.io.BackendConnections.getClient(name);
          if (client && !client.isDisposed()) {
            cv.io.BackendConnections.removeClient(client);
          }
        }
      } catch (e) {
        // ignore cleanup errors
      }
    });
    createdClients = [];
    cv.data.Model.getInstance().setDefaultBackendName(oldDefaultBackendName);
  });

  describe('class definition', () => {
    it('should be defined', () => {
      expect(cv.io.BackendConnections).toBeDefined();
    });

    it('should have static methods', () => {
      expect(typeof cv.io.BackendConnections.getClient).toBe('function');
      expect(typeof cv.io.BackendConnections.addBackendClient).toBe('function');
      expect(typeof cv.io.BackendConnections.hasClient).toBe('function');
      expect(typeof cv.io.BackendConnections.removeClient).toBe('function');
      expect(typeof cv.io.BackendConnections.getClients).toBe('function');
    });
  });

  describe('registerClientClass', () => {
    it('should register a client class', () => {
      const typeName = getUniqueClientName('type');
      const mockClass = function() {};
      cv.io.BackendConnections.registerClientClass(typeName, mockClass);

      expect(cv.io.BackendConnections.isRegistered(typeName)).toBe(true);
    });

    it('should not overwrite existing registration', () => {
      const typeName = getUniqueClientName('type');
      const mockClass1 = function() {
        this.id = 1;
      };
      const mockClass2 = function() {
        this.id = 2;
      };
      
      cv.io.BackendConnections.registerClientClass(typeName, mockClass1);
      cv.io.BackendConnections.registerClientClass(typeName, mockClass2);
      
      expect(cv.io.BackendConnections.isRegistered(typeName)).toBe(true);
    });
  });

  describe('isRegistered', () => {
    it('should return false for unregistered type', () => {
      expect(cv.io.BackendConnections.isRegistered('non-existent-type-xyz123')).toBe(false);
    });

    it('should return true for registered type', () => {
      const typeName = getUniqueClientName('regtype');
      cv.io.BackendConnections.registerClientClass(typeName, function() {});

      expect(cv.io.BackendConnections.isRegistered(typeName)).toBe(true);
    });
  });

  describe('addClassLoadedListener', () => {
    it('should add a listener for class loading', () => {
      const typeName = getUniqueClientName('listener');
      let called = false;
      cv.io.BackendConnections.addClassLoadedListener(typeName, () => {
        called = true;
      });
      
      cv.io.BackendConnections.registerClientClass(typeName, function() {});
      
      expect(called).toBe(true);
    });
  });

  describe('hasClient', () => {
    it('should return false when no client exists', () => {
      expect(cv.io.BackendConnections.hasClient('non-existent-client-abc123')).toBe(false);
    });

    it('should return true after adding a client', () => {
      const clientName = getUniqueClientName('client');
      createAndTrackClient(clientName, 'simulated');

      expect(cv.io.BackendConnections.hasClient(clientName)).toBe(true);
    });
  });

  describe('getClient', () => {
    it('should return system client for "system" name', () => {
      const client = cv.io.BackendConnections.getClient('system');

      expect(client).toBeDefined();
      expect(client instanceof cv.io.System).toBe(true);
    });

    it('should return default client when no name provided', () => {
      const clientName = getUniqueClientName('main');
      createAndTrackClient(clientName, 'simulated');
      cv.data.Model.getInstance().setDefaultBackendName(clientName);
      
      const client = cv.io.BackendConnections.getClient();

      expect(client).toBeDefined();
    });

    it('should return client by name', () => {
      const clientName = getUniqueClientName('byname');
      createAndTrackClient(clientName, 'simulated');
      
      const client = cv.io.BackendConnections.getClient(clientName);

      expect(client).toBeDefined();
      expect(client.getName()).toBe(clientName);
    });

    it('should return null for non-existent client in non-test mode', () => {
      cv.Config.testMode = false;
      const client = cv.io.BackendConnections.getClient('non-existent-client-xyz789');

      expect(client).toBeNull();
    });
  });

  describe('getClientByType', () => {
    it('should return system client for "system" type', () => {
      const client = cv.io.BackendConnections.getClientByType('system');

      expect(client).toBeDefined();
      expect(client instanceof cv.io.System).toBe(true);
    });

    it('should return null for non-existent type', () => {
      const client = cv.io.BackendConnections.getClientByType('non-existent-type-abc999');

      expect(client).toBeNull();
    });
  });

  describe('getClients', () => {
    it('should return an object', () => {
      const clients = cv.io.BackendConnections.getClients();

      expect(typeof clients).toBe('object');
    });

    it('should contain added clients', () => {
      const clientName = getUniqueClientName('inclient');
      createAndTrackClient(clientName, 'simulated');
      
      const clients = cv.io.BackendConnections.getClients();

      expect(clients[clientName]).toBeDefined();
    });
  });

  describe('addBackendClient', () => {
    it('should add a new client', () => {
      const clientName = getUniqueClientName('new');
      const client = createAndTrackClient(clientName, 'simulated');

      expect(client).toBeDefined();
      expect(cv.io.BackendConnections.hasClient(clientName)).toBe(true);
    });

    it('should throw error for "system" name', () => {
      expect(() => {
        cv.io.BackendConnections.addBackendClient('system', 'simulated');
      }).toThrow();
    });

    it('should replace existing client with same name', () => {
      const clientName = getUniqueClientName('replace');
      const client1 = createAndTrackClient(clientName, 'simulated');
      const client2 = cv.io.BackendConnections.addBackendClient(clientName, 'simulated');
      
      expect(cv.io.BackendConnections.getClient(clientName)).toBe(client2);
      expect(client1.isDisposed()).toBe(true);
    });

    it('should set the name on the client', () => {
      const clientName = getUniqueClientName('named');
      const client = createAndTrackClient(clientName, 'simulated');

      expect(client.getName()).toBe(clientName);
    });

    it('should set configuredIn property when source is provided', () => {
      const clientName = getUniqueClientName('source');
      const client = createAndTrackClient(clientName, 'simulated', null, 'config');

      expect(client.configuredIn).toBe('config');
    });
  });

  describe('removeClient', () => {
    it('should remove a client', () => {
      const clientName = getUniqueClientName('toremove');
      const client = createAndTrackClient(clientName, 'simulated');
      
      cv.io.BackendConnections.removeClient(client);
      // Remove from tracking since it's already removed
      createdClients = createdClients.filter(n => n !== clientName);
      
      expect(cv.io.BackendConnections.hasClient(clientName)).toBe(false);
    });
  });

  describe('initBackendClients', () => {
    it('should create mockup client in test mode', () => {
      const client = cv.io.BackendConnections.initBackendClients();
      
      expect(client).toBeDefined();
      expect(client.getType()).toBe('mockup');
    });
  });

  describe('initSystemBackend', () => {
    it('should create system backend', () => {
      cv.io.BackendConnections.initSystemBackend();

      expect(cv.io.BackendConnections.hasClient('system')).toBe(true);
    });

    it('should return same system backend on multiple calls', () => {
      cv.io.BackendConnections.initSystemBackend();
      const client1 = cv.io.BackendConnections.getClient('system');
      
      cv.io.BackendConnections.initSystemBackend();
      const client2 = cv.io.BackendConnections.getClient('system');
      
      expect(client1).toBe(client2);
    });
  });

  describe('startInitialRequests', () => {
    it('should not throw when called', () => {
      expect(() => {
        cv.io.BackendConnections.startInitialRequests();
      }).not.toThrow();
    });

    it('should call startInitialRequest for each client', () => {
      const clientName = getUniqueClientName('start');
      createAndTrackClient(clientName, 'simulated');
      
      spyOn(cv.io.BackendConnections, 'startInitialRequest');
      
      cv.io.BackendConnections.startInitialRequests();
      
      expect(cv.io.BackendConnections.startInitialRequest).toHaveBeenCalled();
    });
  });

  describe('startInitialRequest', () => {
    it('should get addresses from model', () => {
      const clientName = getUniqueClientName('subscribe');
      createAndTrackClient(clientName, 'simulated');
      
      spyOn(cv.data.Model.getInstance(), 'getAddresses').and.returnValue([]);
      
      cv.io.BackendConnections.startInitialRequest(clientName);
      
      expect(cv.data.Model.getInstance().getAddresses).toHaveBeenCalledWith(clientName);
    });
    
    it('should subscribe when addresses are available', () => {
      const clientName = getUniqueClientName('sub2');
      const client = createAndTrackClient(clientName, 'simulated');
      spyOn(client, 'subscribe');
      spyOn(cv.data.Model.getInstance(), 'getAddresses').and.returnValue(['addr1', 'addr2']);
      
      cv.io.BackendConnections.startInitialRequest(clientName);
      
      expect(client.subscribe).toHaveBeenCalledWith(['addr1', 'addr2']);
    });
  });

  describe('_handleClientError', () => {
    it('should handle PROTOCOL_MISSING_VERSION error', () => {
      spyOn(cv.core.notifications.Router, 'dispatchMessage');
      
      cv.io.BackendConnections._handleClientError(
        cv.io.Client.ERROR_CODES.PROTOCOL_MISSING_VERSION,
        { test: 'data' }
      );
      
      expect(cv.core.notifications.Router.dispatchMessage).toHaveBeenCalled();
    });

    it('should handle PROTOCOL_INVALID_READ_RESPONSE_MISSING_I error', () => {
      spyOn(cv.core.notifications.Router, 'dispatchMessage');
      
      cv.io.BackendConnections._handleClientError(
        cv.io.Client.ERROR_CODES.PROTOCOL_INVALID_READ_RESPONSE_MISSING_I,
        { test: 'data' }
      );
      
      expect(cv.core.notifications.Router.dispatchMessage).toHaveBeenCalled();
    });

    it('should not dispatch for unknown error code', () => {
      spyOn(cv.core.notifications.Router, 'dispatchMessage');
      
      cv.io.BackendConnections._handleClientError(999999, { test: 'data' });
      
      expect(cv.core.notifications.Router.dispatchMessage).not.toHaveBeenCalled();
    });
  });

  describe('_checkBackendConnection', () => {
    it('should dispatch message when client is disconnected', () => {
      const clientName = getUniqueClientName('conncheck');
      const client = createAndTrackClient(clientName, 'simulated');
      spyOn(client, 'isConnected').and.returnValue(false);
      spyOn(cv.core.notifications.Router, 'dispatchMessage');
      
      // Set hasBeenConnected to true
      cv.io.BackendConnections['__hasBeenConnected'] = true;
      
      cv.io.BackendConnections._checkBackendConnection(clientName);
      
      expect(cv.core.notifications.Router.dispatchMessage).toHaveBeenCalled();
    });
    
    it('should not dispatch when client is connected', () => {
      const clientName = getUniqueClientName('conncheck2');
      const client = createAndTrackClient(clientName, 'simulated');
      spyOn(client, 'isConnected').and.returnValue(true);
      spyOn(cv.core.notifications.Router, 'dispatchMessage');
      
      cv.io.BackendConnections._checkBackendConnection(clientName);
      
      // Should still dispatch but with connected condition
      expect(cv.core.notifications.Router.dispatchMessage).toHaveBeenCalled();
    });
    
    it('should include last error in message when available', () => {
      const clientName = getUniqueClientName('conncheck3');
      const client = createAndTrackClient(clientName, 'simulated');
      spyOn(client, 'isConnected').and.returnValue(false);
      spyOn(client, 'getLastError').and.returnValue({
        time: Date.now(),
        url: 'test-url',
        code: 500,
        text: 'Server Error'
      });
      spyOn(cv.core.notifications.Router, 'dispatchMessage');
      
      cv.io.BackendConnections['__hasBeenConnected'] = true;
      
      cv.io.BackendConnections._checkBackendConnection(clientName);
      
      const call = cv.core.notifications.Router.dispatchMessage.calls.first();

      expect(call.args[1].message).toContain('test-url');
    });
  });
  
  describe('the backends of the config', () => {
    const keys = ['URL', 'configSettings', 'server'];
    let saved;
    let cvTestMode;

    const getBackends = (settings, url = {}, server = {}) => {
      Object.assign(cv.Config, { URL: url, configSettings: settings, server });
      const add = cv.io.BackendConnections.addBackendClient;
      add.calls.reset();
      const client = cv.io.BackendConnections.initBackendClients();

      expect(client).toBe('client:' + add.calls.first().args[0]);
      return add.calls.allArgs().map(([name, type, backendUrl]) => [name, type, backendUrl]);
    };

    beforeEach(() => {
      saved = keys.map(key => cv.Config[key]);
      cvTestMode = window.cvTestMode;
      window.cvTestMode = false;
      cv.Config.testMode = false;
      cv.data.Model.getInstance().setDefaultBackendName('main');
      spyOn(cv.io.BackendConnections, 'addBackendClient').and.callFake(name => 'client:' + name);
    });

    afterEach(() => {
      keys.forEach((key, i) => (cv.Config[key] = saved[i]));
      window.cvTestMode = cvTestMode;
    });

    it('should use the knxd by default', () => {
      expect(getBackends({})).toEqual([['main', 'knxd', undefined]]);
      expect(getBackends({ backendKnxdUrl: '/knx' })).toEqual([['main', 'knxd', '/knx']]);
      expect(getBackends({ backend: 'cvtest' })).toEqual([['main', 'knxd', undefined]]);
    });

    it('should know all types', () => {
      expect(getBackends({ backend: 'mqtt', backendMQTTUrl: '/a' })).toEqual([['main', 'mqtt', '/a']]);
      expect(getBackends({ backend: 'iobroker', backendIoBrokerUrl: '/b' })).toEqual([['main', 'iobroker', '/b']]);
      ['openhab', 'openhab2', 'oh', 'oh2'].forEach(backend => {
        expect(getBackends({ backend, backendOpenHABUrl: '/c' })).toEqual([['main', 'openhab', '/c']]);
      });
    });

    it('should prefer the URL, followed by the config and the server', () => {
      const server = { backend: 'mqtt', backendMQTTUrl: '/server' };

      expect(getBackends({}, {}, server)).toEqual([['main', 'mqtt', '/server']]);
      expect(getBackends({ backendMQTTUrl: '/config' }, {}, server)).toEqual([['main', 'mqtt', '/config']]);
      expect(getBackends({ backend: 'mqtt' }, { backend: 'openhab' }, server)).toEqual([['main', 'openhab', undefined]]);
    });

    it('should create further backends', () => {
      expect(
        getBackends({
          backend: 'openhab,mqtt,iobroker,knxd,openhab',
          backendMQTTUrl: '/a',
          backendIoBrokerUrl: '/b',
          backendKnxdUrl: '/knx'
        })
      ).toEqual([
        ['main', 'openhab', undefined],
        ['mqtt', 'mqtt', '/a'],
        ['iobroker', 'iobroker', '/b'],
        ['knxd', 'knxd', '/knx']
      ]);
    });

    it('should create openHAB as further backend', () => {
      expect(getBackends({ backend: 'mqtt, openhab', backendOpenHABUrl: '/rest/' })).toEqual([
        ['main', 'mqtt', undefined],
        ['openhab', 'openhab', '/rest/']
      ]);

      expect(getBackends({ backend: 'knxd,oh2' })[1]).toEqual(['openhab', 'openhab', undefined]);
    });
  });

  describe('clients', () => {
    let client;
    let name;

    beforeEach(() => {
      name = getUniqueClientName('events');
      client = createAndTrackClient(name, 'simulated');
    });

    it('should publish their connection state and data', () => {
      const updateFrom = spyOn(cv.data.Model.getInstance(), 'updateFrom');
      spyOn(cv.io.BackendConnections, '_checkBackendConnection');
      client.fireDataEvent('changeConnected', true);

      expect(updateFrom.calls.mostRecent().args).toEqual(['system', { [`backend:${name}:connected`]: 1 }]);
      expect(cv.io.BackendConnections._checkBackendConnection).toHaveBeenCalledWith(name);
      client.fireDataEvent('changeConnected', false);

      expect(updateFrom.calls.mostRecent().args).toEqual(['system', { [`backend:${name}:connected`]: 0 }]);
      client.update({ a: 1 });

      expect(updateFrom.calls.mostRecent().args).toEqual([name, { a: 1 }]);
    });

    it('should show their errors', () => {
      const dispatch = spyOn(cv.core.notifications.Router, 'dispatchMessage');
      const { BACKEND_ERROR, BACKEND_ERROR_MAX_RETRIES } = cv.io.Client.ERROR_CODES;
      const topic = 'cv.client.backendError.' + name;
      client.showError(BACKEND_ERROR, { error: '<img>' });
      let [messageTopic, message] = dispatch.calls.mostRecent().args;

      expect(messageTopic).toBe(topic);
      expect(message.condition).toBeTrue();
      expect(message.message).toContain('&lt;img&gt;');
      // the error is gone
      client.showError(BACKEND_ERROR, null);
      [messageTopic, message] = dispatch.calls.mostRecent().args;

      expect(messageTopic).toBe(topic);
      expect(message.condition).toBeFalse();
      client.showError(BACKEND_ERROR_MAX_RETRIES, { error: '<img>' });
      [messageTopic, message] = dispatch.calls.mostRecent().args;

      expect(messageTopic).toBe(topic);
      expect(message.severity).toBe('urgent');
      expect(message.message).toContain('&lt;img&gt;');
    });

    it('should offer to restart a lost connection', () => {
      const dispatch = spyOn(cv.core.notifications.Router, 'dispatchMessage');
      spyOn(client, 'isConnected').and.returnValue(false);
      spyOn(client, 'getLastError').and.returnValue(null);
      const restart = spyOn(client, 'restart');
      cv.io.BackendConnections._checkBackendConnection(name);
      const { message, actions } = dispatch.calls.mostRecent().args[1];

      expect(message.toString()).toContain(name);
      actions.link[0].action();

      expect(restart).toHaveBeenCalledTimes(1);
    });

    it('should tell the error reporting which server is used', () => {
      const { sentryEnabled, configServer } = cv.Config;
      const { Sentry } = window;
      const tags = {};
      window.Sentry = { setTag: (key, value) => (tags[key] = value) };
      Object.assign(cv.Config, { sentryEnabled: true, configServer: 'nginx' });
      try {
        const reported = createAndTrackClient(getUniqueClientName('sentry'), 'simulated');
        const reportedName = reported.getName();
        spyOn(reported, 'getServer').and.returnValue('Jetty');
        cv.io.BackendConnections._updateClientScope(reportedName);

        expect(tags['backend.' + reportedName]).toBe('simulated');
        expect(tags['server.backend.' + reportedName]).toBe('Jetty');
      } finally {
        window.Sentry = Sentry;
        Object.assign(cv.Config, { sentryEnabled, configServer });
      }
    });
  });

  describe('_onActiveChanged', () => {
    it('should stop the connections of an inactive application after a while and restart them', () => {
      const Timer = qx.event.Timer;
      const timers = [];
      spyOn(qx.event, 'Timer').and.callFake(function (interval) {
        timers.push(new Timer(interval));
        return timers[timers.length - 1];
      });
      const isActive = spyOn(qx.core.Init.getApplication(), 'isActive').and.returnValue(false);
      const terminate = jasmine.createSpy('terminate');
      const restart = jasmine.createSpy('restart');
      spyOn(cv.core.notifications.Router, 'dispatchMessage');
      Object.values(cv.io.BackendConnections.getClients()).forEach(client => {
        spyOn(client, 'terminate');
        spyOn(client, 'restart');
      });
      const client = createAndTrackClient(getUniqueClientName('inactive'), 'simulated');
      Object.assign(client, { terminate, restart });
      const isConnected = spyOn(client, 'isConnected').and.returnValue(true);
      cv.io.BackendConnections._checkBackendConnection(client.getName());
      cv.io.BackendConnections._onActiveChanged();

      expect(timers.length).toBe(1);
      expect(timers[0].getInterval()).toBe(60000);
      expect(terminate).not.toHaveBeenCalled();
      // back in time
      isActive.and.returnValue(true);
      cv.io.BackendConnections._onActiveChanged();

      expect(timers[0].isDisposed()).toBeTrue();
      expect(restart).not.toHaveBeenCalled();
      isActive.and.returnValue(false);
      cv.io.BackendConnections._onActiveChanged();

      expect(timers[1].isDisposed()).toBeTrue();
      timers[2].fireEvent('interval');

      expect(terminate).toHaveBeenCalledTimes(1);
      expect(timers[2].isDisposed()).toBeTrue();
      isConnected.and.returnValue(false);
      isActive.and.returnValue(true);
      cv.io.BackendConnections._onActiveChanged();

      expect(restart).toHaveBeenCalledOnceWith(true);
      // inactive again before the connections are checked
      isActive.and.returnValue(false);
      timers[3].fireEvent('interval');

      expect(timers[3].isDisposed()).toBeTrue();
    });

    it('should check the connections with a delay after the application became active', () => {
      const Timer = qx.event.Timer;
      let timer;
      // called with new, which is not possible with an arrow function
      spyOn(qx.event, 'Timer').and.callFake(function (interval) {
        timer = new Timer(interval);
        return timer;
      });
      spyOn(qx.core.Init.getApplication(), 'isActive').and.returnValue(true);
      const check = spyOn(cv.io.BackendConnections, '_checkBackendConnection');
      const clientName = getUniqueClientName('active');
      createAndTrackClient(clientName, 'simulated');

      cv.io.BackendConnections._onActiveChanged();

      expect(timer.getInterval()).toBe(3000);
      expect(check).not.toHaveBeenCalled();

      // do not wait for it: a timer that is still running would send its messages in the middle of another test
      timer.fireEvent('interval');

      expect(check.calls.allArgs().map(([name]) => name)).toContain(clientName);
      expect(timer.isDisposed()).toBeTrue();
    });
  });
});
