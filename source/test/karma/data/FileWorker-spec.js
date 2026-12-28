/* FileWorker-spec.js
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
 * Unit tests for the connection to the worker that validates configurations
 */
describe('testing the file worker', () => {
  let worker;
  let post;

  beforeEach(function () {
    post = jasmine.createSpy('postMessage');
    spyOn(window, 'Worker').and.callFake(function () {
      return { postMessage: post };
    });
    worker = this.createSingleton(cv.data.FileWorker);
  });

  const answer = (...data) => worker._worker.onmessage({ data });

  it('should validate a file only once at the same time', async () => {
    const results = [worker.validateConfig('a.xml'), worker.validateConfig('a.xml'), worker.validateConfig('b.xml')];

    expect(post.calls.allArgs()).toEqual([
      [['validateConfig', { path: 'a.xml' }]],
      [['validateConfig', { path: 'b.xml' }]]
    ]);
    answer('validationResult', true, 'b.xml');
    answer('validationResult', ['error'], 'a.xml');

    expect(await Promise.all(results)).toEqual([['error'], ['error'], true]);
    worker.validateConfig('a.xml');

    expect(post).toHaveBeenCalledTimes(3);
  });

  it('should validate contents', async () => {
    const results = [worker.validateXmlConfig('<a/>'), worker.validateXmlConfig('<b/>')];
    const ids = post.calls.allArgs().map(([[, id]]) => id);
    answer('validationResult', 'b', ids[1]);
    answer('validationResult', 'a', ids[0]);

    expect(await Promise.all(results)).toEqual(['a', 'b']);
  });

  it('should forward other messages', () => {
    const listener = jasmine.createSpy('listener');
    worker.addListener('message', ev => listener(ev.getData()));
    worker.postMessage(['open']);
    answer('modified', true, 'a.xml');

    expect(post).toHaveBeenCalledWith(['open']);
    expect(listener).toHaveBeenCalledWith({ topic: 'modified', data: true, path: 'a.xml' });
  });
});
