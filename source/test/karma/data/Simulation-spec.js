/* Simulation-spec.js
 *
 * Copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General
 * Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program. If not, see <http://www.gnu.org/licenses/>.
 */

describe('testing cv.data.Simulation', () => {
  let simulation;
  let client;
  let shutterSimulation;
  let app;
  let serverHasPhpSupport;

  beforeEach(() => {
    jasmine.clock().install();
    app = qx.core.Init.getApplication();
    serverHasPhpSupport = app.getServerHasPhpSupport();
    spyOn(cv.data.Simulation.prototype, 'init');
    client = { receive: jasmine.createSpy('receive') };
    simulation = new cv.data.Simulation('unused', client);
    spyOn(cv.data.Model.getInstance(), 'getState').and.returnValue(0);
    shutterSimulation = {
      type: 'shutter',
      startValues: ['00'],
      targetAddress: 'target',
      interval: 100,
      stepSize: 10
    };
    simulation._registerSimulations({ source: shutterSimulation });
  });

  afterEach(() => {
    if (shutterSimulation.timer) {
      shutterSimulation.timer.stop();
    }
    simulation.dispose();
    app.setServerHasPhpSupport(serverHasPhpSupport);
    jasmine.clock().uninstall();
  });

  it('should send shutter simulation updates to the client', () => {
    simulation._processSimulation('source', '00');
    jasmine.clock().tick(100);

    expect(client.receive).toHaveBeenCalledWith({
      i: jasmine.any(Number),
      d: { target: 10 }
    });
  });
});
