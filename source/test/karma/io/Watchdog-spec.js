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
 * Unit tests for the watchdog of the backend connection
 */
describe('testing cv.io.Watchdog', () => {
  let client;
  let watchdog;
  let transport;

  beforeEach(() => {
    jasmine.clock().install().mockDate(new Date(2026, 0, 1));
    client = new cv.io.Client('knxd');
    transport = { isConnectionRunning: () => true, restart: jasmine.createSpy('restart') };
    spyOn(client, 'getCurrentTransport').and.returnValue(transport);
    watchdog = new cv.io.Watchdog();
    watchdog.setClient(client);
  });

  afterEach(() => {
    watchdog.stop();
    watchdog.dispose();
    client.getCurrentTransport.and.callThrough();
    client.dispose();
    jasmine.clock().uninstall();
  });

  it('should only restart a connection without any response', () => {
    watchdog.ping(true);
    watchdog.start(5);

    expect(watchdog.isActive()).toBeTrue();
    for (let i = 0; i < 5; i++) {
      jasmine.clock().tick(50000);
      watchdog.ping();
    }

    expect(transport.restart).not.toHaveBeenCalled();
    jasmine.clock().tick(65000);

    expect(transport.restart).toHaveBeenCalledOnceWith(false);
  });

  it('should request all data when they are too old', () => {
    watchdog.ping(true);
    jasmine.clock().tick(client.getBackend().maxDataAge + 1);
    watchdog.start(5);
    jasmine.clock().tick(5000);

    expect(transport.restart).toHaveBeenCalledOnceWith(true);
  });

  it('should restart a connection that is not running', () => {
    watchdog.ping(true);
    transport.isConnectionRunning = () => false;
    watchdog.start(5);
    jasmine.clock().tick(5000);

    expect(transport.restart).toHaveBeenCalledOnceWith(false);
  });

  it('should have one interval only and stop it', () => {
    transport.isConnectionRunning = () => false;
    watchdog.start(5);
    watchdog.start(5);
    jasmine.clock().tick(5000);

    expect(transport.restart).toHaveBeenCalledTimes(1);
    watchdog.stop();

    expect(watchdog.isActive()).toBeFalse();
    jasmine.clock().tick(50000);

    expect(transport.restart).toHaveBeenCalledTimes(1);
  });
});
