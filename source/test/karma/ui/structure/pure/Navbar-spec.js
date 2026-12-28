/* Navbar-spec.js 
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
 * Unit tests for navbar widget
 *
 */
describe('testing a navbar widget', function() {
  /**
   * @param pos
   */
  function testNavbar(pos) {
    const controller = cv.ui.structure.pure.Controller.getInstance();
    controller.initPagePartsHandler();
    // eslint-disable-next-line jasmine/no-unsafe-spy
    spyOn(controller.pagePartsHandler, 'navbarSetSize');

    const bar = document.createElement('div');
    let barContainerId = 'navbar'+pos[0].toUpperCase() + pos.substring(1);
    bar.setAttribute('id', barContainerId);

    document.body.appendChild(bar);

    let attrs = {
      'position': pos
    };
    if (pos === 'left') {
      // test with flavour + name + dynamic
      attrs.flavour = 'potassium';
      attrs.name = 'Testbar';
      attrs.dynamic = 'true';
      attrs.width = '200';
      attrs.scope = 1;
    }
    const [widget] = this.createTestWidgetString('navbar', attrs, '<text>Test</text>');

    qx.event.message.Bus.dispatchByName('setup.dom.finished.before');
    qx.event.message.Bus.dispatchByName('setup.dom.finished');

    const navbar = document.querySelector('#'+barContainerId+' .navbar');

    expect(navbar).not.toBeNull();
    expect(navbar.getAttribute('id')).toBe('id_'+pos+'_navbar');

    if (pos === 'left') {
      expect(navbar).toHaveClass('flavour_potassium');
      expect(navbar.querySelector('h2').innerText).toBe('Testbar');
      expect(widget.getScope()).toBe(1);
    } else {
      expect(controller.pagePartsHandler.navbarSetSize).not.toHaveBeenCalled();
      expect(widget.getScope()).toBe(-1);
    }
    document.body.removeChild(bar);
    controller.pagePartsHandler.navbarSetSize.calls.reset();
  }

  beforeEach(() => {
    qx.event.message.Bus.subscribe('setup.dom.finished.before', cv.ui.structure.pure.NavBar.initializeNavbars, cv.ui.structure.pure.NavBar);
    // Do not queue async resize jobs: they may fire after this spec tore down its DOM
    // and break unrelated later test suites.
    spyOn(cv.ui.structure.pure.layout.ResizeHandler, 'invalidateNavbar');
  });

  afterEach(() => {
    qx.event.message.Bus.unsubscribe('setup.dom.finished.before', cv.ui.structure.pure.NavBar.initializeNavbars, cv.ui.structure.pure.NavBar);
  });

  it('should test the top navbar creator', function() {
    testNavbar.call(this, 'top');
  });

  it('should test the left navbar creator', function() {
    testNavbar.call(this, 'left');
  });

  it('should test the right navbar creator', function() {
    testNavbar.call(this, 'right');
  });

  it('should test the bottom navbar creator', function() {
    testNavbar.call(this, 'bottom');
  });

  /**
   * Returns the (single) #navbarLeft element, creating it when the test setup
   * does not provide one yet. The original inline style is stored in `original`
   * so it can be restored by the caller.
   */
  function getLeftNavbar() {
    const original = { cssText: null };
    let bar = document.querySelector('#navbarLeft');
    if (bar) {
      original.cssText = bar.style.cssText;
    } else {
      bar = document.createElement('div');
      bar.setAttribute('id', 'navbarLeft');
      document.body.appendChild(bar);
    }
    return { bar, original };
  }

  /**
   * Restores the inline style captured by `getLeftNavbar`, or removes the
   * element if it was created by the test.
   * @param bar {HTMLElement} the navbar element
   * @param original {Object} the captured original style state
   */
  function restoreLeftNavbar(bar, original) {
    if (original.cssText === null) {
      bar.parentNode.removeChild(bar);
    } else {
      bar.style.cssText = original.cssText;
    }
  }

  it('should position a hidden left navbar fully offscreen when fading out', function() {
    const controller = cv.ui.structure.pure.Controller.getInstance();
    controller.initPagePartsHandler();
    const oldFadeVisible = controller.pagePartsHandler.navbars.left.fadeVisible;
    const { bar, original } = getLeftNavbar();
    bar.style.width = '150px';
    bar.style.left = '';
    bar.style.display = 'none';

    controller.pagePartsHandler.fadeNavbar('Left', 'out', 0);

    // a hidden element reports a width of 0, so the configured width must be used
    // to move it completely out of the viewport (#1528)
    expect(bar.style.left).toBe('-150px');

    restoreLeftNavbar(bar, original);
    controller.pagePartsHandler.navbars.left.fadeVisible = oldFadeVisible;
  });

  it('should keep a hidden left navbar offscreen when its size is set', function() {
    const controller = cv.ui.structure.pure.Controller.getInstance();
    controller.initPagePartsHandler();
    const oldFadeVisible = controller.pagePartsHandler.navbars.left.fadeVisible;
    controller.pagePartsHandler.navbars.left.fadeVisible = false;
    const { bar, original } = getLeftNavbar();
    bar.style.left = '';
    bar.style.display = 'none';

    controller.pagePartsHandler.navbarSetSize('left', 150);

    expect(bar.style.width).toBe('150px');
    expect(bar.style.left).toBe('-150px');

    restoreLeftNavbar(bar, original);
    controller.pagePartsHandler.navbars.left.fadeVisible = oldFadeVisible;
  });

  describe('swiping', () => {
    let content;
    let handler;
    let left;

    beforeEach(() => {
      const controller = cv.ui.structure.pure.Controller.getInstance();
      controller.initPagePartsHandler();
      handler = controller.pagePartsHandler;
      left = { ...handler.navbars.left };
      Object.assign(handler.navbars.left, { dynamic: true, fadeVisible: false });
      spyOn(handler, 'fadeNavbar').and.callFake((pos, direction) => {
        handler.navbars.left.fadeVisible = direction === 'in';
      });
      // without the listeners of the other tests
      content = document.querySelector('#centerContainer').cloneNode(true);
      document.querySelector('#centerContainer').replaceWith(content);
      content.insertAdjacentHTML('beforeend', '<div id="navbarLeft"></div>');
      cv.Application.structureController = controller;
      cv.ui.structure.pure.NavBar.initializeNavbars();
    });

    afterEach(() => {
      Object.assign(handler.navbars.left, left);
    });

    const touch = (type, clientX, clientY = 100, target = content) => {
      const touches = [new Touch({ identifier: 1, target, clientX, clientY })];
      target.dispatchEvent(new TouchEvent(type, { touches, bubbles: true, cancelable: true }));
    };
    const getFades = () => handler.fadeNavbar.calls.allArgs().map(([, direction]) => direction);

    it('should show and hide the left navbar', () => {
      touch('touchstart', 5);
      touch('touchmove', 12);
      // vertical
      touch('touchmove', 20, 200);

      expect(getFades()).toEqual([]);
      touch('touchmove', 40);

      expect(getFades()).toEqual(['in']);
      // changed the direction
      touch('touchmove', 10);

      expect(getFades()).toEqual(['in', 'out']);
      touch('touchend', 10);
      touch('touchmove', 100);

      expect(getFades().length).toBe(2);
    });

    it('should ignore other touches', () => {
      // not at the border
      touch('touchstart', 50);
      touch('touchmove', 100);
      handler.navbars.left.fadeVisible = true;
      // not on the visible navbar
      touch('touchstart', 200);
      touch('touchmove', 100);

      expect(getFades()).toEqual([]);
      touch('touchstart', 200, 100, content.querySelector('#navbarLeft'));
      touch('touchmove', 100);

      expect(getFades()).toEqual(['out']);
      handler.navbars.left.dynamic = false;
      touch('touchstart', 5);
      touch('touchmove', 100);

      expect(getFades()).toEqual(['out']);
    });
  });
});
