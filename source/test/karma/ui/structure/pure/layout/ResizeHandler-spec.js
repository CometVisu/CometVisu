/* ResizeHandler-spec.js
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
 * Unit tests for the size calculations of the pure structure
 */
describe('testing cv.ui.structure.pure.layout.ResizeHandler', () => {
  let handler;
  let frames;

  // run everything that is waiting for the next frame
  const nextFrame = () => frames.splice(0).forEach(callback => callback());

  beforeEach(() => {
    handler = cv.ui.structure.pure.layout.ResizeHandler;
    handler.validationQueue.length = 0;
    handler.flush();
    frames = [];
    spyOn(qx.bom.AnimationFrame, 'request').and.callFake((callback, context) =>
      frames.push(() => callback.call(context))
    );
    spyOn(window, 'requestAnimationFrame').and.callFake(callback => frames.push(callback));
  });

  afterEach(() => {
    handler.validationQueue.length = 0;
    handler.flush();
  });

  it('should run every job once in the next frame', () => {
    const job = jasmine.createSpy('job');
    handler.queueJob(job);
    handler.queueJob(job);

    expect(frames.length).toBe(1);
    expect(job).not.toHaveBeenCalled();
    nextFrame();

    expect(job).toHaveBeenCalledTimes(1);
    handler.queueJob(job);
    nextFrame();

    expect(job).toHaveBeenCalledTimes(2);
  });

  it('should do nothing in other structures', () => {
    const job = jasmine.createSpy('job');
    handler.queueJob(job);
    cv.Application.structureController = cv.ui.structure.tile.Controller.getInstance();
    nextFrame();

    expect(job).not.toHaveBeenCalled();
    handler.invalidateScreensize();

    expect(frames.length).toBe(0);
    expect(handler.states.isRowspanInvalid()).toBeTrue();
  });

  it('should apply the size to the pages', () => {
    const style = document.createElement('style');
    style.id = 'pageSize';
    document.body.appendChild(style);
    const { currentPageId } = cv.Config;
    const { Manager } = cv.ui.structure.pure.layout;
    spyOn(Manager, 'getAvailableWidth').and.returnValue(300);
    spyOn(Manager, 'getAvailableHeight').and.returnValue(200);
    spyOn(Manager, 'adjustColumns').and.returnValue(true);
    spyOn(Manager, 'applyColumnWidths');
    let listener = null;
    const page = {
      initialized: false,
      isInitialized: () => page.initialized,
      addListenerOnce: (type, callback, context) => (listener = () => callback.call(context))
    };
    spyOn(cv.ui.structure.WidgetFactory, 'getInstanceById').and.returnValue(page);
    cv.Config.currentPageId = 'id_';
    try {
      handler.invalidateNavbar();
      nextFrame();
      // the first call is not queued
      expect(style.innerHTML).toBe('');
      page.initialized = true;
      listener();

      expect(style.innerHTML).toBe('#main,.page{width:300px;height:200px;}');
      expect(handler.states.isPageSizeInvalid()).toBeFalse();
      expect(handler.states.isNavbarInvalid()).toBeFalse();
      expect(Manager.applyColumnWidths).toHaveBeenCalledTimes(1);
    } finally {
      cv.Config.currentPageId = currentPageId;
    }
  });

  describe('rowspans', () => {
    let style;
    let usedRowspans;

    beforeEach(() => {
      usedRowspans = cv.Config.configSettings.usedRowspans;
      cv.Config.configSettings.usedRowspans = { 2: true, 3: true };
      style = document.createElement('style');
      style.id = 'rowspanStyle';
      document.body.appendChild(style);
    });

    afterEach(() => {
      cv.Config.configSettings.usedRowspans = usedRowspans;
    });

    it('should be calculated with the height of a widget', () => {
      handler.invalidateRowspan();
      const waiting = document.createElement('style');
      // the design is not loaded yet
      waiting.innerHTML = '#calcrowspan { display: none; }';
      document.body.appendChild(waiting);
      nextFrame();

      expect(style.innerHTML).toBe('');
      expect(handler.states.isRowspanInvalid()).toBeTrue();
      waiting.innerHTML = '#containerDiv { height: 50px; }';
      nextFrame();

      expect(style.innerHTML).toContain('.rowspan2 { height: 100px;}');
      expect(style.innerHTML).toContain('.rowspan3 { height: 150px;}');
      expect(handler.states.isRowspanInvalid()).toBeFalse();
      expect(document.querySelector('#calcrowspan')).toBeNull();
    });

    it('should not wait forever when they are requested again in the meantime', () => {
      const design = document.createElement('style');
      design.innerHTML = '#calcrowspan { display: none; }';
      document.body.appendChild(design);
      handler.invalidateRowspan();
      nextFrame();
      handler.states.setRowspanInvalid(false);
      handler.invalidateRowspan();
      nextFrame();
      design.innerHTML = '#containerDiv { height: 50px; }';
      for (let i = 0; i < 5; i++) {
        nextFrame();
      }

      expect(style.innerHTML).toContain('.rowspan2 { height: 100px;}');
      expect(frames.length).toBe(0);
    });
  });

  describe('backdrops', () => {
    let page;
    let backdrop;

    /**
     * Create a page with a backdrop of 100x50 and a widget
     * @param settings {Map} getters of the page
     * @param layout {Map} layout of the widget
     */
    const show = (settings, layout = {}) => {
      const element = document.createElement('div');
      element.innerHTML =
        '<div class="clearfix"><div class="widget_container" id="id_0"><div class="widget"></div></div></div>';
      backdrop = null;
      const values = { PageType: '2d', Size: 'contained', BackdropType: 'img', BackdropAlign: '50% 50%', ...settings };
      if (values.BackdropType === 'img') {
        backdrop = document.createElement('img');
        Object.defineProperties(backdrop, {
          naturalWidth: { value: 100 },
          naturalHeight: { value: 50 },
          complete: { get: () => settings.complete !== false }
        });
      } else if (values.BackdropType === 'embed') {
        backdrop = document.createElement('embed');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.getBBox = () => ({ width: 100, height: 50 });
        backdrop.getSVGDocument = () => ({ children: [svg] });
      }
      if (backdrop) {
        element.firstChild.prepend(backdrop);
      }
      document.body.appendChild(element);
      page = { getDomElement: () => element };
      Object.keys(values).forEach(key => (page['get' + key] = () => values[key]));
      cv.ui.structure.WidgetFactory.getInstanceById.and.returnValue({ getResponsiveLayout: () => layout });
      cv.Application.structureController.getCurrentPage.and.returnValue(page);
      handler.width = 400;
      handler.height = 300;
      handler.states.setBackdropInvalid(false);
      handler.invalidateBackdrop();
      nextFrame();
      return element.querySelector('.widget').style;
    };

    beforeEach(() => {
      spyOn(cv.ui.structure.WidgetFactory, 'getInstanceById');
      spyOn(cv.Application.structureController, 'getCurrentPage').and.returnValue(null);
      spyOn(handler, 'makePagesizeValid');
      spyOn(handler, 'makeNavbarValid');
      spyOn(handler, 'makeRowspanValid');
      spyOn(qx.log.Logger, 'error');
    });

    afterEach(() => {
      expect(qx.log.Logger.error).not.toHaveBeenCalled();
    });

    it('should move the widgets to their position on it', () => {
      // the image is 400x200 on the page
      const style = show({}, { x: '10px', y: '5px', width: '20%', height: '3em' });

      expect([style.left, style.top, style.width, style.height]).toEqual(['40px', '70px', '20%', '3em']);
      expect(handler.states.isBackdropInvalid()).toBeFalse();
    });

    it('should not scale the position on demand', () => {
      const style = show({ BackdropAlign: '0px 7px' }, { x: '10px', y: '5px', scale: 'false' });

      expect([style.left, style.top]).toEqual(['10px', '12px']);
    });

    it('should keep relative positions', () => {
      const style = show({}, { x: '12.5%', y: '1em' });

      expect([style.left, style.top]).toEqual(['12.5%', '1em']);
    });

    it('should support the short forms and names of positions', () => {
      const getPosition = align => {
        document.body.innerHTML = '';
        const { left, top } = show({ BackdropAlign: align, Size: 'fixed' }, { x: '0px', y: '0px' });
        return [left, top];
      };

      // the image is 100x50 on a page with 400x300
      expect(getPosition('100% 0%')).toEqual(['300px', '0px']);
      expect(getPosition('right bottom')).toEqual(['300px', '250px']);
      expect(getPosition('left')).toEqual(['0px', '125px']);
      expect(getPosition('center')).toEqual(['150px', '125px']);
      expect(getPosition('top right')).toEqual(['300px', '0px']);
      expect(getPosition('bottom')).toEqual(['150px', '250px']);
      expect(getPosition('12.5% 20px')).toEqual(['37.5px', '20px']);
    });

    it('should resize SVGs', () => {
      show({ BackdropType: 'embed' });

      expect(backdrop.style.width).toBe('400px');
      expect(backdrop.style.height).toBe('200px');
      expect(backdrop.style.top).toBe('50px');
    });

    it('should stretch SVGs', () => {
      show({ BackdropType: 'embed', Size: 'scaled' });

      expect(backdrop.getSVGDocument().children[0].getAttribute('preserveAspectRatio')).toBe('none');
      expect(backdrop.style.width).toBe('');
    });

    it('should not shrink an image with a fixed size', () => {
      show({ Size: 'fixed' });

      expect(backdrop.style.height).toBe('100%');
      handler.height = 20;
      handler.invalidateBackdrop();
      nextFrame();

      expect(backdrop.style.height).toBe('50px');
    });

    it('should wait for the image', () => {
      const once = spyOn(qx.event.Timer, 'once');
      const settings = { complete: false };
      const style = show(settings, { x: '10px' });

      expect(style.left).toBe('');
      expect(handler.states.isBackdropInvalid()).toBeTrue();
      const [callback, context] = once.calls.mostRecent().args;
      settings.complete = true;
      callback.call(context);
      nextFrame();

      expect(style.left).toBe('40px');
    });

    it('should not be needed', () => {
      expect(show({ BackdropType: null }, { x: '10px', y: '20%' }).left).toBe('10px');
      expect(handler.states.isBackdropInvalid()).toBeFalse();
    });
  });
});
