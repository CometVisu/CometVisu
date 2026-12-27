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
 * Unit tests for the transport with Server-Sent-Events
 */
describe('testing cv.io.transport.Sse', () => {
  let client;
  let transport;
  let sources;
  let originalEventSource;

  const current = () => sources[sources.length - 1];

  beforeEach(() => {
    jasmine.clock().install();
    originalEventSource = window.EventSource;
    sources = [];
    /**
     * @param url
     */
    const FakeEventSource = function (url) {
      this.url = url;
      this.readyState = FakeEventSource.CONNECTING;
      this.listeners = {};
      this.addEventListener = (type, callback) => {
        this.listeners[type] = this.listeners[type] || [];
        this.listeners[type].push(callback);
      };
      this.emit = (type, event = {}) => {
        if (type === 'error' || type === 'open') {
          this['on' + type](event);
        }
        (this.listeners[type] || []).forEach(callback => callback(event));
      };
      this.open = () => {
        this.readyState = FakeEventSource.OPEN;
        this.emit('open');
      };
      this.close = () => {
        this.readyState = FakeEventSource.CLOSED;
      };
      sources.push(this);
    };
    Object.assign(FakeEventSource, { CONNECTING: 0, OPEN: 1, CLOSED: 2 });
    window.EventSource = FakeEventSource;

    client = new cv.io.Client('openhab');
    spyOn(client, 'update');
    spyOn(client, 'doRequest').and.callFake((url, data, callback, context) => {
      const response = { getTarget: () => ({ getResponse: () => ({ v: '0.1', s: 'ID' }), getResponseHeader: () => null }) };
      callback.call(context, response);
    });
    transport = client.getCurrentTransport();
    client.login(true);
    client.subscribe(['Item_1', 'Item_2']);
  });

  afterEach(() => {
    client.dispose();
    window.EventSource = originalEventSource;
    jasmine.clock().uninstall();
  });

  it('should request the subscribed addresses', () => {
    expect(transport).toBeInstanceOf(cv.io.transport.Sse);
    expect(sources.length).toBe(1);
    expect(current().url).toBe('/rest/cv/r?s=ID&a=Item_1&a=Item_2');
    expect(client.isConnected()).toBeFalse();
    current().open();

    expect(client.isConnected()).toBeTrue();
    expect(transport.isConnectionRunning()).toBeTrue();
    current().emit('message', { data: '{"d": {"Item_1": "ON"}, "i": 1}' });

    expect(client.update).toHaveBeenCalledOnceWith({ Item_1: 'ON' });
    expect(client.isDataReceived()).toBeTrue();
  });

  it('should inform about other topics, also after a reconnect', () => {
    const first = jasmine.createSpy('first');
    const second = jasmine.createSpy('second');
    const context = {};
    // the connection has not been established yet
    transport.subscribe('rss', first, context);
    current().open();
    transport.subscribe('rss', second);
    const event = { data: 'news' };
    current().emit('rss', event);

    expect(first).toHaveBeenCalledOnceWith(event);
    expect(first.calls.mostRecent().object).toBe(context);
    expect(second).toHaveBeenCalledOnceWith(event);

    transport.restart(true);
    current().open();
    current().emit('rss', event);

    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(2);
  });

  it('should leave the reconnect after a lost connection to the browser', () => {
    current().open();
    current().readyState = EventSource.CONNECTING;
    current().emit('error');

    expect(client.isConnected()).toBeFalse();
    jasmine.clock().tick(60000);

    expect(sources.length).toBe(1);
  });

  it('should reconnect with a delay when the browser has given up', () => {
    current().open();
    current().close();
    current().emit('error');
    current().emit('error');

    expect(sources.length).toBe(1);
    jasmine.clock().tick(transport.RECONNECT_DELAY);

    expect(sources.length).toBe(2);
    current().open();

    expect(client.isConnected()).toBeTrue();
    jasmine.clock().tick(60000);

    expect(sources.length).toBe(2);
  });

  it('should only restart a working connection if everything has to be loaded again', () => {
    current().open();
    transport.restart(false);

    expect(sources.length).toBe(1);
    transport.restart(true);

    expect(sources.length).toBe(2);
    expect(sources[0].readyState).toBe(EventSource.CLOSED);
  });

  it('should replace a connection that is not established yet', () => {
    transport.restart(true);

    expect(sources[0].readyState).toBe(EventSource.CLOSED);
  });

  it('should be possible to restart a terminated connection', () => {
    current().open();
    client.terminate();

    expect(sources[0].readyState).toBe(EventSource.CLOSED);
    // this is what tells the application that a restart is needed
    expect(client.isConnected()).toBeFalse();
    jasmine.clock().tick(60000);

    expect(sources.length).toBe(1);
    client.restart();

    expect(sources.length).toBe(2);
  });

  it('should not reconnect after it has been terminated', () => {
    current().close();
    current().emit('error');
    client.terminate();
    jasmine.clock().tick(60000);

    expect(sources.length).toBe(1);
  });

  it('should close the connection when the client is disposed', () => {
    current().open();
    client.dispose();

    expect(current().readyState).toBe(EventSource.CLOSED);
  });
});
