/* RssLog-spec.js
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
 * Unit tests for the RSS log plugin
 */
describe('testing the rsslog plugin', () => {
  beforeAll(done => {
    cv.util.ScriptLoader.getInstance().setAllQueued(false);
    qx.io.PartLoader.require(
      ['plugin-rsslog'],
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

  let requests;
  let widget;
  let entries;

  beforeEach(() => {
    requests = [];
    widget = null;
    entries = [];
    spyOn(qx.io.request, 'Xhr').and.callFake(function (url) {
      // the framework class cannot be extended, because it is replaced here
      const listeners = {};
      const request = Object.assign(new qx.core.Object(), {
        url,
        data: null,
        sent: 0,
        set: options => (request.data = options.requestData),
        getUrl: () => url,
        addListener: (type, callback, context) => (listeners[type] = callback.bind(context)),
        send: () => request.sent++,
        answer: response =>
          listeners.success({ getTarget: () => ({ getResponse: () => response, getResponseContentType: () => 'text/html' }) }),
        fail: () => listeners.fail && listeners.fail({ getTarget: () => ({ getResponse: () => 'failed' }) })
      });
      requests.push(request);
      return request;
    });
  });

  afterEach(() => {
    cv.ui.PopupHandler.getPopup('rsslog').close();
    widget && widget.dispose();
  });

  const HOUR = 3600000;
  const addEntry = (content, hours = -1, settings = {}) =>
    entries.push({
      id: '' + entries.length,
      content,
      publishedDate: new Date(Date.now() + hours * HOUR).toISOString(),
      state: '0',
      ...settings
    });
  const answer = (request = requests[0]) => request.answer({ responseData: { feed: { entries } } });
  const create = (test, attributes = {}) => {
    widget = test.createTestElement('rsslog', { src: 'plugins/rsslog/rsslog.php', ...attributes });
    test.initWidget(widget);
    // height of a row is measured
    widget.getDomElement().querySelector('.rsslog').style.height = '200px';
    if (requests.length === 0) {
      widget.refreshRSSlog();
    }
    return widget.getActor().querySelector('.rsslog_inline');
  };
  const getRows = parent => Array.from(parent.querySelectorAll('li'));
  const getTexts = parent => getRows(parent).map(row => row.lastElementChild.textContent);

  it('should request the entries', function () {
    const list = create(this, {
      src: 'plugins/rsslog/rsslog.php?t=door&x=1',
      database: 'logs',
      filter: 'warn',
      limit: '5',
      future: '7',
      width: '50%',
      height: '80%'
    });

    expect(requests[0].url).toMatch(/plugins\/rsslog\/rsslog\.php$/);
    expect(requests[0].data).toEqual({ t: 'door', x: '1', database: 'logs', f: 'warn', limit: 5, future: '7', j: 1 });
    expect(requests[0].sent).toBe(1);
    expect(list.style.getPropertyValue('--rsslog-width')).toBe('50%');
    expect(list.style.getPropertyValue('--rsslog-height')).toBe('80%');
    widget.refreshRSSlog();

    expect(requests.length).toBe(1);
    expect(requests[0].sent).toBe(2);
  });

  it('should show the entries', function () {
    const list = create(this);
    addEntry('first', -1, { tags: 'info ', state: '1' });
    addEntry('second', -1, { tags: ['a', '', ' b '] });
    addEntry('third', -50);
    addEntry('future', 60);
    answer();
    const rows = getRows(list);

    expect(getTexts(list)).toEqual(['first', 'second', 'third', 'future']);
    expect(rows[0].textContent).toContain(new Date(entries[0].publishedDate).toLocaleTimeString());
    expect(rows.map(row => row.querySelector('span').className)).toEqual([
      'mappedValue info',
      'mappedValue a b',
      'mappedValue',
      'mappedValue'
    ]);

    expect(rows.map(row => row.classList.contains('rsslog_ack'))).toEqual([true, false, false, false]);
    expect(rows.map(row => row.classList.contains('rsslog_separator'))).toEqual([false, false, true, true]);
    expect(rows.map(row => /rsslog_future/.test(row.className))).toEqual([false, false, false, true]);
    // is replaced
    entries = [];
    addEntry('new');
    answer();

    expect(getTexts(list)).toEqual(['new']);
  });

  it('should format the date', function () {
    const list = create(this, { timeformat: '%Y' });
    addEntry('a');
    answer();

    expect(getRows(list)[0].textContent).toMatch(/^\d{4}\s?: a$/);
  });

  it('should not show the date', function () {
    const list = create(this, { datetime: 'false' });
    addEntry('a');
    answer();

    expect(getRows(list)[0].textContent).toBe('a');
  });

  it('should show as many entries as possible', function () {
    const list = create(this);
    // fixed height of the rows
    const style = document.createElement('style');
    style.textContent = '.rsslogRow { height: 100px; margin: 0; padding: 0; border: 0 }';
    this.container.appendChild(style);
    const show = mode => {
      widget.setMode(mode);
      return [1, 2].map(() => {
        answer();
        return getTexts(list);
      });
    };
    ['a', 'b', 'c'].forEach(name => addEntry(name));

    expect(show('last')).toEqual([['a', 'b'], ['a', 'b']]);
    expect(show('first')).toEqual([['b', 'c'], ['b', 'c']]);
    expect(show('rollover')).toEqual([['a', 'b'], ['b', 'c']]);
  });

  it('should show all entries in a popup and change their state', function () {
    create(this, { refresh: '60' });
    addEntry('a');
    widget._setupRefreshAction();
    widget._action();

    expect(widget._timer.isEnabled()).toBeFalse();
    const big = document.querySelector('.rsslog_popup');
    big.parentNode.style.height = '200px';
    answer();
    const [row] = getRows(big);
    qx.event.Registration.fireEvent(row, 'tap');

    expect(row.classList.contains('rsslog_ack')).toBeTrue();
    expect(requests[1].data).toEqual({ u: '0', state: 1 });
    qx.event.Registration.fireEvent(row, 'tap');

    expect(row.classList.contains('rsslog_ack')).toBeFalse();
    expect(requests[2].data).toEqual({ u: '0', state: 0 });
    const once = spyOn(qx.event.Timer, 'once');
    const popup = cv.ui.PopupHandler.getPopup('rsslog');
    popup.close();
    // is only handled once
    popup.close();

    expect(popup.isClosed()).toBeTrue();
    // shows the changed state
    expect(once).toHaveBeenCalledTimes(1);
    // continues with the regular refresh
    expect(widget._timer.isEnabled()).toBeTrue();
    widget._timer.stop();
    // the response is not needed anymore
    widget.refreshRSSlog(true);

    expect(() => answer()).not.toThrow();
  });

  it('should reset the address when the popup is closed', function () {
    widget = this.createTestElement(
      'rsslog',
      { src: 'rsslog.php' },
      '<address transform="DPT:1.001" mode="readwrite">12/7/1</address>' +
        '<address transform="DPT:1.001" mode="read">12/7/2</address>'
    );
    this.initWidget(widget);
    const client = { write: jasmine.createSpy() };
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue(client);
    widget._action();
    cv.ui.PopupHandler.getPopup('rsslog').close();

    const addresses = client.write.calls.allArgs().map(([address]) => address);

    expect(addresses).toContain('12/7/1');
    expect(addresses).not.toContain('12/7/2');
  });

  it('should show contents with special characters', function () {
    const list = create(this);
    addEntry('costs $& and $1', -1, { tags: ['two words'] });
    answer();

    expect(getTexts(list)).toEqual(['costs $& and $1']);
    expect(list.querySelector('.mappedValue').className).toBe('mappedValue two words');
  });

  it('should handle errors', function () {
    create(this);
    const error = spyOn(widget, 'error');
    requests[0].fail();

    expect(error).toHaveBeenCalledTimes(1);
    requests[0].answer('<html/>');

    expect(error).toHaveBeenCalledTimes(3);
  });

  it('should not support external sources', function () {
    const error = spyOn(cv.plugins.RssLog.prototype, 'error');

    expect(() => create(this, { src: 'http://localhost/rss.xml' })).not.toThrow();
    expect(error).toHaveBeenCalledWith('external sources are no longer supported');
    expect(requests.length).toBe(0);
  });
});
