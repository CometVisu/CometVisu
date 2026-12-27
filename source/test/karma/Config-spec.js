/* Config-spec.js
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
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */


describe('test cv.Config error reporting setup', function () {
  var originalSentry;

  beforeEach(function () {
    originalSentry = window.Sentry;
    cv.Config.sentryEnabled = false;
    cv.Config.transactionId = undefined;
  });

  afterEach(function () {
    if (originalSentry === undefined) {
      delete window.Sentry;
    } else {
      window.Sentry = originalSentry;
    }
    cv.Config.sentryEnabled = false;
    cv.Config.transactionId = undefined;
  });

  it('should not enable error reporting when the Sentry SDK was not loaded', function () {
    delete window.Sentry;

    expect(function () {
      cv.Config.enableErrorReporting(true);
    }).not.toThrow();

    expect(cv.Config.sentryEnabled).toBe(false);
    expect(cv.Config.transactionId).toBeUndefined();
  });

  it('should not enable error reporting when only a partial Sentry object exists', function () {
    // rewriteframes.min.js creates a partial window.Sentry without the core API
    window.Sentry = {
      Integrations: {},
      rewriteFramesIntegration: function () {}
    };

    expect(function () {
      cv.Config.enableErrorReporting(true);
    }).not.toThrow();

    expect(cv.Config.sentryEnabled).toBe(false);
    expect(cv.Config.transactionId).toBeUndefined();
  });

  it('should enable error reporting and set tags when the SDK is fully loaded', function () {
    window.Sentry = { setTag: jasmine.createSpy('setTag') };

    cv.Config.enableErrorReporting(true);

    expect(cv.Config.sentryEnabled).toBe(true);
    expect(cv.Config.transactionId).toBeDefined();
    expect(window.Sentry.setTag).toHaveBeenCalledWith('transaction_id', cv.Config.transactionId);
    expect(window.Sentry.setTag).toHaveBeenCalledWith('build.date', cv.Version.DATE);
    expect(window.Sentry.setTag).toHaveBeenCalledWith('build.branch', cv.Version.BRANCH);
  });

  it('should not touch Sentry when error reporting was not requested', function () {
    window.Sentry = { setTag: jasmine.createSpy('setTag') };

    cv.Config.enableErrorReporting(false);

    expect(cv.Config.sentryEnabled).toBe(false);
    expect(cv.Config.transactionId).toBeUndefined();
    expect(window.Sentry.setTag).not.toHaveBeenCalled();
  });
});

describe('testing cv.Config', () => {
  let saved;
  let testMode;

  const configure = (parameters = '', base = 'http://localhost/cv/') =>
    cv.Config._applyUrlParameters(qx.util.Uri.parseUri(base + parameters));

  beforeEach(() => {
    saved = Object.assign({}, cv.Config);
    testMode = cv.io.Client.TEST_MODE;
    cv.Config.configSettings = Object.assign({}, cv.Config.configSettings, { mappings: {}, stylings: {}, structure: '' });
    Object.assign(cv.Config, { clientDesign: '', clientStructure: '' });
    spyOn(cv.ConfigCache, 'clear');
  });

  afterEach(() => {
    Object.keys(cv.Config)
      .filter(key => !(key in saved))
      .forEach(key => delete cv.Config[key]);
    Object.assign(cv.Config, saved);
    cv.io.Client.TEST_MODE = testMode;
  });

  it('should use the settings of the URL', () => {
    configure(
      '?config=test&design=metal&structure=pure&backend=mqtt&clientID=tablet&startpage=Kitchen&timeoutStructureLoad=100' +
        '&enableQueue=true&libraryCheck=false&screensaver=false&burn_in=true&reporting=true&log=false&forceDevice=mobile' +
        '&kiosk=1&device=panel&input=touch&maturity=development&manager=1&open=visu_config.xml&enableCache=true'
    );

    expect(cv.Config.configSuffix).toBe('test');
    expect(cv.Config.getDesign()).toBe('metal');
    expect(cv.Config.getStructure()).toBe('structure-pure');
    expect(cv.Config.URL).toEqual({ backend: 'mqtt' });
    expect(cv.Config.clientID).toBe('tablet');
    expect(cv.Config.startpage).toBe('Kitchen');
    expect(cv.Config.timeoutStructureLoad).toBe(100);
    expect(cv.Config.enableAddressQueue).toBeTrue();
    expect(cv.Config.libraryCheck).toBeFalse();
    expect(cv.Config.screensaver).toBeFalse();
    expect(cv.Config.burnIn).toBeTrue();
    expect(cv.Config.reporting).toBeTrue();
    expect(cv.Config.enableLogging).toBeFalse();
    expect(cv.Config.mobileDevice).toBeTrue();
    expect(cv.Config.kiosk).toBeTrue();
    expect([cv.Config.forcedDevice, cv.Config.forcedInput]).toEqual(['panel', 'touch']);
    expect(cv.Config.use_maturity).toBe(cv.Config.Maturity.development);
    expect(cv.Config.loadManager).toBeTruthy();
    expect(cv.Config.managerOptions).toEqual({ action: 'open', data: 'visu_config.xml' });
    expect(cv.Config.enableCache).toBeTrue();
    expect(cv.ConfigCache.clear).not.toHaveBeenCalled();
  });

  it('should have defaults', () => {
    configure();

    expect(cv.Config.URL.backend).toBeUndefined();
    expect(cv.Config.loadManager).toBeFalse();
    expect(cv.Config.managerOptions).toEqual({ action: '', data: undefined });
    expect(cv.Config.kiosk).toBeFalse();
    expect(cv.Config.use_maturity).toBeFalsy();
  });

  it('should ignore invalid values', () => {
    Object.assign(cv.Config, { screensaver: null, burnIn: null, forcedDevice: null, forcedInput: null });
    configure('?screensaver=1&burn_in=yes&device=tv&input=voice&maturity=unknown');

    expect([cv.Config.screensaver, cv.Config.burnIn, cv.Config.forcedDevice, cv.Config.forcedInput]).toEqual([
      null,
      null,
      null,
      null
    ]);

    expect(cv.Config.use_maturity).toBe(cv.Config.Maturity.release);
    configure('?maturity=1&forceDevice=nonmobile&log=true');

    expect(cv.Config.use_maturity).toBe(1);
    expect(cv.Config.mobileDevice).toBeFalse();
    expect(cv.Config.enableLogging).toBeTrue();
  });

  it('should clear the cache on demand', () => {
    configure('?config=test&enableCache=invalid');

    expect(cv.ConfigCache.clear).toHaveBeenCalledOnceWith('test');
    expect(cv.Config.enableCache).toBeTrue();
  });

  it('should only use service workers with a secure connection', () => {
    configure('?worker=true');

    expect(cv.Config.useServiceWorker).toBeTrue();
    configure('?worker=true', 'http://example.com/cv/');

    expect(cv.Config.useServiceWorker).toBeFalse();
    configure('?worker=true', 'https://example.com/cv/');

    expect(cv.Config.useServiceWorker).toBeTrue();
  });

  it('should know the structure of a design', () => {
    expect(cv.Config.getStructureName('metal')).toBe('pure');
    expect(cv.Config.getStructureName('tile')).toBe('tile');
    expect(cv.Config.getStructureName('own')).toBe('pure');
    cv.Config.configSettings.structure = 'tile';

    expect(cv.Config.getStructureName('metal')).toBe('tile');
    expect(cv.Config.getDesignPath('own')).toBe('designs/tile/own');
    cv.Config.clientStructure = 'pure';
    cv.Config.configSettings.clientDesign = 'metal';

    expect(cv.Config.getDesignPath()).toBe('designs/pure/metal');
  });

  it('should compare the servers of the config and the backend', () => {
    const client = { getServer: () => null };
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue(client);
    cv.Config.configServer = 'nginx';

    expect(() => cv.Config.guessIfProxied()).toThrowError('not ready yet');
    client.getServer = () => 'nginx';

    expect(cv.Config.guessIfProxied()).toBeFalse();
    client.getServer = () => 'lighttpd';

    expect(cv.Config.guessIfProxied()).toBeTrue();
  });

  it('should store mappings and stylings', () => {
    cv.Config.addMapping('a', { 1: 'on' });
    cv.Config.addStyling('b', { 1: 'red' });

    expect([cv.Config.hasMapping('a'), cv.Config.hasMapping('b')]).toEqual([true, false]);
    expect([cv.Config.hasStyling('a'), cv.Config.hasStyling('b')]).toEqual([false, true]);
    expect(cv.Config.getMapping('a')).toEqual({ 1: 'on' });
    expect(cv.Config.getStyling('b')).toEqual({ 1: 'red' });
    cv.Config.clearMappings();

    expect(cv.Config.hasMapping('a')).toBeFalse();
  });
});
