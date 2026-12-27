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
      switch: '_convertSwitch',
      trigger: '_convertTrigger',
      pushbutton: '_convertPushButton',
      info: '_convertInfo',
      infoaction: '_convertInfoAction'
    },

    /**
     * Elements without an equivalent in the tile structure, that contain nothing the user could miss.
     */
    IGNORED: ['layout', 'plugins', 'statusbar'],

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
    _pageCount: 0,
    _backends: null,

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

      this._pageCount = 0;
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
      this.info('cannot convert', element.nodeName);
      const { previousSibling } = element;
      // the indentation of the first line
      const prefix =
        previousSibling && previousSibling.nodeType === Node.TEXT_NODE && !previousSibling.textContent.trim()
          ? previousSibling.textContent
          : '\n';
      // "--" is not allowed in comments
      const source = element.outerHTML.replaceAll('<!--', '').replaceAll('-->', '').replaceAll('--', '-&#45;');
      target.appendChild(
        this._target.createComment(`

###########################################################
### Automatic conversion to tile-structure not possible ###
###########################################################
${prefix}${source}`)
      );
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
        // The server decides about the backend in the pure structure, but configs of the tile structure always need one.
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
              if (!cv.util.PureToTileConverter.IGNORED.includes(node.tagName.toLowerCase())) {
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
      const page = this._append(parent, 'cv-page', {
        name: element.getAttribute('name'),
        id: 'page-' + this._pageCount++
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
      // Mapping and styling are not copied, as they might not work for switches in most of the cases, and we want to use
      // the default ones in the first place.
      const widget = this._append(target, 'cv-switch', {
        'on-value': element.getAttribute('on_value'),
        'off-value': element.getAttribute('off_value'),
        'whole-tile': element.getAttribute('bind_click_to_widget') === 'false' ? 'false' : null
      });
      this._addAddresses(element, widget, 'address');
      this._addLabel(element, widget, 'span', { slot: 'primaryLabel' });
    },

    _convertTrigger(element, target) {
      if (!this._hasAddress(element)) {
        this._addUnsupported(element, target);
        return;
      }
      const widget = this._append(target, 'cv-switch');
      this._addAddresses(element, widget, 'address').forEach(address => {
        address.setAttribute('mode', 'write');
        this._setAttributes(address, { value: element.getAttribute('value') });
      });
      this._addLabel(element, widget, 'span', { slot: 'primaryLabel' });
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
        const tile = this._append(this._append(target, 'cv-widget'), 'cv-tile');
        if (element.querySelector(':scope > label')) {
          this._addLabel(element, this._append(tile, 'cv-row', { colspan: '3', row: 'last' }), 'label', {
            class: 'primary'
          });
        }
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
      const label = element.querySelector(':scope > label');
      const text = label ? label.textContent.trim() : '';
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
      const name = element.getAttribute('mapping');
      const mapping =
        !!name &&
        Array.from(this._source.querySelectorAll('meta > mappings > mapping')).find(
          node => node.getAttribute('name') === name
        );
      return !!mapping && Array.from(mapping.querySelectorAll('entry')).some(entry => this._isIconEntry(entry));
    },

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
      if (pair.children.length !== 2) {
        // one of them could not be converted
        pair.replaceWith(...pair.childNodes);
      }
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
          this._append(target, 'cv-icon').textContent = this._getIconName(node);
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
    this._backends = null;
  }
});
