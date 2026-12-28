/* Rss-spec.js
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
 * Unit tests for the RSS plugin
 */
describe('testing the rss plugin', () => {
  beforeAll(done => {
    cv.util.ScriptLoader.getInstance().setAllQueued(false);
    qx.io.PartLoader.require(
      ['plugin-rss'],
      () => {
        cv.util.ScriptLoader.getInstance().addListenerOnce('finished', () => done());
        qx.event.Timer.once(
          () => {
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

  let feed;
  let error;
  let urls;
  let parser;
  let widget;

  beforeEach(() => {
    feed = { title: 'News', items: [] };
    error = null;
    urls = [];
    parser = window.RSSParser;
    window.RSSParser = function () {
      this.parseURL = (url, callback) => {
        urls.push(url);
        callback(error, feed);
      };
    };
    widget = null;
  });

  afterEach(() => {
    widget && widget.dispose();
    window.RSSParser = parser;
  });

  const addItems = (...names) => {
    feed.items = names.map(name => ({
      title: name,
      link: 'http://localhost/' + name,
      content: `<b>${name}</b> content`,
      contentSnippet: `${name} <snippet>`,
      isoDate: '2026-12-24T12:00:00Z'
    }));
  };
  const create = (test, attributes = {}) => {
    widget = test.createTestElement('rss', { src: 'http://localhost/feed', ...attributes });
    test.initWidget(widget);
    urls.splice(0, urls.length - 1);
    return widget.getActor();
  };
  const getTitles = actor => Array.from(actor.querySelectorAll('li > a')).map(link => link.textContent);

  it('should show the entries of the feed', function () {
    addItems('a', 'b');
    const actor = create(this, { width: '50%', height: '200px' });

    expect(urls).toEqual(['http://localhost/feed']);
    expect(actor.querySelector('h3').textContent).toBe('News');
    expect(getTitles(actor)).toEqual(['a', 'b']);
    const [first] = actor.querySelectorAll('li');

    expect(first.querySelector('a').href).toBe('http://localhost/a');
    expect(first.querySelector('a').target).toBe('_new');
    expect(first.querySelector('.content').textContent).toBe('a <snippet>');
    expect(first.querySelector('.date').textContent).toBe(new Date('2026-12-24T12:00:00Z').toLocaleString());
    expect(actor.querySelector('ul').style.getPropertyValue('--rss-width')).toBe('50%');
    expect(actor.querySelector('ul').style.getPropertyValue('--rss-height')).toBe('200px');
  });

  it('should be updated', function () {
    addItems('a', 'b', 'c');
    const actor = create(this);
    addItems('d', 'a', 'b');
    widget.refreshRSS();

    expect(getTitles(actor)).toEqual(['d', 'a', 'b']);
    addItems('e');
    widget.refreshRSS();

    expect(getTitles(actor)).toEqual(['e']);
    expect(actor.querySelectorAll('h3').length).toBe(1);
    addItems();
    widget.refreshRSS();

    expect(getTitles(actor)).toEqual([]);
  });

  it('should only show the configured parts', function () {
    addItems('a', 'b', 'c');
    const actor = create(this, { limit: '2', header: 'false', date: 'false', content: 'false', link: 'false' });

    expect(actor.querySelector('h3, .date, .content, a')).toBeNull();
    expect(Array.from(actor.querySelectorAll('li')).map(item => item.textContent)).toEqual(['a', 'b']);
  });

  it('should show the whole content', function () {
    addItems('a');

    expect(create(this, { snippet: 'false' }).querySelector('.content').innerHTML).toBe('<b>a</b> content');
  });

  it('should show errors', function () {
    error = 'not found';
    const actor = create(this);

    expect(actor.textContent).toBe('ERROR: not found');
    error = null;
    addItems('a');
    widget.refreshRSS();

    expect(actor.querySelector('ul').textContent).not.toContain('ERROR');
  });

  it('should not show errors if that is not wanted', function () {
    error = 'not found';

    expect(create(this, { showerror: 'false' }).textContent).toBe('');
  });

  it('should be refreshed regularly', function () {
    create(this, { refresh: '30' });
    widget._setupRefreshAction();

    expect(widget._timer.getInterval()).toBe(30000);
    widget._timer.fireEvent('interval');

    expect(urls.length).toBe(2);
    widget._timer.stop();
  });
});
