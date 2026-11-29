/* Manager-spec.js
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

describe('cv.ui.structure.pure.layout.Manager', function () {
  let Manager;

  beforeAll(async function () {
    await new Promise(resolve => qx.io.PartLoader.require(['structure-pure'], resolve));
    Manager = qx.Class.getByName('cv.ui.structure.pure.layout.Manager');
  });

  afterEach(function () {
    if (Manager) {
      Manager.currentPageNavbarVisibility = null;
    }
  });

  it('returns safe navbar visibility when no current page exists', function () {
    expect(Manager).toBeDefined();
    Manager.currentPageNavbarVisibility = null;
    spyOn(cv.Application.structureController, 'getCurrentPage').and.returnValue(null);

    expect(Manager.getCurrentPageNavbarVisibility()).toEqual({
      left: false,
      right: false,
      top: false,
      bottom: false
    });
  });
});
