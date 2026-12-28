/* diagram2-spec.js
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
 * Unit tests for the configuration parsing of the diagram2 plugin. What it reads out of the
 * widgets XML has to match the flot based plugin, that is what makes it a replacement.
 */
describe('testing the diagram2 plugin', function () {
  beforeAll(function (done) {
    cv.util.ScriptLoader.getInstance().setAllQueued(false);
    qx.io.PartLoader.require(
      ['plugin-diagram2', 'plugin-diagram'],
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

  const parse = function (xml) {
    return new DOMParser().parseFromString(xml, 'application/xml').documentElement;
  };

  const content = function (xml) {
    return cv.plugins.diagram2.AbstractDiagram2.getDiagramElements(parse(xml));
  };

  it('should read the axes and index them by their name', function () {
    const res = content(
      '<diagram2>' +
        '<axis unit=" °C" decimals="1" min="10" max="30" label="Temperatur">temp</axis>' +
        '<axis unit=" %" position="right">percent</axis>' +
        '<iobroker yaxis="percent">knx.0.Ventil</iobroker>' +
        '<iobroker yaxis="temp">knx.0.Temperatur</iobroker>' +
        '<iobroker yaxis="unbekannt">knx.0.Sonstiges</iobroker>' +
        '</diagram2>'
    );

    expect(res.axesnum).toBe(2);
    expect(res.axes[0].unit).toBe(' °C');
    expect(res.axes[0].decimals).toBe('1');
    expect(res.axes[0].min).toBe('10');
    expect(res.axes[0].max).toBe('30');
    expect(res.axes[0].axisLabel).toBe('Temperatur');
    expect(res.axes[0].position).toBe('left');
    expect(res.axes[1].position).toBe('right');
    expect(res.axes[1].axisLabel).toBeNull();

    // the y axis is chosen by the name in the element content
    expect(res.ts[0].axisIndex).toBe(2);
    expect(res.ts[1].axisIndex).toBe(1);
    // an unknown name falls back to the first axis
    expect(res.ts[2].axisIndex).toBe(1);
  });

  it('should apply the defaults of a data set', function () {
    const res = content('<diagram2><iobroker>knx.0.Temperatur</iobroker></diagram2>');
    const ts = res.ts[0];

    expect(res.tsnum).toBe(1);
    expect(ts.tsType).toBe('iobroker');
    expect(ts.src).toBe('knx.0.Temperatur');
    // without a label the name of the data is shown
    expect(ts.label).toBe('knx.0.Temperatur');
    expect(ts.axisIndex).toBe(1);
    expect(ts.steps).toBe(false);
    expect(ts.fill).toBe(false);
    expect(ts.scaling).toBe(1.0);
    // ioBroker aggregates with minmax unless the configuration says otherwise
    expect(ts.cFunc).toBe('MINMAX');
    expect(ts.fillTs).toBe('linear');
    expect(ts.style).toBe('lines');
    expect(ts.align).toBe('center');
    expect(ts.barWidth).toBe(1);
    expect(ts.backend).toBeNull();
    expect(ts.instance).toBeNull();
  });

  it('should read every attribute of a data set', function () {
    const res = content(
      '<diagram2>' +
        '<iobroker backend="haus" instance="sql.0" color="#ff0000" label="Küche" steps="true" fill="true"' +
        ' scaling="0.001" offset="-3600" resolution="900" consolidationFunction="AVERAGE"' +
        ' fillMissing="none" style="bars" barWidth="1800000" align="left">knx.0.Küche</iobroker>' +
        '</diagram2>'
    );
    const ts = res.ts[0];

    expect(ts.backend).toBe('haus');
    expect(ts.instance).toBe('sql.0');
    expect(ts.color).toBe('#ff0000');
    expect(ts.label).toBe('Küche');
    expect(ts.steps).toBe(true);
    expect(ts.fill).toBe(true);
    expect(ts.scaling).toBe(0.001);
    expect(ts.offset).toBe(-3600);
    expect(ts.resol).toBe(900);
    expect(ts.cFunc).toBe('AVERAGE');
    expect(ts.fillTs).toBe('none');
    expect(ts.style).toBe('bars');
    expect(ts.barWidth).toBe('1800000');
    expect(ts.align).toBe('left');
  });

  it('should default the gap handling to the shape of the graph', function () {
    // a step graph holds its value, a line is drawn through the gap
    const steps = content('<diagram2><iobroker steps="true">knx.0.A</iobroker></diagram2>');
    const lines = content('<diagram2><iobroker>knx.0.A</iobroker></diagram2>');

    expect(steps.ts[0].fillTs).toBe('previous');
    expect(lines.ts[0].fillTs).toBe('linear');
  });

  it('should read demo data sets from the element and from the attribute', function () {
    const res = content(
      '<diagram2>' +
        '<demo>local-sine.json</demo>' +
        '<demo measurement="generator@wind" label="Wind"/>' +
        '</diagram2>'
    );

    expect(res.tsnum).toBe(2);
    expect(res.ts[0].tsType).toBe('demo');
    expect(res.ts[0].src).toBe('local-sine.json');
    expect(res.ts[1].src).toBe('generator@wind');
    expect(res.ts[1].label).toBe('Wind');
    // only ioBroker defaults to minmax, everything else keeps the old default
    expect(res.ts[0].cFunc).toBe('AVERAGE');
  });

  it('should read every source type with the defaults of its backend', function () {
    const res = content(
      '<diagram2>' +
        '<iobroker>knx.0.A</iobroker>' +
        '<rrd datasourceIndex="1">eib_traffic</rrd>' +
        '<influx measurement="db/messungen" field="value" authentication="token"><tag key="room" operator="=" value="bad"/></influx>' +
        '<openhab>Temperatur_Bad</openhab>' +
        '<demo>local-sine.json</demo>' +
        '</diagram2>'
    );

    expect(res.tsnum).toBe(5);
    expect(res.ts.map(ts => ts.tsType)).toEqual(['iobroker', 'rrd', 'influx', 'openhab', 'demo']);

    // every vocabulary brings its own default
    expect(res.ts[0].cFunc).toBe('MINMAX');
    expect(res.ts[1].cFunc).toBe('AVERAGE');
    expect(res.ts[2].cFunc).toBe('MEAN');
    expect(res.ts[3].cFunc).toBe('AVERAGE');

    // rrd rows carry one value per data source
    expect(res.ts[1].dsIndex).toBe(1);
    expect(res.ts[1].src).toBe('eib_traffic');

    // influx keeps its query parts
    expect(res.ts[2].src).toBe('db/messungen');
    expect(res.ts[2].field).toBe('value');
    expect(res.ts[2].authentication).toBe('token');
    expect(res.ts[2].filter).toBe('(room = \'bad\')');
  });

  it('should read an rrd of an openHAB backend from its persistence', function () {
    // old configurations use <rrd> for openHAB items, the backend decides how they are read
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ getType: () => 'openhab' });

    const res = content('<diagram2><rrd>Temperatur_Bad</rrd></diagram2>');

    expect(res.ts[0].tsType).toBe('openhab');
    expect(res.ts[0].src).toBe('Temperatur_Bad');
    expect(cv.plugins.diagram2.AbstractDiagram2.getTimeSeriesSource(res.ts[0])).toEqual(
      jasmine.any(cv.io.timeseries.OpenhabPersistenceSource)
    );
  });

  it('should build the filter of an influx data set from its children', function () {
    const res = content(
      '<diagram2>' +
        '<influx measurement="db/m">' +
        '<tag key="a" operator="=" value="1"/>' +
        '<or><tag key="b" operator="=" value="2"/><tag key="c" operator="!=" value="3"/></or>' +
        '</influx>' +
        '</diagram2>'
    );

    expect(res.ts[0].filter).toBe('(a = \'1\' AND (b = \'2\' OR c != \'3\'))');
  });

  it('should build a source for the other types as well', function () {
    const statics = cv.plugins.diagram2.AbstractDiagram2;
    const res = content(
      '<diagram2>' +
        '<openhab backend="haus">Temperatur_Bad</openhab>' +
        '<influx measurement="db/m">x</influx>' +
        '<rrd>eib_traffic</rrd>' +
        '</diagram2>'
    );

    expect(statics.getTimeSeriesSource(res.ts[0]) instanceof cv.io.timeseries.OpenhabPersistenceSource).toBeTrue();
    expect(statics.getTimeSeriesSource(res.ts[1]) instanceof cv.io.timeseries.FluxSource).toBeTrue();
    // rrd has no source class, its url is built while fetching
    expect(statics.getTimeSeriesSource(res.ts[2])).toBeNull();
  });

  it('should pick the column of an rrd row', function () {
    const statics = cv.plugins.diagram2.AbstractDiagram2;
    const rrd = { tsType: 'rrd', scaling: 2, dsIndex: 1 };
    const scaled = statics._scaleTsData(rrd, [
      [1000, [1, 5]],
      [2000, null],
      [3000, [7, 9]]
    ]);

    expect(scaled).toEqual([
      [1000, 10],
      [2000, null],
      [3000, 18]
    ]);

    // a backend that hands over plain values is read as it is
    expect(statics._scaleTsData(rrd, [[1000, 4]])).toEqual([[1000, 8]]);
  });

  it('should read the same values as the flot based plugin', function () {
    const xml =
      '<%NAME%>' +
      '<axis unit=" °C" decimals="1">temp</axis>' +
      '<iobroker backend="haus" instance="sql.0" color="#00ff00" label="Bad" steps="true" fill="true"' +
      ' scaling="2" offset="60" resolution="300" consolidationFunction="MAX" style="points"' +
      ' yaxis="temp">knx.0.Bad</iobroker>' +
      '</%NAME%>';
    const shared = [
      'tsType',
      'src',
      'backend',
      'instance',
      'color',
      'label',
      'axisIndex',
      'steps',
      'fill',
      'scaling',
      'cFunc',
      'fillTs',
      'resol',
      'offset',
      'style',
      'align',
      'barWidth'
    ];

    const own = content(xml.replace(/%NAME%/g, 'diagram2')).ts[0];
    const old = cv.plugins.diagram.AbstractDiagram.getDiagramElements(parse(xml.replace(/%NAME%/g, 'diagram'))).ts[0];

    shared.forEach(function (key) {
      expect(own[key])
        .withContext('attribute ' + key)
        .toEqual(old[key]);
    });
  });

  it('should build a source for every data set type', function () {
    const res = content(
      '<diagram2>' +
        '<iobroker backend="haus">knx.0.Wohnzimmer#Temperatur</iobroker>' +
        '<demo>local-sine.json</demo>' +
        '<unbekannt>x</unbekannt>' +
        '</diagram2>'
    );
    const statics = cv.plugins.diagram2.AbstractDiagram2;

    const iobroker = statics.getTimeSeriesSource(res.ts[0]);

    expect(iobroker instanceof cv.io.timeseries.IoBrokerSource).toBeTrue();
    // characters that are structural in the url have to survive the round trip
    expect(iobroker.getStateId()).toBe('knx.0.Wohnzimmer#Temperatur');
    // the source is created once and kept
    expect(statics.getTimeSeriesSource(res.ts[0])).toBe(iobroker);

    expect(statics.getTimeSeriesSource(res.ts[1]) instanceof cv.io.timeseries.DemoSource).toBeTrue();

    // an element diagram2 does not know is not read at all
    expect(res.tsnum).toBe(2);
    expect(statics.getTimeSeriesSource({ tsType: 'rrd', src: 'x' })).toBeNull();
  });

  it('should scale and shift the raw values', function () {
    const statics = cv.plugins.diagram2.AbstractDiagram2;
    const ts = { scaling: 2, offset: 60 };
    const scaled = statics._scaleTsData(ts, [
      [1000, 1],
      [2000, null],
      [3000, '3.5']
    ]);

    expect(scaled[0]).toEqual([61000, 2]);
    // a gap stays a gap, it must not become a NaN
    expect(scaled[1]).toEqual([62000, null]);
    expect(scaled[2]).toEqual([63000, 7]);

    // without an offset the timestamps are kept
    expect(statics._scaleTsData({ scaling: 1 }, [[1000, 1]])).toEqual([[1000, 1]]);
  });

  it('should draw the last value up to now when asked for it', function () {
    const statics = cv.plugins.diagram2.AbstractDiagram2;
    const data = [
      [1000, 1],
      [2000, 5]
    ];
    const extended = statics._addNowDatapoint(data.slice(), true);

    expect(extended.length).toBe(3);
    expect(extended[2][1]).toBe(5);
    expect(extended[2][0]).toBeGreaterThan(2000);

    expect(statics._addNowDatapoint(data.slice(), false).length).toBe(2);
    // nothing to repeat
    expect(statics._addNowDatapoint([], true).length).toBe(0);
  });

  it('should ask a source that fetches on its own for the history', async function () {
    const statics = cv.plugins.diagram2.AbstractDiagram2;
    const calls = {};
    const ts = {
      tsType: 'iobroker',
      src: 'knx.0.A',
      cFunc: 'AVERAGE',
      instance: 'sql.0',
      fillTs: 'previous',
      source: {
        setHistoryOptions(options) {
          calls.options = options;
        },
        getRequestConfig() {
          return { fetch: false };
        },
        fetchData(start, end, series, period) {
          calls.fetch = [start, end, series, period];

          return Promise.resolve([{ ts: 1, val: 2 }]);
        },
        processResponse(data) {
          calls.processed = data;

          return [[1, 2]];
        }
      }
    };

    const data = await statics.fetchSeries(ts, { start: 'end-3day', end: 'now', res: 300 }, 'day', 3, 300, 60, false);

    expect(calls.options.aggregate).toBe('AVERAGE');
    expect(calls.options.instance).toBe('sql.0');
    expect(calls.options.fill).toBe('previous');
    // the resolution is configured in seconds, ioBroker wants milliseconds
    expect(calls.options.step).toBe(300000);
    expect(calls.fetch).toEqual(['end-3day', 'now', 'day', 3]);
    expect(calls.processed).toEqual([{ ts: 1, val: 2 }]);
    expect(data).toEqual([[1, 2]]);
  });

  it('should request the url of a source that has one', async function () {
    const statics = cv.plugins.diagram2.AbstractDiagram2;
    const ts = {
      tsType: 'demo',
      src: 'local-sine.json',
      source: {
        getRequestConfig() {
          return { url: 'charts/local-sine.json', proxy: false, options: { extra: true } };
        },
        processResponse(data) {
          return data;
        }
      }
    };
    spyOn(cv.io.Fetch, 'cachedFetch').and.resolveTo([[1, 2]]);

    const data = await statics.fetchSeries(ts, { start: 'end-1day', end: 'now', res: 300 }, 'day', 1, 300, 60, true);

    expect(data).toEqual([[1, 2]]);
    const args = cv.io.Fetch.cachedFetch.calls.mostRecent().args;

    expect(args[0]).toBe('charts/local-sine.json');
    // a forced reload must not be answered out of the cache
    expect(args[1].ttl).toBe(0);
    expect(args[1].extra).toBeTrue();
  });

  it('should take the panned range as the start of the next request', function () {
    // the settings only need the properties of the widget, not a whole instance
    const widget = {
      getSeries: () => 'day',
      getPeriod: () => 3,
      getSeriesResolution: () => 300,
      getSeriesStart: () => 'end-month',
      getSeriesEnd: () => 'now'
    };
    const settings = cv.plugins.diagram2.AbstractDiagram2.prototype.getSeriesSettings;
    const view = [1600000000000, 1600100000000];

    // without a range the configuration decides
    expect(settings.call(widget, null, true)).toEqual({ start: 'end-3day', end: 'now', res: 300 });

    // the panned range only counts for the interactive diagram, and only its start is used
    expect(settings.call(widget, view, true)).toEqual({ start: '1600000000', end: 'now', res: 300 });
    expect(settings.call(widget, view, false)).toEqual({ start: 'end-3day', end: 'now', res: 300 });

    // a custom series keeps its own start until the user moves the diagram
    const custom = Object.assign({}, widget, { getSeries: () => 'custom' });

    expect(settings.call(custom, null, true).start).toBe('end-month');
    expect(settings.call(custom, view, true).start).toBe('1600000000');
  });

  it('should keep the current look when nothing is configured', function () {
    const data = cv.plugins.diagram2.Diagram2.parse(parse('<diagram2><layout colspan="4"/></diagram2>'), 'id_widths_0');

    expect(data.gridwidth).toBe(1);
    expect(data.gridopacity).toBe(0.4);
    expect(data.borderwidth).toBe(1);
    // without a value the plot keeps its own defaults: 1.5 for lines, 1 for bar and point outlines
    expect(data.linewidth).toBeNull();
    expect(cv.plugins.diagram2.Plot.LINE_WIDTH).toBe(1.5);
    expect(cv.plugins.diagram2.Plot.OUTLINE_WIDTH).toBe(1);
  });

  it('should read the configured stroke widths and grid opacity', function () {
    const xml = '<diagram2 gridwidth="0.5" borderwidth="2" linewidth="2" gridopacity="1"><layout colspan="4"/></diagram2>';
    const data = cv.plugins.diagram2.Diagram2.parse(parse(xml), 'id_widths_1');

    // borderwidth 2, linewidth 2 and a solid grid are what the flot based diagram draws with
    expect(data.gridwidth).toBe(0.5);
    expect(data.borderwidth).toBe(2);
    expect(data.linewidth).toBe(2);
    expect(data.gridopacity).toBe(1);
  });

  it('should fall back to the default for an unusable value', function () {
    const mappings = cv.plugins.diagram2.AbstractDiagram2.getAttributeToPropertyMappings();

    // a value that is no number would end up as NaN and take the whole graph with it
    expect(mappings.linewidth.transform('dick')).toBeNull();
    expect(mappings.gridwidth.transform('-1')).toBe(1);
    expect(mappings.borderwidth.transform('')).toBe(1);
    expect(mappings.borderwidth.transform('0')).toBe(0);

    // an opacity only makes sense between 0 and 1
    expect(mappings.gridopacity.transform('blass')).toBe(0.4);
    expect(mappings.gridopacity.transform('2')).toBe(0.4);
    expect(mappings.gridopacity.transform('0')).toBe(0);
  });

  it('should register both widgets with the parser', function () {
    expect(cv.parser.pure.WidgetParser.getHandler('diagram2')).toBe(cv.plugins.diagram2.Diagram2);
    expect(cv.parser.pure.WidgetParser.getHandler('diagram2_info')).toBe(cv.plugins.diagram2.Info);
    // the flot based plugin keeps its own widgets, both can be used side by side
    expect(cv.parser.pure.WidgetParser.getHandler('diagram')).toBe(cv.plugins.diagram.Diagram);
  });

  describe('widget', () => {
    let widget;
    let container;
    let answers;
    let fetched;
    let messages;
    let client;
    const NOW = Date.UTC(2026, 11, 24, 12);
    const RRD = '<rrd label="Inside" color="#ff0000">inside</rrd>';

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
      widget = null;
      container = null;
      const style = document.createElement('style');
      style.textContent = '.popup .diagram { min-width: 400px; min-height: 200px }';
      document.body.appendChild(style);
      client = {
        getType: () => 'knxd',
        getResourcePath: name => (name === 'rrd' ? 'rrdfetch' : null),
        hasCustomChartsDataProcessor: () => false
      };
      spyOn(cv.io.BackendConnections, 'getClient').and.callFake(() => client);
      fetched = [];
      answers = {};
      spyOn(cv.io.Fetch, 'cachedFetch').and.callFake((url, options) => {
        fetched.push([url, options.ttl]);
        const name = Object.keys(answers).find(key => url.includes(key));
        return name ? Promise.resolve(answers[name]) : Promise.reject(new Error('<b>not found</b>'));
      });
      spyOn(Date, 'now').and.returnValue(NOW);
      messages = [];
      spyOn(cv.core.notifications.Router, 'dispatchMessage').and.callFake((topic, message) => messages.push(message));
      spyOn(window.console, 'error');
      spyOn(cv.plugins.diagram2.Plot.prototype, 'setData').and.callThrough();
    });

    afterEach(() => {
      cv.ui.PopupHandler.getPopup('diagram').close();
      widget && widget.dispose();
      container && container.remove();
    });

    const settle = () => new Promise(resolve => setTimeout(resolve, 20));
    const draw = async xml => {
      create(xml);
      widget.initDiagram(false);
      await settle();
    };
    const getData = () => cv.plugins.diagram2.Plot.prototype.setData.calls.mostRecent().args[0];

    it('should draw the data of rrd files', async () => {
      answers = {
        inside: [[NOW - 2000, ['20', '1']], [NOW - 1000, null], [NOW - 500, ['22', '2']]],
        outside: [[NOW - 2000, ['20', '1']]]
      };
      await draw(
        `<diagram2 series="week" period="2" refresh="60">${RRD}
           <rrd datasourceIndex="1" scaling="10" offset="1" resolution="60">outside</rrd></diagram2>`
      );

      expect(fetched).toEqual([
        // the time is in seconds
        ['rrdfetch?rrd=inside.rrd&ds=AVERAGE&start=end-2week&end=now&res=300&fill=linear', 60],
        ['rrdfetch?rrd=outside.rrd&ds=AVERAGE&start=end-2week&end=now&res=60&fill=linear', 60]
      ]);

      const [inside, outside] = getData();

      expect(inside.data).toEqual([[NOW - 2000, 20], [NOW - 1000, null], [NOW - 500, 22], [NOW, 22]]);
      expect([inside.label, inside.color]).toEqual(['Inside', '#ff0000']);
      expect(outside.data).toEqual([[NOW - 1000, 10], [NOW, 10]]);
      expect(container.querySelector('svg')).not.toBeNull();
      widget.loadDiagramData(widget.plot, false, true);

      expect(fetched[2][1]).toBe(0);
    });

    it('should use the charts of the backend', async () => {
      client.getResourcePath = (name, { src, start, end }) => `charts/${src}/${start}/${end}`;
      client.hasCustomChartsDataProcessor = () => true;
      client.processChartsData = ({ data }) => data;
      answers = { charts: { data: [[NOW, 5]] } };
      await draw(`<diagram2>${RRD}</diagram2>`);

      expect(fetched[0][0]).toBe('charts/inside/end-1day/now');
      expect(getData()[0].data).toEqual([[NOW, 5], [NOW, 5]]);
    });

    it('should draw what could be loaded', async () => {
      answers = { inside: [[NOW, ['5']]] };
      await draw(`<diagram2>${RRD}<rrd>missing</rrd></diagram2>`);

      expect(getData().map(({ data }) => data.length)).toEqual([2, 0]);
      expect(messages.length).toBe(1);
      expect(messages[0].message.toString()).toContain('&lt;b&gt;not found&lt;/b&gt;');
      client = null;
      widget.loadDiagramData(widget.plot, false, false);
      await settle();

      expect(messages.length).toBe(3);
    });

    it('should use the sources of the other backends', async () => {
      const { DemoSource, FluxSource, IoBrokerSource, OpenhabPersistenceSource } = cv.io.timeseries;
      const { AbstractDiagram2 } = cv.plugins.diagram2;
      const get = (tsType, options) => AbstractDiagram2.getTimeSeriesSource({ tsType, src: 'a', ...options });

      expect(get('demo') instanceof DemoSource).toBeTrue();
      expect(get('openhab', { backend: 'second' }) instanceof OpenhabPersistenceSource).toBeTrue();
      expect(get('influx') instanceof FluxSource).toBeTrue();
      expect(get('iobroker', { backend: 'second' }) instanceof IoBrokerSource).toBeTrue();
      expect(get('rrd')).toBeNull();
      await expectAsync(AbstractDiagram2.fetchSeries({ tsType: 'unknown' }, {})).toBeRejectedWithError(/unknown/);
      const history = spyOn(IoBrokerSource.prototype, 'fetchData').and.resolveTo([{ ts: NOW, val: '4' }]);
      await draw('<diagram2><iobroker instance="sql.0" resolution="60">a.b</iobroker></diagram2>');

      expect(history).toHaveBeenCalledWith('end-1day', 'now', 'day', 1);
      expect(getData()[0].data[0]).toEqual([NOW, 4]);
    });

    it('should show the diagram in a popup', async () => {
      answers = { inside: [[NOW, ['5']]] };
      await draw(`<diagram2 popup="true" refresh="60" title="Climate">${RRD}</diagram2>`);
      for (const reason of ['by the user', 'by a page change']) {
        widget._action();
        await settle();
        const popup = cv.ui.PopupHandler.getPopup('diagram');

        expect(popup.getCurrentDomElement().textContent).toContain('Climate');
        expect(popup.getCurrentDomElement().querySelector('svg')).not.toBeNull();
        expect(widget._timerPopup.isEnabled()).withContext(reason).toBeTrue();
        if (reason === 'by the user') {
          popup.close();
        } else {
          cv.ui.PopupHandler._onPageChanged({ getData: () => widget.getParentPage().getPath() });
        }

        expect(popup.isClosed()).withContext(reason).toBeTrue();
        expect(widget._timerPopup.isEnabled()).withContext(reason).toBeFalse();
        expect(widget.popupplot).withContext(reason).toBeNull();
      }
    });

    it('should not open a popup that is not configured', () => {
      create(`<diagram2>${RRD}</diagram2>`);
      widget._action();

      expect(cv.ui.PopupHandler.getPopup('diagram').isClosed()).toBeTrue();
      expect(container.querySelector('.clickable')).toBeNull();
    });

    it('should load the range the user has moved to', () => {
      create(`<diagram2 series="custom" seriesStart="end-3day" seriesResolution="60">${RRD}</diagram2>`);

      expect(widget.getSeriesSettings(null, true)).toEqual({ start: 'end-3day', end: 'now', res: 60 });
      expect(widget.getSeriesSettings([5000400, 6000000], true).start).toBe('5000');
      expect(widget.getSeriesSettings([5000400, 6000000], false).start).toBe('end-3day');
    });

    it('should be drawn when it becomes visible', async () => {
      answers = { inside: [[NOW, ['5']]] };
      create(`<diagram2>${RRD}</diagram2>`);
      spyOn(widget, 'isVisible').and.returnValue(false);
      widget.$$domReady = false;
      widget._onDomReady();
      const page = widget.getParentPage().getPath();
      qx.event.message.Bus.dispatchByName(`path.${page}.beforePageChange`);
      await settle();

      expect(widget.plot).toBeNull();
      qx.event.message.Bus.dispatchByName(`page.${page}.appear`);
      await settle();

      expect(widget.plot).not.toBeNull();
      expect(fetched.length).toBe(1);
      qx.event.message.Bus.dispatchByName(`path.${page}.beforePageChange`);

      expect(fetched.length).toBe(2);
    });

    it('should open the diagram of an info widget', async () => {
      create(
        `<diagram2_info popup="true"><address transform="DPT:9.001" mode="read">1/2/3</address>${RRD}</diagram2_info>`
      );
      widget._update('1/2/3', '0c1a');

      expect(container.querySelector('.value').textContent).toBe('21');
      widget._action();
      await settle();

      expect(widget.popupplot).not.toBeNull();
      expect(widget.plot).toBeNull();
    });
  });
});
