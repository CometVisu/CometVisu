/* PluginTheming-spec.js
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
 * Unit tests for the plugin theming / semantic DOM changes (#1539)
 */
describe('testing plugin theming and semantic markup', function () {
  beforeAll(function (done) {
    cv.util.ScriptLoader.getInstance().setAllQueued(false);
    qx.io.PartLoader.require(
      ['plugin-rss', 'plugin-rsslog', 'plugin-upnpcontroller', 'plugin-clock', 'plugin-strftime', 'plugin-tr064', 'plugin-openweathermap'],
      function () {
        cv.util.ScriptLoader.getInstance().addListenerOnce(
          'finished',
          function () {
            done();
          },
          this
        );
        qx.event.Timer.once(
          function () {
            cv.util.ScriptLoader.getInstance().setAllQueued(true);
            cv.TemplateEngine.getInstance().setPartsLoaded(true);
          },
          this,
          10
        );
      },
      this
    );
  });

  it('rss: uses semantic classes and CSS custom properties for the size', function () {
    const [, element] = this.createTestWidgetString(
      'rss',
      { src: 'http://example.com/feed', width: '50%', height: '10em' },
      'feed'
    );

    expect(element).toHaveClass('rss');
    const list = element.querySelector('.rss_inline');
    expect(list).not.toBeNull();
    const style = list.getAttribute('style');
    expect(style).toContain('--rss-width:50%');
    expect(style).toContain('--rss-height:10em');
    // no plain inline width/height any more
    expect(list.style.width).toBe('');
    expect(list.style.height).toBe('');
  });

  it('rsslog: uses CSS custom properties for the size', function () {
    const [, element] = this.createTestWidgetString(
      'rsslog',
      { src: 'rsslog.php', width: '60%', height: '12em' },
      ''
    );

    const list = element.querySelector('.rsslog_inline');
    expect(list).not.toBeNull();
    const style = list.getAttribute('style');
    expect(style).toContain('--rsslog-width:60%');
    expect(style).toContain('--rsslog-height:12em');
    expect(list.style.width).toBe('');
    expect(list.style.height).toBe('');
  });

  it('upnpcontroller: uses semantic row classes instead of inline floats', function () {
    const [, element] = this.createTestWidgetString('upnpcontroller', { label: 'Player' }, '');

    expect(element.querySelectorAll('.upnpc-row').length).toBeGreaterThan(0);
    // no inline float styles left
    expect(element.querySelector('[style*="float"]')).toBeNull();
  });

  it('clock: exposes a stable clock class', function () {
    const [, element] = this.createTestWidgetString('clock', {}, '');

    expect(element.querySelector('.actor.clock')).not.toBeNull();
  });

  it('strftime: exposes a stable strftime class', function () {
    const [, element] = this.createTestWidgetString('strftime', { format: '%H:%M' }, '');

    const value = element.querySelector('.strftime_value');
    expect(value).not.toBeNull();
    expect(value).toHaveClass('strftime');
  });

  it('tr064 call list: renders a semantic list instead of a table', function () {
    const [, element] = this.createTestWidgetString(
      'calllist',
      { columns: 'type;date;name', device: 'FritzBox' },
      ''
    );

    expect(element.querySelector('table')).toBeNull();
    const list = element.querySelector('ul.TR064_calllist.calllist');
    expect(list).not.toBeNull();
    expect(list.querySelector('.tr064-loading')).not.toBeNull();
  });

  it('openweathermap: icon-set="design" adds the design icon class', function () {
    const [, element] = this.createTestWidgetString(
      'openweathermap',
      { appid: 'key', refresh: '300', 'icon-set': 'design' },
      ''
    );

    expect(element.querySelector('.owm-icon-set-design')).not.toBeNull();
  });

  it('openweathermap: keeps the default icon set when icon-set is absent', function () {
    const [, element] = this.createTestWidgetString('openweathermap', { appid: 'key', refresh: '300' }, '');

    expect(element.querySelector('.owm-icon-set-design')).toBeNull();
  });
});
