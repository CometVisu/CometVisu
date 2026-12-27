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

describe('the suggestions for the values of a config', () => {
  let client;
  let oldMonaco;
  let provider;
  let response;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(function () {
    oldMonaco = window.monaco;
    window.monaco = { languages: { CompletionItemKind: { EnumMember: 1 } } };
    provider = this.createSingleton(cv.ui.manager.editor.data.Provider);
    response = [null, []];
    client = {};
    ['influxdbsSync', 'influxdbfieldsSync', 'influxdbtagsSync', 'rrdsSync', 'addressesSync'].forEach(name => {
      client[name] = jasmine.createSpy(name).and.callFake((...args) => {
        const index = args.findIndex(arg => typeof arg === 'function');
        args[index].call(args[index + 1], ...response);
      });
    });
    provider._client = client;
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue(null);
  });

  afterEach(() => {
    provider._client = null;
    provider.dispose();
    window.monaco = oldMonaco;
  });

  const parse = xml => new DOMParser().parseFromString(xml, 'text/xml');
  const getParams = spy => spy.calls.mostRecent().args[0];

  describe('from an influx database', () => {
    let influx;
    let tag;

    beforeEach(() => {
      const doc = parse(`<chart>
<influx measurement="cv/power" field="value" authentication="influx2"><tag key="room" value="kitchen"/></influx>
</chart>`);
      influx = doc.querySelector('influx');
      tag = doc.querySelector('tag');
    });

    it('should use the parameters of the influx element', async () => {
      response = [null, [{ label: 'Power', value: 'cv/power' }]];

      expect(await provider.getInfluxDBs('dp', {}, influx)).toEqual([{ label: 'Power', value: 'cv/power' }]);
      expect(getParams(client.influxdbsSync)).toEqual({ auth: 'influx2' });
      await provider.getInfluxDBFields('dp', {}, influx);

      expect(getParams(client.influxdbfieldsSync)).toEqual({ auth: 'influx2', measurement: 'cv/power' });
      expect(await provider.getInfluxDBFields('monaco', {}, influx)).toEqual([
        { label: 'Power', insertText: 'cv/power', kind: 1 }
      ]);
    });

    it('should find the tags and their values', async () => {
      response = [null, { room: ['kitchen', 'bath'], floor: ['1'] }];

      expect(await provider.getInfluxDBTags('dp', {}, tag)).toEqual([
        { label: 'room', value: 'room' },
        { label: 'floor', value: 'floor' }
      ]);

      expect(getParams(client.influxdbtagsSync)).toEqual({ auth: 'influx2', measurement: 'cv/power' });
      expect(await provider.getInfluxDBValues('dp', {}, tag)).toEqual([
        { label: 'kitchen', value: 'kitchen' },
        { label: 'bath', value: 'bath' }
      ]);

      expect((await provider.getInfluxDBValues('monaco', {}, tag)).map(({ insertText }) => insertText)).toEqual([
        'kitchen',
        'bath'
      ]);
      tag.setAttribute('key', 'unknown');

      expect(await provider.getInfluxDBValues('dp', {}, tag)).toEqual([]);
      response = [null, null];

      expect(await provider.getInfluxDBValues('dp', {}, tag)).toEqual([]);
      expect(await provider.getInfluxDBTags('dp', {}, tag)).toEqual([]);
    });

    it('should not mix up the cached values of different measurements', async () => {
      response = [null, [{ label: 'a', value: 'a' }]];
      await provider.getInfluxDBFields('dp', { cache: true }, influx);
      response = [null, [{ label: 'b', value: 'b' }]];

      expect(await provider.getInfluxDBFields('dp', { cache: true }, influx)).toEqual([{ label: 'a', value: 'a' }]);
      influx.setAttribute('measurement', 'other');

      expect(await provider.getInfluxDBFields('dp', { cache: true }, influx)).toEqual([{ label: 'b', value: 'b' }]);
    });

    it('should provide live values for the forms', async () => {
      spyOn(cv.ui.manager.editor.data.Provider, 'getInstance').and.returnValue(provider);
      const config = cv.ui.manager.editor.data.Provider.get('tag@value');
      response = [null, { room: ['kitchen'] }];

      expect(config.live).toBeTrue();
      expect(await config.getLive(tag)).toEqual([{ label: 'kitchen', value: 'kitchen' }]);
      expect(cv.ui.manager.editor.data.Provider.get('page@unknown')).toBeNull();
    });
  });

  it('should tell that the values cannot be loaded', async () => {
    response = ['Not found'];

    await expectAsync(provider.getRrds('dp')).toBeRejectedWith('Not found');
    spyOn(qx.log.Logger, 'error');
    response = [null, 'Error: no rrds'];

    expect(await provider.getRrds('dp')).toEqual([]);
  });

  it('should put the addresses of all groups in one list for the text editor', async () => {
    response = [null, { Light: [{ label: 'Kitchen', value: '1/1/1' }], Heating: [{ label: 'Bath', value: '2/1/1' }] }];

    expect((await provider.getAddresses('monaco')).map(({ insertText }) => insertText)).toEqual(['1/1/1', '2/1/1']);
    expect(await provider.getAddresses('dp')).toEqual(response[1]);
    // cached
    expect(client.addressesSync).toHaveBeenCalledTimes(1);
  });

  it('should filter the media files by their type', async () => {
    const files = ['a.css', 'b.js', 'c.css'].map(name => ({ name, parentFolder: 'media/' }));
    spyOn(cv.io.rest.Client.getFsClient(), 'readSync').and.callFake((params, callback, context) =>
      callback.call(context, null, files)
    );
    const getNames = async type =>
      (await provider.getMediaFiles('monaco', {}, type)).map(({ insertText }) => insertText);

    expect(await getNames('css')).toEqual(['media/a.css', 'media/c.css']);
    expect(await getNames(null)).toEqual(['media/a.css', 'media/b.js', 'media/c.css']);
  });

  it('should contain the icons that are defined in the config', () => {
    const xml = `<pages><meta><icons>
<icon-definition name="own1" uri="a.png"/><icon-definition name="own2" uri="b.png"/>
</icons></meta></pages>`;
    const getOwn = (format, element) =>
      provider
        .getIcons(format, { cache: false }, element)
        .map(({ label }) => label)
        .filter(label => label.startsWith('own'));

    expect(getOwn('monaco', xml)).toEqual(['own1', 'own2']);
    expect(getOwn('dp', parse(xml).documentElement)).toEqual(['own1', 'own2']);
    expect(getOwn('monaco', '<pages/>')).toEqual([]);
    expect(provider.getIcons().length).toBeGreaterThan(100);
  });

  it('should know plugins, transforms and designs', () => {
    expect(provider.getPlugins('dp')).toContain({ label: 'diagram', value: 'diagram' });
    expect(provider.getPlugins().map(({ insertText }) => insertText)).toContain('diagram');
    expect(provider.getTransforms('dp').map(({ value }) => value)).toContain('DPT:1.001');
    expect(provider.getDesigns('dp', null, 'pure')).toContain({ label: 'metal', value: 'metal' });
    expect(provider.getDesigns('dp', null, 'tile')).not.toContain({ label: 'metal', value: 'metal' });
  });
});
