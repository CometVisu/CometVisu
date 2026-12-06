/* PixelShift-spec.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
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
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

/**
 * Unit tests for the independent OLED burn-in protection (#1530).
 */
describe('testing the OLED burn-in pixel shift', function () {
  let shift;
  let element;

  beforeEach(function () {
    shift = new cv.util.PixelShift();
    element = document.createElement('div');
  });

  afterEach(function () {
    shift.detach();
  });

  it('shifts the element through a cycle of positions', function () {
    shift.attach(element, { interval: 300000, radius: 4 });
    shift.setReducedMotionOverride(false);

    expect(shift.isActive()).toBe(true);
    expect(shift.getOffset()).toEqual({ x: 0, y: 0 });

    shift.rotate();
    expect(shift.getOffset()).not.toEqual({ x: 0, y: 0 });
    expect(element.style.transform).toContain('translate');

    // cycling through the positions returns to the origin
    let returnedToOrigin = false;
    for (let i = 0; i < 10; i++) {
      shift.rotate();
      const offset = shift.getOffset();
      if (offset.x === 0 && offset.y === 0) {
        returnedToOrigin = true;
      }
    }
    expect(returnedToOrigin).toBe(true);
  });

  it('keeps the element static when reduced motion is preferred', function () {
    shift.attach(element, { interval: 300000 });
    shift.setReducedMotionOverride(true);

    shift.rotate();

    expect(shift.getOffset()).toEqual({ x: 0, y: 0 });
    expect(element.style.transform).toBe('');
  });

  it('detaches and clears the transform', function () {
    shift.attach(element, { interval: 300000 });
    shift.setReducedMotionOverride(false);
    shift.rotate();

    shift.detach();

    expect(shift.isActive()).toBe(false);
    expect(element.style.transform).toBe('');
  });
});
