/* ConfigUpgrader-spec.js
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
 * Unit tests for the pure 9 -> 10 config upgrade (legacy page ga -> systemtrigger)
 */
describe('testing cv.util.ConfigUpgrader pure 9 -> 10', function () {
  let upgrader;

  beforeEach(function () {
    upgrader = new cv.util.ConfigUpgrader();
  });

  it('should convert a legacy page ga to a systemtrigger', function () {
    const source =
      '<pages lib_version="9"><page name="Start"></page>' +
      '<page name="Alarm" ga="1/2/3"></page></pages>';

    const [err, result] = upgrader.upgrade(source);

    expect(err).toBeNull();
    expect(result.documentElement.getAttribute('lib_version')).toBe('10');

    const trigger = result.querySelector('meta > systemtrigger');
    expect(trigger).not.toBeNull();
    expect(trigger.getAttribute('target')).toBe('page');
    expect(trigger.getAttribute('select')).toBe('Alarm');
    expect(trigger.getAttribute('value')).toBe('1');
    expect(trigger.querySelector('address').textContent).toBe('1/2/3');
    expect(trigger.querySelector('address').getAttribute('transform')).toBe('DPT:1.001');
    expect(result.querySelector('page[name="Alarm"]').hasAttribute('ga')).toBe(false);
  });

  it('should keep per-client trigger values by emitting one trigger per entry', function () {
    const source =
      '<pages lib_version="9"><page name="Start"></page>' +
      '<page name="Alarm" ga="1/2/3" clients="floor_basement:0, floor_ground:1"></page></pages>';

    const [, result] = upgrader.upgrade(source);

    const triggers = result.querySelectorAll('meta > systemtrigger');
    expect(triggers.length).toBe(2);
    expect(triggers[0].getAttribute('whitelist')).toBe('floor_basement');
    expect(triggers[0].getAttribute('value')).toBe('0');
    expect(triggers[1].getAttribute('whitelist')).toBe('floor_ground');
    expect(triggers[1].getAttribute('value')).toBe('1');
  });

  it('should not add a whitelist for the wildcard client', function () {
    const source =
      '<pages lib_version="9"><page name="Start"></page>' +
      '<page name="Alarm" ga="1/2/3" clients="*:1"></page></pages>';

    const [, result] = upgrader.upgrade(source);

    const triggers = result.querySelectorAll('meta > systemtrigger');
    expect(triggers.length).toBe(1);
    expect(triggers[0].hasAttribute('whitelist')).toBe(false);
    expect(triggers[0].getAttribute('value')).toBe('1');
  });

  it('should assign a placeholder name to a page without a name', function () {
    const source =
      '<pages lib_version="9"><page name="Start"></page>' +
      '<page ga="1/2/3"></page></pages>';

    const [, result] = upgrader.upgrade(source);

    const pages = result.querySelectorAll('page');
    expect(pages[1].getAttribute('name')).toBe('page0');
    const trigger = result.querySelector('meta > systemtrigger');
    expect(trigger.getAttribute('select')).toBe('page0');
  });
});
