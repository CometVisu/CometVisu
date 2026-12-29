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
 * Unit tests for the pure structure controller and the navigation between its pages
 */
describe('testing the pure structure controller', () => {
  const configKeys = [
    'configSettings', 'currentPageId', 'treePath', 'initialPage', 'startpage', 'rememberLastPage', 'ackTimeout',
    'maxMobileScreenWidth', 'URL', 'server'
  ];
  let controller;
  let saved;
  let lastPage;

  const settled = () => new Promise(resolve => {
    setTimeout(resolve, 30);
  });
  const parse = xml => new DOMParser().parseFromString(xml, 'text/xml');
  const $ = selector => document.querySelector(selector);

  /**
   * Create the DOM of these pages
   * @param xml {String}
   */
  const createPages = async xml => {
    document.body.innerHTML = controller.getHtmlStructure();
    cv.ui.structure.pure.Page.allPages = '';
    cv.TemplateEngine.getInstance().setDomFinished(false);
    controller._createPages(parse(`<pages>${xml}</pages>`).querySelector('page'), 'id');
    cv.ui.structure.pure.Page.createFinal();
    cv.ui.structure.pure.NavBar.initializeNavbars();
    qx.event.message.Bus.dispatchByName('setup.dom.append');
    cv.TemplateEngine.getInstance().setDomFinished(true);
    controller.initPagePartsHandler();
    controller.main_scroll = new cv.ui.structure.pure.navigation.PageHandler();
    await settled();
  };

  const removeNavbars = () =>
    ['Top', 'Left', 'Right', 'Bottom'].forEach(pos => (cv.ui.structure.pure.NavBar['_navbar' + pos] = ''));

  beforeEach(function () {
    removeNavbars(); // other tests leave some behind
    lastPage = localStorage.getItem('lastpage');
    saved = configKeys.map(key => cv.Config[key]);
    cv.Config.configSettings = Object.assign({}, cv.Config.configSettings, { credentials: {} });
    Object.assign(cv.Config, { currentPageId: null, initialPage: '', startpage: null, rememberLastPage: false });
    cv.Config.URL = {};
    cv.Config.server = {};
    controller = this.createSingleton(cv.ui.structure.pure.Controller);
    cv.Application.structureController = controller;
    spyOn(qx.bom.History.getInstance(), 'addToHistory');
  });

  afterEach(async () => {
    await settled();
    configKeys.forEach((key, i) => (cv.Config[key] = saved[i]));
    if (lastPage === null) {
      localStorage.removeItem('lastpage');
    } else {
      localStorage.setItem('lastpage', lastPage);
    }
    controller.dispose();
    cv.ui.structure.pure.Page.allPages = '';
    removeNavbars();
    cv.ui.structure.pure.layout.Manager.currentPageNavbarVisibility = null;
  });

  describe('finding pages', () => {
    beforeEach(() =>
      createPages(`<page name="Start">
        <page name="Ground floor"><page name="Kitchen"/><page name="Light/Shutter"/></page>
        <page name="Upper floor"><page name="Bath"/><page name="Kitchen"/><page name="50% off"/></page>
        <page name="A/B/"/>
      </page>`)
    );

    it('should find a page by its name', () => {
      expect(controller.getPageIdByPath('id_1_')).toBe('id_1_');
      expect(controller.getPageIdByPath('Start')).toBe('id_');
      expect(controller.getPageIdByPath('Bath')).toBe('id_1_0_');
      expect(controller.getPageIdByPath('Ground%20floor')).toBe('id_0_');
      expect(controller.getPageIdByPath('Light&#47;Shutter')).toBe('id_0_1_');
      expect(controller.getPageIdByPath('Garden')).toBeNull();
      expect(controller.getPageIdByPath(null)).toBeNull();
    });

    it('should accept a name with a percent sign', () => {
      expect(controller.getPageIdByPath('50% off')).toBe('id_1_2_');
    });

    it('should find a page by its path', () => {
      expect(controller.getPageIdByPath('Kitchen', 'Ground floor')).toBe('id_0_0_');
      expect(controller.getPageIdByPath('Kitchen', 'Upper floor')).toBe('id_1_1_');
      expect(controller.getPageIdByPath('Kitchen', 'Start/Upper floor')).toBe('id_1_1_');
      spyOn(controller, 'error');

      expect(controller.getPageIdByPath('Kitchen', 'Garden')).toBeNull();
      expect(controller.error).toHaveBeenCalledTimes(1);
    });

    it('should support escaped slashes', () => {
      expect(controller.traversePath('Ground floor/Light\\/Shutter')).toBe('id_0_1_');
      expect(controller.traversePath('Light\\/Shutter')).toBe('id_0_1_');
      expect(controller.traversePath('A\\/B\\/')).toBe('id_2_');
    });

    it('should prefer pages near the current one', () => {
      controller.scrollToPage('id_0_', 0);

      expect(controller.getPageIdByName('Kitchen')).toBe('id_0_0_');
      controller.scrollToPage('id_1_', 0);

      expect(controller.getPageIdByName('Kitchen')).toBe('id_1_1_');
    });
  });

  describe('start page', () => {
    const xml = '<page name="Start"><page name="Bath"/><page name="Kitchen"/></page>';

    it('should be the root page by default', async () => {
      expect(await controller.getInitialPageId()).toBe('id_');
    });

    it('should be the page with the name from the URL', async () => {
      await createPages(xml);
      cv.Config.startpage = 'Kitchen';

      expect(await controller.getInitialPageId()).toBe('id_1_');
      cv.Config.initialPage = '';
      controller.initLayout();

      expect(cv.Config.initialPage).toBe('id_1_');
      expect(controller.getCurrentPage().getPath()).toBe('id_1_');
      await settled();

      expect($('#id_1_')).toHaveClass('pageActive');
    });

    it('should wait for the pages to find the name', async () => {
      cv.Config.startpage = 'Bath';
      const pageId = controller.getInitialPageId();
      await createPages(xml);
      qx.event.message.Bus.dispatchByName('setup.dom.finished.before');

      expect(await pageId).toBe('id_0_');
    });

    it('should be the root page when the page does not exist', async () => {
      await createPages(xml);
      cv.Config.startpage = 'Garden';

      expect(await controller.getInitialPageId()).toBe('id_');
      cv.Config.initialPage = 'id_7_';
      controller.initLayout();

      expect(cv.Config.initialPage).toBe('id_');
    });

    it('should be the last page on demand', async () => {
      await createPages(xml);
      cv.Config.startpage = 'remember';
      localStorage.setItem('lastpage', 'id_1_');

      expect(await controller.getInitialPageId()).toBe('id_1_');
      controller.scrollToPage('id_0_', 0);

      expect(localStorage.getItem('lastpage')).toBe('id_0_');
      localStorage.setItem('lastpage', 'invalid');
      cv.Config.initialPage = '';

      expect(await controller.getInitialPageId()).toBe('id_');
      cv.Config.startpage = 'noremember';
      cv.Config.initialPage = '';

      expect(await controller.getInitialPageId()).toBe('id_');
      expect(localStorage.getItem('lastpage')).toBeNull();
      expect(cv.Config.rememberLastPage).toBeFalse();
    });

    it('should provide its addresses', async () => {
      await createPages(`<page name="Start">
        <info><address transform="DPT:1.001">1/1/1</address></info>
        <switch>
          <address transform="DPT:1.001" mode="write">1/1/2</address>
          <address transform="DPT:1.001" mode="read">1/1/3</address>
        </switch>
        <page name="Other"><info><address transform="DPT:1.001">1/1/4</address></info></page>
      </page>`);
      const name = cv.data.Model.getInstance().getDefaultBackendName();

      expect(controller.getInitialAddresses(name)).toEqual([]);
      cv.Config.initialPage = 'id_';

      expect(controller.getInitialAddresses(name)).toEqual(['1/1/1', '1/1/3']);
      expect(controller.getInitialAddresses('other')).toEqual([]);
    });
  });

  describe('changing the page', () => {
    const pages = Array.from({ length: 11 }, (_, i) => {
      const navbar = i === 1 ? '<navbar position="left" name="One"><text><label>1</label></text></navbar>' : '';
      const attributes = i === 2 ? 'showtopnavigation="false" showfooter="false" shownavbar-bottom="false"' : '';
      return `<page name="P${i}" ${attributes}>${navbar}</page>`;
    }).join('');

    beforeEach(() =>
      createPages(`<page name="Start">
        ${pages}
        <navbar position="left" name="Root" width="200"><text><label>root</label></text></navbar>
        <navbar position="top" name="Top"/><navbar position="bottom" name="Bottom"/>
      </page>`)
    );

    it('should show the page and inform about it', () => {
      const messages = [];
      ['path.pageChanged', 'path.pageLeft', 'path.id_0_.exitingPageChange', 'page.id_3_.appear'].forEach(topic =>
        qx.event.message.Bus.subscribe(topic, ev => messages.push([topic, ev.getData()]))
      );
      controller.scrollToPage('id_0_', 0);
      messages.length = 0;
      controller.scrollToPage('P3', 0);

      expect($('#id_3_')).toHaveClass('pageActive');
      expect($('#id_0_')).not.toHaveClass('pageActive');
      expect(document.querySelectorAll('.page-enter, .page-leave').length).toBe(0);
      expect(controller.getCurrentPage().getPath()).toBe('id_3_');
      expect(controller.getCurrentPage().isVisible()).toBeTrue();
      expect(messages.map(([topic]) => topic)).toEqual([
        'path.id_0_.exitingPageChange', 'path.pageLeft', 'page.id_3_.appear', 'path.pageChanged'
      ]);

      expect(qx.bom.History.getInstance().addToHistory.calls.mostRecent().args).toEqual(['id_3_', 'P3 - CometVisu']);
      messages.length = 0;
      controller.scrollToPage('id_3_', 0);
      controller.scrollToPage('unknown', 0);

      expect(messages).toEqual([]);
    });

    it('should not add pages opened by the history to it again', () => {
      controller.onHistoryRequest('id_1_');
      controller.onHistoryRequest('');

      expect(controller.getCurrentPage().getPath()).toBe('id_1_');
      expect(qx.bom.History.getInstance().addToHistory).not.toHaveBeenCalled();
    });

    it('should open the page of the screensaver', () => {
      cv.Config.configSettings.screensave_page = 'P4';
      cv.Config.configSettings.scrollSpeed = 0;
      controller.doScreenSave();

      expect(controller.getCurrentPage().getPath()).toBe('id_4_');
    });

    it('should animate the change', async () => {
      controller.scrollToPage('id_', 0);
      controller.scrollToPage('id_0_', 20);

      expect($('#id_0_')).toHaveClass('page-enter');
      expect($('#id_')).toHaveClass('page-leave');
      await new Promise(resolve => {
        qx.event.message.Bus.subscribe('path.pageChanged', resolve);
      });
      await settled();

      expect($('#id_0_')).toHaveClass('pageActive');
      expect($('#id_')).not.toHaveClass('pageActive');
      expect(document.querySelectorAll('.page-enter, .page-leave').length).toBe(0);
    });

    it('should show the path to the page', () => {
      controller.scrollToPage('id_2_', 0);
      const links = Array.from(document.querySelectorAll('.nav_path a'));

      expect(links.map(link => link.textContent)).toEqual(['Start', 'P2']);
      expect(links[1].getAttribute('href')).toContain('scrollToPage(\'id_2_\')');
    });

    it('should show and hide the parts around the page', async () => {
      const display = selector => window.getComputedStyle($(selector)).display;
      controller.scrollToPage('id_2_', 0);

      expect(display('#top')).toBe('none');
      expect(display('#bottom')).toBe('none');
      expect(display('#navbarBottom')).toBe('none');
      expect(display('#navbarTop')).toBe('block');
      controller.scrollToPage('id_', 0);

      expect(display('#top')).toBe('block');
      expect(display('#bottom')).toBe('block');
      expect(display('#navbarBottom')).toBe('block');
    });

    it('should only show the navbars of the page and its parents', () => {
      const names = () => Array.from(document.querySelectorAll('#navbarLeft .navbarActive h2')).map(h => h.textContent);
      controller.scrollToPage('id_', 0);

      expect(names()).toEqual(['Root']);
      expect($('#navbarLeft').style.width).toBe('200px');
      controller.scrollToPage('id_1_', 0);

      expect(names().sort()).toEqual(['One', 'Root']);
      // the ID starts like the one of the page before
      controller.scrollToPage('id_10_', 0);

      expect(names()).toEqual(['Root']);
    });

    it('should fade out a navbar', () => {
      controller.scrollToPage('id_', 0);
      const handler = controller.pagePartsHandler;
      handler.fadeNavbar('Left', 'out', 0);

      expect(handler.navbars.left.fadeVisible).toBeFalse();
      expect($('#navbarLeft').style.left).toBe('-200px');
      handler.navbarSetSize('left', 100);

      expect($('#navbarLeft').style.left).toBe('-100px');
      handler.fadeNavbar('Left', 'in', 0);

      expect(handler.navbars.left.fadeVisible).toBeTrue();
      expect($('#navbarLeft').style.left).toBe('0px');
    });
  });

  describe('creating the visu', () => {
    let clients;

    beforeEach(() => {
      const ready = [];
      clients = {
        main: { login: (daemon, credentials, callback) => ready.push([credentials, callback]) },
        other: { login: (daemon, credentials, callback) => ready.push([credentials, callback]) },
        ready
      };
      spyOn(cv.io.BackendConnections, 'getClients').and.returnValue({ main: clients.main, other: clients.other });
      spyOn(cv.io.BackendConnections, 'startInitialRequest');
      spyOn(cv.ui.screensaver.Manager.getInstance(), 'init');
      spyOn(cv.ui.BurnInProtection.getInstance(), 'init');
      spyOn(qx.core.Init.getApplication(), 'addListener');
    });

    it('should create the pages and log in to all backends', async () => {
      cv.TemplateEngine.getInstance().setDomFinished(false);
      cv.ui.structure.pure.Page.allPages = '';
      document.body.innerHTML = controller.getHtmlStructure();
      cv.Config.configSettings.credentials = { username: 'user' };
      const xml = parse(`<pages><meta><plugins><plugin name="cvtest"/></plugins></meta><page name="Start">
        <text><label><icon name="cvtest_unknown" class="big"/>Text</label></text><page name="Bath"/></page></pages>`);
      cv.Config.configSettings.pluginsToLoad = [];
      await controller.preParse(xml);

      expect(cv.Config.configSettings.pluginsToLoad).toEqual(['plugin-cvtest']);
      controller.createUI(xml);
      cv.ui.structure.pure.Page.createFinal();

      expect(cv.TemplateEngine.getInstance().isDomFinished()).toBeTrue();
      expect(clients.ready.map(([credentials]) => credentials)).toEqual([{ username: 'user' }, { username: 'user' }]);
      expect(cv.io.BackendConnections.startInitialRequest).not.toHaveBeenCalled();
      clients.ready[1][1]();

      expect(cv.io.BackendConnections.startInitialRequest).toHaveBeenCalledOnceWith('other');
      clients.ready[0][1]();
      await settled();
    });

    it('should adapt to a change of the screen size', async () => {
      await createPages('<page name="Start"/>');
      const application = qx.core.Init.getApplication();
      const mobile = spyOn(application, 'getMobile').and.returnValue(true);
      const ready = spyOn(application, 'isReady').and.returnValue(false);
      const fadeNavbar = spyOn(controller.pagePartsHandler, 'fadeNavbar');
      controller._onMobileChanged();

      expect(fadeNavbar).not.toHaveBeenCalled();
      ready.and.returnValue(true);
      controller._onMobileChanged();

      expect(fadeNavbar.calls.mostRecent().args).toEqual(['Left', 'out', 0]);
      controller.pagePartsHandler.navbars.left.dynamic = false;
      controller._onMobileChanged();

      expect(fadeNavbar.calls.mostRecent().args).toEqual(['Left', 'in', 0]);
      mobile.and.returnValue(false);
      controller.pagePartsHandler.navbars.left.dynamic = true;
      controller._onMobileChanged();

      expect(fadeNavbar.calls.mostRecent().args).toEqual(['Left', 'in', 0]);
    });

    it('should run the scripts of SVG backdrops when they are loaded', () => {
      const run = spyOn(cv.ui.TrickOMatic, 'run');
      let svg = null;
      const embed = { getSVGDocument: () => svg };
      controller._runTrickOMatic(embed, 0);

      expect(embed.onload).toBe(run);
      expect(run).not.toHaveBeenCalled();
      svg = { readyState: 'complete' };
      controller._runTrickOMatic(embed, 0);

      expect(run).toHaveBeenCalledTimes(1);
      const error = spyOn(controller, 'error');
      const requestFrame = spyOn(window, 'requestAnimationFrame').and.callFake(callback => callback());
      embed.getSVGDocument = () => {
        throw new DOMException('not ready', 'NotSupportedError');
      };
      controller._runTrickOMatic(embed, 0);

      expect(requestFrame).toHaveBeenCalledTimes(6);
      expect(error).toHaveBeenCalledTimes(1);
    });

    it('should create labels with icons', () => {
      const label = parse('<label><icon name="cvtest_unknown"/> A <b>B</b></label>').documentElement;

      expect(controller.parseLabel(null)).toBe('');
      const element = cv.util.String.htmlStringToDomElement(controller.parseLabel(label, 'red', 'own', 'color:red'));

      expect(element).toHaveClass('own');
      expect(element.style.color).toBe('red');
      expect(element.textContent).toBe('[unknown] A ');
    });

    it('should tell the error reporting which design is used', () => {
      const { sentryEnabled, clientDesign } = cv.Config;
      const { Sentry } = window;
      const setTag = jasmine.createSpy('setTag');
      window.Sentry = { setTag };
      Object.assign(cv.Config, { sentryEnabled: true, clientDesign: 'metal' });
      try {
        controller.updateSentryScope();

        expect(setTag.calls.allArgs()).toEqual([['ui.structure', 'pure'], ['ui.design', 'metal']]);
      } finally {
        window.Sentry = Sentry;
        Object.assign(cv.Config, { sentryEnabled, clientDesign });
      }
    });
  });

  describe('settings', () => {
    it('should use the names of the backend types', () => {
      const model = cv.data.Model.getInstance();
      const name = model.getDefaultBackendName();
      try {
        ['oh', 'oh2', 'openhab2', ' openhab , mqtt'].forEach(backend => {
          controller.parseBackendSettings(parse(`<pages backend="${backend}"/>`));

          expect(model.getDefaultBackendName()).toBe('openhab');
        });
      } finally {
        model.setDefaultBackendName(name);
      }
    });

    it('should support several global classes', () => {
      controller.parseSettings(parse('<pages class=" big  dark "/>'));

      expect(document.body).toHaveClass('big');
      expect(document.body).toHaveClass('dark');
      document.body.classList.remove('big', 'dark');
      controller.parseSettings(parse('<pages class=""/>'));
    });

    it('should use the backends of the config', () => {
      const model = cv.data.Model.getInstance();
      const name = model.getDefaultBackendName();
      const defaultName = xml => {
        controller.parseBackendSettings(parse(xml));
        return model.getDefaultBackendName();
      };
      try {
        expect(defaultName('<pages/>')).toBe('knxd');
        expect(defaultName('<pages backend="default"/>')).toBe('knxd');
        expect(
          defaultName(`<pages backend="openhab,mqtt" backend-openhab-url="/rest/" backend-mqtt-url="ws://mqtt"
            backend-knxd-url="/cgi-bin/" backend-iobroker-url="ws://io" username="user" password="secret" token="T"/>`)
        ).toBe('openhab');

        expect(cv.Config.configSettings).toEqual(jasmine.objectContaining({
          backend: 'openhab,mqtt',
          backendOpenHABUrl: '/rest/',
          backendMQTTUrl: 'ws://mqtt',
          backendKnxdUrl: '/cgi-bin/',
          backendIoBrokerUrl: 'ws://io',
          credentials: { username: 'user', password: 'secret', token: 'T' }
        }));
        cv.Config.server = { backend: 'mqtt' };

        expect(defaultName('<pages/>')).toBe('mqtt');
        cv.Config.URL = { backend: 'openhab' };

        expect(defaultName('<pages/>')).toBe('openhab');
      } finally {
        model.setDefaultBackendName(name);
      }
    });

    it('should read the settings of the config', () => {
      controller.parseSettings(parse('<pages/>'));

      expect(cv.Config.configSettings.scrollSpeed).toBe(400);
      expect(cv.Config.configSettings.bindClickToWidget).toBeFalse();
      controller.parseSettings(parse(`<pages screensave_time="60" screensave_page="id_1_" scroll_speed="0" class="own"
        bind_click_to_widget="true" default_columns="6" min_column_width="120" max_mobile_screen_width="500"
        ack_timeout="1000"/>`));

      expect(cv.Config.configSettings).toEqual(jasmine.objectContaining({
        screensave_time: 60,
        screensave_page: 'id_1_',
        scrollSpeed: 0,
        bindClickToWidget: true,
        defaultColumns: '6',
        minColumnWidth: '120'
      }));

      expect(cv.Config.maxMobileScreenWidth).toBe('500');
      expect(cv.Config.ackTimeout).toBe(1000);
      expect(document.body).toHaveClass('own');
      document.body.classList.remove('own');
    });

    it('should request the values of a backend after the login', async () => {
      const login = jasmine.createSpy('login').and.callFake((loginOnly, credentials, callback) => callback());
      cv.Config.configSettings.credentials = { username: 'user' };
      spyOn(cv.io.BackendConnections, 'getClients').and.returnValue({ first: { login }, second: { login } });
      spyOn(cv.io.BackendConnections, 'startInitialRequest');
      await controller.login();

      expect(login.calls.mostRecent().args.slice(0, 2)).toEqual([true, { username: 'user' }]);
      expect(cv.io.BackendConnections.startInitialRequest.calls.allArgs()).toEqual([['first'], ['second']]);
    });
  });

  it('should create labels with icons', () => {
    const label = parse('<label>Light <icon name="light" color="red"/>!</label>').documentElement;
    spyOn(cv.IconHandler.getInstance(), 'getIconElement').and.returnValue('<i></i>');

    expect(controller.parseLabel(null)).toBe('');
    expect(controller.parseLabel(label, 'potassium')).toBe('<div class="label">Light <i></i>!</div>');
    expect(cv.IconHandler.getInstance().getIconElement.calls.mostRecent().args.slice(0, 4)).toEqual([
      'light', null, 'potassium', 'red'
    ]);

    expect(controller.parseLabel(label, null, 'own', 'color:red')).toContain('<div class="own" style="color:red">');
    expect(controller.supports('cache')).toBeTrue();
    expect(controller.supports('other')).toBeFalse();
  });
});

describe('cv.ui.structure.pure.Controller responsive layout', function() {
  let Controller;

  beforeAll(async function() {
    await new Promise(resolve => qx.io.PartLoader.require(['structure-pure'], resolve));
    Controller = cv.ui.structure.pure.Controller.getInstance();
  });

  it('reapplies the responsive column widths after a window resize', function(done) {
    spyOn(cv.ui.structure.pure.layout.Manager, 'adjustColumns');
    const applySpy = spyOn(cv.ui.structure.pure.layout.Manager, 'applyColumnWidths');
    spyOn(Controller, 'getCurrentPage').and.returnValue({
      getPath: () => 'id_0',
      // An async ResizeHandler validation may flush while the spy is active
      // and calls getPageType(); return a non-'2d' type so it bails out safely.
      getPageType: () => 'text'
    });

    Controller._onWindowResize();

    setTimeout(function() {
      expect(cv.ui.structure.pure.layout.Manager.adjustColumns).toHaveBeenCalled();

      expect(applySpy).toHaveBeenCalledWith('#id_0', true);
      done();
    }, 80);
  });
});

describe('cv.ui.structure.pure.Controller theme config', function() {
  let Controller;

  beforeAll(async function() {
    await new Promise(resolve => qx.io.PartLoader.require(['structure-pure'], resolve));
    Controller = cv.ui.structure.pure.Controller.getInstance();
  });

  it('reads the theme attribute of the root element', function() {
    const oldTheme = cv.Config.configSettings.theme;
    try {
      const pagesWithTheme = new DOMParser().parseFromString('<pages theme="dark"/>', 'text/xml');
      Controller.parseSettings(pagesWithTheme);

      expect(cv.Config.configSettings.theme).toBe('dark');

      const pagesWithoutTheme = new DOMParser().parseFromString('<pages/>', 'text/xml');
      Controller.parseSettings(pagesWithoutTheme);

      expect(cv.Config.configSettings.theme).toBeNull();
    } finally {
      cv.Config.configSettings.theme = oldTheme;
    }
  });
});
