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
 * Unit tests for the cache of parsed configs, the browser database is replaced by an object
 */
describe('testing cv.ConfigCache', () => {
  const cacheKeys = ['DB', '_parseCacheData', '_valid'];
  const configKeys = ['configETag', 'configSettings', 'configSuffix'];
  let cache;
  let savedCache;
  let savedConfig;
  let entries;
  let failing;

  const request = result => {
    const req = { result };
    Promise.resolve().then(() => (failing ? req.onerror?.({}) : req.onsuccess?.({})));
    return req;
  };
  // the next page load only knows what is stored in the database
  const reload = () => {
    cache._parseCacheData = null;
    cache._valid = null;
  };
  const xml = content => new DOMParser().parseFromString(`<pages>${content}</pages>`, 'text/xml');

  beforeEach(() => {
    cache = cv.ConfigCache;
    savedCache = cacheKeys.map(key => cache[key]);
    savedConfig = configKeys.map(key => cv.Config[key]);
    entries = {};
    failing = false;
    cache.DB = {
      transaction: () => ({
        objectStore: () => ({
          put: data => (entries[data.config] = structuredClone(data)),
          get: key => request(structuredClone(entries[key])),
          delete: key => {
            delete entries[key];
            return request();
          }
        })
      })
    };
    spyOn(cache, 'init').and.resolveTo(cache.DB);
    cv.Config.configETag = null;
    cv.Config.configSuffix = null;
    cv.Config.configSettings = { iconsFromConfig: [], mappings: {} };
    reload();
  });

  afterEach(() => {
    cacheKeys.forEach((key, i) => (cache[key] = savedCache[i]));
    configKeys.forEach((key, i) => (cv.Config[key] = savedConfig[i]));
    document.body.style.visibility = '';
    document.body.innerHTML = '';
    cv.data.Model.getInstance().clear();
  });

  it('should only use the cache of the same version', async () => {
    expect(await cache.isCached()).toBeFalse();
    cache.dump(xml(''));
    reload();

    expect(await cache.isCached()).toBeTrue();
    entries.NULL.REV = 'other';
    reload();

    expect(await cache.isCached()).toBeFalse();
  });

  it('should keep the configs apart', async () => {
    cache.dump(xml(''), 'hash');
    cv.Config.configSuffix = 'other';
    reload();

    expect(await cache.isCached()).toBeFalse();
    cache.dump(xml(''), 'hash');

    expect(Object.keys(entries)).toEqual(['NULL', 'other']);
    cache.clear();

    expect(Object.keys(entries)).toEqual(['NULL']);
    cache.clear('NULL');

    expect(Object.keys(entries)).toEqual([]);
  });

  it('should be invalid after a change of the config', async () => {
    cache.dump(xml('<page/>'));
    reload();

    expect(await cache.isValid(xml('<page/>'))).toBeTrue();
    reload();

    expect(await cache.isValid(xml('<page name="new"/>'))).toBeFalse();
    reload();

    expect(await cache.isValid(null, cache.toHash(xml('<page/>')))).toBeTrue();
  });

  it('should prefer the ETag of the server', async () => {
    cv.Config.configETag = 'v1';
    cache.dump(xml(''), 'hash');
    reload();

    expect(await cache.isValid(null, 'other')).toBeTrue();
    cv.Config.configETag = 'v2';
    reload();

    expect(await cache.isValid(null, 'hash')).toBeFalse();
  });

  it('should load the config without the cache when it cannot be read', async () => {
    cache.dump(xml(''));
    failing = true;
    reload();

    expect(await cache.isCached()).toBeFalse();
    failing = false;
    entries.NULL.data = '{broken';

    expect(await cache.isCached()).toBeFalse();
    cache.DB = null;

    expect(await cache.isCached()).toBeFalse();
  });

  it('should restore a config', async () => {
    const model = cv.data.Model.getInstance();
    const iconHandler = cv.IconHandler.getInstance();
    const icon = document.createElement('i');
    const definition = { name: 'light', color: 'red' };
    spyOn(iconHandler, 'insert');
    spyOn(iconHandler, 'getIconElement').and.callFake(() => icon.cloneNode());
    cv.Config.configSettings = {
      iconsFromConfig: [{ name: 'own', uri: 'own.png' }],
      mappings: {
        Formula: { formulaSource: 'y = x * 2' },
        Icons: { ON: { definition }, OFF: 'off', mixed: [{ definition }, 'text'] },
        Range: { range: { 0: [10, [{ definition }, 'low']] } }
      }
    };
    model.setWidgetData('id_0', { $$type: 'text', path: 'id_0' });
    model.addAddress('1/2/3', 'id_0');
    const addresses = model.getAddresses();
    document.body.innerHTML = '<div id="cached"></div>';
    cache.dump(xml(''));

    // start again
    model.resetWidgetDataModel();
    model.resetAddressList();
    document.body.innerHTML = '';
    cv.Config.configSettings = {};
    reload();
    await cache.restore();

    expect(document.querySelector('#cached')).not.toBeNull();
    expect(model.getWidgetData('id_0').$$type).toBe('text');
    expect(model.getAddresses()).toEqual(addresses);
    expect(iconHandler.insert.calls.mostRecent().args.slice(0, 2)).toEqual(['own', 'own.png']);
    const { Formula, Icons, Range } = cv.Config.configSettings.mappings;

    expect(Formula.formula(4)).toBe(8);
    expect(Icons.OFF).toBe('off');
    [Icons.ON, Icons.mixed[0], Range.range[0][1][0]].forEach(restored => {
      expect(restored).toBeInstanceOf(HTMLElement);
      expect(restored.definition).toEqual(definition);
    });

    expect(Icons.mixed[1]).toBe('text');
    expect(Range.range[0][1][1]).toBe('low');
  });
});
