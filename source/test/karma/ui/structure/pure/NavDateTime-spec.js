/* NavDateTime-spec.js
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
 * Unit tests for the optional date/time in the top breadcrumb bar.
 */
describe('testing the top bar date/time', function () {
  let controller;

  beforeAll(function (done) {
    if (typeof Date.prototype.strftime === 'function') {
      done();
      return;
    }
    const script = document.createElement('script');
    script.src = '/base/source/resource/libs/strftime.js';
    script.onload = () => done();
    script.onerror = () => done();
    document.head.appendChild(script);
  });

  const createTopBar = function () {
    // remove a possibly existing #top (e.g. from the app bootstrap) so the
    // controller finds exactly the element this test set up
    document.querySelectorAll('#top').forEach(elem => elem.remove());
    const top = document.createElement('div');
    top.id = 'top';
    const path = document.createElement('div');
    path.className = 'nav_path';
    const dt = document.createElement('div');
    dt.className = 'nav_datetime';
    top.appendChild(path);
    top.appendChild(dt);
    document.body.appendChild(top);
    return { top, dt };
  };

  beforeEach(function () {
    controller = cv.ui.structure.pure.Controller.getInstance();
    cv.Config.configSettings.navDatetime = null;
  });

  afterEach(function () {
    controller._stopNavDateTime();
    cv.Config.configSettings.navDatetime = null;
    const top = document.querySelector('#top');
    if (top) {
      top.remove();
    }
  });

  it('should include the .nav_datetime element in the html structure', function () {
    expect(controller.getHtmlStructure()).toContain('nav_datetime');
  });

  it('should read nav_datetime from the pages element', function () {
    const xml = new DOMParser().parseFromString('<pages nav_datetime="%H:%M"></pages>', 'application/xml');
    controller.parseSettings(xml);
    expect(cv.Config.configSettings.navDatetime).toBe('%H:%M');
  });

  it('should show and format the date/time when configured', function () {
    const { top, dt } = createTopBar();
    cv.Config.configSettings.navDatetime = '%Y';

    controller._initNavDateTime();

    expect(dt.textContent).toBe(String(new Date().getFullYear()));
    expect(top).toHaveClass('has-nav-datetime');
  });

  it('should show nothing when not configured (backward compatible)', function () {
    const { top, dt } = createTopBar();
    dt.textContent = 'stale';
    cv.Config.configSettings.navDatetime = null;

    controller._initNavDateTime();

    expect(dt.textContent).toBe('');
    expect(top).not.toHaveClass('has-nav-datetime');
  });
});
