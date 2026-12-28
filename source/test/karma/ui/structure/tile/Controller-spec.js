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
 *
 */

/**
 * Unit tests for tile structure controller
 *
 * @author Tobias Braeutigam
 * @since 2026
 */
describe('testing the tile structure controller', () => {
  let controller;
  let main;

  beforeEach(() => {
    controller = cv.ui.structure.tile.Controller.getInstance();
    main = document.createElement('main');
    document.body.appendChild(main);
  });

  afterEach(() => {
    if (main) {
      main.remove();
    }
    document.body.querySelectorAll('iframe[data-src], img[data-src]').forEach(elem => elem.remove());
  });

  it('should know the pages and the current one', () => {
    expect(controller.getCurrentPageId()).toBeNull();
    main.innerHTML = '<cv-page id="first"></cv-page><cv-page id="second" class="active"></cv-page>';

    expect(controller.getCurrentPageId()).toBe('second');
    expect(controller.hasPage('first')).toBeTrue();
    expect(controller.hasPage('third')).toBeFalse();
  });

  it('should observe lazy-loaded media relative to the main scroll container', () => {
    const frame = document.createElement('iframe');
    frame.setAttribute('data-src', 'https://example.com');
    document.body.appendChild(frame);

    const observeSpy = jasmine.createSpy('observe');
    const originalIntersectionObserver = window.IntersectionObserver;
    /**
     *
     * @param callback
     * @param options
     */
    function IntersectionObserverMock(callback, options) {
      this.observe = observeSpy;
      this.disconnect = jasmine.createSpy('disconnect');
      this.unobserve = jasmine.createSpy('unobserve');
    }
    window.IntersectionObserver = jasmine.createSpy('IntersectionObserver').and.callFake(function(callback, options) {
      return new IntersectionObserverMock(callback, options);
    });

    try {
      controller.observeVisibility();

      expect(window.IntersectionObserver).toHaveBeenCalled();
      expect(window.IntersectionObserver.calls.mostRecent().args[1].root).toBe(main);
      expect(observeSpy).toHaveBeenCalledWith(frame);
    } finally {
      window.IntersectionObserver = originalIntersectionObserver;
      frame.remove();
    }
  });

  it('should remember the theme of the config', async () => {
    const { theme } = cv.Config.configSettings;
    const dataTheme = document.documentElement.getAttribute('data-theme');
    const parse = async xml => {
      await controller.preParse(new DOMParser().parseFromString(xml, 'text/xml'));
      return cv.Config.configSettings.theme;
    };
    try {
      expect(await parse('<config theme="dark"/>')).toBe('dark');
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
      expect(await parse('<config/>')).toBeNull();
    } finally {
      cv.Config.configSettings.theme = theme;
      if (dataTheme === null) {
        document.documentElement.removeAttribute('data-theme');
      } else {
        document.documentElement.setAttribute('data-theme', dataTheme);
      }
    }
  });

  it('should remove the previous system-theme listener before re-registering it', async () => {
    const mediaQueryOne = {
      matches: false,
      addEventListener: jasmine.createSpy('addEventListener'),
      removeEventListener: jasmine.createSpy('removeEventListener')
    };
    const mediaQueryTwo = {
      matches: true,
      addEventListener: jasmine.createSpy('addEventListener'),
      removeEventListener: jasmine.createSpy('removeEventListener')
    };
    spyOn(window, 'matchMedia').and.returnValues(mediaQueryOne, mediaQueryTwo);

    const xml = new DOMParser().parseFromString('<config theme="system"/>', 'text/xml');

    await controller.preParse(xml);
    await controller.preParse(xml);

    expect(mediaQueryOne.addEventListener).toHaveBeenCalledTimes(1);
    expect(mediaQueryOne.removeEventListener).toHaveBeenCalledTimes(1);
    expect(mediaQueryTwo.addEventListener).toHaveBeenCalledTimes(1);
  });

  describe('pages', () => {
    beforeEach(() => {
      spyOn(qx.bom.History.getInstance(), 'addToHistory');
      main.innerHTML = `<cv-page id="first" name="First">
          <cv-address>Item_1</cv-address>
          <cv-address mode="write">Item_2</cv-address>
          <cv-address backend="other">Item_3</cv-address>
          <cv-address mode="read"> </cv-address>
          <cv-page id="sub"><cv-address>Item_4</cv-address></cv-page>
        </cv-page>
        <cv-page id="1. floor"></cv-page>`;
    });

    it('should show a page', () => {
      const changed = jasmine.createSpy('changed');
      qx.event.message.Bus.subscribe('cv.ui.structure.tile.currentPage', changed);
      controller.scrollToPage('first', true);
      controller.scrollToPage('sub', true);
      controller.scrollToPage('sub', true);
      controller.scrollToPage('');

      expect(controller.getCurrentPageId()).toBe('sub');
      expect(document.querySelectorAll('cv-page.active').length).toBe(1);
      expect(document.querySelector('#first')).toHaveClass('sub-active');
      expect(changed).toHaveBeenCalledTimes(2);
      controller.onHistoryRequest('first');

      expect(controller.getCurrentPageId()).toBe('first');
      expect(document.querySelectorAll('.sub-active').length).toBe(0);
    });

    it('should support any ID', () => {
      spyOn(controller, 'warn');
      controller.scrollToPage('1. floor', true);

      expect(controller.getCurrentPageId()).toBe('1. floor');
      expect(() => controller.onHistoryRequest('/unknown?')).not.toThrow();
      expect(controller.warn).toHaveBeenCalledTimes(1);
      expect(controller.getCurrentPageId()).toBe('1. floor');
    });

    it('should open the page of the screensaver', () => {
      const { screensave_page: page } = cv.Config.configSettings;
      cv.Config.configSettings.screensave_page = 'sub';
      controller.doScreenSave();
      cv.Config.configSettings.screensave_page = page;

      expect(controller.getCurrentPageId()).toBe('sub');
    });

    it('should provide the addresses of the start page', () => {
      const name = cv.data.Model.getInstance().getDefaultBackendName();

      expect(controller.getInitialPageId()).toBe('first');
      expect(controller.getInitialAddresses(name)).toEqual(['Item_1', 'Item_4']);
      expect(controller.getInitialAddresses('other')).toEqual(['Item_3']);
      expect(controller.getInitialAddresses()).toEqual(['Item_1', 'Item_3', 'Item_4']);
    });

    it('should not need a page', () => {
      main.innerHTML = '';

      expect(controller.getInitialPageId()).toBe('');
      expect(controller.getInitialAddresses()).toEqual([]);
    });
  });

  describe('translations', () => {
    const texts = doc => Array.from(doc.querySelectorAll('p')).map(p => p.textContent);
    let language;

    beforeEach(() => {
      language = spyOn(qx.locale.Manager.getInstance(), 'getLanguage').and.returnValue('de');
      spyOn(controller, 'warn');
    });

    it('should translate the texts of the config', () => {
      const doc = new DOMParser().parseFromString(
        `<config>
          <cv-translations>
            <language name="de"><tr key="Kitchen">Küche</tr><tr key="Don't">Nicht</tr></language>
            <language name="en"><tr key="Kitchen">Kitchen</tr><tr key="Don't">Do not</tr></language>
          </cv-translations>
          <cv-page name="tr('Kitchen')"/><cv-page name="tr('Bath')"/><cv-page name="tr(invalid"/><cv-page name="Hall"/>
          <p tr="true">Kitchen</p><p tr="true">Don't</p><p tr="true">Bath</p><p>Kitchen</p>
        </config>`,
        'text/xml'
      );
      controller.translate(doc, true);

      expect(Array.from(doc.querySelectorAll('cv-page')).map(page => page.getAttribute('name'))).toEqual([
        'Küche', 'Bath', 'tr(invalid', 'Hall'
      ]);

      expect(texts(doc)).toEqual(['Küche', 'Nicht', 'Bath', 'Kitchen']);

      // the language can be changed more than once
      language.and.returnValue('en');
      controller.translate(doc, false, true);

      expect(texts(doc)).toEqual(['Kitchen', 'Do not', 'Bath', 'Kitchen']);
      language.and.returnValue('de');
      controller.translate(doc, false, true);

      expect(texts(doc)).toEqual(['Küche', 'Nicht', 'Bath', 'Kitchen']);
    });
  });

  describe('templates', () => {
    let count = 0;
    let templates;

    /**
     * Create an element from a template
     * @param template {String} content of the template
     * @param content {String} content of the element
     * @param attributes {String?} attributes of the element
     * @param templateAttributes {String?} attributes of the template
     */
    const render = (template, content, attributes = '', templateAttributes = '') => {
      const id = 'cvtest-' + Date.now() + '-' + count++;
      const xml = `<templates structure="tile"><template id="${id}"/></templates>`;
      controller.registerTemplates(new DOMParser().parseFromString(xml, 'text/xml'));
      templates.innerHTML = `<template id="${id}" ${templateAttributes}>${template}</template>`;
      main.innerHTML = `<cv-${id} ${attributes}>${content}</cv-${id}>`;

      expect(controller.isTemplateWidget('cv-' + id)).toBeTrue();
      return main.firstElementChild;
    };

    beforeEach(() => {
      templates = document.createElement('div');
      document.body.appendChild(templates);
    });

    afterEach(() => templates.remove());

    it('should be filled with the content of the element', () => {
      const element = render(
        '<div><slot name="a" class="x y" title="t"></slot></div><p><slot name="default"></slot></p>',
        '<b slot="a" class="z">A</b><b slot="a" title="own">B</b><i>C</i><i>D</i>',
        'name="Test"',
        'colspan="2" name="Default"'
      );

      expect(element.innerHTML).toBe(
        '<div><b class="z x y" title="t">A</b><b title="own" class="x y">B</b></div><p><i>C</i><i>D</i></p>'
      );

      expect(element.getAttribute('colspan')).toBe('2');
      expect(element.getAttribute('name')).toBe('Test');
      expect(element).toHaveClass('cv-widget');
    });

    it('should remove what is not needed', () => {
      const template =
        '<div><slot name="a" replaces=".default"></slot><b class="default">D</b></div>' +
        '<p><slot name="b"></slot></p><section><p><slot name="c" parent-scope="2"></slot></p></section>' +
        '<ul><slot name="d" parent-scope="-1"></slot></ul>';

      expect(render(template, '<b slot="a">A</b>').innerHTML).toBe('<div><b>A</b></div><ul></ul>');
      expect(render(template, '<b slot="c">C</b>').innerHTML).toBe(
        '<div><b class="default">D</b></div><section><p><b>C</b></p></section><ul></ul>'
      );
    });

    it('should use the attributes of the element', () => {
      const element = render('<b slot-text="none"></b><i slot-text=""></i><u slot-size="5"></u>', '', 'text="A"');

      expect(element.innerHTML).toBe('<b text="A"></b><i text="A"></i><u size="5"></u>');
      expect(element.hasAttribute('text')).toBeFalse();
    });

    it('should support other names for the attributes', () => {
      const template = '<b slot-text=":target=title,value=none"></b><i slot-text=""></i>';

      expect(render(template, '', 'text="A"').innerHTML).toBe('<b title="A"></b><i text="A"></i>');
      expect(render(template, '').innerHTML).toBe('<b title="none"></b><i></i>');
      const error = spyOn(qx.log.Logger, 'error');
      render('<b slot-text=":unknown=title"></b>', '', 'text="A"');
      render('<b slot-text=":unknown=title"></b>', '');

      expect(error).toHaveBeenCalledTimes(2);
    });

    it('should use general attributes instead of special ones', () => {
      expect(
        render(
          '<b slot-a-mapping="A" slot-mapping=""></b><b slot-a-styling="A" slot-styling=""></b>' +
            '<b slot-a-format="%d" slot-format=""></b><b slot-a-mapping="A"></b>',
          ''
        ).innerHTML
      ).toBe('<b mapping="A"></b><b styling="A"></b><b format="%d"></b><b a-mapping="A"></b>');
    });

    it('should not be used twice', () => {
      const element = render('<b></b>', '', '');
      const copy = element.cloneNode(true);
      copy.firstChild.textContent = 'changed';
      main.innerHTML = copy.outerHTML;

      expect(main.firstElementChild.innerHTML).toBe('<b>changed</b>');
    });
  });

  describe('loading a config', () => {
    let request;
    let own;
    let cacheUsed;
    let bindClickToWidget;
    let ackTimeout;

    const load = config => {
      own.parseSettings(new DOMParser().parseFromString(config, 'text/xml'));
      return request;
    };
    const succeed = () => {
      const text =
        '<templates structure="tile"><cv-meta class="cvtest"><template id="cvtest-loading"><b/></template></cv-meta></templates>';
      request.listeners.success({
        getTarget: () => ({
          getResponse: () => new DOMParser().parseFromString(text, 'text/xml'),
          getResponseText: () => text
        })
      });
    };

    beforeEach(function() {
      ({ cacheUsed, ackTimeout } = cv.Config);
      bindClickToWidget = cv.Config.configSettings.bindClickToWidget;
      cv.Config.cacheUsed = false;
      spyOn(qx.io.request, 'Xhr').and.callFake(function (url) {
        const listeners = {};
        const addListener = (type, listener) => (listeners[type] = listener);
        request = { url, listeners, addListener, addListenerOnce: addListener, set() {}, send: jasmine.createSpy('send') };
        return request;
      });
      own = this.createSingleton(cv.ui.structure.tile.Controller);
      own.setRenderTarget(document.body);
      spyOn(qx.bom.History.getInstance(), 'addToHistory');
      spyOn(cv.util.Location, 'reload');
    });

    afterEach(() => {
      Object.assign(cv.Config, { cacheUsed, ackTimeout });
      cv.Config.configSettings.bindClickToWidget = bindClickToWidget;
      own.dispose();
      document.body.classList.remove('loading-structure');
    });

    it('should show the start page', () => {
      main.remove();
      const engine = cv.TemplateEngine.getInstance();
      engine.setDomFinished(false);
      load(`<config xmlns="http://www.w3.org/1999/xhtml" bind_click_to_widget="true" ack_timeout="500">
        <main><cv-page id="cvtest-first" name="First"></cv-page></main></config>`);

      expect(request.send).toHaveBeenCalledTimes(1);
      expect(document.body).toHaveClass('loading-structure');
      succeed();

      expect(document.body).not.toHaveClass('loading-structure');
      expect(document.querySelector('cv-meta.cvtest template')).not.toBeNull();
      expect(own.getCurrentPageId()).toBe('cvtest-first');
      expect(engine.isDomFinished()).toBeTrue();
      expect(cv.Config.configSettings.bindClickToWidget).toBeTrue();
      expect(cv.Config.ackTimeout).toBe(500);
    });

    it('should not load the templates again when the cache is used', () => {
      cv.Config.cacheUsed = true;
      request = null;
      load('<config/>');

      expect(request).toBeNull();
    });

    it('should stop when the templates cannot be loaded', () => {
      const error = spyOn(own, 'error');
      load('<config/>');
      const listener = request.listeners.fail || request.listeners.statusError;

      expect(request.listeners.fail).toBeDefined();
      listener({ getTarget: () => ({ getTransport: () => ({ status: 404 }) }) });

      expect(error).toHaveBeenCalledTimes(1);
      expect(document.body).not.toHaveClass('loading-structure');
    });

    describe('scrolling', () => {
      let header;
      let scrolling;

      const scrollTo = position => {
        scrolling.scrollTop = position;
        scrolling.dispatchEvent(new Event('scroll'));
      };

      const show = elements => {
        main.remove();
        load(`<config xmlns="http://www.w3.org/1999/xhtml"><header>${elements}</header>
          <main style="display:block;height:100px;overflow:auto"><div style="height:1000px"></div></main></config>`);
        succeed();
        header = document.querySelector('header');
        scrolling = document.querySelector('main');
      };

      it('should hide elements of the header', () => {
        show('<div hide-on-scroll="true" style="height:20px;margin:0"></div><div></div>');
        const [first, second] = header.children;
        scrollTo(15);

        expect(first).not.toHaveClass('scrolled');
        scrollTo(50);

        expect(first).toHaveClass('scrolled');
        expect(second).not.toHaveClass('scrolled');
        expect(scrolling.scrollTop).toBe(50);
        scrollTo(10);

        expect(first).toHaveClass('scrolled');
        scrollTo(0);

        expect(first).not.toHaveClass('scrolled');
      });

      it('should compensate the height of elements that cannot be animated', () => {
        show('<div hide-on-scroll="true" style="margin:0"><p style="height:20px;margin:0"></p></div>');
        scrollTo(50);

        expect(header.firstElementChild).toHaveClass('scrolled');
        expect(scrolling.scrollTop).toBe(29);
      });

      it('should ignore invisible elements', () => {
        show(
          '<div hide-on-scroll="true" style="height:20px"></div><div hide-on-scroll="true" style="display:none"></div>'
        );
        scrollTo(50);

        expect(header.firstElementChild).toHaveClass('scrolled');
      });

      describe('beyond the top', () => {
        let spinner;

        const touch = (type, y) => {
          const touches = [new Touch({ identifier: 1, target: document.body, clientY: y })];
          document.body.dispatchEvent(new TouchEvent(type, { touches, bubbles: true }));
        };

        beforeEach(() => {
          document.querySelectorAll('.pull-to-refresh').forEach(element => element.remove());
          show('');
          spinner = document.querySelector('.pull-to-refresh');
        });

        it('should reload the page', () => {
          touch('touchstart', 100);
          touch('touchmove', 150);

          expect(spinner).not.toHaveClass('visible');
          touch('touchmove', 170);

          expect(spinner).toHaveClass('visible');
          touch('touchend', 170);

          expect(spinner).not.toHaveClass('visible');
          expect(cv.util.Location.reload).toHaveBeenCalled();
        });

        it('should do nothing if it has been canceled or is too short', () => {
          touch('touchstart', 100);
          touch('touchmove', 170);
          touch('touchcancel', 170);

          expect(spinner).not.toHaveClass('visible');
          touch('touchstart', 100);
          touch('touchmove', 170);
          touch('touchmove', 110);
          touch('touchend', 110);
          scrolling.scrollTop = 10;
          touch('touchstart', 100);
          touch('touchmove', 170);

          expect(spinner).not.toHaveClass('visible');
          expect(cv.util.Location.reload).not.toHaveBeenCalled();
        });
      });
    });
  });

  describe('mappings and stylings', () => {
    afterEach(() => {
      controller.removeMapping('test');
      controller.removeStyling('test');
    });

    it('should use the registered ones', () => {
      const entry = {
        mapValue: jasmine.createSpy('mapValue').and.callFake(value => 'mapped ' + value),
        hasEntry: value => value === '1'
      };
      const store = {};

      expect(controller.mapValue('test', '1')).toBe('1');
      expect(controller.styleValue('test', '1')).toBe('');
      controller.addMapping('test', entry);
      controller.addStyling('test', entry);

      expect(controller.mapValue('test', '1', store)).toBe('mapped 1');
      expect(entry.mapValue).toHaveBeenCalledWith('1', store, []);
      expect(controller.mapValue('test(\'a\', 2)', '1', store)).toBe('mapped 1');
      expect(entry.mapValue).toHaveBeenCalledWith('1', store, ['a', 2]);
      expect(controller.styleValue('test', '1', store)).toBe('mapped 1');
      expect(controller.hasMappingEntry('test(2)', '1')).toBeTrue();
      expect(controller.hasMappingEntry('test', '2')).toBeFalse();
      expect(controller.hasMappingEntry('other', '1')).toBeFalse();
      expect(controller.hasStylingEntry('test', '1')).toBeTrue();
      controller.removeMapping('test');

      expect(controller.mapValue('test', '1')).toBe('1');
    });

    it('should ignore invalid parameters', () => {
      const entry = { mapValue: jasmine.createSpy('mapValue') };
      spyOn(controller, 'error');
      controller.addMapping('test', entry);
      controller.mapValue('test(a b)', '1');

      expect(controller.error).toHaveBeenCalledTimes(1);
      expect(entry.mapValue).toHaveBeenCalledWith('1', undefined, []);
    });
  });
});
