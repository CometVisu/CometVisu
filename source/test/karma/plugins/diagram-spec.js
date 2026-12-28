/* diagram-spec.js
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
 * Unit tests for the flot based diagram plugin
 */
describe('testing the diagram plugin', () => {
  beforeAll(done => {
    cv.util.ScriptLoader.getInstance().setAllQueued(false);
    qx.io.PartLoader.require(
      ['plugin-diagram'],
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

  const NOW = Date.UTC(2026, 11, 24, 12);
  const HOUR = 3600000;
  const DATA = [
    [NOW - 2 * HOUR, ['20', '1']],
    [NOW - HOUR, ['22', '2']]
  ];
  let requests;
  let widget;
  let container;
  let now;
  let client;
  let messages;

  // the XML must not be parsed as HTML, because this would change the names
  const create = xml => {
    const page = new DOMParser().parseFromString(`<page visible="false">${xml}</page>`, 'application/xml').documentElement;
    const pageData = cv.parser.pure.WidgetParser.parse(page, 'id', null, 'text');
    cv.ui.structure.WidgetFactory.createInstance(pageData.$$type, pageData);
    const data = cv.data.Model.getInstance().getWidgetData(pageData.children[0]);
    widget = cv.ui.structure.WidgetFactory.createInstance(data.$$type, data);
    container = document.createElement('div');
    container.id = data.path;
    container.className = 'widget_container';
    container.innerHTML = widget.getDomString();
    container.querySelector('.actor').style.cssText = 'width: 400px; height: 200px';
    container.querySelector('.actor > div').style.cssText = 'width: 400px; height: 200px';
    document.body.appendChild(container);
    cv.TemplateEngine.getInstance().setDomFinished(true);
    return widget;
  };

  beforeEach(() => {
    const style = document.createElement('style');
    style.textContent = '.popup .diagram { min-width: 400px; min-height: 200px }';
    document.body.appendChild(style);
    cv.plugins.diagram.AbstractDiagram.cache = {};
    widget = null;
    container = null;
    requests = [];
    now = NOW;
    spyOn(Date, 'now').and.callFake(() => now);
    client = {
      getType: () => 'knxd',
      getResourcePath: name => (name === 'rrd' ? 'rrdfetch' : null),
      authorize: jasmine.createSpy('authorize'),
      hasCustomChartsDataProcessor: () => false
    };
    spyOn(cv.io.BackendConnections, 'getClient').and.callFake(() => client);
    messages = [];
    spyOn(cv.core.notifications.Router, 'dispatchMessage').and.callFake((topic, message) => messages.push(message));
    spyOn(window.console, 'error');
    spyOn(qx.io.request, 'Xhr').and.callFake(function (url) {
      const listeners = {};
      const send = (type, response, contentType) =>
        listeners[type]({
          _target: { _transport: { responseText: '' + response } },
          getTarget: () => ({ getResponse: () => response, getResponseContentType: () => contentType })
        });
      return {
        url,
        set: () => {},
        dispose: () => {},
        addListener: (type, callback) => (listeners[type] = callback),
        send() {
          requests.push(this);
        },
        answer: (data = DATA, contentType = 'application/json') => send('success', data, contentType),
        fail: text => send('fail', text)
      };
    });
  });

  afterEach(() => {
    cv.ui.PopupHandler.getPopup('diagram').close();
    widget && widget.dispose();
    container && container.remove();
  });

  const RRD = '<rrd yaxis="t" color="#ff0000" label="Inside">inside</rrd>';
  const draw = xml => {
    create(xml);
    widget.initDiagram(false);
    return widget.plot;
  };
  const getValues = (plot, index = 0) => plot.getData()[index].data.map(([time, value]) => value);

  it('should draw the data', () => {
    const plot = draw(
      `<diagram series="week" period="2" previewlabels="true">
         <axis unit=" °C" label="Temperature" decimals="1">t</axis>${RRD}
         <rrd style="bars" fill="true" barWidth="60" datasourceIndex="1" scaling="10" offset="3600" fillMissing="none">b</rrd>
       </diagram>`
    );

    expect(requests.map(({ url }) => url)).toEqual([
      'rrdfetch?rrd=inside.rrd&ds=AVERAGE&start=end-2week&end=now&res=300&fill=linear',
      'rrdfetch?rrd=b.rrd&ds=AVERAGE&start=end-2week&end=now&res=300&fill=none'
    ]);

    expect(client.authorize).toHaveBeenCalledTimes(2);
    requests[1].answer();

    expect(plot.getData()).toEqual([]);
    requests[0].answer();

    // the last value is still valid
    expect(getValues(plot)).toEqual([20, 22, 22]);
    expect(getValues(plot, 1)).toEqual([10, 20, 20]);
    const [inside, bars] = plot.getData();

    expect(inside.data.map(([time]) => time)).toEqual([NOW - 2 * HOUR, NOW - HOUR, NOW]);
    expect(bars.data[0][0]).toBe(NOW - HOUR);
    expect([inside.label, inside.color, inside.lines.show, inside.bars.show]).toEqual(['Inside', '#ff0000', true, false]);
    expect([bars.label, bars.lines.show, bars.bars.show, bars.bars.barWidth]).toEqual(['b', false, true, 60]);
    expect(plot.getAxes().yaxis.ticks[0].label).toMatch(/^\d+\.\d °C$/);
    // the configuration has not been changed
    expect(widget.getContent().axes[0].tickFormatter).toBeUndefined();
  });

  it('should request data from influx', () => {
    const plot = draw(
      `<diagram series="custom" seriesStart="end-3day" seriesEnd="now" seriesResolution="60">
         <influx measurement="db/temp" field="value" authentication="home" steps="true">
           <tag key="room" operator="=" value="a"/>
           <or><tag key="x" operator="=" value="1"/><and><tag key="x" operator="&lt;" value="2"/></and></or>
         </influx>
       </diagram>`
    );
    const url = new URL(requests[0].url, 'http://localhost');

    expect(url.pathname).toBe('/resource/plugins/diagram/influxfetch.php');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      ts: 'db/temp',
      ds: 'MEAN',
      start: 'end-3day',
      end: 'now',
      res: '60',
      fill: 'previous',
      filter: '(room = \'a\' AND (x = \'1\' OR (x < \'2\')))',
      field: 'value',
      auth: 'home'
    });
    requests[0].answer([[NOW - HOUR, '5'], [NOW, null]]);

    // a gap stays a gap
    expect(getValues(plot)).toEqual([5, null, null]);
  });

  it('should use the charts of the backend', () => {
    client.getResourcePath = (name, { src, start, end }) => `charts/${src}/${start}/${end}`;
    client.hasCustomChartsDataProcessor = () => true;
    client.processChartsData = ({ data }) => data.map(({ time, state }) => [time, state]);
    const plot = draw(`<diagram>${RRD}</diagram>`);

    expect(requests[0].url).toBe('charts/inside/end-1day/now');
    requests[0].answer({ data: [{ time: NOW - HOUR, state: 7 }] });

    expect(getValues(plot)).toEqual([7, 7]);
  });

  it('should read the history of ioBroker', async () => {
    const source = cv.io.timeseries.IoBrokerSource.prototype;
    let answer = Promise.resolve([{ ts: NOW - HOUR, val: '4' }]);
    spyOn(source, 'fetchData').and.callFake(() => answer);
    spyOn(source, 'setHistoryOptions').and.callThrough();
    const plot = draw('<diagram><iobroker instance="sql.0" resolution="60" scaling="2">a.b#c</iobroker></diagram>');
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(source.setHistoryOptions).toHaveBeenCalledWith({
      aggregate: 'MINMAX',
      instance: 'sql.0',
      fill: 'linear',
      step: 60000
    });

    expect(getValues(plot)).toEqual([8, 8]);
    answer = Promise.reject(new Error('no <b>history</b>'));
    widget.loadDiagramData(plot, false, true);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(messages.length).toBe(1);
    expect(messages[0].message.toString()).toContain('no &lt;b&gt;history&lt;/b&gt;');
    expect(getValues(plot)).toEqual([]);
  });

  it('should only request the data again when it is outdated', () => {
    const plot = draw(`<diagram refresh="60">${RRD}</diagram>`);
    // one request for all
    widget.loadDiagramData(plot, false, false);

    expect(requests.length).toBe(1);
    requests[0].answer();
    now += 59000;
    widget.loadDiagramData(plot, false, false);

    expect(requests.length).toBe(1);
    now += 2000;
    widget.loadDiagramData(plot, false, false);

    expect(requests.length).toBe(2);
  });

  it('should not mix up the values of the same source', () => {
    const plot = draw('<diagram><rrd>a</rrd><rrd scaling="2">a</rrd><rrd datasourceIndex="1">a</rrd></diagram>');
    requests.forEach(request => request.answer());

    expect([0, 1, 2].map(index => getValues(plot, index)[0])).toEqual([20, 40, 1]);
  });

  it('should show errors and try it again', () => {
    const plot = draw(`<diagram>${RRD}</diagram>`);
    [
      () => requests[0].fail('x'.repeat(600)),
      () => requests[1].answer(DATA, 'text/html'),
      () => requests[2].answer({ error: '<b>' })
    ].forEach((answer, i) => {
      answer();

      expect(messages.length).toBe(i + 1);
      expect(getValues(plot)).toEqual([]);
      widget.loadDiagramData(plot, false, true);

      expect(requests.length).toBe(i + 2);
    });

    expect(messages[0].message.toString()).toContain('x…');
    expect(messages[1].message.toString()).toContain('text/html');
    // nothing recorded
    requests[3].answer(null);

    expect(messages.length).toBe(3);
    widget.loadDiagramData(plot, false, true);
    requests[4].answer();

    expect(getValues(plot)).toEqual([20, 22, 22]);
  });

  it('should show the diagram in a popup', () => {
    draw(`<diagram refresh="60" title="Climate" legend="popup" tooltip="true">${RRD}</diagram>`);
    requests[0].answer();
    ['by the user', 'by a page change'].forEach(reason => {
      widget._action();
      const popup = cv.ui.PopupHandler.getPopup('diagram');
      const plot = widget.popupplot;

      expect(popup.getCurrentDomElement().textContent).toContain('Climate');
      expect(widget._timerPopup.isEnabled()).withContext(reason).toBeTrue();
      const options = plot.getOptions();

      expect([options.legend.show, options.pan.interactive]).toEqual([true, true]);
      expect(widget.plot.getOptions().legend.show).toBeFalse();
      if (reason === 'by the user') {
        popup.close();
      } else {
        qx.event.message.Bus.dispatchByName('path.pageLeft', widget.getParentPage().getPath());
        cv.ui.PopupHandler._onPageChanged({ getData: () => widget.getParentPage().getPath() });
      }

      expect(popup.isClosed()).withContext(reason).toBeTrue();
      expect(widget._timerPopup.isEnabled()).withContext(reason).toBeFalse();
      expect(widget.popupplot).withContext(reason).toBeNull();
    });
  });

  it('should load more data when the user moves the diagram', () => {
    create(`<diagram>${RRD}</diagram>`);

    expect(widget.getSeriesSettings({ datamin: 1, datamax: 2, min: 5000400 }, true)).toEqual({
      start: '5000',
      end: 'now',
      res: 300
    });

    expect(widget.getSeriesSettings({ datamin: 1, datamax: 2, min: 5000400 }, false).start).toBe('end-1day');
  });

  it('should be drawn when it becomes visible', () => {
    create(`<diagram>${RRD}</diagram>`);
    spyOn(widget, 'isVisible').and.returnValue(false);
    spyOn(widget, 'initDiagram').and.callThrough();
    widget.$$domReady = false;
    widget._onDomReady();
    const page = widget.getParentPage().getPath();
    qx.event.message.Bus.dispatchByName(`path.${page}.beforePageChange`);

    expect(widget.plot).toBeNull();
    qx.event.message.Bus.dispatchByName(`page.${page}.appear`);

    expect(widget.plot).not.toBeNull();
    requests[0].answer();
    now += 1000 * HOUR;
    qx.event.message.Bus.dispatchByName(`path.${page}.beforePageChange`);

    expect(requests.length).toBe(2);
  });

  it('should use the colors of the design', () => {
    create(`<diagram>${RRD}</diagram>`);
    spyOn(cv.util.DesignTokens.getInstance(), 'chart').and.callFake(name => `color of ${name}`);

    expect(widget.getEffectiveGridcolor()).toBe('color of grid-color');
    widget.setGridcolor('#123456');

    expect(widget.getEffectiveGridcolor()).toBe('#123456');
  });

  it('should open the diagram of an info widget', () => {
    create(`<diagram_info><address transform="DPT:9.001" mode="read">1/2/3</address>${RRD}</diagram_info>`);
    widget._update('1/2/3', '0c1a');

    expect(container.querySelector('.value').textContent).toBe('21');
    expect(widget._update()).toBeNull();
    widget._action();

    expect(widget.popupplot).not.toBeNull();
    expect(widget.plot).toBeNull();
  });
});
