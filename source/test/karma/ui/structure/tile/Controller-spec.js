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
