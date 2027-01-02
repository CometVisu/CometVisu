/* ColorChooser.js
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
 * Widget to be able to select a color.
 */
qx.Class.define('cv.parser.pure.widgets.ColorChooser', {
  type: 'static',

  /*
  ******************************************************
    STATICS
  ******************************************************
  */
  statics: {
    /**
     * Parses the widgets XML configuration and extracts the given information
     * to a simple key/value map.
     *
     * @param xml {Element} XML-Element
     * @param path {String} internal path of the widget
     * @param flavour {String} Flavour of the widget
     * @param pageType {String} Page type (2d, 3d, ...)
     */
    parse(xml, path, flavour, pageType) {
      let data = cv.parser.pure.WidgetParser.parseElement(
        this,
        xml,
        path,
        flavour,
        pageType,
        this.getAttributeToPropertyMappings()
      );

      cv.parser.pure.WidgetParser.parseFormat(xml, path);
      cv.parser.pure.WidgetParser.parseAddress(xml, path, this.makeAddressListFn);

      this.parseAttributes(xml, data);

      const sendMode = xml.getAttribute('send-mode') || xml.getAttribute('send_mode');
      if (sendMode === 'release' || sendMode === 'throttle') {
        data.sendMode = sendMode;
      }
      const throttleInterval = xml.getAttribute('throttle-interval') || xml.getAttribute('throttle_interval');
      if (throttleInterval !== null && throttleInterval !== '') {
        const parsedInterval = parseInt(throttleInterval, 10);
        if (!isNaN(parsedInterval)) {
          data.throttleInterval = parsedInterval;
        }
      }

      return data;
    },

    parseAttributes(xml, data) {
      data.baseColors = {
        // default to sRGB color space with D65 white point
        r: { x: 0.64, y: 0.33, Y: 0.2126 },
        g: { x: 0.3, y: 0.6, Y: 0.7152 },
        b: { x: 0.15, y: 0.06, Y: 0.0722 },
        w: { x: 0.3127, y: 0.329, Y: 1 }
      };

      Object.entries(data.baseColors).forEach(([name, color]) => {
        const get = attribute => xml.getAttribute(name + '_' + attribute);
        const wavelength = name === 'w' ? null : get('wavelength');
        if (wavelength) {
          Object.assign(color, cv.util.Color.wavelength2xy(parseFloat(wavelength)));
        }
        Object.entries({ x: 'x', y: 'y', Y: 'strength' }).forEach(([key, attribute]) => {
          if (get(attribute)) {
            color[key] = parseFloat(get(attribute));
          }
        });
        color.scale = get('scale') ? parseFloat(get('scale')) : 100;
        const curve = get('curve');
        switch (curve) {
          case 'exponential':
            color.curve = 'exp';
            break;

          case 'logarithmic':
            color.curve = 'log';
            break;

          case 'linear':
          case null:
            color.curve = [1];
            break;

          default:
            color.curve = curve.split(';').map(x => parseFloat(x));
        }
      });
    },

    makeAddressListFn(src, transform, mode, variant) {
      return [true, new Set(['r', 'g', 'b']).has(variant) ? 'RGB-' + variant : variant];
    },

    getAttributeToPropertyMappings() {
      return {
        controls: { default: 'triangle' },
        send_on_finish: {
          target: 'sendOnFinish',
          default: false,
          transform(value) {
            return value === 'true';
          }
        }
      };
    }
  },

  defer(statics) {
    // register the parser
    cv.parser.pure.WidgetParser.addHandler('colorchooser', statics);
  }
});
