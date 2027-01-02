/* Svg.js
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
 * @author christian523
 * @since 2012
 * @asset(plugins/svg/rollo.svg)
 */
qx.Class.define('cv.plugins.Svg', {
  extend: cv.ui.structure.pure.AbstractWidget,
  include: [cv.ui.common.Update],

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
     * @return {Map} extracted data from config element as key/value map
     */
    parse(xml, path, flavour, pageType) {
      const data = cv.parser.pure.WidgetParser.parseElement(this, xml, path, flavour, pageType);

      cv.parser.pure.WidgetParser.parseFormat(xml, path);
      cv.parser.pure.WidgetParser.parseAddress(xml, path);
      return data;
    }
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    /** last received value; applied once the svg asset is available */
    __pendingValue: null,

    _getInnerDomString() {
      return '<div class="actor"></div>';
    },

    _onDomReady() {
      super._onDomReady();
      const ajaxRequest = new qx.io.request.Xhr(qx.util.ResourceManager.getInstance().toUri('plugins/svg/rollo.svg'));

      ajaxRequest.set({
        accept: 'text/plain',
        cache: !cv.Config.forceReload
      });

      ajaxRequest.addListenerOnce('success', e => {
        const req = e.getTarget();
        const actor = this.getActor();
        actor.innerHTML = req.getResponseText();
        // The first value can arrive before the svg asset is loaded.
        this.__applyValue();
      });
      ajaxRequest.send();
    },

    _update(address, value) {
      this.__pendingValue = this.defaultValueHandling(address, value);
      this.__applyValue();
    },

    __applyValue() {
      const value = this.__pendingValue;
      const element = this.getActor();
      if (!Number.isFinite(value) || !element || !element.querySelector('#line1')) {
        // Not a numeric value, or the svg asset has not loaded yet.
        return;
      }
      const linewidth = 3;
      const space = 1;
      const total = linewidth + space;
      const line_qty = 48 / total;
      const clamped = Math.max(0, Math.min(line_qty * line_qty, value));
      let line;
      let i;
      let l;
      for (i = 0, l = Math.floor(clamped / line_qty); i <= l; i++) {
        line = element.querySelector('#line' + (i + 1));
        if (!line) {
          continue;
        }
        const offset = 9 + total * i + ((clamped % line_qty) / line_qty) * total;
        line.setAttribute('y1', offset);
        line.setAttribute('y2', offset);
      }
      for (i = Math.floor(clamped / line_qty) + 1; i <= line_qty; i++) {
        line = element.querySelector('#line' + (i + 1));
        if (!line) {
          continue;
        }
        line.setAttribute('y1', 9);
        line.setAttribute('y2', 9);
      }
    }
  },

  defer(statics) {
    // register the parser
    cv.parser.pure.WidgetParser.addHandler('svg', cv.plugins.Svg);
    cv.ui.structure.WidgetFactory.registerClass('svg', statics);
  }
});
