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
 *
 */

/**
 * Unit tests for the knxd (CometVisu protocol) client
 *
 * Tests the knxd availability handling: the cometvisu-knx-fcgi backend
 * reports a lost connection to knxd with a "knxd" field in its /r and /w
 * responses. That must be shown in the notification center with the outage
 * duration and removed again when knxd is back.
 */
describe('testing cv.io.Client', () => {
  describe('getKnxdStatus', () => {
    var knxdStatus = { ok: false, since: 1763000000, lastOk: 1762990000 };

    it('should return the knxd status of a parsed response', () => {
      expect(cv.io.Client.getKnxdStatus({ knxd: knxdStatus })).toBe(knxdStatus);
    });

    it('should parse a raw response body', () => {
      expect(cv.io.Client.getKnxdStatus('{"knxd":{"ok":false,"since":1}}')).toEqual({ ok: false, since: 1 });
    });

    it('should return null when no outage is reported', () => {
      expect(cv.io.Client.getKnxdStatus({ knxd: { ok: true } })).toBeNull();
      expect(cv.io.Client.getKnxdStatus({ d: {}, i: 1 })).toBeNull();
      expect(cv.io.Client.getKnxdStatus(null)).toBeNull();
      expect(cv.io.Client.getKnxdStatus('not a json body')).toBeNull();
    });
  });

  describe('knxd availability', () => {
    var client;

    beforeEach(() => {
      client = new cv.io.Client('knxd');
      client.setName('main');
      spyOn(cv.core.notifications.Router, 'dispatchMessage');
    });

    afterEach(() => {
      if (client && !client.isDisposed()) {
        client.dispose();
      }
      client = null;
    });

    it('should show a message when the backend reports a knxd outage', () => {
      const since = Math.floor(Date.now() / 1000) - 70;

      expect(client.reportKnxdStatus({ knxd: { ok: false, since: since, lastOk: since - 10 } })).toBe('outage');

      const args = cv.core.notifications.Router.dispatchMessage.calls.mostRecent().args;

      expect(args[0]).toBe('cv.client.knxd.main');
      expect(args[1].unique).toBe(true);
      expect(args[1].condition).toBe(true);
      expect(args[1].severity).toBe('high');
      // the chosen time format is locale dependent, the duration is not
      expect(args[1].message).toContain('1 min');
      // the message is kept up to date while the outage lasts
      expect(client._knxdTimer).toBeDefined();
    });

    it('should report a persisting outage only once', () => {
      const response = { knxd: { ok: false, since: 1763000000, lastOk: 1762990000 } };

      expect(client.reportKnxdStatus(response)).toBe('outage');
      expect(client.reportKnxdStatus(response)).toBeNull();
      expect(cv.core.notifications.Router.dispatchMessage.calls.count()).toBe(1);
    });

    it('should remove the message when knxd is available again', () => {
      client.reportKnxdStatus({ knxd: { ok: false, since: 1763000000 } });

      expect(client.reportKnxdStatus({ d: {}, i: 1 })).toBe('recovery');

      const args = cv.core.notifications.Router.dispatchMessage.calls.mostRecent().args;

      expect(args[0]).toBe('cv.client.knxd.main');
      expect(args[1].condition).toBe(false);
      // the update timer is stopped and removed
      expect(client._knxdTimer).toBeNull();
    });

    it('should not report anything while knxd is available', () => {
      expect(client.reportKnxdStatus({ d: {}, i: 1 })).toBeNull();

      expect(cv.core.notifications.Router.dispatchMessage).not.toHaveBeenCalled();
    });

    it('should report an outage reported by a write request', () => {
      const req = {
        getResponse() {
          return { error: 'write failed', knxd: { ok: false, since: 1763000000 } };
        },
        serverErrorHandled: false
      };

      client._onWriteError({ getTarget: () => req });

      // the failed write is not a lost connection to the backend
      expect(req.serverErrorHandled).toBe(true);
      expect(cv.core.notifications.Router.dispatchMessage).toHaveBeenCalled();
    });

    it('should ignore write errors without knxd information', () => {
      const req = {
        getResponse() {
          return { error: 'write failed' };
        },
        serverErrorHandled: false
      };

      client._onWriteError({ getTarget: () => req });

      expect(req.serverErrorHandled).toBe(false);
      expect(cv.core.notifications.Router.dispatchMessage).not.toHaveBeenCalled();
    });

    it('should format the outage duration', () => {
      expect(client._formatDuration(5)).toBe('5 s');
      expect(client._formatDuration(65)).toBe('1 min 5 s');
      expect(client._formatDuration(3 * 3600 + 4 * 60 + 7)).toBe('3 h 4 min 7 s');
    });
  });

  describe('subscribing single addresses', () => {
    let client;

    beforeEach(() => {
      client = new cv.io.Client('knxd');
      client.addresses = ['1/1/1'];
      spyOn(client, 'delayedRestart');
      spyOn(client, 'isConnected').and.returnValue(true);
    });

    afterEach(() => client.dispose());

    it('should restart the connection for a new address', () => {
      client.addSubscription('2/2/2');

      expect(client.addresses).toEqual(['1/1/1', '2/2/2']);
      expect(client.delayedRestart).toHaveBeenCalledTimes(1);
    });

    it('should ignore an address that is already subscribed', () => {
      client.addSubscription('1/1/1');

      expect(client.addresses).toEqual(['1/1/1']);
      expect(client.delayedRestart).not.toHaveBeenCalled();
    });
  });

  describe('login and subscription', () => {
    let client;
    let transport;
    let respond;

    beforeEach(() => {
      client = new cv.io.Client('knxd', '/proxy/cgi-bin/l');
      transport = client.getCurrentTransport();
      spyOn(transport, 'connect');
      spyOn(client, 'doRequest').and.callFake((url, data, callback, context) => {
        respond = (response, server = 'Apache') =>
          callback.call(context, {
            getTarget: () => ({ getResponse: () => response, getResponseHeader: () => server })
          });
      });
    });

    afterEach(() => {
      client.dispose();
    });

    it('should connect when there are addresses to read', () => {
      const context = {};
      const callback = jasmine.createSpy('callback');
      client.login(true, null, callback, context);

      expect(client.doRequest.calls.mostRecent().args[0]).toBe('/proxy/cgi-bin/l');
      respond({ v: '0.0.1', s: 'SESSION-ID' });

      expect(client.getServer()).toBe('Apache');
      expect(callback.calls.mostRecent().object).toBe(context);
      expect(transport.connect).not.toHaveBeenCalled();
      client.subscribe(['1/2/3']);

      expect(transport.connect).toHaveBeenCalledTimes(1);
      expect(client.buildRequest()).toEqual({ s: 'SESSION-ID', a: ['1/2/3'] });
    });

    it('should inform everyone who wants to login', () => {
      const first = jasmine.createSpy('first');
      const second = jasmine.createSpy('second');
      const context = {};
      client.login(true, null, first);
      respond({ v: '0.0.1', s: '0' });
      client.login(true, null, second, context);

      expect(client.doRequest).toHaveBeenCalledTimes(1);
      expect(first).toHaveBeenCalledTimes(1);
      expect(second).toHaveBeenCalledTimes(1);
      expect(second.calls.mostRecent().object).toBe(context);
      expect(() => client.login(true)).not.toThrow();
    });

    it('should login again after it has been stopped', () => {
      spyOn(transport, 'abort');
      client.login(true);
      respond({ v: '0.0.1', s: '0' });
      client.subscribe(['1/2/3']);
      client.subscribe([]);

      expect(transport.abort).toHaveBeenCalledTimes(1);
      client.subscribe(['1/2/4']);

      expect(client.doRequest).toHaveBeenCalledTimes(2);
      respond({ v: '0.0.1', s: '0' });

      expect(transport.connect).toHaveBeenCalledTimes(2);
    });

    it('should apply the configuration sent by the backend', () => {
      client.login(true);
      respond({ v: '0.0.1', s: '0', c: { baseURL: '/other', transport: 'sse', resources: { read: 'events' } } });

      expect(client.getCurrentTransport()).toBeInstanceOf(cv.io.transport.Sse);
      expect(transport.isDisposed()).toBeTrue();
      expect(client.getResourcePath('read')).toBe('/other/events');
      expect(client.getResourcePath('write')).toBeNull();
    });

    it('should not share the resources with other clients', () => {
      const other = new cv.io.Client('knxd');
      client.setResourcePath('charts', 'my-charts');

      expect(client.getResourcePath('charts')).toBe('/proxy/cgi-bin/my-charts');
      expect(other.getResourcePath('charts')).toBeNull();
      other.dispose();
    });
  });

  describe('requests', () => {
    let client;

    beforeEach(() => {
      client = new cv.io.Client('knxd');
      client.session = 'ID';
      client.addresses = ['1/2/3', '1/2/4'];
    });

    afterEach(() => {
      client.dispose();
    });

    it('should create the parameters', () => {
      expect(client.buildRequest(['1/1/1'])).toEqual({ s: 'ID', a: ['1/1/1'] });
      client.filters = ['f1'];

      expect(client.buildRequest()).toEqual({ s: 'ID', a: ['1/2/3', '1/2/4'], f: ['f1'] });
      expect(client.buildRequest(null, true)).toBe('s=ID&a=1/2/3&a=1/2/4&f=f1');

      // index and time have to be the first ones
      expect(client.getQueryString({ s: 'ID', a: ['1', '2'], i: 5 })).toBe('i=5&s=ID&a=1&a=2');
      expect(client.getQueryString({ t: 0 })).toBe('t=0');
      expect(client.getQueryString(null)).toBe('');
    });

    it('should send values', () => {
      spyOn(client, 'doRequest');
      client.write('1/2/3', '80');
      const [url, data] = client.doRequest.calls.mostRecent().args;

      expect(url).toBe('/cgi-bin/w');
      expect(data.s).toBe('ID');
      expect(data.a).toBe('1/2/3');
      expect(data.v).toBe('80');
    });

    it('should remember the last error until it is connected again', () => {
      const req = {
        getStatus: () => 500,
        getStatusText: () => 'Server error',
        getResponse: () => 'failed',
        getUrl: () => '/cgi-bin/r'
      };
      client.setConnected(true);
      client._onError({ getTarget: () => Object.assign({ serverErrorHandled: true }, req) });

      expect(client.isConnected()).toBeTrue();
      client._onError({ getTarget: () => req });

      expect(client.isConnected()).toBeFalse();
      expect(client.getLastError()).toEqual(jasmine.objectContaining({ code: 500, text: 'Server error' }));
      client.setConnected(true);

      expect(client.getLastError()).toBeNull();
    });
  });
});
