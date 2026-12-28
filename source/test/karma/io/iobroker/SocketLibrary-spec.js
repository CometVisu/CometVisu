/* SocketLibrary-spec.js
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
 * 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA
 */

/**
 * Unit tests for the loader of the ioBroker socket library
 */
describe('testing the ioBroker socket library', () => {
  let requests;
  let counter = 0;
  let previous;
  let url;

  beforeEach(() => {
    requests = [];
    previous = window.io;
    window.io = 'own';
    // every server is only loaded once
    url = `ws://iobroker${counter++}:8083/?user=a`;
    spyOn(qx.bom.request, 'Script').and.callFake(function () {
      return {
        open(method, src) {
          this.src = src;
        },
        send() {
          requests.push(this);
        }
      };
    });
  });

  afterEach(() => {
    window.io = previous;
  });

  const wait = () => new Promise(resolve => setTimeout(resolve, 0));
  const answer = async (type, io) => {
    await wait();
    if (io) {
      window.io = io;
    }
    requests.pop()[type]();
  };

  it('should be loaded once from the server', async () => {
    const io = { connect: () => {} };
    const first = cv.io.iobroker.SocketLibrary.load(url);
    const second = cv.io.iobroker.SocketLibrary.load(new URL(url));
    await wait();

    expect(requests.map(({ src }) => src)).toEqual([`${url.replace('ws', 'http').split('?')[0]}socket.io.js`]);
    await answer('onload', io);

    expect(await first).toBe(io);
    expect(await second).toBe(io);
    expect(window.io).toBe('own');
    expect(await cv.io.iobroker.SocketLibrary.load(url)).toBe(io);
    expect(requests).toEqual([]);
  });

  it('should load the libraries of several servers one after the other', async () => {
    const libraries = [{ connect: () => 1 }, { connect: () => 2 }];
    const first = cv.io.iobroker.SocketLibrary.load(url);
    const second = cv.io.iobroker.SocketLibrary.load(url.replace('8083', '8084'));
    await wait();

    expect(requests.length).toBe(1);
    await answer('onload', libraries[0]);
    await answer('onload', libraries[1]);

    expect(await Promise.all([first, second])).toEqual(libraries);
  });

  it('should try it again after an error', async () => {
    for (const [type, message] of [
      ['onerror', 'cannot load'],
      ['ontimeout', 'timeout'],
      ['onload', 'did not provide']
    ]) {
      const library = cv.io.iobroker.SocketLibrary.load(url);
      await answer(type);
      await expectAsync(library).toBeRejectedWithError(new RegExp(message));

      expect(window.io).toBe('own');
    }
    const io = { connect: () => {} };
    const library = cv.io.iobroker.SocketLibrary.load(url);
    await answer('onload', io);

    expect(await library).toBe(io);
  });
});
