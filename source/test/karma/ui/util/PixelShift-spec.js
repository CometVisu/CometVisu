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

    const visited = [];
    for (let i = 0; i < 32; i++) {
      const previous = shift.getOffset();
      shift.rotate();
      const offset = shift.getOffset();
      expect(Math.abs(offset.x - previous.x) + Math.abs(offset.y - previous.y)).toBe(1);
      expect(Math.abs(offset.x)).toBeLessThanOrEqual(4);
      expect(Math.abs(offset.y)).toBeLessThanOrEqual(4);
      visited.push(offset);
    }
    expect(visited).toContain({ x: 4, y: 4 });
    expect(visited).toContain({ x: -4, y: -4 });
    expect(shift.getOffset()).toEqual({ x: 0, y: 0 });
    shift.rotate();
    expect(shift.getOffset()).toEqual({ x: 1, y: 0 });
    expect(element.style.transform).toBe('translate(1px, 0px)');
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
