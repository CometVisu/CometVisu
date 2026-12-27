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


describe('cv.io.openhab.Rest thing status', () => {
  let client;
  let requests;
  let originalEventSource;

  beforeEach(() => {
    originalEventSource = window.EventSource;
    window.EventSource = function () {
      this.addEventListener = () => {};
      this.close = () => {};
    };
    requests = {};
    client = new cv.io.openhab.Rest('openhab', '/rest/');
    spyOn(client, 'createAuthorizedRequest').and.callFake(url => {
      const request = {
        send: () => {},
        addListener: (name, callback) => {
          request.respond = response => callback({ getTarget: () => ({ getResponse: () => response }) });
        }
      };
      requests[url.split('?')[0]] = request;
      return request;
    });
    spyOn(client, 'update');
  });

  afterEach(() => {
    client.terminate();
    client.dispose();
    window.EventSource = originalEventSource;
  });

  it('should read the status of things with and without a bridge', () => {
    client.subscribe(['Item', 'members:Group', 'denonmarantz:avr:1', 'squeezebox:player:lms:2', 'sony:scalar:unknown']);
    requests.things.respond([
      { UID: 'denonmarantz:avr:1', statusInfo: { status: 'ONLINE' } },
      { UID: 'squeezebox:player:lms:2', statusInfo: { status: 'OFFLINE' } },
      { UID: 'not:subscribed:thing', statusInfo: { status: 'ONLINE' } }
    ]);

    expect(client.update).toHaveBeenCalledOnceWith({
      'denonmarantz:avr:1': 'ONLINE',
      'squeezebox:player:lms:2': 'OFFLINE',
      'sony:scalar:unknown': 'REMOVED'
    });
  });

  it('should not request things when only items are used', () => {
    client.subscribe(['Item', 'members:Group']);

    expect(requests.things).toBeUndefined();
  });

  it('should read the state of a single item or thing', async () => {
    client.createAuthorizedRequest.and.callFake(url => {
      const listeners = {};
      const [name, result] = {
        'items/Light?fields=state': ['success', { state: 'ON' }],
        'things/hue%3Alamp%3A1/status': ['success', { status: 'ONLINE' }]
      }[url] || ['fail'];
      return {
        addListener: (type, callback) => (listeners[type] = callback),
        getResponse: () => result,
        send: () => listeners[name]()
      };
    });

    expect(await client.readState('Light')).toBe('ON');
    expect(await client.readState('hue:lamp:1')).toBe('ONLINE');
    expect(await client.readState('unknown')).toBeNull();
  });

  it('should provide the things with the data type for their status', () => {
    expect(client.hasProvider('things')).toBeTrue();
    expect(client.getProviderUrl('things')).toBe('/rest/things?summary=true');
    expect(client.getProviderConvertFunction('things', 'dp')([{ UID: 'hue:lamp:1', label: 'Lamp' }])).toEqual({
      Thing: [{ value: 'hue:lamp:1', label: 'Lamp', hints: { transform: 'OH:thing-status' } }]
    });
  });

  it('should count the active members of groups', () => {
    const item = (name, type, state) => ({ name, type, state });
    const response = [{
      name: 'Group',
      type: 'Group',
      state: 'NULL',
      members: [
        item('C1', 'Contact', 'OPEN'),
        item('C2', 'Contact', 'CLOSED'),
        item('C3', 'Contact', 'NULL'),
        item('Color1', 'Color', '120,100,50'),
        item('Color2', 'Color', '120,100,0'),
        item('Color3', 'Color', 'NULL'),
        item('P1', 'Number:Power', '12 W')
      ]
    }];
    client.subscribe(['number:Group', 'members:Group']);
    requests.items.respond(response);

    const update = client.update.calls.mostRecent().args[0];

    expect(update['number:Group']).toBe(3);
    expect(update['members:Group'].filter(m => m.active).map(m => m.name)).toEqual(['C1', 'Color1', 'P1']);

    // reading all states again must not register the group members twice
    client.restart(true);
    requests.items.respond(response);
    client.update.calls.reset();
    client.handleMessage({
      type: 'message',
      data: JSON.stringify({
        type: 'ItemStateChangedEvent',
        topic: 'openhab/items/C2/statechanged',
        payload: JSON.stringify({ type: 'OpenClosed', value: 'OPEN' })
      })
    });

    expect(client.update.calls.mostRecent().args[0]['number:Group']).toBe(4);
  });
});

describe('cv.io.openhab.Rest communication', () => {
  let client;
  let requests;
  let sources;
  let originalEventSource;

  const currentSource = () => sources[sources.length - 1];
  const requestsOf = path => requests.filter(({ url }) => url.split('?')[0] === path);

  beforeEach(() => {
    jasmine.clock().install();
    originalEventSource = window.EventSource;
    sources = [];
    window.EventSource = function (url) {
      this.url = url;
      this.closed = false;
      this.addEventListener = () => {};
      this.close = () => {
        this.closed = true;
      };
      sources.push(this);
    };
    requests = [];
    client = new cv.io.openhab.Rest('openhab', '/rest/');
    client.setName('openhab');
    spyOn(client, 'update');
    const original = client.createAuthorizedRequest.bind(client);
    spyOn(client, 'createAuthorizedRequest').and.callFake((url = '', method = 'GET') => {
      const xhr = original(url, method);
      const listeners = {};
      const request = {
        url,
        method,
        headers: {},
        sent: false,
        respond: (response, header = null) =>
          listeners.success({ getTarget: () => ({ getResponse: () => response, getResponseHeader: () => header }) })
      };
      spyOn(xhr, 'addListener').and.callFake((type, callback) => (listeners[type] = callback));
      spyOn(xhr, 'setRequestHeader').and.callFake((name, value) => (request.headers[name] = value));
      spyOn(xhr, 'setRequestData').and.callFake(data => (request.data = data));
      spyOn(xhr, 'send').and.callFake(() => (request.sent = true));
      requests.push(request);
      return xhr;
    });
  });

  afterEach(() => {
    client.terminate();
    client.dispose();
    window.EventSource = originalEventSource;
    jasmine.clock().uninstall();
  });

  it('should login with a token', () => {
    const context = {};
    const callback = jasmine.createSpy('callback');

    expect(client.canAuthorize()).toBeFalse();
    client.login(true, { username: 'token' }, callback, context);

    expect(client.canAuthorize()).toBeTrue();
    expect(requests.length).toBe(1);
    requests[0].respond({}, 'Jetty');

    expect(callback.calls.mostRecent().object).toBe(context);
    expect(client.getServer()).toBe('Jetty');
    const req = { setRequestHeader: jasmine.createSpy('setRequestHeader') };
    client.authorize(req);

    expect(req.setRequestHeader).toHaveBeenCalledOnceWith('Authorization', 'Bearer token');
  });

  it('should send values and run scenes', () => {
    client.write('Light', 0);
    client.write('scene:morning', '1');

    expect(requests.map(({ url, method, data, sent }) => [url, method, data, sent])).toEqual([
      ['items/Light', 'POST', '0', true],
      ['rules/morning/runnow', 'POST', undefined, true]
    ]);
    expect(requests[0].headers['Content-Type']).toBe('text/plain');
  });

  it('should listen to the events of things only when they are needed', () => {
    client.subscribe(['Item']);

    expect(currentSource().url).toBe('/rest/events?topics=openhab/items/*/statechanged');
    client.addSubscription('Item');
    client.restart(true);

    expect(sources.length).toBe(1);

    // e.g. a page with the status of a thing has been opened
    client.addSubscription('hue:lamp:1');
    client.restart(true);

    expect(sources.length).toBe(2);
    expect(sources[0].closed).toBeTrue();
    expect(currentSource().url).toBe('/rest/events?topics=openhab/*/*/*changed');
  });

  it('should update the status of things', () => {
    const event = payload => ({
      type: 'message',
      data: JSON.stringify({
        type: 'ThingStatusInfoChangedEvent',
        topic: 'openhab/things/hue:lamp:1/statuschanged',
        payload: JSON.stringify(payload)
      })
    });
    client.handleMessage(event([{ status: 'OFFLINE' }, { status: 'ONLINE' }]));
    client.handleMessage(event({ status: 'ONLINE' }));
    client.handleMessage({ type: 'alive' });

    expect(client.update.calls.allArgs()).toEqual([[{ 'hue:lamp:1': 'OFFLINE' }], [{ 'hue:lamp:1': 'ONLINE' }]]);
  });

  it('should provide the options of an item', () => {
    const options = [{ value: '1', label: 'One' }];
    client.subscribe(['Item']);
    requestsOf('items')[0].respond([{ name: 'Item', state: '1', stateDescription: { options } }]);

    expect(client.update).toHaveBeenCalledOnceWith({ Item: '1', 'options:Item': options });
    expect(client.isDataReceived()).toBeTrue();
  });

  it('should reconnect, also when the backend was never reachable', () => {
    client.subscribe(['Item']);
    // the states could not be read
    currentSource().onerror();
    currentSource().onerror();
    jasmine.clock().tick(4999);

    expect(sources.length).toBe(1);
    jasmine.clock().tick(1);

    expect(sources.length).toBe(2);
    expect(sources[0].closed).toBeTrue();
    expect(requestsOf('items').length).toBe(2);
    currentSource().onopen();

    expect(client.isConnected()).toBeTrue();
    jasmine.clock().tick(60000);

    expect(sources.length).toBe(2);
  });

  it('should reconnect less often after many retries', () => {
    client.subscribe(['Item']);
    for (let i = 0; i < 11; i++) {
      currentSource().onerror();
      jasmine.clock().tick(5000);
    }

    expect(sources.length).toBe(12);
    currentSource().onerror();
    jasmine.clock().tick(59000);

    expect(sources.length).toBe(12);
    jasmine.clock().tick(1000);

    expect(sources.length).toBe(13);
  });

  it('should reconnect immediately when the user asks for it', () => {
    client.subscribe(['Item']);
    currentSource().onopen();
    client.restart();

    expect(sources.length).toBe(1);
    currentSource().onerror();
    client.restart();

    expect(sources.length).toBe(2);
    expect(sources[0].closed).toBeTrue();
    jasmine.clock().tick(60000);

    expect(sources.length).toBe(2);
  });

  it('should not reconnect after it has been terminated', () => {
    client.subscribe(['Item']);
    currentSource().onopen();
    currentSource().onerror();
    client.terminate();
    jasmine.clock().tick(60000);

    expect(sources.length).toBe(1);
    expect(client.isConnected()).toBeFalse();
    client.restart(true);

    expect(sources.length).toBe(2);
  });

  describe('charts', () => {
    const params = map => new URL(client.getResourcePath('charts', map), 'http://localhost').searchParams;
    const duration = map => {
      const query = params(map);
      return (new Date(query.get('endtime')) - new Date(query.get('starttime'))) / 1000;
    };

    it('should request the persisted states of an item', () => {
      expect(client.getResourcePath('charts', { src: 'Item' })).toBe('/rest/persistence/items/Item?');
      expect(client.getResourcePath('charts', { src: 'rrd4j:Item' })).toBe(
        '/rest/persistence/items/Item?serviceId=rrd4j'
      );

      expect(client.getResourcePath('rsslog', { item: 'Log' })).toBe('/rest/persistence/items/Log');
      expect(client.getResourcePath('unknown')).toBeNull();
    });

    it('should support relative and absolute times', () => {
      jasmine.clock().mockDate(new Date(Date.UTC(2026, 0, 10)));

      expect(params({ src: 'Item', start: 'end-day', end: 'now' }).get('endtime')).toBe('2026-01-10T00:00:00Z');
      expect(params({ src: 'Item', start: 'end-day', end: 'now' }).get('starttime')).toBe('2026-01-09T00:00:00Z');
      const units = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2592000, year: 31536000 };
      Object.keys(units).forEach(unit => {
        expect(duration({ src: 'Item', start: 'end-2' + unit })).toBe(2 * units[unit]);
      });

      expect(params({ src: 'Item', start: '1700000000', end: '1700003600' }).toString()).toBe(
        'starttime=2023-11-14T22%3A13%3A20Z&endtime=2023-11-14T23%3A13%3A20Z'
      );
    });

    it('should use the current time for an end with an unknown format', () => {
      jasmine.clock().mockDate(new Date(Date.UTC(2026, 0, 10)));

      expect(params({ src: 'Item', start: 'end-day', end: 'midnight' }).get('endtime')).toBe('2026-01-10T00:00:00Z');
    });

    it('should convert the data', () => {
      const data = [
        { time: 1000, state: '1' },
        { time: 2000, state: '1.0' },
        { time: 3000, state: '2.5 °C' }
      ];

      expect(client.hasCustomChartsDataProcessor()).toBeTrue();
      expect(client.processChartsData({ data })).toEqual([[1000, 1], [3000, 2.5]]);
      expect(client.processChartsData({ data }, { scaling: 2, offset: 60 })).toEqual([[61000, 2], [63000, 5]]);
      expect(client.processChartsData(null)).toEqual([]);
    });
  });

  it('should provide items and persisted items for the editor', () => {
    expect(client.getProviderUrl('addresses')).toBe('/rest/items?fields=name,type,label');
    expect(client.getProviderUrl('rrd')).toBe('/rest/persistence/items');
    expect(client.getProviderUrl('unknown')).toBeNull();
    expect(client.getProviderConvertFunction('unknown')).toBeNull();

    const items = [
      { name: 'Temp', type: 'Number:Temperature', label: 'Temperature' },
      { name: 'Power', type: 'Number' },
      { name: 'Unknown' }
    ];

    expect(client.getProviderConvertFunction('addresses', 'dp')(items)).toEqual({
      Number: [
        { value: 'Temp', label: 'Temperature', hints: { transform: 'OH:number' } },
        { value: 'Power', label: '', hints: { transform: 'OH:number' } }
      ],
      '': [{ value: 'Unknown', label: '' }]
    });

    expect(client.getProviderConvertFunction('rrd', 'dp')(['Temp'])).toEqual([{ value: 'Temp', label: 'Temp' }]);
  });
});
