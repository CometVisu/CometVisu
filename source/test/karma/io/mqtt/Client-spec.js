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
 * Unit tests for the MQTT client, the Paho library is replaced by a fake broker connection
 */
describe('testing cv.io.mqtt.Client', () => {
  let client;
  let broker;
  let originalPaho;

  beforeEach(() => {
    originalPaho = window.Paho;
    /**
     * Behaves like the client of the Paho library: only a connected client accepts subscriptions and messages.
     * @param url
     */
    const Client = function (url) {
      broker = this;
      this.url = url;
      this.connected = false;
      this.subscriptions = [];
      this.sent = [];
      this.connect = jasmine.createSpy('connect').and.callFake(options => {
        this.options = options;
      });
      this.accept = () => {
        this.connected = true;
        this.subscriptions = [];
        this.options.onSuccess({});
      };
      this.lose = () => {
        this.connected = false;
        this.onConnectionLost({ errorCode: 7, errorMessage: 'socket error' });
      };
      const assertConnected = () => {
        if (!this.connected) {
          throw new Error('Invalid state not connected');
        }
      };
      this.disconnect = jasmine.createSpy('disconnect').and.callFake(() => {
        assertConnected();
        this.connected = false;
        if (this.onConnectionLost) {
          this.onConnectionLost({ errorCode: 0, errorMessage: '' });
        }
      });
      this.subscribe = topic => {
        assertConnected();
        this.subscriptions.push(topic);
      };
      this.send = message => {
        assertConnected();
        this.sent.push(message);
      };
    };
    /**
     * @param payload
     */
    const Message = function (payload) {
      this.payload = payload;
    };
    window.Paho = { MQTT: { Client, Message } };
    client = new cv.io.mqtt.Client('mqtt', 'ws://user:secret@broker:9001/');
    spyOn(client, 'update');
  });

  afterEach(() => {
    if (!client.isDisposed()) {
      client.dispose();
    }
    window.Paho = originalPaho;
  });

  it('should use the credentials of the config or of the URL', () => {
    client.login(true);

    expect(broker.url).toContain('broker:9001');
    expect(broker.options.userName).toBe('user');
    expect(broker.options.password).toBe('secret');

    client.login(true, { username: 'other', password: 'password' });

    expect(broker.options.userName).toBe('other');
    expect(broker.options.password).toBe('password');
  });

  it('should subscribe and forward the received messages', () => {
    const context = {};
    const callback = jasmine.createSpy('callback').and.callFake(() => client.subscribe(['a/b', 'c']));
    client.login(true, null, callback, context);

    expect(client.isConnected()).toBeFalse();
    broker.accept();

    expect(client.isConnected()).toBeTrue();
    expect(callback.calls.mostRecent().object).toBe(context);
    expect(broker.subscriptions).toEqual(['a/b', 'c']);

    broker.onMessageArrived({ topic: 'a/b', payloadString: '42' });

    expect(client.update).toHaveBeenCalledOnceWith({ 'a/b': '42' });
  });

  it('should ignore messages with binary content', () => {
    client.login(true);
    broker.accept();
    const message = { topic: 'image' };
    Object.defineProperty(message, 'payloadString', {
      get: () => {
        throw new Error('Malformed UTF data');
      }
    });

    expect(() => broker.onMessageArrived(message)).not.toThrow();
    expect(client.update).not.toHaveBeenCalled();
  });

  it('should subscribe again after a reconnect, but only login once', () => {
    const callback = jasmine.createSpy('callback');
    client.login(true, null, callback);
    broker.accept();
    client.subscribe(['first']);
    client.addSubscription('second');
    client.addSubscription('second');

    expect(broker.subscriptions).toEqual(['first', 'second']);

    broker.lose();

    expect(client.isConnected()).toBeFalse();
    // e.g. a page with new addresses is shown while the connection is lost
    expect(() => client.addSubscription('third')).not.toThrow();
    broker.accept();

    expect(client.isConnected()).toBeTrue();
    expect(broker.subscriptions).toEqual(['first', 'second', 'third']);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('should accept subscriptions before the connection exists', () => {
    client.addSubscription('early');
    client.login(true);
    broker.accept();

    expect(broker.subscriptions).toEqual(['early']);
    expect(() => client.subscribe()).not.toThrow();
  });

  it('should send values with and without options', () => {
    client.login(true);
    client.write('topic', 1);

    expect(broker.sent).toEqual([]);
    broker.accept();
    client.write('topic', 1);
    client.write('topic', 'ON', { qos: 1, retain: true });

    expect(broker.sent.map(m => [m.destinationName, m.payload, m.qos, m.retained])).toEqual([
      ['topic', '1', undefined, undefined],
      ['topic', 'ON', 1, true]
    ]);
  });

  it('should restart the connection', () => {
    client.login(true);
    broker.accept();
    client.subscribe(['topic']);
    client.restart(true);

    expect(client.isConnected()).toBeFalse();
    expect(broker.connect).toHaveBeenCalledTimes(2);
    broker.accept();

    expect(broker.subscriptions).toEqual(['topic']);
  });

  it('should show why the connection is not possible', () => {
    const router = cv.core.notifications.Router.getInstance();
    spyOn(router, 'dispatchMessage');
    client.login(true);
    broker.options.onFailure({ errorCode: 8, errorMessage: 'refused' });

    expect(client.isConnected()).toBeFalse();
    expect(router.dispatchMessage.calls.mostRecent().args[1].message).toContain('refused');

    broker.connect.and.throwError('already connected');
    client.restart();

    expect(router.dispatchMessage.calls.mostRecent().args[1].message).toContain('already connected');
  });

  it('should close the connection when it is disposed', () => {
    client.login(true);
    broker.accept();
    client.dispose();

    expect(broker.disconnect).toHaveBeenCalledTimes(1);
  });
});
