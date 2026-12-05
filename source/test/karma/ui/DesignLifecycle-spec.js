/* DesignLifecycle-spec.js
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

/**
 * Unit tests for the documented design_setup.js lifecycle API (#1540)
 */
describe('testing the design_setup.js lifecycle API', function () {
  let originalDomFinished;

  beforeEach(function () {
    originalDomFinished = cv.TemplateEngine.getInstance().isDomFinished();
  });

  afterEach(function () {
    cv.TemplateEngine.getInstance().setDomFinished(originalDomFinished);
  });

  it('should call onDesignInit once when setup.dom.finished is dispatched', function () {
    cv.TemplateEngine.getInstance().setDomFinished(false);
    let calls = 0;
    const off = cv.ui.DesignLifecycle.onDesignInit(() => {
      calls++;
    });

    qx.event.message.Bus.dispatchByName('setup.dom.finished');
    qx.event.message.Bus.dispatchByName('setup.dom.finished');

    expect(calls).toBe(1);
    expect(typeof off).toBe('function');
  });

  it('should stop calling onDesignInit after unsubscribe', function () {
    cv.TemplateEngine.getInstance().setDomFinished(false);
    let calls = 0;
    const off = cv.ui.DesignLifecycle.onDesignInit(() => {
      calls++;
    });
    off();

    qx.event.message.Bus.dispatchByName('setup.dom.finished');

    expect(calls).toBe(0);
  });

  it('should call onPageChange with the page for the pure structure', function () {
    let page = null;
    const off = cv.ui.DesignLifecycle.onPageChange(data => {
      page = data;
    });

    qx.event.message.Bus.dispatchByName('path.pageChanged', 'id_0_');

    expect(page).toBe('id_0_');
    off();
  });

  it('should call onPageChange for the tile structure', function () {
    let page = null;
    const off = cv.ui.DesignLifecycle.onPageChange(data => {
      page = data;
    });

    const pageElement = { name: 'page1' };
    qx.event.message.Bus.dispatchByName('cv.ui.structure.tile.currentPage', pageElement);

    expect(page).toBe(pageElement);
    off();
  });

  it('should call onModeChange with the new mode', function () {
    let mode = null;
    const off = cv.ui.DesignLifecycle.onModeChange(data => {
      mode = data;
    });

    qx.event.message.Bus.dispatchByName('cv.design.modeChanged', 'dark');

    expect(mode).toBe('dark');
    off();
  });

  it('should call onResize on window resize and stop after unsubscribe', function () {
    const addSpy = spyOn(window, 'addEventListener').and.callThrough();
    const removeSpy = spyOn(window, 'removeEventListener').and.callThrough();
    const callback = jasmine.createSpy('resizeCallback');

    const off = cv.ui.DesignLifecycle.onResize(callback);

    expect(addSpy).toHaveBeenCalledWith('resize', jasmine.any(Function));
    const handler = addSpy.calls.mostRecent().args[1];

    handler(new Event('resize'));

    expect(callback).toHaveBeenCalledTimes(1);

    off();

    expect(removeSpy).toHaveBeenCalledWith('resize', handler);
  });

  it('should call onPageChange on every page change', function () {
    const pages = [];
    const off = cv.ui.DesignLifecycle.onPageChange(page => {
      pages.push(page);
    });

    qx.event.message.Bus.dispatchByName('path.pageChanged', 'page1');
    qx.event.message.Bus.dispatchByName('path.pageChanged', 'page2');
    qx.event.message.Bus.dispatchByName('cv.ui.structure.tile.currentPage', 'page3');

    expect(pages).toEqual(['page1', 'page2', 'page3']);
    off();
  });

  it('should call onModeChange on every mode change', function () {
    const modes = [];
    const off = cv.ui.DesignLifecycle.onModeChange(mode => {
      modes.push(mode);
    });

    qx.event.message.Bus.dispatchByName('cv.design.modeChanged', 'dark');
    qx.event.message.Bus.dispatchByName('cv.design.modeChanged', 'light');
    qx.event.message.Bus.dispatchByName('cv.design.modeChanged', 'dark');

    expect(modes).toEqual(['dark', 'light', 'dark']);
    off();
  });

  it('should call onResize on every resize event', function () {
    const addSpy = spyOn(window, 'addEventListener').and.callThrough();
    const callback = jasmine.createSpy('resizeCallback');

    const off = cv.ui.DesignLifecycle.onResize(callback);
    const handler = addSpy.calls.mostRecent().args[1];

    handler(new Event('resize'));
    handler(new Event('resize'));
    handler(new Event('resize'));

    expect(callback).toHaveBeenCalledTimes(3);
    off();
  });

  it('should pass the callback context to all hooks', function () {
    cv.TemplateEngine.getInstance().setDomFinished(false);
    const context = { count: 0 };
    const off = cv.ui.DesignLifecycle.onDesignInit(function () {
      this.count++;
    }, context);

    qx.event.message.Bus.dispatchByName('setup.dom.finished');

    expect(context.count).toBe(1);
    off();
  });
});
