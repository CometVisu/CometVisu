/* MetaFields.js
 *
 * copyright (c) 2026, Christian Mayer and the CometVisu contributors.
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
 * Describes the settings of the visu (the content of cv-meta) for the visual editor: which ones there are, and the
 * fields to edit them. See {@link cv.ui.manager.editor.visual.ElementFields} for the definition of a field, there are
 * some additional types:
 * <ul>
 *   <li>'entries' the entries of a mapping or styling, value is a list of maps, see {@link #getEntries}</li>
 *   <li>'code' text with several lines</li>
 *   <li>'media' attribute with the URL of a file, mediaType is the type of the file</li>
 *   <li>'info' text that cannot be changed</li>
 * </ul>
 *
 * The translations are not part of it, they are only used by the demo config.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.MetaFields', {
  type: 'static',

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // the same as MAPPING_PARAM_REGEX of the tile structure
    MAPPING_WITH_PARAMETERS: /^(.+)\(([^)]+)\)$/,

    // Sections of the list with all settings
    GROUPS: [
      {
        names: ['cv-backend'],
        label: qx.locale.Manager.tr('Backends'),
        help: qx.locale.Manager.tr('Connections to the smart home, e.g. KNX or openHAB.'),
        add: qx.locale.Manager.tr('Add backend')
      },
      {
        names: ['cv-mapping'],
        label: qx.locale.Manager.tr('Mappings'),
        help: qx.locale.Manager.tr('Show a text or an icon instead of a value, e.g. "On" instead of 1.'),
        add: qx.locale.Manager.tr('Add mapping')
      },
      {
        names: ['cv-styling'],
        label: qx.locale.Manager.tr('Stylings'),
        help: qx.locale.Manager.tr('Change the color of a widget depending on its value.'),
        add: qx.locale.Manager.tr('Add styling')
      },
      {
        names: ['config'],
        label: qx.locale.Manager.tr('Look')
      },
      {
        names: ['cv-state-notification', 'cv-screensaver', 'cv-burn-in', 'style', 'cv-loader'],
        label: qx.locale.Manager.tr('More settings'),
        add: qx.locale.Manager.tr('Add setting')
      }
    ],

    /**
     * What is special for an element, all keys are optional:
     * general: attributes that are not shown as advanced setting, in this order
     * labels: names of the attributes
     * options: names of the values of an attribute, a value that is not in the schema can be used as well
     * hidden: names of attributes the user should not change
     * single: true if there can only be one
     * attributes and content: what a new element starts with
     */
    DEFINITIONS: {
      // the attributes of the root element, everything in it is edited somewhere else
      config: {
        general: ['theme'],
        labels: { theme: qx.locale.Manager.tr('Theme'), design: qx.locale.Manager.tr('Design') },
        options: {
          theme: {
            dark: qx.locale.Manager.tr('Dark'),
            light: qx.locale.Manager.tr('Light'),
            system: qx.locale.Manager.tr('Like the device')
          }
        },
        // is only changed by updates
        hidden: ['version']
      },
      'cv-backend': {
        general: ['type', 'name', 'uri', 'username', 'password', 'default'],
        labels: {
          type: qx.locale.Manager.tr('Type'),
          uri: qx.locale.Manager.tr('Address (URL)'),
          username: qx.locale.Manager.tr('User name'),
          password: qx.locale.Manager.tr('Password'),
          default: qx.locale.Manager.tr('Default backend')
        },
        options: {
          type: {
            knxd: 'KNX',
            openhab: 'openHAB',
            mqtt: 'MQTT',
            iobroker: 'ioBroker',
            simulated: qx.locale.Manager.tr('Simulation')
          }
        },
        attributes: { type: 'knxd' }
      },
      'cv-mapping': {
        general: ['name'],
        labels: { type: qx.locale.Manager.tr('Type of the result') },
        attributes: { name: 'Mapping' },
        content: '<entry value="0"/><entry value="1"/>'
      },
      'cv-styling': {
        general: ['name'],
        attributes: { name: 'Styling' },
        content: '<entry value="0">inactive</entry><entry value="1">active</entry>'
      },
      'cv-loader': {
        general: ['type', 'src'],
        labels: { type: qx.locale.Manager.tr('Type'), src: qx.locale.Manager.tr('File') },
        options: {
          type: { css: 'CSS', js: 'JavaScript', templates: qx.locale.Manager.tr('Templates') }
        },
        attributes: { type: 'css' }
      },
      style: {
        labels: { media: qx.locale.Manager.tr('Media query') }
      },
      'cv-state-notification': {
        general: ['name', 'target', 'severity', 'unique', 'enabled'],
        labels: {
          target: qx.locale.Manager.tr('Show in'),
          severity: qx.locale.Manager.tr('Severity'),
          unique: qx.locale.Manager.tr('Show only the latest message'),
          enabled: qx.locale.Manager.tr('Enabled'),
          deletable: qx.locale.Manager.tr('Can be deleted by the user'),
          'skip-initial': qx.locale.Manager.tr('Ignore the first value')
        },
        options: {
          target: {
            popup: qx.locale.Manager.tr('Popup'),
            notificationCenter: qx.locale.Manager.tr('Notification center'),
            speech: qx.locale.Manager.tr('Speech output')
          },
          severity: {
            urgent: qx.locale.Manager.tr('Urgent'),
            high: qx.locale.Manager.tr('High'),
            normal: qx.locale.Manager.tr('Normal'),
            low: qx.locale.Manager.tr('Low')
          }
        },
        attributes: { name: 'notification', target: 'notificationCenter', unique: 'true' },
        content:
          '<cv-title-template/><cv-message-template/><cv-condition>1</cv-condition>' +
          '<cv-addresses><cv-address mode="read">-</cv-address></cv-addresses>'
      },
      'cv-screensaver': {
        general: ['name', 'delay', 'message', 'button', 'from', 'to'],
        labels: {
          name: qx.locale.Manager.tr('Type'),
          delay: qx.locale.Manager.tr('Seconds without input'),
          message: qx.locale.Manager.tr('Message'),
          button: qx.locale.Manager.tr('Show a start button'),
          from: qx.locale.Manager.tr('Start of the time window'),
          to: qx.locale.Manager.tr('End of the time window')
        },
        options: {
          name: {
            black: qx.locale.Manager.tr('Black screen'),
            clock: qx.locale.Manager.tr('Clock'),
            fireworks: qx.locale.Manager.tr('Fireworks'),
            scary: qx.locale.Manager.tr('Scary'),
            slideshow: qx.locale.Manager.tr('Slide show'),
            snowfall: qx.locale.Manager.tr('Snowfall'),
            video: qx.locale.Manager.tr('Video')
          }
        },
        attributes: { name: 'clock' }
      },
      'cv-burn-in': {
        general: ['enabled', 'interval', 'radius'],
        labels: {
          enabled: qx.locale.Manager.tr('Enabled'),
          interval: qx.locale.Manager.tr('Seconds between two shifts'),
          radius: qx.locale.Manager.tr('Maximum shift in pixels')
        },
        single: true
      }
    },

    // the child elements of a notification that contain a text
    NOTIFICATION_TEXTS: {
      'cv-title-template': qx.locale.Manager.tr('Title'),
      'cv-message-template': qx.locale.Manager.tr('Message'),
      'cv-condition': qx.locale.Manager.tr('Show when the value is')
    },

    // classes that exist in all designs, with the color that is shown to the user
    STYLES: {
      active: '#ff9900',
      inactive: null,
      red: '#ff0000',
      orange: '#ffa500',
      yellow: '#ffff00',
      lime: '#00ff00',
      green: '#008000',
      cyan: '#00ffff',
      blue: '#8e8eff',
      purple: '#ff00ff',
      maroon: '#800000',
      grey: '#808080',
      white: '#ffffff',
      black: '#000000'
    },

    // values with a special meaning in a mapping or styling
    EMPTY_VALUE: 'NULL',
    OTHER_VALUE: '*',

    /*
    ***********************************************
      ELEMENTS
    ***********************************************
    */

    /**
     * @param name {String} name of an element
     * @return {Boolean} true if it is a setting that can be edited
     */
    isSupported(name) {
      return Object.prototype.hasOwnProperty.call(this.DEFINITIONS, name);
    },

    /**
     * @param node {Node|null}
     * @return {Boolean} true if the node is part of the settings, or the element that contains them
     */
    isMeta(node) {
      const element = node && (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement);
      return !!element && (element === element.ownerDocument.documentElement || !!element.closest('cv-meta'));
    },

    /**
     * @param node {Node|null}
     * @return {Element|null} the setting this node belongs to
     */
    getEntry(node) {
      while (node && !(node.parentNode && node.parentNode.nodeName === 'cv-meta')) {
        node = node.parentNode;
      }
      return node && this.isSupported(node.nodeName) ? node : null;
    },

    /**
     * @param doc {XMLDocument} config
     * @param names {String[]?} names of the elements, default is all
     * @return {Element[]} all settings of this config, without the root element
     */
    getAll(doc, names) {
      return Array.from(doc.querySelectorAll(':root > cv-meta > *')).filter(node =>
        names ? names.includes(node.nodeName) : this.isSupported(node.nodeName)
      );
    },

    /**
     * @param doc {XMLDocument} config
     * @param name {String} name of the element
     * @return {Boolean} true if another one can be added
     */
    canAdd(doc, name) {
      return (
        this.isSupported(name) &&
        name !== 'config' &&
        !(this.DEFINITIONS[name].single && this.getAll(doc, [name]).length > 0)
      );
    },

    /**
     * @param node {Element} setting
     * @return {String} what distinguishes it from others of the same type, might be empty
     */
    getTitle(node) {
      const attribute = name => node.getAttribute(name) || '';
      switch (node.nodeName) {
        case 'cv-backend': {
          const name = this.getName(node);
          return name ? `${name} (${attribute('type')})` : attribute('type');
        }
        case 'cv-loader':
          return this.__decode(attribute('src').split('/').pop());
        case 'style':
          return attribute('media');
        case 'cv-burn-in':
          return '';
        case 'cv-state-notification': {
          const title = node.querySelector(':scope > cv-title-template');
          return (title && title.textContent.trim()) || attribute('name');
        }
        case 'cv-screensaver': {
          const name = attribute('name') || 'clock';
          const label = this.DEFINITIONS[node.nodeName].options.name[name];
          return label ? this.__translate(label) : name;
        }
        default:
          return attribute('name');
      }
    },

    __decode(name) {
      try {
        return decodeURIComponent(name);
      } catch (e) {
        // not encoded
        return name;
      }
    },

    /**
     * @param node {Element} setting
     * @return {String|null} name that is used to refer to it, null if that is not possible
     */
    getName(node) {
      const name = node.getAttribute('name');
      if (node.nodeName !== 'cv-backend' || name) {
        return name || null;
      }
      // the visu calls the first one without a name "main" and ignores the others
      const others = this.getAll(node.ownerDocument, ['cv-backend']);
      const first = others.find(other => !other.getAttribute('name') || other.getAttribute('name') === 'main');
      return !first || first === node ? 'main' : null;
    },

    /**
     * @param doc {XMLDocument} config
     * @param elementName {String}
     * @param name {String} preferred name
     * @return {String} this name or a similar one if it already exists
     */
    getUniqueName(doc, elementName, name) {
      const used = this.getAll(doc, [elementName]).map(node => this.getName(node));
      if (!used.includes(name)) {
        return name;
      }
      const base = name.replace(/-\d+$/, '');
      let counter = 2;
      while (used.includes(base + '-' + counter)) {
        counter++;
      }
      return base + '-' + counter;
    },

    /**
     * Make sure that a new element, e.g. a copy, does not have the same name as another one
     * @param node {Element} setting that is not part of the config yet
     * @param doc {XMLDocument} config
     */
    initName(node, doc) {
      if (node.nodeName === 'cv-backend') {
        const isFirst = this.getAll(doc, ['cv-backend']).length === 0;
        if (!isFirst) {
          const name = node.getAttribute('name') || node.getAttribute('type');
          node.setAttribute('name', this.getUniqueName(doc, node.nodeName, name));
          // there can only be one
          node.removeAttribute('default');
        }
      } else if (['cv-mapping', 'cv-styling', 'cv-state-notification'].includes(node.nodeName)) {
        const name = node.getAttribute('name');
        if (name) {
          node.setAttribute('name', this.getUniqueName(doc, node.nodeName, name));
        }
      }
    },

    /**
     * @param name {String} name of the element
     * @param doc {XMLDocument} config
     * @return {Element} new setting for this config
     */
    createNode(name, doc) {
      const { attributes, content } = this.DEFINITIONS[name];
      const source = new DOMParser().parseFromString(`<${name}>${content || ''}</${name}>`, 'text/xml');
      const node = doc.importNode(source.documentElement, true);
      for (const [key, value] of Object.entries(attributes || {})) {
        node.setAttribute(key, value);
      }
      this.initName(node, doc);
      return node;
    },

    /*
    ***********************************************
      REFERENCES
    ***********************************************
    */

    /**
     * @param attribute {String} name of an attribute, e.g. also progress-mapping
     * @return {String|null} name of the element it refers to: cv-mapping or cv-styling
     */
    getReferenceType(attribute) {
      const match = attribute.match(/(?:^|-)(mapping|styling)$/);
      return match ? 'cv-' + match[1] : null;
    },

    /**
     * @param attribute {String} name of an attribute that refers to a mapping or styling
     * @param value {String|null} its value, a mapping can have parameters, e.g. Scale(10)
     * @return {String|null} name of the mapping or styling
     */
    getReferencedName(attribute, value) {
      const match = this.getReferenceType(attribute) === 'cv-mapping' && this.MAPPING_WITH_PARAMETERS.exec(value || '');
      return match ? match[1] : value;
    },

    /**
     * Find all elements that use a mapping, a styling or a backend by its name
     * @param doc {XMLDocument} config
     * @param elementName {String}
     * @param name {String|null} its name
     * @return {Map[]} with the keys node, attribute, prefix and suffix (text in front of the name and behind it)
     */
    getReferences(doc, elementName, name) {
      const type = elementName.replace('cv-', '');
      if (!name || !['mapping', 'styling', 'backend'].includes(type)) {
        return [];
      }
      const references = [];
      for (const node of doc.querySelectorAll('*')) {
        for (const { name: attribute, value } of node.attributes) {
          // e.g. also progress-mapping or mobile-styling
          const isReference = attribute === type || (type !== 'backend' && attribute.endsWith('-' + type));
          if (isReference && this.getReferencedName(attribute, value) === name) {
            references.push({ node, attribute, prefix: '', suffix: value.substring(name.length) });
          } else if (type === 'styling' && attribute === 'target' && value === 'styling:' + name) {
            references.push({ node, attribute, prefix: 'styling:', suffix: '' });
          }
        }
      }
      return references;
    },

    /**
     * @param node {Element} setting
     * @return {Number} how often it is used in the config
     */
    getUsageCount(node) {
      const doc = node.ownerDocument;
      const name = this.getName(node);
      let count = this.getReferences(doc, node.nodeName, name).length;
      if (node.nodeName === 'cv-backend' && this.__isDefaultBackend(node, name)) {
        count += doc.querySelectorAll('cv-address:not([backend])').length;
      }
      return count;
    },

    __isDefaultBackend(node, name) {
      const backends = cv.ui.manager.editor.visual.ElementFields.getBackends(node.ownerDocument);
      return backends.some(backend => backend.name === name && backend.isDefault);
    },

    /**
     * Change a setting and everything that refers to it, if it gets another name
     * @param element {cv.ui.manager.model.XmlElement} setting
     * @param callback {Function} changes the element
     * @param getXmlElement {Function} returns the XmlElement of a node
     */
    change(element, callback, getXmlElement) {
      const node = element.getNode();
      const doc = node.ownerDocument;
      const oldName = this.getName(node);
      const wasDefault = node.nodeName === 'cv-backend' && this.__isDefaultBackend(node, oldName);
      callback();
      const name = this.getName(node);
      const isSame = other => other !== node && this.getName(other) === oldName;
      if (!name || !oldName || name === oldName || this.getAll(doc, [node.nodeName]).some(isSame)) {
        return;
      }
      for (const { node: user, attribute, prefix, suffix } of this.getReferences(doc, node.nodeName, oldName)) {
        const userElement = getXmlElement(user);
        if (userElement) {
          userElement.setAttributes({ [attribute]: prefix + name + suffix });
        }
      }
      if (
        wasDefault &&
        !cv.ui.manager.editor.visual.ElementFields.getBackends(doc).some(({ isDefault }) => isDefault)
      ) {
        // only the name "main" makes a backend the default one
        element.setAttributes({ default: 'true' });
      }
    },

    /*
    ***********************************************
      READ
    ***********************************************
    */

    // the language might not have been known yet when this class was loaded
    __translate(text) {
      return typeof text === 'string' ? text : text.translate().toString();
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement} setting
     * @return {Map[]} see {@link cv.ui.manager.editor.visual.ElementFields#getFields}
     */
    getFields(element) {
      const { ElementFields } = cv.ui.manager.editor.visual;
      element.load();
      if (element.getName() === 'config') {
        return this.__getAttributes(element);
      }
      const children = element
        .getChildren()
        .toArray()
        .filter(child => child.isElement());
      const handled = new Set();
      const fields = [];
      switch (element.getName()) {
        case 'cv-mapping':
        case 'cv-styling':
          fields.push(...this.__getAttributes(element), ...this.__getEntryFields(element, children, handled));
          break;

        case 'cv-state-notification':
          fields.push(...this.__getNotificationFields(element, children, handled), ...this.__getAttributes(element));
          break;

        case 'cv-screensaver':
          fields.push(...this.__getAttributes(element));
          fields.push(...ElementFields.getAddressFields(element, children, handled));
          break;

        case 'style':
          fields.push({
            id: 'text',
            type: 'code',
            section: 'general',
            label: '' + qx.locale.Manager.tr('CSS rules'),
            help: '',
            value: this.__trimLines(element.getNode().textContent),
            element,
            child: element,
            removable: false
          });
          fields.push(...this.__getAttributes(element));
          break;

        default:
          fields.push(...this.__getAttributes(element));
          break;
      }
      const usage = this.__getUsageField(element);
      if (usage) {
        fields.push(usage);
      }
      children
        .filter(child => !handled.has(child))
        .forEach((child, index) => {
          fields.push({
            id: 'element:' + index,
            type: 'element',
            section: 'advanced',
            label: child.getName(),
            help: ElementFields.getDocumentation(child.getSchemaElement()),
            value: child.getDisplayName().replace(/ \*$/, ''),
            element,
            child,
            removable: child.isDeletable()
          });
        });
      return fields;
    },

    __getAttributes(element) {
      const { ElementFields } = cv.ui.manager.editor.visual;
      const node = element.getNode();
      const { general, labels, options, hidden = [] } = this.DEFINITIONS[element.getName()];
      const names = (general || []).filter(name => this.__isGeneral(node, name));
      const fields = ElementFields.getAttributeFields(element, names, labels).filter(
        ({ name }) => !hidden.includes(name)
      );
      return fields.map(field => {
        const { name } = field;
        // translations are not available here, and icons have other names than in the widgets
        Object.assign(field, { type: 'attribute', translated: false, value: element.getAttribute(name) || '' });
        if (element.getName() === 'cv-backend') {
          if (name === 'name') {
            field.placeholder = this.getName(node) || '';
          } else if (name === 'username' && node.getAttribute('type') === 'openhab') {
            field.label = '' + qx.locale.Manager.tr('API token');
          } else if (name === 'password') {
            field.password = true;
          }
        }
        if (element.getName() === 'cv-loader' && name === 'src') {
          Object.assign(field, { type: 'media', mediaType: node.getAttribute('type') || '' });
        }
        if (options && options[name]) {
          field.options = Object.entries(options[name]).map(([value, label]) => ({
            value,
            label: this.__translate(label)
          }));
          field.help = ElementFields.nameValues(field.help, value => {
            const option = field.options.find(option => option.value === value);
            return option ? option.label : value;
          });
          if (field.attribute.isOptional()) {
            field.options.unshift({ value: '', label: '' + qx.locale.Manager.tr('Default') });
          }
        }
        return field;
      });
    },

    // the settings a type of backend does not need are only shown if they are used
    __isGeneral(node, name) {
      if (node.nodeName !== 'cv-backend' || node.hasAttribute(name)) {
        return true;
      }
      const type = node.getAttribute('type');
      switch (name) {
        case 'username':
          return ['openhab', 'mqtt', 'iobroker'].includes(type);
        case 'password':
          return ['mqtt', 'iobroker'].includes(type);
        case 'uri':
          return type !== 'simulated';
        case 'default':
          return this.getAll(node.ownerDocument, ['cv-backend']).length > 1;
      }
      return true;
    },

    __getUsageField(element) {
      if (!['cv-mapping', 'cv-styling', 'cv-backend'].includes(element.getName())) {
        return null;
      }
      const count = this.getUsageCount(element.getNode());
      let value;
      if (count > 0) {
        value = qx.locale.Manager.trn('Used in one place.', 'Used in %1 places.', count, count);
      } else if (element.getName() === 'cv-backend') {
        value = qx.locale.Manager.tr('Not used yet. It is selected in the addresses of a widget.');
      } else {
        value = qx.locale.Manager.tr('Not used yet. It is selected in the advanced settings of a widget.');
      }
      return {
        id: 'usage',
        type: 'info',
        section: 'general',
        label: '',
        help: '',
        value: '' + value,
        element,
        child: null
      };
    },

    __getChildHelp(element, name) {
      return cv.ui.manager.editor.visual.ElementFields.getDocumentation(
        element.getSchemaElement().getSchemaElementForElementName(name)
      );
    },

    __getEntryFields(element, children, handled) {
      const fields = [];
      const isStyling = element.getName() === 'cv-styling';
      const formula = children.find(child => child.getName() === 'formula');
      if (formula) {
        handled.add(formula);
        fields.push({
          id: 'formula',
          type: 'code',
          section: 'general',
          label: '' + qx.locale.Manager.tr('Formula'),
          help: this.__getChildHelp(element, 'formula'),
          value: this.__trimLines(formula.getNode().textContent),
          element,
          child: formula,
          removable: true
        });
      }
      const entries = children.filter(child => child.getName() === 'entry');
      entries.forEach(entry => handled.add(entry));
      const value = this.getEntries(entries);
      const addable = ['value', 'range'];
      for (const kind of ['empty', 'other']) {
        if (!value.some(entry => entry.kind === kind)) {
          addable.push(kind);
        }
      }
      if (!formula) {
        addable.push('formula');
      }
      fields.push({
        id: 'entries',
        type: 'entries',
        section: 'general',
        label: '' + (isStyling ? qx.locale.Manager.tr('Styles') : qx.locale.Manager.tr('Values')),
        help: this.__getChildHelp(element, 'entry'),
        value,
        entries,
        addable,
        isStyling,
        element,
        child: null
      });
      return fields;
    },

    /**
     * @param entries {cv.ui.manager.model.XmlElement[]} entries of a mapping or styling
     * @return {Map[]} with the keys kind ('value', 'range', 'empty' or 'other'), value, min, max, content and
     *   simple, which is false if the content is more than a text
     */
    getEntries(entries) {
      return entries.map(entry => {
        const node = entry.getNode();
        const value = node.getAttribute('value') || '';
        let kind = 'value';
        if (!node.hasAttribute('value') && (node.hasAttribute('range-min') || node.hasAttribute('range-max'))) {
          kind = 'range';
        } else if (value === this.EMPTY_VALUE) {
          kind = 'empty';
        } else if (value === this.OTHER_VALUE) {
          kind = 'other';
        }
        const simple = node.children.length === 0;
        return {
          kind,
          value,
          min: node.getAttribute('range-min') || '',
          max: node.getAttribute('range-max') || '',
          content: simple ? node.textContent.trim() : node.innerHTML.trim(),
          simple
        };
      });
    },

    __getNotificationFields(element, children, handled) {
      const { ElementFields } = cv.ui.manager.editor.visual;
      const fields = Object.entries(this.NOTIFICATION_TEXTS).map(([name, label]) => {
        const child = children.find(child => child.getName() === name) || null;
        handled.add(child);
        return {
          id: name,
          type: 'text',
          section: 'general',
          label: this.__translate(label),
          help: this.__getChildHelp(element, name),
          value: child ? child.getNode().textContent.trim() : '',
          element,
          child,
          name,
          // the visu needs all of them
          removable: false
        };
      });
      const container = children.find(child => child.getName() === 'cv-addresses');
      if (container) {
        handled.add(container);
        container.load();
        const addresses = container
          .getChildren()
          .toArray()
          .filter(child => child.isElement());
        for (const field of ElementFields.getAddressFields(container, addresses, new Set())) {
          field.element = element;
          field.required = true;
          field.removable = addresses.length > 1;
          fields.push(field);
        }
      }
      return fields;
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement} setting
     * @param create {Boolean?} true to create it if it does not exist
     * @return {cv.ui.manager.model.XmlElement|null} the element that contains its addresses
     */
    getAddressContainer(element, create) {
      if (element.getName() !== 'cv-state-notification') {
        return element.getName() === 'cv-screensaver' ? element : null;
      }
      const container = element
        .getChildren()
        .toArray()
        .find(child => child.getName() === 'cv-addresses');
      return (
        container ||
        (create ? cv.ui.manager.editor.visual.ElementFields.createChild(element, 'cv-addresses', {}) : null)
      );
    },

    // Text without the indentation it has in the file
    __trimLines(text) {
      const lines = text.replace(/\r\n?/g, '\n').replace(/^\s*\n/, '').trimEnd().split('\n');
      const indents = lines.filter(line => line.trim()).map(line => line.match(/^\s*/)[0].length);
      const indent = indents.length > 0 ? Math.min(...indents) : 0;
      return lines.map(line => line.substring(indent).trimEnd()).join('\n').trim();
    },

    /*
    ***********************************************
      WRITE
    ***********************************************
    */

    /**
     * Change the entries of a mapping or styling
     * @param field {Map}
     * @param change {Map} with the keys index, key and text to change an entry, with the key add and the kind of
     *   the new entry, or with the key remove and the index of the entry
     */
    setEntry(field, change) {
      const { ElementFields } = cv.ui.manager.editor.visual;
      const { element, entries } = field;
      if (change.add === 'formula') {
        ElementFields.createChild(element, 'formula', {}, 'y = x;');
      } else if (change.add) {
        this.__addEntry(field, change.add);
      } else if (change.remove !== undefined) {
        entries[change.remove].remove();
      } else {
        const entry = entries[change.index];
        const attributes = { value: 'value', min: 'range-min', max: 'range-max' };
        if (change.key === 'content') {
          ElementFields.setContent(entry, change.text);
        } else {
          entry.setAttributes({ [attributes[change.key]]: change.text });
        }
      }
    },

    __addEntry({ element, entries, value, isStyling }, kind) {
      let attributes;
      switch (kind) {
        case 'range':
          attributes = { 'range-min': '0', 'range-max': '100' };
          break;
        case 'empty':
          attributes = { value: this.EMPTY_VALUE };
          break;
        case 'other':
          attributes = { value: this.OTHER_VALUE };
          break;
        default: {
          let next = 0;
          while (value.some(entry => entry.value === '' + next)) {
            next++;
          }
          attributes = { value: '' + next };
          break;
        }
      }
      // the visu uses the first entry that matches, so the one for all others has to be the last one
      const other = kind === 'other' ? null : entries[value.findIndex(entry => entry.kind === 'other')];
      cv.ui.manager.editor.visual.ElementFields.createChild(
        element,
        'entry',
        attributes,
        isStyling ? 'active' : '',
        other ? element.getChildren().indexOf(other) : -1
      );
    },

    /**
     * Check what the schema cannot check
     * @param field {Map}
     * @param value {String|Map}
     * @return {String|null} error message
     */
    validate(field, value) {
      const { element } = field;
      if (field.id === 'formula') {
        try {
          this.__compileFormula(value);
        } catch (e) {
          return qx.locale.Manager.tr('The formula is not valid: %1', e.message);
        }
        return null;
      }
      if (field.type === 'entries') {
        return this.__validateEntry(field, value);
      }
      if (field.name === 'name' && ['cv-backend', 'cv-mapping', 'cv-styling'].includes(element.getName())) {
        const isBackend = element.getName() === 'cv-backend';
        if (!value && !isBackend) {
          return qx.locale.Manager.tr('A name is required.');
        }
        const node = element.getNode();
        const others = this.getAll(node.ownerDocument, [node.nodeName]).filter(other => other !== node);
        if (value !== field.value && others.some(other => this.getName(other) === (value || 'main'))) {
          return qx.locale.Manager.tr('This name is already used.');
        }
      }
      return null;
    },

    // the same way the visu does it, but it is not executed here
    __compileFormula(formula) {
      return new Function('x', 'store', 'params', 'let y;' + formula + '; return y;');
    },

    __validateEntry(field, { index, key, text }) {
      if (index === undefined || key === 'content') {
        return null;
      }
      const entry = field.value[index];
      if (key === 'value') {
        if (!text) {
          return qx.locale.Manager.tr('A value is required.');
        }
        return field.value.some((other, i) => i !== index && other.value === text)
          ? qx.locale.Manager.tr('This value is already used.')
          : null;
      }
      if (!text && key === 'max') {
        // no limit
        return null;
      }
      if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(text)) {
        return qx.locale.Manager.tr('This is not a valid number, e.g. 1.5');
      }
      const min = parseFloat(key === 'min' ? text : entry.min);
      const max = parseFloat(key === 'max' ? text : entry.max);
      return min > max ? qx.locale.Manager.tr('The end of the range must not be lower than its start.') : null;
    }
  }
});
