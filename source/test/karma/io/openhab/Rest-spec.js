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
});
