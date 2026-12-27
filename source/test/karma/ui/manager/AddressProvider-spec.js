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

describe('cv.ui.manager.editor.data.Provider addresses', () => {
  let provider;
  let originalMonaco;
  let originalAddresses;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    provider = cv.ui.manager.editor.data.Provider.getInstance();
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue(null);
    originalAddresses = provider._getFromCache('addresses');
    provider._addToCache('addresses', null);
    originalMonaco = window.monaco;
    window.monaco = { languages: { CompletionItemKind: { EnumMember: 1 } } };
  });

  afterEach(() => {
    provider._addToCache('addresses', originalAddresses);
    window.monaco = originalMonaco;
  });

  it('preserves groups for the form and flattens them for Monaco, including cached responses', async () => {
    const groups = {
      Switch: [{ value: 'light', label: 'Light', hints: { transform: 'OH:switch' } }],
      Number: [{ value: 'temperature', label: 'Temperature', hints: { transform: 'OH:number' } }],
      Empty: []
    };
    const request = spyOn(provider._client, 'addressesSync').and.callFake((callback, context) => {
      callback.call(context, null, groups);
    });

    expect(await provider.getAddresses('dp', { cache: true })).toEqual(groups);
    expect(await provider.getAddresses('monaco', { cache: true })).toEqual([
      { label: 'Light', insertText: 'light', kind: 1 },
      { label: 'Temperature', insertText: 'temperature', kind: 1 }
    ]);

    expect(request).toHaveBeenCalledTimes(1);
  });

  it('handles an empty grouped response', async () => {
    spyOn(provider._client, 'addressesSync').and.callFake((callback, context) => {
      callback.call(context, null, {});
    });

    expect(await provider.getAddresses('dp', { cache: false })).toEqual({});
    expect(await provider.getAddresses('monaco', { cache: false })).toEqual([]);
  });

  describe('from the client of a backend', () => {
    const URL = '/some/items';
    let request;
    let client;

    beforeEach(() => {
      client = {
        hasProvider: () => true,
        getProviderUrl: () => URL,
        getProviderConvertFunction: () => items => items.map(value => ({ value })),
        authorize: jasmine.createSpy('authorize')
      };
      spyOn(qx.io.request.Xhr.prototype, 'send').and.callFake(function () {
        request = this;
      });
    });

    afterEach(() => {
      provider._addToCache(URL, null);
      request.dispose();
    });

    it('asks a client the manager does not know, with the credentials of this client', async () => {
      const addresses = provider.getAddresses('dp', { cache: false }, client);

      expect(cv.io.BackendConnections.getClient).not.toHaveBeenCalled();
      expect(request.getUrl()).toBe(URL);
      expect(client.authorize).toHaveBeenCalledOnceWith(request);

      spyOn(request, 'getResponse').and.returnValue(['Light']);
      request.fireEvent('success');

      expect(await addresses).toEqual([{ value: 'Light' }]);
    });

    it('does not wait forever when there is no answer', async () => {
      const addresses = provider.getAddresses('dp', { cache: false }, client);
      request.fireEvent('fail');

      await expectAsync(addresses).toBeRejected();
    });
  });
});
