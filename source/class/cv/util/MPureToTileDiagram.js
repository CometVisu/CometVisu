/* MPureToTileDiagram.js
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
 * Conversion of the diagrams for {@link cv.util.PureToTileConverter}
 *
 * @author Tobias Bräutigam
 * @since 2026
 */
qx.Mixin.define('cv.util.MPureToTileDiagram', {
  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    /**
     * Time ranges of the tile structure in hours
     */
    RANGES: { hour: 1, day: 24, week: 168, month: 744, year: 8784 },

    /**
     * Seconds between two values in a diagram of the pure structure
     */
    RESOLUTIONS: { hour: 60, day: 300, week: 1800, month: 21600, year: 432000 },

    /**
     * The pure structure uses these colors for lines without one
     */
    COLORS: ['#edc240', '#afd8f8', '#cb4b4b', '#4da74d', '#9440ed']
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __inlineQueries: 0,

    _convertDiagram(element, target) {
      const charts = this._getCharts(element);
      if (charts.length === 0) {
        this._addUnsupported(element, target);
        return;
      }
      const range = this._getTimeRange(element);
      const title = element.getAttribute('title') || this._getLabelText(element);
      // charts have a fixed height in the tile structure
      const isLarge = parseFloat(element.getAttribute('height')) >= 300;
      charts.forEach(({ axis, lines }) => {
        // the axes are the only difference between several charts with the same title
        const name = charts.length > 1 && axis && (axis.getAttribute('label') || axis.getAttribute('unit'));
        const widget = this._append(target, 'cv-widget', { size: '2x1' });
        const chart = this._append(this._append(widget, 'cv-tile'), 'cv-chart', {
          title: [title, name].filter(text => !!text).join(' - ') || null,
          series: range.series,
          refresh: element.getAttribute('refresh'),
          'allow-fullscreen': isLarge || element.getAttribute('popup') === 'true' ? 'true' : null,
          colspan: '6',
          rowspan: '3'
        });
        this._append(chart, 'y-axis', { format: this._getAxisFormat(axis), ...this._getAxisLimits(axis) });
        this._addDatasets(lines, chart, range);
      });
      if (charts.length > 1) {
        this._addNote(
          element,
          qx.locale.Manager.tr('A diagram only has one axis for the values, so there is one diagram for each axis.')
        );
      }
    },

    /**
     * A value that opens a diagram
     * @param element {Element}
     * @param target {Element}
     */
    _convertDiagramInfo(element, target) {
      const charts = this._getCharts(element);
      if (charts.length === 0 || !this._hasAddress(element)) {
        this._addUnsupported(element, target);
        return;
      }
      const range = this._getTimeRange(element);
      const { axis } = charts[0];
      const chart = this._append(target, 'cv-status-chart', {
        mapping: element.getAttribute('mapping'),
        styling: element.getAttribute('styling'),
        format: element.getAttribute('format'),
        series: range.series,
        refresh: element.getAttribute('refresh'),
        'y-format': this._getAxisFormat(axis),
        ...this._getAxisLimits(charts.length === 1 ? axis : null)
      });
      this._addAddresses(element, chart, 'address');
      const title = element.getAttribute('title') || this._getLabelText(element);
      if (title) {
        this._append(chart, 'span', { slot: 'title' }).textContent = title;
        this._append(chart, 'span', { slot: 'popup-title' }).textContent = title;
      }
      this._addDatasets(
        charts.flatMap(({ lines }) => lines),
        chart,
        range,
        'dataset'
      );
      if (charts.length > 1) {
        this._addNote(
          element,
          qx.locale.Manager.tr('All lines of this diagram use the same axis, there is only one for the values.')
        );
      }
    },

    /**
     * Group the lines of a diagram by their axis, because there is only one for the values in the tile structure.
     * @param element {Element}
     * @return {Map[]} axis (element or undefined) and lines, empty if none of the lines can be converted
     */
    _getCharts(element) {
      const axes = Array.from(element.querySelectorAll(':scope > axis'));
      const lines = Array.from(element.querySelectorAll(':scope > influx, :scope > rrd, :scope > iobroker'));
      if (!lines.some(line => this._isSupportedLine(line))) {
        return [];
      }
      const charts = new Map();
      lines.forEach(line => {
        const axis = axes.find(node => node.textContent === line.getAttribute('yaxis')) || axes[0];
        const key = axis ? ['unit', 'min', 'max'].map(name => axis.getAttribute(name) || '').join('|') : '';
        if (!charts.has(key)) {
          charts.set(key, { axis, lines: [] });
        }
        charts.get(key).lines.push(line);
      });
      const result = Array.from(charts.values());
      const isSupported = ({ lines }) => lines.some(line => this._isSupportedLine(line));
      const first = result.find(isSupported);
      // a chart needs at least one line, the others are only comments
      result
        .filter(chart => !isSupported(chart))
        .forEach(chart => first.lines.push(...chart.lines));
      return result.filter(isSupported);
    },

    _isSupportedLine(line) {
      switch (line.tagName.toLowerCase()) {
        case 'rrd':
          return !!line.textContent.trim();
        case 'influx':
          return (
            /^[^/]+\/[^/]+$/.test(line.getAttribute('measurement') || '') &&
            line.getAttribute('consolidationFunction') !== 'ELAPSED'
          );
        default:
          return false;
      }
    },

    /**
     * Find the time range that contains everything the diagram has shown so far
     * @param element {Element}
     * @return {Map} series and the resolution in seconds
     */
    _getTimeRange(element) {
      const { RANGES, RESOLUTIONS } = cv.util.MPureToTileDiagram;
      let unit = element.getAttribute('series') || 'day';
      let count = parseInt(element.getAttribute('period')) || 1;
      let resolution;
      if (unit === 'custom') {
        const start = /^end-(\d*)(hour|day|week|month|year)$/.exec(element.getAttribute('seriesStart') || 'end-month');
        count = start ? parseInt(start[1]) || 1 : 1;
        unit = start ? start[2] : 'month';
        resolution = parseInt(element.getAttribute('seriesResolution')) || 300;
      } else if (!(unit in RANGES)) {
        unit = 'day';
      }
      const hours = RANGES[unit] * count;
      const series = Object.keys(RANGES).find(name => RANGES[name] * 1.05 >= hours) || 'year';
      if (Math.abs(RANGES[series] / hours - 1) > 0.1) {
        this._addNote(
          element,
          qx.locale.Manager.tr('Diagrams only show an hour, a day, a week, a month or a year, the best match is used.')
        );
      }
      return { series, resolution: resolution || RESOLUTIONS[unit] };
    },

    _getAxisFormat(axis) {
      const decimals = axis ? parseInt(axis.getAttribute('decimals')) : NaN;
      const unit = (axis && axis.getAttribute('unit')) || '';
      return `%.${decimals >= 0 ? decimals : 1}f ${unit.trim().replaceAll('%', '%%')}`.trim();
    },

    _getAxisLimits(axis) {
      const limits = {};
      ['min', 'max'].forEach(name => {
        const value = axis ? axis.getAttribute(name) : null;
        limits[name] = /^-?\d+(\.\d+)?$/.test(value) ? value : null;
      });
      return limits;
    },

    _addDatasets(lines, chart, range, slot) {
      const { COLORS } = cv.util.MPureToTileDiagram;
      lines.forEach((line, index) => {
        if (!this._isSupportedLine(line)) {
          this._addUnsupported(line, chart);
          return;
        }
        const isBar = line.getAttribute('style') === 'bars';
        // there would be too many bars, the chart chooses a better resolution for them
        const resolution = parseInt(line.getAttribute('resolution')) || (isBar ? null : range.resolution);
        const { src, query } =
          line.tagName.toLowerCase() === 'influx'
            ? this._getFluxSource(line, resolution)
            : this._getRrdSource(line, resolution);
        const dataset = this._append(chart, 'dataset', {
          slot,
          src,
          title: line.getAttribute('label'),
          color: this._getColor(line.getAttribute('color')) || COLORS[index % COLORS.length],
          'chart-type': isBar ? 'bar' : 'line',
          curve: line.getAttribute('steps') === 'true' && !isBar ? 'step' : null,
          'show-area': line.getAttribute('fill') === 'true' ? 'true' : null
        });
        if (query) {
          dataset.textContent = `\n${query}\n`;
        }
      });
    },

    /**
     * @param color {String|null}
     * @return {String|null} null if the schema does not allow it
     */
    _getColor(color) {
      color = (color || '').trim();
      if (/^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(color)) {
        return color;
      }
      return /^[a-z]+$/i.test(color) ? color.toLowerCase() : null;
    },

    _getRrdSource(line, resolution) {
      const name = encodeURIComponent(line.textContent.trim());
      if ((parseFloat(line.getAttribute('scaling')) || 1) !== 1 || parseInt(line.getAttribute('offset'))) {
        this._addNote(line, qx.locale.Manager.tr('"scaling" and "offset" are only supported for data of an InfluxDB.'));
      }
      if (this._backends[0] === 'openhab') {
        // the pure structure loads the data from the persistence service as well
        return { src: 'openhab://' + name };
      }
      if (parseInt(line.getAttribute('datasourceIndex')) > 0) {
        this._addNote(line, qx.locale.Manager.tr('Only the first data source of an RRD file is supported.'));
      }
      const params = ['ds=' + encodeURIComponent(line.getAttribute('consolidationFunction') || 'AVERAGE')];
      if (resolution) {
        params.push('res=' + resolution);
      }
      return { src: `rrd://${name}?${params.join('&')}` };
    },

    /**
     * The pure structure uses InfluxQL, the tile structure uses Flux.
     * @param line {Element}
     * @param resolution {Number|null} in seconds
     * @return {Map} src, and the query if it cannot be described by the src
     */
    _getFluxSource(line, resolution) {
      this._addNote(
        null,
        qx.locale.Manager.tr(
          'The InfluxDB is queried with Flux: "uri", "token" and "config" are needed in the hidden configurations.'
        )
      );
      this._addNote(
        null,
        qx.locale.Manager.tr(
          'Version 2 of the InfluxDB needs an organization in the data source: flux://organization@database/...'
        )
      );
      const section = line.getAttribute('authentication');
      if (section && section !== 'influx') {
        this._addNote(
          null,
          qx.locale.Manager.tr('Only the section "influx" of the hidden configurations is used for the InfluxDB.')
        );
      }
      const [database, measurement] = line.getAttribute('measurement').split('/');
      let field = line.getAttribute('field');
      if (!field || field === '*') {
        field = 'value';
        this._addNote(line, qx.locale.Manager.tr('No field of the InfluxDB has been configured, "value" is used.'));
      }
      const consolidation = line.getAttribute('consolidationFunction') || 'MEAN';
      const calculation = ['DERIVATIVE', 'DIFFERENCE'].find(name => consolidation.startsWith(name));
      const aggregation = calculation ? consolidation.substring(calculation.length + 1) : consolidation;
      const percentile = /^PERCENTILE_(\d+)$/.exec(aggregation);
      const scaling = parseFloat(line.getAttribute('scaling')) || 1;
      const offset = parseInt(line.getAttribute('offset')) || 0;
      const filter = this._getFluxFilter(line, 'and');
      const every = resolution ? resolution + 's' : null;
      const fn = percentile
        ? `(column, tables=<-) => tables |> quantile(q: ${percentile[1] / 100}, column: column)`
        : this._getFluxFunction(aggregation || 'LAST');

      const isSimple = [database, measurement, field].every(name => /^[\w.-]+$/.test(name)) && database !== 'inline';
      if (isSimple && !calculation && !percentile && !filter && scaling === 1 && offset === 0) {
        const params = [every ? 'ag-every=' + every : '', 'ag-fn=' + fn].filter(param => !!param);
        return { src: `flux://${database}/${measurement}/${field}?${params.join('&')}` };
      }
      const window = every || '$$AG-EVERY$$';
      const [bucketName, measurementName, fieldName] = [database, measurement, field].map(name =>
        this._getFluxString(name)
      );
      const query = [
        `from(bucket: ${bucketName})`,
        '|> range($$RANGE$$)',
        `|> filter(fn: (r) => r._measurement == ${measurementName} and r._field == ${fieldName})`
      ];
      if (filter) {
        query.push(`|> filter(fn: (r) => ${filter})`);
      }
      query.push(`|> aggregateWindow(every: ${window}, fn: ${fn})`);
      if (calculation === 'DERIVATIVE') {
        query.push(`|> derivative(unit: ${every || '1h'})`);
      } else if (calculation) {
        query.push('|> difference()');
      }
      if (scaling !== 1) {
        const factor = Number.isInteger(scaling) ? scaling.toFixed(1) : scaling;
        query.push(`|> map(fn: (r) => ({r with _value: float(v: r._value) * ${factor}}))`);
      }
      if (offset !== 0) {
        query.push(`|> timeShift(duration: ${offset}s)`);
      }
      // the number is needed to distinguish several queries
      return { src: 'flux://inline#' + ++this.__inlineQueries, query: query.join('\n  ') };
    },

    /**
     * Convert the conditions for the tags
     * @param element {Element}
     * @param operator {String} "and" or "or"
     * @return {String} empty if there are none
     */
    _getFluxFilter(element, operator) {
      return Array.from(element.children)
        .map(child => {
          const tagName = child.tagName.toLowerCase();
          if (tagName !== 'tag') {
            const filter = this._getFluxFilter(child, tagName);
            return filter && `(${filter})`;
          }
          const operators = new Map([
            ['=', '=='],
            ['<>', '!='],
            ...['!=', '<', '<=', '>', '>=', '=~', '!~'].map(name => [name, name])
          ]);
          const comparison = operators.get(child.getAttribute('operator')) || '==';
          const value = child.getAttribute('value') || '';
          return [
            `r[${this._getFluxString(child.getAttribute('key') || '')}]`,
            comparison,
            comparison.includes('~') ? this._getFluxRegExp(value) : this._getFluxString(value)
          ].join(' ');
        })
        .filter(condition => !!condition)
        .join(` ${operator} `);
    },

    /**
     * @param name {String} aggregation of the pure structure, e.g. "MEAN"
     * @return {String} the function with the same name in Flux
     */
    _getFluxFunction(name) {
      return /^[a-z]+$/i.test(name) ? name.toLowerCase() : 'mean';
    },

    /**
     * The value must not be able to change the query. JSON.stringify is not sufficient, because Flux replaces
     * expressions in strings, like template literals do it.
     * @param value {String}
     * @return {String} string literal
     */
    _getFluxString(value) {
      return '"' + value.replace(/[\\"]|\$(?=\{)/g, '\\$&') + '"';
    },

    /**
     * @param value {String} regular expression, with or without the slashes around it
     * @return {String} regular expression literal
     */
    _getFluxRegExp(value) {
      const match = /^\/(.*)\/$/s.exec(value);
      // a slash or a backslash at the end would end the literal too early or too late, escaped characters are kept
      const pattern = (match ? match[1] : value).replace(/\\.|\\$|\//gs, part =>
        part.length > 1 ? part : '\\' + part
      );
      // two slashes would start a comment
      return `/${pattern || '(?:)'}/`;
    }
  }
});
