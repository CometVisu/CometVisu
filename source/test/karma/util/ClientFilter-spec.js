/* ClientFilter-spec.js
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
 * Client ID whitelist/blacklist matching (same semantics as systemtrigger,
 * PR #1574).
 */
describe('testing the client whitelist/blacklist filter', function () {
  it('matches patterns with * and ?', function () {
    expect(cv.util.ClientFilter.matchesAny('visu-1', cv.util.ClientFilter.split('visu-*'))).toBe(true);
    expect(cv.util.ClientFilter.matchesAny('visu-1', cv.util.ClientFilter.split('visu-?'))).toBe(true);
    expect(cv.util.ClientFilter.matchesAny('visu-12', cv.util.ClientFilter.split('visu-?'))).toBe(false);
    expect(cv.util.ClientFilter.matchesAny('panel-abc', cv.util.ClientFilter.split('panel-*,mobile-*'))).toBe(true);
  });

  it('allows everything without a list', function () {
    expect(cv.util.ClientFilter.isAllowed(null, null, null)).toBe(true);
    expect(cv.util.ClientFilter.isAllowed('any', '', '')).toBe(true);
  });

  it('uses the whitelist when set', function () {
    expect(cv.util.ClientFilter.isAllowed('panel-1', 'panel-*', null)).toBe(true);
    expect(cv.util.ClientFilter.isAllowed('mobile-1', 'panel-*', null)).toBe(false);
    // unknown client ID is excluded by a whitelist
    expect(cv.util.ClientFilter.isAllowed(null, 'panel-*', null)).toBe(false);
  });

  it('always applies the blacklist', function () {
    expect(cv.util.ClientFilter.isAllowed('mobile-1', 'mobile-*', 'mobile-1')).toBe(false);
    expect(cv.util.ClientFilter.isAllowed('mobile-1', null, 'mobile-*')).toBe(false);
    expect(cv.util.ClientFilter.isAllowed('panel-1', null, 'mobile-*')).toBe(true);
  });
});
