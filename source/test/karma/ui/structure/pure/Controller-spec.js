/* Controller-spec.js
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
      getPath: () => 'id_0'
    });

    Controller._onWindowResize();

    setTimeout(function() {
      expect(cv.ui.structure.pure.layout.Manager.adjustColumns).toHaveBeenCalled();

      expect(applySpy).toHaveBeenCalledWith('#id_0', true);
      done();
    }, 80);
  });
});
