/* Features.js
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
 * Recognizes the features of a widget in the config and changes them. The features are defined by the wizards, see
 * {@link cv.ui.manager.editor.visual.Wizards}.
 *
 * The value of a feature is a map with these keys:
 *  <li>address, transform and backend of its cv-address, they do not exist if the feature is another element</li>
 *  <li>source: URL of the data source, only exists if the wizard has a step for it</li>
 *  <li>condition: when the feature is active, a map with the key type:
 *    'active' (the value is on or online) and 'inactive' (it is off or offline), 'equals' and 'not' (it is equal to the
 *    key value or not), or 'mapping' (the mapping with the name in the key mapping decides it)</li>
 *  <li>references: the mapping and the styling of the widget, a map with the name of the attribute and a reference</li>
 *  <li>component: the element that shows the value, a map with the keys name and options (map with its attributes),
 *    only exists if the widget can show its value in different ways</li>
 *  <li>options: map with the attributes that can be chosen in the wizard</li>
 *
 * A reference is a map with the key name. If the mapping or styling has been changed or is a new one, it also has the
 * keys node (the changed copy) and scope: 'all' changes it for everything that uses it, 'new' adds another one to the
 * config. The condition 'mapping' can have these two keys too.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.Features', {
  type: 'static',

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // names of the mappings that are created for the condition 'not' start like this
    MAPPING_PREFIX: 'not-',

    // For the visu the values 0, "0" and false are all equal to this one
    INACTIVE_VALUE: '0',

    // the part of the target behind the colon, it is handled like an attribute of the address
    TARGET_CONFIG: 'target-config',

    // marks the child element that shows the value if there is no slot for it, see
    // cv.ui.structure.tile.components.Value
    COMPONENT_CLASS: 'value',

    ITEM_NAME: /^[a-z_]\w*$/i,

    // data types that only have two values
    SWITCH_TRANSFORMS: /^(DPT:1(\.\d+)?|OH:(switch|contact|thing-status))$/,

    CONDITION_LABELS: {
      switch: {
        active: qx.locale.Manager.tr('is on'),
        inactive: qx.locale.Manager.tr('is off')
      },
      thing: {
        active: qx.locale.Manager.tr('is online'),
        inactive: qx.locale.Manager.tr('is not online')
      },
      contact: {
        active: qx.locale.Manager.tr('is open'),
        inactive: qx.locale.Manager.tr('is closed')
      },
      other: {
        active: qx.locale.Manager.tr('exists and is not 0'),
        inactive: qx.locale.Manager.tr('is 0'),
        equals: qx.locale.Manager.tr('is equal to'),
        not: qx.locale.Manager.tr('is not equal to'),
        mapping: qx.locale.Manager.tr('is decided by a mapping')
      }
    },

    /*
    ***********************************************
      READ
    ***********************************************
    */

    /**
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @return {cv.ui.manager.model.XmlElement|null} element the addresses of the features belong to
     */
    getHost(element) {
      if (element.getName() !== 'cv-widget') {
        return element;
      }
      // only a frame, everything happens in its tile
      element.load();
      return (
        element
          .getChildren()
          .toArray()
          .find(child => child.getName() === 'cv-tile') || null
      );
    },

    /**
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @return {Boolean} true if this widget can have the feature
     */
    isSupported(wizard, element) {
      const host = this.getHost(element);
      return !!host && (this.__isOwnElement(wizard, host) || this.__getSlot(wizard, host) !== undefined);
    },

    // e.g. a chart always has a history
    __isOwnElement(wizard, host) {
      return wizard.self.includes(host.getName());
    },

    /**
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @return {Boolean} true if the widget still makes sense without this feature
     */
    isRemovable(wizard, element) {
      return !wizard.required && !this.__isOwnElement(wizard, this.getHost(element));
    },

    /**
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @return {cv.ui.manager.model.XmlElement|null} the element of a feature that is not an address, e.g. the popup
     */
    getElement(wizard, element) {
      if (!wizard.element || !this.isSupported(wizard, element)) {
        return null;
      }
      const host = this.getHost(element);
      if (this.__isOwnElement(wizard, host)) {
        host.load();
        return host;
      }
      const slot = this.__getSlot(wizard, host);
      const child = this.__findChild(
        host,
        wizard.element.nodeName,
        other => (other.getAttribute('slot') || null) === slot
      );
      if (child) {
        child.load();
      }
      return child;
    },

    __findChild(parent, name, isValid = () => true) {
      parent.load();
      return (
        parent
          .getChildren()
          .toArray()
          .find(child => child.getName() === name && isValid(child)) || null
      );
    },

    /**
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @return {Boolean} true if the widget has the feature or if it can be added. E.g. nothing can be added to the
     *   elements in the template of a list, because the schema allows any content there. A group of addresses that
     *   calculates the value cannot be configured in a wizard.
     */
    isAvailable(wizard, element) {
      if (wizard.element) {
        return (
          !!this.getElement(wizard, element) ||
          (this.isSupported(wizard, element) &&
            cv.ui.manager.editor.visual.ElementFields.isAddable(this.getHost(element), wizard.element.nodeName))
        );
      }
      if (this.__findAddresses(wizard, element, 'cv-address-group').length > 0) {
        return false;
      }
      return (
        this.getAddresses(wizard, element).length > 0 ||
        (this.isSupported(wizard, element) &&
          !(wizard.notWith && this.getHost(element).getNode().getAttribute(wizard.notWith)) &&
          cv.ui.manager.editor.visual.ElementFields.isAddable(this.getHost(element), 'cv-address'))
      );
    },

    /**
     * @param wizards {Map[]}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @return {Map} the addresses that can be configured in one of the wizards: nodes (existing cv-address elements)
     *   and slots (of the required features, their address might be missing), isUsed is false if no wizard is available
     */
    getConfigurable(wizards, element) {
      const available = wizards.filter(wizard => wizard.address && this.isAvailable(wizard, element));
      return {
        nodes: available.flatMap(wizard => this.getAddresses(wizard, element).map(address => address.getNode())),
        slots: available
          .filter(({ required }) => required)
          .map(wizard => this.__getSlot(wizard, this.getHost(element))),
        isUsed: available.length > 0
      };
    },

    /**
     * @param wizard {Map}
     * @param host {cv.ui.manager.model.XmlElement}
     * @return {String|null|undefined} slot of the address or element, null if it does not need one, undefined if it is
     *   not possible
     */
    __getSlot(wizard, host) {
      const { nodeName } = wizard.address || wizard.element;
      if (!host.getSchemaElement().isChildElementAllowed(nodeName) || wizard.notFor.includes(host.getName())) {
        return undefined;
      }
      const slot = wizard.otherSlots[host.getName()] || (wizard.address || wizard.element).getAttribute('slot');
      if (cv.ui.manager.editor.visual.ElementFields.getSlots(host, nodeName).includes(slot)) {
        return wizard.onlyFor.length === 0 || wizard.onlyFor.includes(host.getName()) ? slot : undefined;
      }
      return wizard.withoutSlot.includes(host.getName()) ? null : undefined;
    },

    __getOptions(wizard) {
      return wizard.steps.filter(({ type }) => type === 'options').flatMap(({ options }) => options);
    },

    /**
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @return {cv.ui.manager.model.XmlElement[]} all addresses that belong to this feature. The visu uses all of them,
     *   but normally there is only one.
     */
    getAddresses(wizard, element) {
      return this.__findAddresses(wizard, element, 'cv-address');
    },

    __findAddresses(wizard, element, name) {
      if (!wizard.address || !this.isSupported(wizard, element)) {
        return [];
      }
      const host = this.getHost(element);
      const slot = this.__getSlot(wizard, host);
      const option = this.__getOptions(wizard).find(({ attribute }) => attribute === 'target');
      const targets = option ? option.values.map(({ id }) => id) : [this.__getTarget(wizard.address).name];
      host.load();
      return host
        .getChildren()
        .toArray()
        .filter(
          child =>
            child.getName() === name &&
            (child.getAttribute('slot') || null) === slot &&
            targets.includes(this.__getTarget(child.getNode()).name)
        );
    },

    /**
     * @param node {Element} cv-address
     * @return {Map} its target with the keys name (null if there is none) and config, e.g. last-update and 3600
     */
    __getTarget(node) {
      const target = node.getAttribute('target') || '';
      const index = target.indexOf(':');
      return index < 0
        ? { name: target || null, config: '' }
        : { name: target.substring(0, index), config: target.substring(index + 1) };
    },

    /**
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @return {cv.ui.manager.model.XmlElement|null} the address that is configured in the wizard. If a widget has
     *   several ones, it is the one with the value that is shown.
     */
    getAddress(wizard, element) {
      const addresses = this.getAddresses(wizard, element);
      return addresses.find(address => address.getAttribute('mode') !== 'write') || addresses[0] || null;
    },

    /**
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @return {Map[]} steps of the wizard, without everything this widget has no attribute for
     */
    getSteps(wizard, element) {
      const host = this.getHost(element);
      const allowed = Object.assign(
        { [this.TARGET_CONFIG]: true },
        host && host.getSchemaElement().getAllowedAttributes()
      );
      return wizard.steps
        .map(step => {
          switch (step.type) {
            case 'options':
              return Object.assign({}, step, {
                options: step.options.filter(({ attribute, owner }) => owner !== 'widget' || !!allowed[attribute])
              });
            case 'component':
              return Object.assign({}, step, { values: host ? this.__getComponentValues(step, host) : [] });
          }
          return step;
        })
        .filter(({ type, attribute, options, values }) => {
          switch (type) {
            case 'options':
              return options.length > 0;
            case 'component':
              return values.length > 1;
          }
          return type === 'source' || !attribute || !!allowed[attribute];
        });
    },

    /**
     * @param step {Map} of the type 'component'
     * @param host {cv.ui.manager.model.XmlElement}
     * @return {cv.ui.manager.model.XmlElement[]} the child elements that show the value of the widget
     */
    __findComponents({ slot, withClass }, host) {
      const isComponent = withClass.includes(host.getName())
        ? child => child.getNode().classList.contains(this.COMPONENT_CLASS)
        : child => child.getAttribute('slot') === slot;
      host.load();
      return host
        .getChildren()
        .toArray()
        .filter(child => child.isElement() && isComponent(child));
    },

    // what the widget can use to show its value, nothing if it already does that in a way the wizard does not know
    __getComponentValues(step, host) {
      const { slot, withClass, values } = step;
      const hasClass = withClass.includes(host.getName());
      const components = this.__findComponents(step, host);
      if (
        components.length > 1 ||
        // without one it only uses the styling, e.g. for an icon that is always the same
        (hasClass && components.length === 0) ||
        !components.every(component => values.some(({ id }) => id === component.getName()))
      ) {
        return [];
      }
      return values.filter(({ id, isDefault }) =>
        hasClass
          ? host.getSchemaElement().isChildElementAllowed(id)
          : isDefault || cv.ui.manager.editor.visual.ElementFields.getSlots(host, id).includes(slot)
      );
    },

    __readComponent(step, host) {
      const [component] = this.__findComponents(step, host);
      const { id, options } = step.values.find(value =>
        component ? value.id === component.getName() : value.isDefault
      );
      const getText = attribute => (component && component.getNode().getAttribute(attribute)) || '';
      return {
        name: id,
        options: Object.fromEntries(options.map(({ attribute }) => [attribute, getText(attribute)]))
      };
    },

    /**
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @return {Map|null} value of the feature, null if the widget does not use it
     */
    read(wizard, element) {
      if (wizard.element) {
        const child = this.getElement(wizard, element);
        return child ? this.__readElement(wizard, element, child.getNode()) : null;
      }
      const address = this.getAddress(wizard, element);
      if (!address) {
        return null;
      }
      const { NO_ADDRESS } = cv.ui.manager.editor.visual.ElementFields;
      const node = address.getNode();
      const text = node.textContent.trim();
      const value = {
        address: text === NO_ADDRESS ? '' : text,
        transform: node.getAttribute('transform') || '',
        backend: node.getAttribute('backend') || '',
        options: {}
      };
      if (this.__hasCondition(wizard)) {
        value.condition = this.__readCondition(node);
      }
      this.__readSettings(wizard, element, node, value);
      return value;
    },

    // everything that is an attribute of the element of the feature, of its children or of the widget
    __readElement(wizard, element, node) {
      const value = { options: {} };
      for (const { type, attribute, owner, options } of this.getSteps(wizard, element)) {
        if (type === 'source') {
          value.source = this.__getOwner(owner, element, node, attribute);
        }
        for (const option of type === 'options' ? options : []) {
          value.options[option.attribute] = this.__getOwner(option.owner, element, node, option.attribute);
        }
      }
      return value;
    },

    __getOwner(owner, element, node, attribute) {
      let target = node;
      if (owner) {
        target = owner === 'widget' ? this.getHost(element).getNode() : node.querySelector(`:scope > ${owner}`);
      }
      return (target && target.getAttribute(attribute)) || '';
    },

    // everything that is an attribute of the address or of the widget
    __readSettings(wizard, element, address, value) {
      const node = this.getHost(element).getNode();
      const get = (owner, name) =>
        name === this.TARGET_CONFIG ? this.__getTarget(address).config : owner.getAttribute(name) || '';
      for (const step of this.getSteps(wizard, element)) {
        const { type, attribute, options } = step;
        if (type === 'options') {
          for (const { attribute: name, owner } of options) {
            value.options[name] = get(owner === 'widget' ? node : address, name);
          }
        } else if (type === 'component') {
          value.component = this.__readComponent(step, this.getHost(element));
        } else if (attribute) {
          value.references = value.references || {};
          value.references[attribute] = { name: get(node, attribute) };
        }
      }
    },

    /**
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @return {Map} value of a feature that is not used yet
     */
    getDefaults(wizard, element) {
      if (wizard.element) {
        const value = this.__readElement(wizard, element, this.__createElement(wizard, element));
        if (value.source === '') {
          value.source = this.__getDefaultSource(element);
        }
        return value;
      }
      const node = this.__createAddress(wizard, element.getNode().ownerDocument);
      const value = {
        address: '',
        transform: node.getAttribute('transform') || '',
        backend: '',
        options: {}
      };
      if (this.__hasCondition(wizard)) {
        value.condition = { type: 'active' };
      }
      this.__readSettings(wizard, element, node, value);
      return value;
    },

    // openHAB records the items itself, so the one of the widget is a good start
    __getDefaultSource(element) {
      const { ElementFields } = cv.ui.manager.editor.visual;
      const node = this.getHost(element).getNode();
      const doc = node.ownerDocument;
      const address = Array.from(node.children).find(
        child =>
          child.nodeName === 'cv-address' &&
          child.getAttribute('slot') === 'address' &&
          child.getAttribute('mode') !== 'write' &&
          ElementFields.getBackendType(doc, child.getAttribute('backend')) === 'openhab'
      );
      const name = address ? address.textContent.trim() : '';
      // no things, and nothing that is calculated from the members of a group
      return this.ITEM_NAME.test(name) ? 'openhab://' + name : '';
    },

    /**
     * @param value {Map}
     * @param value.address {String?}
     * @param value.source {String?} data source of a chart
     * @param value.condition {Map?}
     * @param value.options {Map} attribute => value
     * @param value.references {Map} attribute => mapping or styling
     * @return {Boolean} true if everything is set that is needed to write it
     */
    isComplete({ address, source, condition, options, references }) {
      const { TARGET_CONFIG } = this;
      const reference = references && references[TARGET_CONFIG];
      if (
        address === '' ||
        source === '' ||
        (options && options[TARGET_CONFIG] === '') ||
        (reference && !reference.name)
      ) {
        return false;
      }
      switch (condition && condition.type) {
        case 'equals':
        case 'not':
          return !!condition.value;
        case 'mapping':
          return !!condition.mapping;
      }
      return true;
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @param component {Map?} what shows the value, with the keys name and options
     * @return {Boolean} true if the schema allows its attributes, e.g. the color might be a text without a meaning
     */
    isComponentValid(element, component) {
      if (!component) {
        return true;
      }
      const schemaElement = this.getHost(element).getSchemaElement().getSchemaElementForElementName(component.name);
      const allowed = schemaElement ? schemaElement.getAllowedAttributes() : {};
      return Object.entries(component.options).every(
        ([name, text]) => !text || (!!allowed[name] && allowed[name].isValueValid(text))
      );
    },

    __hasCondition(wizard) {
      return wizard.steps.some(({ type, result }) => type === 'mapping' && result === 'boolean');
    },

    __readCondition(node) {
      const mapping = node.getAttribute('mapping');
      if (mapping) {
        const mappingNode = this.__getMappings(node.ownerDocument).find(
          other => other.getAttribute('name') === mapping
        );
        const value = mappingNode && !node.hasAttribute('value') ? this.getExcludedValue(mappingNode) : null;
        return value === null ? { type: 'mapping', mapping } : { type: 'not', value };
      }
      if (!node.hasAttribute('value')) {
        return { type: 'active' };
      }
      const value = node.getAttribute('value');
      return value === this.INACTIVE_VALUE ? { type: 'inactive' } : { type: 'equals', value };
    },

    /**
     * @param transform {String} data type
     * @param type {String} type of the condition, see above
     * @return {String} description of the condition, without its value
     */
    getConditionLabel(transform, type) {
      const { CONDITION_LABELS } = this;
      let kind = 'other';
      if (transform === 'OH:thing-status') {
        kind = 'thing';
      } else if (transform === 'OH:contact') {
        kind = 'contact';
      } else if (this.SWITCH_TRANSFORMS.test(transform)) {
        kind = 'switch';
      }
      const text = CONDITION_LABELS[kind][type] || CONDITION_LABELS.other[type];
      return cv.ui.manager.editor.visual.ElementFields.translate(text);
    },

    /**
     * @param transform {String} data type
     * @param current {String?} type that has to be part of the result
     * @return {String[]} types of the conditions that make sense for this data type
     */
    getConditionTypes(transform, current) {
      const isSwitch = this.SWITCH_TRANSFORMS.test(transform);
      return ['active', 'inactive', 'equals', 'not', 'mapping'].filter(
        type => !isSwitch || ['active', 'inactive', current].includes(type)
      );
    },

    /**
     * @param value {Map} value of a feature
     * @param wizard {Map?} only needed if the feature is not an address, or to describe how the value is shown
     * @return {String} short description, e.g. "1/4/0 is on"
     */
    describe(value, wizard) {
      const { address, transform, condition, component, references } = value;
      const { ElementFields } = cv.ui.manager.editor.visual;
      if (address === undefined) {
        return this.__describeElement(value, wizard);
      }
      const parts = [address || '' + qx.locale.Manager.tr('Required, not configured yet')];
      if (condition) {
        parts.push(this.getConditionLabel(transform, condition.type));
        parts.push(condition.type === 'mapping' ? `(${condition.mapping})` : condition.value);
      }
      const text = parts.filter(part => part).join(' ');
      const names = Object.keys(references || {})
        .filter(attribute => references[attribute].name)
        .map(attribute => {
          const label = ElementFields.ATTRIBUTE_LABELS[attribute === this.TARGET_CONFIG ? 'styling' : attribute];
          return `${ElementFields.translate(label)}: ${references[attribute].name}`;
        });
      if (component && wizard) {
        const { values } = wizard.steps.find(({ type }) => type === 'component');
        const { name, isDefault } = values.find(({ id }) => id === component.name);
        if (!isDefault) {
          names.unshift(name);
        }
      }
      return [text, ...names].join(', ');
    },

    // the most important setting comes first
    __describeElement({ source, options }, wizard) {
      const { attribute, values } = this.__getOptions(wizard)[0];
      const current = values.find(({ id }) => id === options[attribute]);
      const parts = [
        current ? current.name : cv.ui.manager.editor.visual.ElementNames.stripTranslation(options[attribute])
      ];
      if (source !== undefined) {
        parts.unshift(source || '' + qx.locale.Manager.tr('Required, not configured yet'));
      }
      return parts.filter(part => part).join(', ') || '' + qx.locale.Manager.tr('No title');
    },

    /**
     * @param doc {XMLDocument} config
     * @param current {String?} name of the mapping that has to be part of the result
     * @return {String[]} names of the mappings that can decide about a condition. Any text is true, also "0" and
     *   "false", so the others have to return something else.
     */
    getConditionMappings(doc, current) {
      return this.__getMappings(doc)
        .filter(
          node =>
            node.getAttribute('name') === current ||
            ['boolean', 'integer', 'float'].includes(node.getAttribute('type'))
        )
        .map(node => node.getAttribute('name'));
    },

    __getMappings(doc) {
      return cv.ui.manager.editor.visual.MetaFields.getAll(doc, ['cv-mapping']);
    },

    /**
     * @param node {Element} mapping
     * @return {String|null} the only value for which the result is not true, null if the mapping does something else
     */
    getExcludedValue(node) {
      const [excluded, other] = node.children;
      if (
        node.children.length !== 2 ||
        [excluded, other].some(
          entry =>
            entry.nodeName !== 'entry' ||
            !entry.hasAttribute('value') ||
            entry.hasAttribute('default') ||
            entry.children.length > 0
        ) ||
        excluded.getAttribute('value') === '*' ||
        other.getAttribute('value') !== '*'
      ) {
        return null;
      }
      const type = node.getAttribute('type');
      return !this.__isTrue(excluded, type) && this.__isTrue(other, type) ? excluded.getAttribute('value') : null;
    },

    // the same conversion as in cv.ui.structure.tile.elements.Mapping
    __isTrue(entry, type) {
      const text = entry.textContent.trim();
      switch (type) {
        case 'boolean':
          return text === 'true';
        case 'integer':
          return !!parseInt(text);
        case 'float':
          return !!parseFloat(text);
      }
      // also true for the text "0"
      return text !== '';
    },

    /*
    ***********************************************
      WRITE
    ***********************************************
    */

    /**
     * Add the feature to a widget or change it. Everything that is not part of the value stays as it is.
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @param value {Map}
     * @param settings {Map} functions to change the mappings and stylings of the config: add(node) returns true if the
     *   node has been added, remove(node), replace(node, newNode)
     * @return {Boolean} false if this is not possible
     */
    write(wizard, element, value, settings) {
      if (!this.isAvailable(wizard, element)) {
        return false;
      }
      if (wizard.element) {
        return this.__writeElement(wizard, element, value);
      }
      const { ElementFields } = cv.ui.manager.editor.visual;
      const old = this.read(wizard, element);
      const { condition } = value;
      // an unchanged condition might be written in another way than it would be done here
      const conditionChanged = !!condition && (!old || JSON.stringify(old.condition) !== JSON.stringify(condition));
      if (!this.isComplete(Object.assign({}, value, { condition: conditionChanged ? condition : null }))) {
        return false;
      }
      const host = this.getHost(element);
      const doc = host.getNode().ownerDocument;
      let address = this.getAddress(wizard, element);
      if (!address) {
        const slot = this.__getSlot(wizard, host);
        const attributes = {};
        for (const { name, value: text } of this.__createAddress(wizard, doc).attributes) {
          attributes[name] = text;
        }
        attributes.slot = slot;
        for (const [name, text] of Object.entries(ElementFields.getAddressDefaults(host, slot))) {
          attributes[name] = attributes[name] || text;
        }
        address = ElementFields.createChild(host, 'cv-address', attributes, ElementFields.NO_ADDRESS);
        if (!address) {
          return false;
        }
      }
      const attributes = {};
      const widgetAttributes = {};
      for (const { type, attribute, options } of this.getSteps(wizard, element)) {
        for (const { attribute: name, owner } of type === 'options' ? options : []) {
          if (value.options[name] !== undefined) {
            (owner === 'widget' ? widgetAttributes : attributes)[name] = value.options[name];
          }
        }
        const reference = attribute && value.references && value.references[attribute];
        if (reference) {
          const name = this.__getReferenceName('cv-' + type, reference, doc, settings);
          (attribute === this.TARGET_CONFIG ? attributes : widgetAttributes)[attribute] = name;
        }
      }
      if (attributes[this.TARGET_CONFIG]) {
        attributes.target = this.__getTarget(address.getNode()).name + ':' + attributes[this.TARGET_CONFIG];
      }
      delete attributes[this.TARGET_CONFIG];
      for (const [name, text] of Object.entries(widgetAttributes)) {
        // an empty one might be there on purpose
        if (text === (host.getNode().getAttribute(name) || '')) {
          delete widgetAttributes[name];
        }
      }
      host.setAttributes(widgetAttributes);
      const componentStep = value.component && this.getSteps(wizard, element).find(({ type }) => type === 'component');
      if (componentStep) {
        this.__writeComponent(componentStep, host, value.component);
      }
      for (const name of ['transform', 'backend']) {
        if (value[name] !== undefined) {
          attributes[name] = value[name];
        }
      }
      const oldMapping = address.getAttribute('mapping');
      if (conditionChanged) {
        attributes.value = { equals: condition.value, inactive: this.INACTIVE_VALUE }[condition.type] || '';
        attributes.mapping = this.__getMappingName(condition, doc, settings);
      }
      address.setAttributes(attributes);
      if (!old || old.address !== value.address) {
        ElementFields.setContent(address, value.address);
      }
      this.__removeUnusedMapping(doc, oldMapping, settings);
      return true;
    },

    __writeComponent(step, host, { name, options }) {
      const { slot, withClass, values } = step;
      const hasClass = withClass.includes(host.getName());
      const { isDefault, defaults } = values.find(({ id }) => id === name);
      const [component] = this.__findComponents(step, host);
      if (component && component.getName() === name) {
        const attributes = Object.entries(options).filter(
          // an empty one might be there on purpose
          ([attribute, text]) => text !== (component.getNode().getAttribute(attribute) || '')
        );
        if (attributes.length > 0) {
          component.setAttributes(Object.fromEntries(attributes));
        }
        return;
      }
      const index = component ? host.getChildren().indexOf(component) : -1;
      if (component) {
        component.remove();
      }
      if (isDefault && !hasClass) {
        // the widget has its own one
        return;
      }
      const attributes = Object.assign(hasClass ? { class: this.COMPONENT_CLASS } : { slot }, defaults, options);
      if (!cv.ui.manager.editor.visual.ElementFields.createChild(host, name, attributes, '', index)) {
        throw new Error('could not add a ' + name);
      }
    },

    __writeElement(wizard, element, value) {
      if (!this.isComplete(value)) {
        return false;
      }
      const { ElementFields } = cv.ui.manager.editor.visual;
      const host = this.getHost(element);
      let child = this.getElement(wizard, element);
      if (!child) {
        child = ElementFields.insertNode(host, this.__createElement(wizard, element));
        if (!child) {
          return false;
        }
      }
      // the attributes of each element that is part of the feature
      const changes = new Map();
      const add = (owner, name, text) => {
        if (text !== undefined) {
          changes.set(owner, Object.assign(changes.get(owner) || {}, { [name]: text }));
        }
      };
      for (const { type, attribute, owner, options } of this.getSteps(wizard, element)) {
        if (type === 'source') {
          add(owner, attribute, value.source);
        }
        for (const option of type === 'options' ? options : []) {
          add(option.owner, option.attribute, value.options[option.attribute]);
        }
      }
      for (const [owner, attributes] of changes) {
        let target = child;
        if (owner) {
          target = owner === 'widget' ? host : this.__findChild(child, owner);
        }
        if (!target) {
          target = ElementFields.insertNode(child, child.getNode().ownerDocument.createElement(owner));
          if (!target) {
            return false;
          }
        }
        for (const [name, text] of Object.entries(attributes)) {
          // an empty one might be there on purpose
          if (text === (target.getNode().getAttribute(name) || '')) {
            delete attributes[name];
          }
        }
        target.setAttributes(attributes);
      }
      return true;
    },

    /**
     * @param doc {XMLDocument} config
     * @param type {String} cv-mapping or cv-styling
     * @param name {String}
     * @param own {Map?} the reference that does not count, with the keys node and attribute
     * @return {Number} how many others use this mapping or styling
     */
    getOtherUsers(doc, type, name, own) {
      return cv.ui.manager.editor.visual.MetaFields.getReferences(doc, type, name).filter(
        ({ node, attribute }) => !own || node !== own.node || attribute !== own.attribute
      ).length;
    },

    /**
     * Write the mapping or styling if it is new or has been changed
     * @param type {String} cv-mapping or cv-styling
     * @param reference {Map}
     * @param reference.name {String}
     * @param reference.node {Element?} changed copy, there is none if it is only used
     * @param reference.scope {String?} 'all' or 'new'
     * @param doc {XMLDocument} config
     * @param settings {Map} see {@link #write}
     * @return {String} its name
     */
    __getReferenceName(type, { name, node, scope }, doc, settings) {
      if (!node) {
        return name;
      }
      const { MetaFields } = cv.ui.manager.editor.visual;
      const newNode = doc.importNode(node, true);
      const existing = MetaFields.getAll(doc, [type]).find(other => other.getAttribute('name') === name);
      if (scope === 'all' && existing) {
        settings.replace(existing, newNode);
        return name;
      }
      newNode.setAttribute('name', MetaFields.getUniqueName(doc, type, name));
      if (!settings.add(newNode)) {
        throw new Error('could not add a ' + type);
      }
      return newNode.getAttribute('name');
    },

    /**
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} selected widget
     * @param settings {Map} see {@link #write}
     */
    remove(wizard, element, settings) {
      if (wizard.element) {
        const child = this.isRemovable(wizard, element) && this.getElement(wizard, element);
        if (child) {
          child.remove();
        }
        return;
      }
      const doc = element.getNode().ownerDocument;
      for (const address of this.getAddresses(wizard, element)) {
        const mapping = address.getAttribute('mapping');
        address.remove();
        this.__removeUnusedMapping(doc, mapping, settings);
      }
    },

    __createElement(wizard, element) {
      const { ElementNames, Templates } = cv.ui.manager.editor.visual;
      const host = this.getHost(element);
      const doc = host.getNode().ownerDocument;
      const name = ElementNames.getOriginalTitle(element.getNode());
      const node = Templates.createNode({ content: wizard.element, name }, doc);
      if (!this.__getSlot(wizard, host)) {
        node.removeAttribute('slot');
      }
      for (const { name: attribute, value } of Array.from(node.attributes)) {
        if (!value) {
          // e.g. a widget without a title
          node.removeAttribute(attribute);
        }
      }
      return node;
    },

    // the address of a new feature with the data type that fits to the config
    __createAddress(wizard, doc) {
      return cv.ui.manager.editor.visual.Templates.createNode({ content: wizard.address, name: '' }, doc);
    },

    __getMappingName(condition, doc, settings) {
      if (condition.type !== 'not') {
        return condition.type === 'mapping'
          ? this.__getReferenceName('cv-mapping', Object.assign({ name: condition.mapping }, condition), doc, settings)
          : '';
      }
      let node = this.__getMappings(doc).find(mapping => this.getExcludedValue(mapping) === condition.value);
      if (!node) {
        node = this.__createMapping(condition.value, doc);
        if (!settings.add(node)) {
          throw new Error('could not add a mapping');
        }
      }
      return node.getAttribute('name');
    },

    __createMapping(value, doc) {
      const node = doc.createElement('cv-mapping');
      // brackets would be the parameters of the mapping
      const name = this.MAPPING_PREFIX + value.replace(/[^\p{L}\d.-]+/gu, '-');
      node.setAttribute('name', cv.ui.manager.editor.visual.MetaFields.getUniqueName(doc, 'cv-mapping', name));
      // any text would be true, also "false" and "0"
      node.setAttribute('type', 'boolean');
      for (const [key, result] of [
        [value, 'false'],
        ['*', 'true']
      ]) {
        const entry = doc.createElement('entry');
        entry.setAttribute('value', key);
        entry.textContent = result;
        node.appendChild(entry);
      }
      return node;
    },

    // only those that have been created here
    __removeUnusedMapping(doc, name, settings) {
      if (!name || !name.startsWith(this.MAPPING_PREFIX)) {
        return;
      }
      const node = this.__getMappings(doc).find(mapping => mapping.getAttribute('name') === name);
      if (
        node &&
        this.getExcludedValue(node) !== null &&
        cv.ui.manager.editor.visual.MetaFields.getUsageCount(node) === 0
      ) {
        settings.remove(node);
      }
    }
  }
});
