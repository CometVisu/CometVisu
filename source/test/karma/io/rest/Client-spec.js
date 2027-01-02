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

describe('cv.io.rest.Client filesystem creation', () => {
  let client;
  let send;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    client = cv.io.rest.Client.getFsClient();
    send = spyOn(qx.io.request.Xhr.prototype, 'send');
  });

  it('sends file content as multipart with the directory and type in the URL', async () => {
    client.create({ path: 'my & folder/a+b%.xml', type: 'file', hash: 'ignore' }, 'hello');

    const request = send.calls.mostRecent().object;

    expect(request.getUrl()).toContain('/fs?path=my%20%26%20folder&type=file&hash=ignore');
    expect(request.getRequestHeader('Content-Type')).toBeFalsy();
    const data = request.getRequestData();

    expect(data instanceof FormData).toBe(true);
    expect(data.get('file').name).toBe('a+b%.xml');
    expect(await data.get('file').text()).toBe('hello');
  });

  it('sends an empty file for creation without content', async () => {
    client.create({ path: 'empty.txt', type: 'file' });
    const request = send.calls.mostRecent().object;

    expect(request.getUrl()).toContain('/fs?path=.&type=file');
    expect(await request.getRequestData().get('file').text()).toBe('');
  });

  it('creates directories with an empty multipart body', () => {
    client.create({ path: 'new & folder', type: 'dir' });
    const request = send.calls.mostRecent().object;

    expect(request.getUrl()).toContain('/fs?path=new%20%26%20folder&type=dir');
    expect(request.getRequestData() instanceof FormData).toBe(true);
    expect(request.getRequestData().get('file')).toBeNull();
  });

  it('rejects a missing type', () => {
    expect(() => client.create({ path: 'test.txt' }, 'test')).toThrowError();
  });

  describe('requests', () => {
    let listeners;

    beforeEach(() => {
      listeners = [];
      spyOn(cv.ui.manager.snackbar.Controller, 'info');
      spyOn(cv.ui.manager.snackbar.Controller, 'error');
      spyOn(qxl.dialog.Dialog, 'error');
    });

    const getRequest = () => send.calls.mostRecent().object;
    const answer = (status, response, phase = 'success') => {
      const request = getRequest();
      spyOn(request, 'getStatus').and.returnValue(status);
      spyOn(request, 'getStatusText').and.returnValue('text');
      spyOn(request, 'getResponse').and.returnValue(response);
      spyOn(request, 'getPhase').and.returnValue(phase);
      request.fireEvent(status === 200 ? 'success' : 'fail');
    };

    it('informs about saved files', () => {
      client.update({ path: 'a.xml' }, 'content');

      expect(getRequest().getRequestHeader('Content-Type')).toBe('text/xml');
      answer(200, {});

      expect(cv.ui.manager.snackbar.Controller.info).toHaveBeenCalledTimes(1);
      client.update({ path: 'LICENSE' }, 'content');

      expect(getRequest().getRequestHeader('Content-Type')).toBe('text/plain');
      answer(500, {});

      expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalledTimes(1);
    });

    it('calls the callback of a request', () => {
      const context = {};
      const callback = jasmine.createSpy('callback');
      client.readSync({ path: 'a', recursive: true }, callback, context);

      expect(getRequest().getUrl()).toMatch(/fs\?path=a&recursive=true$/);
      answer(200, ['b']);

      expect(callback.calls.mostRecent().object).toBe(context);
      expect(callback.calls.mostRecent().args).toEqual([null, ['b']]);
      client.updateSync({ path: 'a' }, 'content', callback);
      answer(403, { message: 'not allowed' });

      expect(callback.calls.mostRecent().args).toEqual(['not allowed', null]);
      client.updateSync({ path: 'a' }, 'content', callback);
      answer(500, null, 'load');

      expect(callback.calls.mostRecent().args).toEqual([{ status: 500, statusText: 'text' }, null]);
      expect(callback).toHaveBeenCalledTimes(3);
      expect(qxl.dialog.Dialog.error).toHaveBeenCalledTimes(1);
      // is handled by the callbacks
      expect(cv.ui.manager.snackbar.Controller.error).not.toHaveBeenCalled();
    });

    it('authorizes the requests of openHAB', () => {
      const authorize = jasmine.createSpy('authorize');
      let backend = { authorize };
      let openhab = true;
      spyOn(qx.core.Init.getApplication(), 'isServedByOpenhab').and.callFake(() => openhab);
      spyOn(cv.io.BackendConnections, 'getClientByType').and.callFake(() => backend);
      const transactionId = cv.Config.transactionId;
      cv.io.rest.Client.AUTH_REQUIRED = true;
      cv.Config.transactionId = 'id';
      try {
        [
          () => client.read({ path: 'a' }),
          () => cv.io.rest.Client.getConfigClient().save(null, {}),
          () => cv.io.rest.Client.getDataProviderClient().designs()
        ].forEach((call, i) => {
          call();

          expect(authorize.calls.mostRecent().args[0]).toBe(getRequest());
          expect(authorize).toHaveBeenCalledTimes(i + 1);
          expect(getRequest().getRequestHeader('X-Transaction-ID')).toBe('id');
        });
        backend = null;
        client.read({ path: 'a' });
        openhab = false;
        client.read({ path: 'a' });

        expect(authorize).toHaveBeenCalledTimes(3);
      } finally {
        cv.io.rest.Client.AUTH_REQUIRED = false;
        cv.Config.transactionId = transactionId;
      }
    });
  });
});
