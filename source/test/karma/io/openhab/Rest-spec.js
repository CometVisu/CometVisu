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
