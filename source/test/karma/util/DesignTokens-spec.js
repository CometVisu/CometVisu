/* DesignTokens-spec.js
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
 * Unit tests for the shared plugin design tokens (#1539)
 */
describe('testing the plugin design tokens', function () {
  let tokens;

  beforeEach(function (done) {
    tokens = cv.util.DesignTokens.getInstance();
    // Start from a known mode and let any pending MutationObserver callbacks
    // from a previous spec settle before the test body runs.
    document.documentElement.setAttribute('data-theme', 'light');
    tokens.refresh();
    setTimeout(done, 0);
  });

  afterEach(function () {
    document.documentElement.style.removeProperty('--cv-plugin-test-token');
    document.documentElement.style.removeProperty('--cv-chart-test-token');
    document.documentElement.removeAttribute('data-theme');
    tokens.refresh();
  });

  it('should fall back to the given default when a token is not defined', function () {
    expect(tokens.token('does-not-exist', '#abcdef')).toBe('#abcdef');
  });

  it('should read a token from the --cv-plugin-* namespace', function () {
    document.documentElement.style.setProperty('--cv-plugin-test-token', '#123456');
    tokens.refresh();
    expect(tokens.token('test-token', '#000000')).toBe('#123456');
  });

  it('should accept a full custom property name', function () {
    document.documentElement.style.setProperty('--cv-plugin-test-token', '7px');
    tokens.refresh();
    expect(tokens.token('--cv-plugin-test-token', '1px')).toBe('7px');
  });

  it('should read chart tokens from the --cv-chart-* namespace', function () {
    document.documentElement.style.setProperty('--cv-chart-test-token', '#654321');
    tokens.refresh();
    expect(tokens.chart('test-token', '#000000')).toBe('#654321');
    expect(tokens.chart('does-not-exist', '#111111')).toBe('#111111');
  });

  it('should parse numeric tokens and fall back on non-numeric values', function () {
    document.documentElement.style.setProperty('--cv-plugin-test-token', '42px');
    tokens.refresh();
    expect(tokens.number('test-token', 0)).toBe(42);
    expect(tokens.number('does-not-exist', 9)).toBe(9);
  });

  it('should return the historical flot palette as default', function () {
    tokens.refresh();
    expect(tokens.palette()).toEqual(cv.util.DesignTokens.DEFAULT_PALETTE);
  });

  it('should notify mode change subscribers with the new mode', function () {
    const modes = [];
    const off = tokens.onModeChange(mode => modes.push(mode));

    document.documentElement.setAttribute('data-theme', 'dark');
    qx.event.message.Bus.dispatchByName('cv.design.modeChanged', 'dark');
    document.documentElement.setAttribute('data-theme', 'light');
    qx.event.message.Bus.dispatchByName('cv.design.modeChanged', 'light');

    expect(modes).toEqual(['dark', 'light']);
    off();
  });

  it('should stop notifying after unsubscribe', function () {
    let count = 0;
    const off = tokens.onModeChange(() => count++);
    off();

    qx.event.message.Bus.dispatchByName('cv.design.modeChanged', 'dark');

    expect(count).toBe(0);
  });

  it('should clear the cached value on a mode change', function () {
    const off = tokens.onModeChange(() => {});
    document.documentElement.style.setProperty('--cv-plugin-test-token', 'first');
    tokens.refresh();
    expect(tokens.token('test-token', '')).toBe('first');

    // change the value behind the cache and trigger a mode change
    document.documentElement.style.setProperty('--cv-plugin-test-token', 'second');
    qx.event.message.Bus.dispatchByName('cv.design.modeChanged', 'dark');

    expect(tokens.token('test-token', '')).toBe('second');
    off();
  });

  it('should invalidate the cache when data-theme changes without a bus event', function () {
    document.documentElement.style.setProperty('--cv-plugin-test-token', 'first');
    tokens.refresh();
    expect(tokens.token('test-token', '')).toBe('first');

    document.documentElement.style.setProperty('--cv-plugin-test-token', 'second');
    document.documentElement.setAttribute('data-theme', 'dark');

    expect(tokens.token('test-token', '')).toBe('second');
  });
});
