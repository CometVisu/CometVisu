/* Time-spec.js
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
 * Unit tests for the shared date/time formatting helper.
 */
describe('testing the time formatting helper', function () {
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

  const date = new Date(2026, 0, 2, 3, 4, 5); // 2026-01-02 03:04:05 (local time)

  it('should format time with and without seconds', function () {
    expect(cv.util.Time.format(date, '%H:%M:%S')).toBe('03:04:05');
    expect(cv.util.Time.format(date, '%H:%M')).toBe('03:04');
  });

  it('should format the date', function () {
    expect(cv.util.Time.format(date, '%d.%m.%Y')).toBe('02.01.2026');
  });

  it('should combine date and time', function () {
    expect(cv.util.Time.format(date, '%d.%m.%Y %H:%M')).toBe('02.01.2026 03:04');
  });

  it('should return an empty string without a pattern', function () {
    expect(cv.util.Time.format(date, '')).toBe('');
    expect(cv.util.Time.format(null, '%H')).toBe('');
  });

  it('should not set the locale on the caller date', function () {
    const source = new Date(date.getTime());
    cv.util.Time.format(source, '%H', 'de');
    expect(Object.prototype.hasOwnProperty.call(source, 'locale')).toBe(false);
  });
});
