/* PureToTileConverter.js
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
 * Converts a config of the pure structure to one of the tile structure.
 *
 * There is one method for each element that can be converted, see <code>CONVERTERS</code>. Everything else is added as
 * a comment, so that nothing gets lost and the user can convert it manually. The result has to be valid.
 *
 * @author Tobias Bräutigam
 * @since 2026
 */
qx.Class.define('cv.util.PureToTileConverter', {
  extend: qx.core.Object,
  include: cv.util.MPureToTileDiagram,

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    /**
     * Methods that convert an element of a page. They get the element and the target it should be added to.
     */
    CONVERTERS: {
      page: '_convertPage',
      group: '_convertGroup',
      text: '_convertText',
      switch: '_convertSwitch',
      toggle: '_convertToggle',
      trigger: '_convertTrigger',
      multitrigger: '_convertMultiTrigger',
      pushbutton: '_convertPushButton',
      slide: '_convertSlide',
      info: '_convertInfo',
      infotrigger: '_convertInfoTrigger',
      infoaction: '_convertInfoAction',
      pagejump: '_convertPageJump',
      image: '_convertImage',
      web: '_convertWeb',
      colorchooser: '_convertColorChooser',
      diagram: '_convertDiagram',
      diagram_info: '_convertDiagramInfo',
      gauge: '_convertGauge',
      link: '_convertLink',
      openweathermap: '_convertOpenWeatherMap',
      rsslog: '_convertRssLog'
    },

    /**
     * Widgets that can be combined in a cv-widget-pair
     */
    PAIRABLE: ['cv-widget', 'cv-switch', 'cv-info', 'cv-status', 'cv-link'],

    /**
     * Values that move a rollershutter of openHAB
     */
    SHUTTER_VALUES: {
      UP: 'up',
      0: 'up',
      DOWN: 'down',
      1: 'down',
      100: 'down',
      STOP: 'stop',
      '-1': 'stop'
    },

    /**
     * Elements without an equivalent in the tile structure, that contain nothing the user could miss.
     */
    IGNORED: ['layout', 'line', 'break', 'plugins', 'statusbar'],

    /**
     * Icons for the usual labels of an infotrigger, a text is too large for a round button
     */
    LABEL_ICONS: {
      '+': 'ri-add-line',
      '-': 'ri-subtract-line',
      '↑': 'ri-arrow-up-s-line',
      '↓': 'ri-arrow-down-s-line',
      '<': 'ri-arrow-left-s-line',
      '>': 'ri-arrow-right-s-line'
    },

    /**
     * Values of an address of the colorchooser
     */
    COLOR_VARIANTS: {
      r: 'RGB-r',
      g: 'RGB-g',
      b: 'RGB-b',
      ...Object.fromEntries(
        [
          ...['rgb', 'RGB-r', 'RGB-g', 'RGB-b', 'rgbw', 'RGBW-r', 'RGBW-g', 'RGBW-b', 'RGBW-w'],
          ...['hsv', 'h', 's', 'v', 'xy', 'xyY', 'x', 'y', 'Y']
        ].map(name => [name, name])
      )
    },

    /**
     * Colors of a gauge that have the same name in CSS
     */
    GAUGE_COLORS: ['RED', 'GREEN', 'BLUE', 'ORANGE', 'YELLOW', 'CYAN', 'MAGENTA', 'WHITE', 'GRAY', 'BLACK'],

    /**
     * Attributes that addresses have in both structures
     */
    ADDRESS_ATTRIBUTES: [
      'transform',
      'mode',
      'format-pos',
      'selector',
      'qos',
      'retain',
      'ignore-error',
      'backend'
    ],

    /**
     * Type of the backend by the values of the attribute "backend", including the old ones
     */
    BACKEND_TYPES: {
      knxd: 'knxd',
      default: 'knxd',
      'cgi-bin': 'knxd',
      openhab: 'openhab',
      openhab2: 'openhab',
      oh: 'openhab',
      oh2: 'openhab',
      mqtt: 'mqtt',
      iobroker: 'iobroker'
    },

    /**
     * Type of the backend by the namespace of the data types
     */
    TRANSFORM_BACKENDS: {
      dpt: 'knxd',
      oh: 'openhab',
      mqtt: 'mqtt',
      iob: 'iobroker'
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _source: null,
    _target: null,
    _main: null,
    _pageIds: null,
    _usedTemplates: null,
    _backends: null,
    _report: null,

    /**
     * @param source {XMLDocument|String} config of the pure structure, it is not changed
     * @return {String[]} error (empty if there is none) and the content of the new config
     */
    convert(source) {
      this._source = typeof source === 'string' ? qx.xml.Document.fromString(source) : source.cloneNode(true);
      if (this._source.documentElement.tagName.toLowerCase() !== 'pages') {
        return [qx.locale.Manager.tr('This is no pure-structure config, root element pages not found'), ''];
      }
      const upgrader = new cv.util.ConfigUpgrader();
      const [error] = upgrader.upgrade(this._source);
      upgrader.dispose();
      if (error) {
        return [error, ''];
      }

      this._report = [];
      this._renderTemplates();
      // links might lead to pages that have not been converted yet
      this._pageIds = new Map(
        Array.from(this._source.querySelectorAll('page')).map((page, index) => [page, 'page-' + index])
      );
      this._backends = this._getBackends();
      this._target = document.implementation.createDocument(null, 'config');
      const root = this._target.documentElement;
      root.setAttribute('version', '' + cv.Version.LIBRARY_VERSION_TILE);
      root.setAttributeNS(
        'http://www.w3.org/2001/XMLSchema-instance',
        'noNamespaceSchemaLocation',
        '../visu_config_tile.xsd'
      );
      root.appendChild(this._convertMeta());
      const nav = this._append(this._append(root, 'header'), 'nav');
      this._append(nav, 'cv-menu', { model: 'pages' });
      this._main = this._append(root, 'main');

      Array.from(this._source.documentElement.childNodes)
        .filter(node => node.nodeName.toLowerCase() !== 'meta')
        .forEach(node => this._convertNode(node, this._main));

      return ['', cv.util.Prettifier.xml(this._target)];
    },

    /**
     * What the user has to know about the last conversion
     * @return {Map[]} one entry for each problem:
     *   <ul>
     *     <li>type: name of the element in the pure config, e.g. "gauge", empty if it is about the whole config</li>
     *     <li>label: text to recognize the element, might be empty</li>
     *     <li>page: names of the pages that lead to it, empty if it is not on a page</li>
     *     <li>message: what is different now, null if it has not been converted at all</li>
     *   </ul>
     */
    getReport() {
      return this._report || [];
    },

    /**
     * Something that works in another way than before, or that the user has to check
     * @param element {Element|null} null if it is not about a single element, it is only reported once then
     * @param message {String|null} null if the element has not been converted
     */
    _addNote(element, message) {
      message = message === null ? null : '' + message;
      if (!element) {
        if (!this._report.some(entry => entry.message === message)) {
          this._report.push({ type: '', label: '', page: '', message });
        }
        return;
      }
      const pages = [];
      let page = element.parentElement && element.parentElement.closest('page');
      while (page) {
        pages.unshift(page.getAttribute('name') || '');
        page = page.parentElement && page.parentElement.closest('page');
      }
      const label =
        this._getLabelText(element) ||
        ['label', 'titleString', 'title', 'name', 'src', 'target']
          .map(name => element.getAttribute(name))
          .find(text => !!text);
      this._report.push({
        type: element.tagName.toLowerCase(),
        label: label || '',
        page: pages.join(' / '),
        message
      });
    },

    /**
     * Convert a node of a page and everything in it
     * @param node {Node} node of the pure config
     * @param target {Element} element of the new config the result is added to
     */
    _convertNode(node, target) {
      if (node.nodeType === Node.COMMENT_NODE) {
        target.appendChild(this._target.importNode(node));
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const { CONVERTERS, IGNORED } = cv.util.PureToTileConverter;
        const tagName = node.tagName.toLowerCase();
        if (IGNORED.includes(tagName)) {
          return;
        }
        if (Object.prototype.hasOwnProperty.call(CONVERTERS, tagName)) {
          this[CONVERTERS[tagName]](node, target);
        } else {
          this._addUnsupported(node, target);
        }
      }
    },

    _convertChildren(element, target) {
      Array.from(element.childNodes).forEach(node => this._convertNode(node, target));
    },

    /**
     * Adds the source of an element that cannot be converted as a comment
     * @param element {Element}
     * @param target {Element}
     */
    _addUnsupported(element, target) {
      this._addNote(element, null);
      this._addSource(
        element,
        target,
        `
###########################################################
### Automatic conversion to tile-structure not possible ###
###########################################################
`
      );
    },

    /**
     * Report that something is missing in the converted element and keep its source as a comment
     * @param element {Element}
     * @param target {Element}
     * @param message {String}
     */
    _addPartlyConverted(element, target, message) {
      this._addNote(element, message);
      this._addSource(element, target, '\n### Only partly converted to tile-structure ###\n');
    },

    _addSource(element, target, title) {
      const { previousSibling } = element;
      // the indentation of the first line
      const prefix =
        previousSibling && previousSibling.nodeType === Node.TEXT_NODE && !previousSibling.textContent.trim()
          ? previousSibling.textContent
          : '\n';
      // "--" is not allowed in comments
      const source = element.outerHTML.replaceAll('<!--', '').replaceAll('-->', '').replaceAll('--', '-&#45;');
      target.appendChild(this._target.createComment(`\n${title}${prefix}${source}`));
    },

    /**
     * Replace templates with their content. Those from external files are not supported.
     */
    _renderTemplates() {
      this._usedTemplates = new Set();
      const definitions = Array.from(this._source.querySelectorAll('meta > templates > template'));
      this._source.querySelectorAll('page template').forEach(element => {
        const name = element.getAttribute('name');
        const definition = definitions.find(node => node.getAttribute('name') === name);
        if (!definition || definition.hasAttribute('ref')) {
          return;
        }
        const variables = {};
        Array.from(element.children).forEach(variable => {
          variables[variable.getAttribute('name')] = variable.innerHTML;
        });
        const content = qx.xml.Document.fromString(
          `<root>${qx.bom.Template.render(definition.innerHTML, variables)}</root>`
        );
        if (content.querySelector('parsererror')) {
          return;
        }
        this._usedTemplates.add(definition);
        const nodes = Array.from(content.documentElement.childNodes);
        element.replaceWith(...nodes.map(node => this._source.importNode(node, true)));
      });
    },

    // ------------------------------------------------ meta area ------------------------------------------------------

    /**
     * Types of the backends the config uses, the first one is the default.
     * @return {String[]}
     */
    _getBackends() {
      const { BACKEND_TYPES } = cv.util.PureToTileConverter;
      const configured = this._source.documentElement.getAttribute('backend');
      let types;
      if (configured) {
        types = configured.split(',').map(name => BACKEND_TYPES[name.trim()]);
      } else {
        // The server decides about the backend in the pure structure, but tile configs always need one.
        const count = {};
        this._source.querySelectorAll('address').forEach(address => {
          const type = this._getTransformBackend(address);
          if (type) {
            count[type] = (count[type] || 0) + 1;
          }
        });
        types = Object.keys(count).sort((a, b) => count[b] - count[a]);
      }
      return types.filter((type, index) => type && types.indexOf(type) === index);
    },

    _getTransformBackend(address) {
      const namespace = (address.getAttribute('transform') || '').split(':')[0].toLowerCase();
      return cv.util.PureToTileConverter.TRANSFORM_BACKENDS[namespace];
    },

    _convertMeta() {
      const target = this._target.createElement('cv-meta');
      const pages = this._source.documentElement;
      this._backends.forEach((type, index) => {
        const attributes = {
          // the first one is always "main"
          name: index > 0 ? type : null,
          type,
          uri: pages.getAttribute(`backend-${type}-url`) || (index === 0 ? pages.getAttribute('backend-url') : null)
        };
        if (index === 0) {
          attributes.username = pages.getAttribute('username');
          attributes.password = pages.getAttribute('password');
        }
        this._append(target, 'cv-backend', attributes);
      });
      Array.from(pages.children)
        .filter(child => child.tagName.toLowerCase() === 'meta')
        .forEach(meta => this._convertMetaChildren(meta, target));
      return target;
    },

    _convertMetaChildren(parent, target) {
      parent.childNodes.forEach(node => {
        if (node.nodeType === Node.COMMENT_NODE) {
          target.appendChild(this._target.importNode(node));
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          switch (node.tagName.toLowerCase()) {
            case 'mappings':
            case 'stylings':
            case 'files':
            case 'templates':
              this._convertMetaChildren(node, target);
              break;

            case 'mapping':
            case 'styling':
              this._convertMapping(node, target);
              break;

            case 'file':
              if (['css', 'js'].includes(node.getAttribute('type')) && node.getAttribute('content') !== 'plugin') {
                this._append(target, 'cv-loader', {
                  type: node.getAttribute('type'),
                  src: node.textContent.trim()
                });
              } else {
                this._addUnsupported(node, target);
              }
              break;

            default:
              if (
                !this._usedTemplates.has(node) &&
                !cv.util.PureToTileConverter.IGNORED.includes(node.tagName.toLowerCase())
              ) {
                this._addUnsupported(node, target);
              }
              break;
          }
        }
      });
    },

    /**
     * Convert a mapping or styling
     * @param element {Element}
     * @param target {Element}
     */
    _convertMapping(element, target) {
      const mapping = this._append(target, 'cv-' + element.tagName.toLowerCase(), {
        name: element.getAttribute('name')
      });
      element.childNodes.forEach(node => {
        if (node.nodeType === Node.COMMENT_NODE) {
          mapping.appendChild(this._target.importNode(node));
        } else if (node.nodeName.toLowerCase() === 'formula') {
          // the only one that is allowed has to be the first one
          mapping.insertBefore(this._target.importNode(node, true), mapping.firstElementChild);
        } else if (node.nodeName.toLowerCase() === 'entry') {
          const entry = this._append(mapping, 'entry', {
            value: node.getAttribute('value'),
            'range-min': node.getAttribute('range_min'),
            'range-max': node.getAttribute('range_max'),
            default: node.getAttribute('default')
          });
          if (this._isIconEntry(node)) {
            // the mapped value is the name of the icon
            entry.textContent = this._getIconName(node.firstElementChild);
          } else {
            this._addText(node, entry);
          }
        }
      });
    },

    /**
     * Is there nothing else than one icon in this entry of a mapping?
     * @param entry {Element}
     * @return {Boolean}
     */
    _isIconEntry(entry) {
      return entry.querySelectorAll('icon').length === 1 && !entry.textContent.trim();
    },

    // -------------------------------------------- pages and groups ---------------------------------------------------

    _convertPage(element, target) {
      // The first two levels are shown side by side in the menu. Pages can only be in other pages, but not in groups.
      const isTopLevel = !element.parentElement.closest('page page');
      const parent = (!isTopLevel && target.closest('cv-page')) || this._main;
      // Pages with visible="false" are shown in the menu as well, because the navbars that lead to them are missing
      const page = this._append(parent, 'cv-page', {
        name: element.getAttribute('name'),
        id: this._pageIds.get(element)
      });
      this._convertChildren(element, page);
    },

    _convertGroup(element, target) {
      const group = this._append(target, 'cv-group', {
        open: 'true',
        name: element.getAttribute('name')
      });
      this._convertChildren(element, group);
      if (!group.hasChildNodes() && element.querySelector('page')) {
        // there were only links to pages in it, they are in the menu now
        group.remove();
      }
    },

    // ------------------------------------------------- widgets -------------------------------------------------------

    _convertSwitch(element, target) {
      if (!this._hasAddress(element)) {
        this._addUnsupported(element, target);
        return;
      }
      // Mapping and styling are not copied, as they might not work for switches in most cases, and we want to use
      // the default ones in the first place.
      const widget = this._append(target, 'cv-switch', {
        'on-value': element.getAttribute('on_value'),
        'off-value': element.getAttribute('off_value'),
        'whole-tile': element.getAttribute('bind_click_to_widget') === 'false' ? 'false' : null
      });
      this._addAddresses(element, widget, 'address');
      this._addLabel(element, widget, 'span', { slot: 'primaryLabel' });
    },

    /**
     * There are no long clicks in the tile structure. A trigger that sends something else after a long click gets two
     * buttons.
     * @param element {Element}
     * @param target {Element}
     */
    _convertTrigger(element, target) {
      const actions = this._getActions(
        element,
        element.getAttribute('value') ?? '0',
        element.getAttribute('shortvalue') ?? '0'
      );
      if (actions.length === 0) {
        this._addUnsupported(element, target);
        return;
      }
      // the value never changes, so the mapping only defines how the button looks like
      const getLook = value => {
        const entry = this._getEntry(element, value);
        const icon = entry && entry.querySelector('icon');
        return { icon: icon ? this._getIconName(icon) : '', text: entry ? entry.textContent.trim() : '' };
      };
      if (actions.length > 1) {
        const tile = this._addTile(element, target);
        actions.forEach((action, index) => {
          const { icon, text } = getLook(action.value);
          this._addButton(tile, action.addresses, action.value, icon || 'ri-play-fill', {
            name: text || action.value,
            row: '2',
            column: index === 0 ? '1' : '3'
          });
        });
        return;
      }
      const { value, addresses } = actions[0];
      const { icon, text } = getLook(value);
      const widget = this._append(target, 'cv-switch');
      addresses.forEach(address =>
        this._setAttributes(this._addAddress(address, widget, 'address'), { mode: 'write', value })
      );
      if (icon) {
        this._append(widget, 'cv-icon', { slot: 'icon' }).textContent = icon;
      }
      const hasLabel = !!element.querySelector(':scope > label');
      this._addLabel(element, widget, 'span', { slot: 'primaryLabel' });
      if (text) {
        this._append(widget, 'span', { slot: hasLabel ? 'secondaryLabel' : 'primaryLabel' }).textContent = text;
      }
    },

    _convertToggle(element, target) {
      const entries = this._getEntries(element).filter(
        entry => entry.hasAttribute('value') && entry.getAttribute('value') !== '*'
      );
      if (!this._hasAddress(element) || entries.length < 2) {
        this._addUnsupported(element, target);
      } else if (entries.length === 2 && entries.every(entry => this._isIconEntry(entry))) {
        const values = entries.map(entry => entry.getAttribute('value'));
        if (['0', 'off', 'false'].includes(values[1].toLowerCase())) {
          values.reverse();
        }
        const widget = this._append(target, 'cv-switch', {
          mapping: element.getAttribute('mapping'),
          'off-value': values[0],
          'on-value': values[1]
        });
        this._addAddresses(element, widget, 'address');
        this._addLabel(element, widget, 'span', { slot: 'primaryLabel' });
      } else {
        this._addSelect(
          element,
          target,
          entries.map(entry => [entry.getAttribute('value'), entry])
        );
      }
    },

    _convertMultiTrigger(element, target) {
      const buttons = Array.from(element.querySelectorAll(':scope > buttons > button'));
      if (!this._hasAddress(element) || buttons.length === 0) {
        this._addUnsupported(element, target);
        return;
      }
      const values = {};
      buttons.forEach(button => {
        const value = button.textContent.trim();
        values[cv.util.PureToTileConverter.SHUTTER_VALUES[value.toUpperCase()]] = value;
      });
      const addresses = this._getAddresses(element);
      if (
        !('undefined' in values) &&
        'up' in values &&
        'down' in values &&
        addresses.every(address => address.getAttribute('transform') === 'OH:rollershutter')
      ) {
        const positions = this._getReadAddresses(element);
        this._addShutter(element, target, values, this._getWriteAddresses(element), positions, 'OH:number');
        return;
      }
      this._addSelect(
        element,
        target,
        buttons.map(button => {
          const value = button.textContent.trim();
          return [value, this._getEntry(element, value) || button.getAttribute('label') || value];
        })
      );
    },

    _convertPushButton(element, target) {
      if (!this._hasAddress(element)) {
        this._addUnsupported(element, target);
        return;
      }
      const values = {
        down: element.getAttribute('downValue') ?? '1',
        up: element.getAttribute('upValue') ?? '0'
      };
      const widget = this._append(target, 'cv-switch');
      this._getAddresses(element).forEach(source => {
        const variant = source.getAttribute('variant');
        (variant in values ? [variant] : ['down', 'up']).forEach(event => {
          this._setAttributes(this._addAddress(source, widget, 'address'), { value: values[event], on: event });
        });
      });
      this._addLabel(element, widget, 'span', { slot: 'primaryLabel' });
    },

    _convertInfo(element, target) {
      if (!this._hasAddress(element)) {
        this._addUnsupported(element, target);
        return;
      }
      const attributes = {
        mapping: element.getAttribute('mapping'),
        styling: element.getAttribute('styling'),
        format: element.getAttribute('format')
      };
      if (this._hasIconMapping(element)) {
        const tile = this._addTile(element, target);
        const value = this._append(tile, 'cv-value', { colspan: '3', row: '2', ...attributes });
        this._append(value, 'cv-icon', { class: 'value', size: 'xxx-large' });
        this._addAddresses(element, value);
        return;
      }
      const icon = element.querySelector(':scope > label > icon');
      // the label of cv-info cannot contain an icon
      const widget = this._append(target, icon ? 'cv-status' : 'cv-info', attributes);
      if (icon) {
        this._append(widget, 'cv-icon', { slot: 'icon' }).textContent = this._getIconName(icon);
      }
      this._addAddresses(element, widget, 'address');
      const text = this._getLabelText(element);
      if (text) {
        this._append(widget, 'span', { slot: 'label' }).textContent = text;
      }
    },

    /**
     * Does this widget show icons instead of values?
     * @param element {Element}
     * @return {Boolean}
     */
    _hasIconMapping(element) {
      return this._getEntries(element).some(entry => this._isIconEntry(entry));
    },

    /**
     * Get the entries of the mapping a widget uses
     * @param element {Element}
     * @return {Element[]}
     */
    _getEntries(element) {
      const name = element.getAttribute('mapping');
      const mapping = Array.from(this._source.querySelectorAll('meta > mappings > mapping')).find(
        node => !!name && node.getAttribute('name') === name
      );
      return mapping ? Array.from(mapping.querySelectorAll('entry')) : [];
    },

    _getEntry(element, value) {
      return this._getEntries(element).find(entry => entry.getAttribute('value') === '' + value);
    },

    _convertSlide(element, target) {
      if (!this._hasAddress(element)) {
        this._addUnsupported(element, target);
        return;
      }
      // the same defaults as in the pure structure
      const ranges = this._getAddresses(element)
        .map(address => cv.Transform.registry[address.getAttribute('transform')]?.range)
        .filter(range => !!range);
      const slider = this._append(this._addTile(element, target), 'cv-slider', {
        colspan: '3',
        row: '2',
        min: element.getAttribute('min') || (ranges.length ? Math.max(...ranges.map(({ min }) => min)) : 0),
        max: element.getAttribute('max') || (ranges.length ? Math.min(...ranges.map(({ max }) => max)) : 100),
        'step-width': element.getAttribute('step') || '1',
        format: element.getAttribute('format')
      });
      this._addAddresses(element, slider);
    },

    _convertInfoTrigger(element, target) {
      const getValues = prefix =>
        ['downvalue', 'upvalue'].map(name => parseFloat(element.getAttribute(prefix + name) || (prefix ? 'NaN' : '0')));
      const values = getValues('');
      const shortValues = getValues('short');
      const actions = this._getActions(element, values, shortValues.some(value => isNaN(value)) ? values : shortValues);
      if (actions.length === 0) {
        this._addUnsupported(element, target);
        return;
      }
      const { value, addresses } = actions[0];
      const readAddresses = this._getReadAddresses(element);
      if (element.getAttribute('change') === 'absolute') {
        const spinner = this._append(this._addTile(element, target), 'cv-spinner', {
          colspan: '3',
          row: '2',
          min: element.getAttribute('min') || '0',
          max: element.getAttribute('max') || '255',
          'step-width': Math.abs(value[1]) || Math.abs(value[0]) || null,
          format: element.getAttribute('format')
        });
        this._addAddresses(element, spinner);
        return;
      }
      if (actions.length === 1 && addresses.every(address => address.getAttribute('transform') === 'DPT:1.008')) {
        this._addShutter(element, target, { down: value[0], up: value[1] }, addresses, readAddresses);
        return;
      }
      const tile = this._addTile(element, target);
      actions.forEach((action, index) => {
        // a normal click is next to the value, a long one above it
        const row = index === 0 ? '2' : '1';
        ['downlabel', 'uplabel'].forEach((name, i) => {
          const { LABEL_ICONS } = cv.util.PureToTileConverter;
          const symbol = i === 0 ? '-' : '+';
          const label = element.getAttribute(name) || symbol;
          this._addButton(tile, action.addresses, action.value[i], LABEL_ICONS[label] || LABEL_ICONS[symbol], {
            name: label in LABEL_ICONS ? null : label,
            row,
            column: i === 0 ? '1' : '3'
          });
        });
      });
      if (readAddresses.length > 0) {
        const info = this._append(this._append(tile, 'cv-row', { row: '2', column: '2' }), 'cv-value', {
          mapping: element.getAttribute('mapping'),
          styling: element.getAttribute('styling'),
          format: element.getAttribute('format')
        });
        readAddresses.forEach(address => this._addAddress(address, info).setAttribute('mode', 'read'));
        this._append(info, 'label', { class: 'value' });
      }
    },

    _convertText(element, target) {
      this._addLabelText(element, target);
    },

    _convertPageJump(element, target) {
      const page = this._findPage(element);
      if (!page) {
        this._addUnsupported(element, target);
        return;
      }
      const info = element.querySelector(':scope > widgetinfo');
      const parent = info ? this._append(target, 'cv-widget-pair') : target;
      const link = this._append(parent, 'cv-link', { href: '#' + this._pageIds.get(page), target: '_self' });
      const label = element.querySelector(':scope > label');
      const icon = label && label.querySelector('icon');
      if (icon) {
        this._append(link, 'cv-icon', { slot: 'icon' }).textContent = this._getIconName(icon);
      }
      this._append(link, 'span', { slot: 'label' }).textContent =
        (label && label.textContent.trim()) || element.getAttribute('name') || page.getAttribute('name') || '';
      if (info) {
        this._convertChildren(info, parent);
        this._checkPair(parent);
      }
    },

    /**
     * Find the page a link leads to. Like in the pure structure, pages above or below the current one are preferred if
     * there are several ones with that name.
     * @param element {Element}
     * @return {Element|undefined}
     */
    _findPage(element) {
      const getPages = (name, scope) => {
        try {
          name = decodeURI(name.replace('\\/', '/'));
        } catch (e) {
          // use it as it is
        }
        return Array.from(this._pageIds.keys()).filter(
          page => page.getAttribute('name') === name && (!scope || scope.contains(page))
        );
      };
      const target = element.getAttribute('target') || '';
      if (target === 'id_') {
        return this._pageIds.keys().next().value;
      }
      let scope;
      if (element.hasAttribute('path')) {
        const names = element.getAttribute('path').split(/(?<!\\)\//);
        scope = names.reduce((parent, name) => parent && getPages(name, parent)[0], this._source);
        if (!scope) {
          return undefined;
        }
      }
      const pages = getPages(target, scope);
      const current = element.closest('page');
      return pages.find(page => page.contains(current) || current.contains(page)) || pages[0];
    },

    _convertImage(element, target) {
      const src = element.getAttribute('src');
      if (!src || this._hasAddress(element)) {
        // the backend sends the URL of the image, that is not possible in the tile structure
        this._addUnsupported(element, target);
        return;
      }
      const isLarge = ['width', 'height'].some(name => /^\d+(px)?$/.test(element.getAttribute(name)) &&
        parseInt(element.getAttribute(name)) >= 300);
      const widget = this._append(target, 'cv-widget', { size: isLarge ? '2x2' : '2x1' });
      this._addHeader(element, widget);
      this._append(this._append(widget, 'cv-tile'), 'cv-image', { src, refresh: element.getAttribute('refresh') });
      if (element.hasAttribute('crop-top') || element.hasAttribute('crop-bottom')) {
        this._addNote(element, qx.locale.Manager.tr('Images cannot be cropped, the whole image is shown.'));
      }
    },

    _convertWeb(element, target) {
      const src = element.getAttribute('src');
      if (!src) {
        this._addUnsupported(element, target);
        return;
      }
      this._addLabelText(element, target);
      const getSize = (name, defaultValue) => {
        const value = element.getAttribute(name) || defaultValue;
        return /^\d+$/.test(value) ? value + 'px' : value;
      };
      this._append(target, 'cv-web', {
        src,
        refresh: element.getAttribute('refresh'),
        style: `width: ${getSize('width', '100%')}; max-width: 100%; height: ${getSize('height', '300px')};`
      });
      if (this._hasAddress(element) || element.hasAttribute('ga')) {
        this._addPartlyConverted(
          element,
          target,
          qx.locale.Manager.tr('A website cannot be reloaded by an address.')
        );
      }
    },

    _convertColorChooser(element, target) {
      const { COLOR_VARIANTS } = cv.util.PureToTileConverter;
      const addresses = this._getAddresses(element);
      if (
        addresses.length === 0 ||
        !addresses.every(address =>
          Object.prototype.hasOwnProperty.call(COLOR_VARIANTS, address.getAttribute('variant') || '')
        )
      ) {
        this._addUnsupported(element, target);
        return;
      }
      const row = this._append(this._addTile(element, target), 'cv-row', { colspan: '3', row: '2' });
      const attributes = { title: this._getLabelText(element) || null };
      Array.from(element.attributes)
        .filter(({ name }) => /^([rgbw]_[a-z]+|controls|send_on_finish)$/.test(name))
        .forEach(({ name, value }) => {
          attributes[name] = value;
        });
      const color = this._append(row, 'cv-color', attributes);
      addresses.forEach(address =>
        this._addAddress(address, color).setAttribute('variant', COLOR_VARIANTS[address.getAttribute('variant')])
      );
      this._append(color, 'cv-icon', { class: 'value' }).textContent = 'ri-lightbulb-line';
    },

    // ------------------------------------------------- plugins ------------------------------------------------------

    _convertGauge(element, target) {
      const extras = ['average', 'trend', 'threshold', 'min', 'max'];
      const isExtra = address => extras.includes(address.getAttribute('variant'));
      const addresses = this._getAddresses(element);
      const values = addresses.filter(address => !isExtra(address));
      const type = element.getAttribute('type') || 'Radial';
      if (values.length === 0 || !/^(Radial|Linear|Odometer|DisplaySingle)/.test(type)) {
        this._addUnsupported(element, target);
        return;
      }
      const unit = (element.getAttribute('unitString') || '').replaceAll('%', '%%');
      const info = this._append(target, 'cv-info', {
        mapping: element.getAttribute('mapping'),
        styling: element.getAttribute('styling'),
        format:
          element.getAttribute('format') ||
          `%.${parseInt(element.getAttribute('lcdDecimals')) || 0}f ${unit}`.trim()
      });
      values.forEach(address => this._addAddress(address, info, 'address').setAttribute('mode', 'read'));
      if (/^(Radial|Linear)/.test(type)) {
        const color = element.getAttribute('valueColor');
        this._append(info, 'cv-round-progress', {
          slot: 'value-component',
          type: 'semiCircle',
          min: element.getAttribute('minValue') || '0',
          max: element.getAttribute('maxValue') || '100',
          'foreground-color': cv.util.PureToTileConverter.GAUGE_COLORS.includes(color) ? color.toLowerCase() : null
        });
      }
      const label = element.getAttribute('titleString') || this._getLabelText(element);
      if (label) {
        this._append(info, 'span', { slot: 'label' }).textContent = label;
      }
      if (addresses.some(isExtra) || element.hasAttribute('threshold') || element.hasAttribute('target')) {
        this._addPartlyConverted(
          element,
          target,
          qx.locale.Manager.tr('Only the value is shown, but no threshold, trend, average, or link to a page.')
        );
      }
    },

    _convertLink(element, target) {
      const href = element.getAttribute('href');
      if (!href) {
        this._addUnsupported(element, target);
        return;
      }
      const link = this._append(target, 'cv-link', {
        href,
        target: element.getAttribute('newWindow') === 'true' ? '_blank' : '_self'
      });
      this._append(link, 'span', { slot: 'label' }).textContent = element.getAttribute('text') || href;
    },

    _convertOpenWeatherMap(element, target) {
      if (!element.getAttribute('appid')) {
        this._addUnsupported(element, target);
        return;
      }
      const tile = this._append(this._append(target, 'cv-widget', { size: '2x2' }), 'cv-tile');
      const plugin = this._append(tile, 'cv-plugin', { colspan: '6', rowspan: '3' });
      const attributes = {};
      Array.from(element.attributes)
        .filter(({ name }) => name !== 'icon-set')
        .forEach(({ name, value }) => {
          attributes[name] = value;
        });
      this._append(plugin, 'openweathermap', attributes);
    },

    _convertRssLog(element, target) {
      const src = element.getAttribute('src') || '';
      const parameters = ['database', 'filter', 'limit', 'future']
        .filter(name => element.getAttribute(name))
        .map(name => [name, element.getAttribute(name)]);
      if ((src && !/rsslog\.php$/.test(src)) || parameters.some(parameter => /[,=]/.test(parameter[1]))) {
        // another script, or a value the list cannot read
        this._addUnsupported(element, target);
        return;
      }
      const widget = this._append(target, 'cv-widget', { size: '2x1' });
      this._addHeader(element, widget);
      const list = this._append(this._append(widget, 'cv-tile'), 'cv-list', {
        colspan: '6',
        rowspan: '3',
        refresh: element.getAttribute('refresh')
      });
      this._append(list, 'model', {
        class: 'RssLog',
        parameters: parameters.map(([name, value]) => `${name}=${value}`).join(',') || null
      });
      const item = this._append(this._append(list, 'template'), 'li');
      // the list replaces it with a value of the entry
      const getPlaceholder = name => `$\{${name}}`;
      if (element.getAttribute('datetime') !== 'false') {
        this._append(item, 'div', { style: 'color: #999' }).textContent = getPlaceholder('published|dd.MM.yyyy HH:mm');
      }
      this._append(item, 'div', { style: 'font-weight: bold' }).textContent = getPlaceholder('title');
      this._append(item, 'div').textContent = getPlaceholder('content');
      if (this._hasAddress(element) || ['itemack', 'mode', 'timeformat'].some(name => element.hasAttribute(name))) {
        this._addPartlyConverted(
          element,
          target,
          qx.locale.Manager.tr('Date format, order and the confirmation of the entries have to be configured again.')
        );
      }
    },

    // -------------------------------------------------- pairs -------------------------------------------------------

    _convertInfoAction(element, target) {
      const parts = Array.from(element.children).filter(child =>
        ['widgetinfo', 'widgetaction'].includes(child.tagName.toLowerCase())
      );
      const label = element.querySelector(':scope > label');
      const labeled = parts.length > 0 && parts[0].firstElementChild;
      if (label && labeled && !labeled.querySelector(':scope > label')) {
        // the pair itself has no label
        labeled.insertBefore(label, labeled.firstChild);
      }
      const pair = this._append(target, 'cv-widget-pair');
      parts.forEach(part => this._convertChildren(part, pair));
      this._checkPair(pair);
    },

    /**
     * Remove the pair if its content cannot be combined, e.g. because one of the widgets could not be converted.
     * @param pair {Element}
     */
    _checkPair(pair) {
      const children = Array.from(pair.children);
      const { PAIRABLE } = cv.util.PureToTileConverter;
      if (children.length !== 2 || !children.every(child => PAIRABLE.includes(child.tagName))) {
        pair.replaceWith(...pair.childNodes);
      }
    },

    // ----------------------------------------- parts of several widgets ----------------------------------------------

    /**
     * Add a tile with the label of the widget at the bottom
     * @param element {Element}
     * @param target {Element}
     * @return {Element} the tile
     */
    _addTile(element, target) {
      const tile = this._append(this._append(target, 'cv-widget'), 'cv-tile');
      if (element.querySelector(':scope > label')) {
        const row = this._append(tile, 'cv-row', { colspan: '3', row: 'last' });
        this._addLabel(element, row, 'label', { class: 'primary' });
      }
      return tile;
    },

    /**
     * Add the label of the widget above its tile
     * @param element {Element}
     * @param widget {Element}
     */
    _addHeader(element, widget) {
      if (this._hasLabel(element)) {
        this._addLabel(element, this._append(widget, 'header'), 'label', { class: 'title' });
      }
    },

    /**
     * Add the label of a widget as text
     * @param element {Element}
     * @param target {Element}
     */
    _addLabelText(element, target) {
      if (this._hasLabel(element)) {
        this._addLabel(element, this._append(target, 'p'), 'label');
      }
    },

    /**
     * Add a button that sends a fixed value
     * @param tile {Element}
     * @param addresses {Element[]}
     * @param value {var}
     * @param icon {String}
     * @param attributes {Map} additional attributes of the button
     */
    _addButton(tile, addresses, value, icon, attributes) {
      const button = this._append(tile, 'cv-button', { class: 'round-button', size: 'small', ...attributes });
      addresses.forEach(address =>
        this._setAttributes(this._addAddress(address, button), { mode: 'write', value })
      );
      this._append(button, 'cv-icon').textContent = icon;
    },

    /**
     * Add a tile in which one of several values can be selected
     * @param element {Element}
     * @param target {Element}
     * @param options {Array[]} values with their label, either a text or an entry of a mapping
     */
    _addSelect(element, target, options) {
      const select = this._append(this._addTile(element, target), 'cv-select', { colspan: '3', row: '2' });
      this._addAddresses(element, select);
      options.forEach(([key, label]) => {
        const option = this._append(select, 'cv-option', { key });
        if (typeof label === 'string') {
          option.textContent = label;
        } else {
          this._addText(label, option);
        }
      });
    },

    /**
     * @param element {Element}
     * @param target {Element}
     * @param values {Map} values for "down", "up" and "stop", the last one is optional
     * @param addresses {Element[]} addresses the values are sent to
     * @param positions {Element[]} addresses of the position
     * @param transform {String?} data type of the position, if it is not the one of the address
     */
    _addShutter(element, target, values, addresses, positions, transform) {
      const shutter = this._append(target, 'cv-shutter', { format: element.getAttribute('format') });
      ['down', 'stop', 'up']
        .filter(name => name in values)
        .forEach(name =>
          addresses.forEach(address =>
            this._setAttributes(this._addAddress(address, shutter, name + 'Address'), {
              mode: 'write',
              value: values[name]
            })
          )
        );
      positions.forEach(address =>
        this._setAttributes(this._addAddress(address, shutter, 'positionAddress'), { mode: 'read', transform })
      );
      this._addLabel(element, shutter, 'span', { slot: 'primaryLabel' });
    },

    /**
     * Find out what is sent to which addresses by a normal and a long click. There is only one action if both are the
     * same or if the widget does not use long clicks.
     * @param element {Element}
     * @param value {var} value that is sent by default and after a long click
     * @param shortValue {var} value that is sent after a short click, if there is a difference
     * @return {Map[]} the action of a normal click is the first one
     */
    _getActions(element, value, shortValue) {
      const getAddresses = excluded =>
        this._getWriteAddresses(element).filter(address => address.getAttribute('variant') !== excluded);
      const actions = [{ value, addresses: getAddresses('short') }];
      if (parseFloat(element.getAttribute('shorttime')) > 0) {
        actions.unshift({ value: shortValue, addresses: getAddresses('button') });
      }
      const getKey = action => JSON.stringify([action.value, action.addresses.map(address => address.outerHTML)]);
      return actions.filter(
        (action, index) => action.addresses.length > 0 && (index === 0 || getKey(action) !== getKey(actions[0]))
      );
    },

    // ------------------------------------------------- helpers -------------------------------------------------------

    /**
     * Append a new element
     * @param parent {Element}
     * @param tagName {String}
     * @param attributes {Map?} attributes without a value (null) are not set
     * @return {Element}
     */
    _append(parent, tagName, attributes = {}) {
      const element = this._target.createElement(tagName);
      this._setAttributes(element, attributes);
      parent.appendChild(element);
      return element;
    },

    _setAttributes(element, attributes) {
      Object.entries(attributes).forEach(([name, value]) => {
        if (value !== null && value !== undefined) {
          element.setAttribute(name, value);
        }
      });
    },

    _getAddresses(element) {
      return Array.from(element.querySelectorAll(':scope > address')).filter(address => address.textContent.trim());
    },

    /**
     * Addresses that values are sent to
     * @param element {Element}
     * @return {Element[]}
     */
    _getWriteAddresses(element) {
      return this._getAddresses(element).filter(
        address => !['read', 'disable'].includes(address.getAttribute('mode')) && !this._isDisplay(address)
      );
    },

    /**
     * Addresses whose value is shown
     * @param element {Element}
     * @return {Element[]}
     */
    _getReadAddresses(element) {
      const addresses = this._getAddresses(element).filter(
        address => !['write', 'disable'].includes(address.getAttribute('mode'))
      );
      const display = addresses.filter(address => this._isDisplay(address));
      return display.length > 0 ? display : addresses;
    },

    _isDisplay(address) {
      return address.getAttribute('variant') === 'display';
    },

    _hasAddress(element) {
      return this._getAddresses(element).length > 0;
    },

    _addAddresses(element, target, slot) {
      return this._getAddresses(element).map(address => this._addAddress(address, target, slot));
    },

    _addAddress(source, target, slot) {
      const attributes = { slot };
      cv.util.PureToTileConverter.ADDRESS_ATTRIBUTES.forEach(name => {
        attributes[name] = source.getAttribute(name);
      });
      // The pure structure finds the backend by the data type, the tile structure always uses the default one. That has
      // no name in the new config.
      const backend = attributes.backend || this._getTransformBackend(source);
      attributes.backend = this._backends.indexOf(backend) > 0 ? backend : null;
      const address = this._append(target, 'cv-address', attributes);
      address.textContent = source.textContent.trim();
      return address;
    },

    _getLabelText(element) {
      const label = element.querySelector(':scope > label');
      return label ? label.textContent.trim() : '';
    },

    /**
     * Is there a text or an icon in the label?
     * @param element {Element}
     * @return {Boolean}
     */
    _hasLabel(element) {
      return !!this._getLabelText(element) || !!element.querySelector(':scope > label > icon');
    },

    _addLabel(element, target, tagName, attributes) {
      const label = element.querySelector(':scope > label');
      if (label) {
        this._addText(label, this._append(target, tagName, attributes));
      }
    },

    /**
     * Copy a text that might contain icons
     * @param source {Element}
     * @param target {Element}
     */
    _addText(source, target) {
      source.childNodes.forEach(node => {
        if ([Node.TEXT_NODE, Node.CDATA_SECTION_NODE].includes(node.nodeType)) {
          target.appendChild(this._target.importNode(node));
        } else if (node.nodeName.toLowerCase() === 'icon') {
          this._append(target, 'cv-icon', { size: 'small' }).textContent = this._getIconName(node);
        }
      });
    },

    _getIconName(icon) {
      const name = icon.getAttribute('name') || '';
      // there is no real check if this is a KNXUF icon, so we only check for '_' in string
      return name.includes('_') ? 'knxuf-' + name : name;
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this._source = null;
    this._target = null;
    this._main = null;
    this._pageIds = null;
    this._usedTemplates = null;
    this._backends = null;
    this._report = null;
  }
});
