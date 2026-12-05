/* DeviceAttributes-spec.js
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
 * Unit tests for the kiosk / device ergonomics attributes (#1533)
 */
describe('testing the device ergonomics attributes', function () {
  afterEach(function () {
    cv.ui.DeviceAttributes.enableKiosk(false);
    cv.Config.forcedDevice = null;
    cv.Config.forcedInput = null;
    cv.Config.mobileDevice = undefined;
    cv.Config.kiosk = false;
  });

  it('should classify the device by width', function () {
    expect(cv.ui.DeviceAttributes.getDeviceType(400)).toBe('mobile');
    expect(cv.ui.DeviceAttributes.getDeviceType(600)).toBe('tablet');
    expect(cv.ui.DeviceAttributes.getDeviceType(900)).toBe('tablet');
    expect(cv.ui.DeviceAttributes.getDeviceType(1200)).toBe('panel');
    expect(cv.ui.DeviceAttributes.getDeviceType(1920)).toBe('panel');
  });

  it('should report mobile devices via isMobile()', function () {
    expect(cv.ui.DeviceAttributes.isMobile(400)).toBe(true);
    expect(cv.ui.DeviceAttributes.isMobile(600)).toBe(false);
    expect(cv.ui.DeviceAttributes.isMobile(1920)).toBe(false);
  });

  it('should honor the legacy forceDevice=mobile in resolveDevice()', function () {
    cv.Config.mobileDevice = true;

    expect(cv.ui.DeviceAttributes.resolveDevice(1200)).toBe('mobile');
  });

  it('should prefer the explicit device override', function () {
    cv.Config.forcedDevice = 'tablet';
    cv.Config.mobileDevice = true;

    expect(cv.ui.DeviceAttributes.resolveDevice(1200)).toBe('tablet');
  });

  it('should enable kiosk mode from the root config settings', function () {
    const root = document.createElement('pages');
    root.setAttribute('kiosk', 'true');

    cv.ui.DeviceAttributes.applySettings(root);

    expect(document.documentElement.getAttribute('data-kiosk')).toBe('true');
  });

  it('should apply the device and input attributes to a target element', function () {
    const target = document.createElement('div');
    const result = cv.ui.DeviceAttributes.apply({ device: 'tablet', input: 'touch', kiosk: false }, target);

    expect(result).toEqual({ device: 'tablet', input: 'touch' });
    expect(target.getAttribute('data-device')).toBe('tablet');
    expect(target.getAttribute('data-input')).toBe('touch');
    expect(target.hasAttribute('data-kiosk')).toBeFalsy();
  });

  it('should enable kiosk mode and prevent the context menu', function () {
    cv.ui.DeviceAttributes.enableKiosk(true);

    expect(document.documentElement.getAttribute('data-kiosk')).toBe('true');

    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it('should disable kiosk mode again', function () {
    cv.ui.DeviceAttributes.enableKiosk(true);
    cv.ui.DeviceAttributes.enableKiosk(false);

    expect(document.documentElement.hasAttribute('data-kiosk')).toBeFalsy();

    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });

  it('should use the forced device/input from the config on refresh', function () {
    cv.Config.forcedDevice = 'panel';
    cv.Config.forcedInput = 'pointer';

    cv.ui.DeviceAttributes.refresh();

    expect(document.documentElement.getAttribute('data-device')).toBe('panel');
    expect(document.documentElement.getAttribute('data-input')).toBe('pointer');
  });

  it('should apply kiosk mode from config on init', function () {
    cv.Config.kiosk = true;

    cv.ui.DeviceAttributes.init();

    expect(document.documentElement.getAttribute('data-kiosk')).toBe('true');
    expect(document.documentElement.getAttribute('data-device')).toBeTruthy();
    expect(document.documentElement.getAttribute('data-input')).toBeTruthy();
  });
});
