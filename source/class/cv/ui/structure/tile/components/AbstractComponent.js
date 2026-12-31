/* AbstractComponent.js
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
 * Base class for all components.
 */
qx.Class.define('cv.ui.structure.tile.components.AbstractComponent', {
  extend: cv.ui.structure.tile.elements.AbstractCustomElement,
  include: [cv.ui.common.MOptimisticState],
  type: 'abstract',

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct(element) {
    super(element);
    this._preMappingHooks = [];
    this._store = new Map();
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    value: {
      apply: '_applyValue',
      init: null,
      nullable: true,
      event: 'changeValue'
    },

    styleClass: {
      check: 'String',
      nullable: true,
      apply: '_applyStyleClass',
      event: 'changeStyleClass'
    },

    enabled: {
      check: 'Boolean',
      init: true,
      apply: '_applyEnabled'
    },

    visibility: {
      check: ['visible', 'excluded', 'hidden'],
      init: 'visible',
      apply: '_applyVisibility',
      event: 'changeVisibility'
    },

    /**
     * True if this tile is the content of a template based widget
     */
    widget: {
      check: 'Boolean',
      init: false
    },

    /**
     * True if this tile is the content of a popup
     */
    inPopup: {
      check: 'Boolean',
      init: false
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    dateFormats: {},
    // shown instead of a number, when the backend has no value for it
    MISSING_VALUE: '\u2013'
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _writeAddresses: null,
    _readAddresses: null,
    _headerFooterParent: null,
    _preMappingHooks: null,
    _tileElement: null,
    __mobileReplacements: null,
    __stateUpdateHandler: null,
    // set to true by components that show a placeholder for missing numbers
    _showMissingValue: false,
    // true when the backend has no value for the shown number
    _valueMissing: false,

    /**
     * @var {Map} value store for addresses to be able to use them e.g. in mapping formulas
     */
    _store: null,

    /**
     * Element that receives the optimistic state attributes (<code>data-pending</code>, ...).
     * @return {Element|null}
     */
    getStateTargetElement() {
      if (typeof this.getContainerElement === 'function') {
        const container = this.getContainerElement();
        if (container) {
          return container;
        }
      }
      return this._element;
    },

    /**
     * @return {var} the last confirmed value used to revert on timeout
     */
    getConfirmedValue() {
      return typeof this.getBasicValue === 'function' ? this.getBasicValue() : undefined;
    },

    /**
     * Re-apply the confirmed value (default: nothing to do).
     * @param value {var} the last confirmed value
     */
    applyConfirmedValue(value) {},

    _checkEnvironment() {
      let inPopup = false;
      if (this._element.localName === 'cv-popup') {
        this._headerFooterParent = this._element;
      } else if (this._element.parentElement.localName === 'cv-popup') {
        this._headerFooterParent = this._element.parentElement;
        inPopup = true;
      } else {
        let tile = this._getTileParent();
        if (tile) {
          let parent = tile.parentElement;
          this._headerFooterParent = parent;
          if (parent.localName === 'cv-popup') {
            inPopup = true;
          }
        }
      }
      this.setInPopup(inPopup);
    },

    _getTileParent() {
      if (!this._tileElement) {
        let tile = this._element;
        let i = 0;
        while (tile && tile.localName !== 'cv-tile') {
          tile = tile.parentElement;
          i++;
          if (i > 2) {
            tile = null;
            break;
          }
        }
        if (tile && tile.localName === 'cv-tile') {
          this._tileElement = tile;
        }
      }
      return this._tileElement;
    },

    _init() {
      this._checkEnvironment();

      const element = this._element;
      const writeAddresses = [];
      const readAddresses = [];
      Array.prototype.forEach.call(element.querySelectorAll(':scope > cv-address'), address => {
        const mode = address.hasAttribute('mode') ? address.getAttribute('mode') : 'readwrite';
        switch (mode) {
          case 'readwrite':
            readAddresses.push(address);
            writeAddresses.push(address);
            break;
          case 'read':
            readAddresses.push(address);
            break;
          case 'write':
            writeAddresses.push(address);
            break;
        }
      });
      let hasReadAddress = readAddresses.length > 0;
      if (!hasReadAddress) {
        // address groups are read-only
        hasReadAddress = element.querySelectorAll(':scope > cv-address-group').length > 0;
      }

      this._writeAddresses = writeAddresses;
      this._readAddresses = readAddresses;

      if (hasReadAddress) {
        this.__stateUpdateHandler = ev => { 
          this.onStateUpdate(ev); 
          ev.stopPropagation(); 
        };
        element.addEventListener('stateUpdate', this.__stateUpdateHandler);
      }

      // has mobile attributes
      this.__mobileReplacements = [];

      const check = element => {
        for (const name of element.getAttributeNames()) {
          if (name.startsWith('mobile-')) {
            const targetName = name.substring(7);
            this.__mobileReplacements.push({
              name: targetName,
              mobile: element.getAttribute(name),
              desktop: element.getAttribute(targetName),
              target: element
            });
          }
        }
      };
      check(element);
      if (this._headerFooterParent && this._headerFooterParent.localName === 'cv-widget') {
        check(this._headerFooterParent);
      }

      if (this.__mobileReplacements.length > 0) {
        qx.core.Init.getApplication().addListener('changeMobile', this.__updateAttributes, this);
      }

      if (document.body.classList.contains('mobile')) {
        this.__updateAttributes();
      }
    },

    _postInit() {
      if (this._initialized && this._readAddresses) {
          // trigger initial state update for all read addresses
          for (const address of this._readAddresses) {
            if (address.getInstance && address.getInstance()) {
              address.getInstance().resend();
            }
          }
        }
      },

    __updateAttributes() {
      const isMobile = document.body.classList.contains('mobile');
      for (const entry of this.__mobileReplacements) {
        const value = isMobile ? entry.mobile : entry.desktop;
        if (value === null) {
          entry.target.removeAttribute(entry.name);
        } else {
          entry.target.setAttribute(entry.name, value);
        }
      }
    },

    _disconnected() {
      if (typeof this._stopAckTimer === 'function') {
        this._stopAckTimer();
      }
      qx.core.Init.getApplication().removeListener('changeMobile', this.__updateAttributes, this);
      if (this.__stateUpdateHandler) {
        this._element.removeEventListener('stateUpdate', this.__stateUpdateHandler);
        this.__stateUpdateHandler = null;
      }
    },

    /**
     * Append the given element to a header inside the widget this component is a direct child of.
     * If the header does not exist yet, it will be created.
     * Does nothing when this component is no direct child of a widget.
     * @param element {HTMLElement}
     * @param align {String} center (default), left or right
     */
    appendToHeader(element, align = undefined) {
      if (this._headerFooterParent) {
        let header = this._headerFooterParent.querySelector(':scope > header');
        if (!header) {
          header = document.createElement('header');
          this._headerFooterParent.insertBefore(header, this._headerFooterParent.firstElementChild);
        }
        let targetParent = header;
        if (align) {
          targetParent = header.querySelector('.' + align);
          if (!targetParent) {
            targetParent = document.createElement('div');
            targetParent.classList.add(align);
          }
          header.appendChild(targetParent);
        }
        targetParent.appendChild(element);
      }
    },

    /**
     * Gets the header or an element inside it, if the selector is not empty
     * @param selector {String} css selector
     * @return {Element|null}
     */
    getHeader(selector) {
      if (this._headerFooterParent) {
        if (!selector) {
          return this._headerFooterParent.querySelector(':scope > header');
        } 
          const header = this._headerFooterParent.querySelector(':scope > header');
          if (header) {
            return header.querySelector(selector);
          }
      }
      return null;
    },

    /**
     * Append the given element to a footer inside the widget this component is a direct child of.
     * If the footer does not exist yet, it will be created.
     * Does nothing when this component is no direct child of a widget.
     * @param element {HTMLElement}
     */
    appendToFooter(element) {
      if (this._headerFooterParent) {
        let footer = this._headerFooterParent.querySelector(':scope > footer');
        if (!footer) {
          footer = document.createElement('footer');
          this._headerFooterParent.appendChild(footer);
        }
        footer.appendChild(element);
      }
    },

    /**
     * Gets the footer or an element inside it, if the selector is not empty
     * @param selector {String} css selector
     * @return {Element|null}
     */
    getFooter(selector) {
      if (this._headerFooterParent) {
        if (!selector) {
          return this._headerFooterParent.querySelector(':scope > footer');
        } 
          const footer = this._headerFooterParent.querySelector(':scope > footer');
          if (footer) {
            return footer.querySelector(selector);
          }
      }
      return null;
    },

    /**
     * Register hook function {Function(value: number) : number} that is called before the mapping gets applied.
     * It must return a number that is used as a new value for mapping.
     * @param callback {{(value: number) : number}}
     * @param context {object}
     */
    registerPreMappingHook(callback, context) {
      const exists = this._preMappingHooks.some(e => e[0] === callback);
      if (!exists) {
        this._preMappingHooks.push([callback, context || this]);
      }
    },

    /**
     * Unregister pre-mapping hook
     * @param callback {{(value: number) : number}}
     */
    unregisterPreMappingHook(callback) {
      this._preMappingHooks = this._preMappingHooks.filter(e => e[0] !== callback);
    },

    _mapValue(value) {
      for (const hookEntry of this._preMappingHooks) {
        value = hookEntry[0].call(hookEntry[1], value);
      }
      if (value !== null) {
        if (this._element.hasAttribute('mapping') && this._element.getAttribute('mapping')) {
          value = cv.Application.structureController.mapValue(this._element.getAttribute('mapping'), value, this._store);
        }
      }
      return value;
    },

    _formatValue(value) {
      if (value !== null && this._element.hasAttribute('format') && this._element.getAttribute('format')) {
        const format = this._element.getAttribute('format');
        if (value instanceof Date && !format.includes('%')) {
          if (!cv.ui.structure.tile.components.AbstractComponent.dateFormats[format]) {
            cv.ui.structure.tile.components.AbstractComponent.dateFormats[format] = new qx.util.format.DateFormat(format);
          }
          value = cv.ui.structure.tile.components.AbstractComponent.dateFormats[format].format(value);
        } else {
          value = cv.util.String.sprintf(
            format,
            value instanceof Date ? value.toLocaleString() : value);
        }
      }
      return value;
    },

    _getStyleClass(value) {
      if (this._element.hasAttribute('styling') && this._element.getAttribute('styling')) {
        return cv.Application.structureController.styleValue(this._element.getAttribute('styling'), value, this._store);
      }
      return undefined;
    },

    // property apply
    _applyValue(value) {
      if (this.isConnected()) {
        this._element.setAttribute('value', value || '');
        if (value !== undefined && value !== null) {
          this._element.setAttribute('data-value', String(value));
        } else {
          this._element.removeAttribute('data-value');
        }
        let mappedValue;
        if (this._valueMissing) {
          mappedValue = this._hasMissingMapping()
            ? this._mapValue('NULL')
            : cv.ui.structure.tile.components.AbstractComponent.MISSING_VALUE;
        } else {
          mappedValue = this._formatValue(this._mapValue(value));
        }
        this._updateValue(mappedValue, value);
        const styleClass = this._getStyleClass(this._valueMissing ? 'NULL' : value);
        if (styleClass !== undefined) {
          this.setStyleClass(styleClass);
        }
        this._syncTileState();
        this._syncCssValue(value);
      }
    },

    /**
     * @return {Boolean} true if the mapping of this component has an entry for missing values
     */
    _hasMissingMapping() {
      const mapping = this._element.getAttribute('mapping');
      return !!mapping && cv.Application.structureController.hasMappingEntry(mapping, 'NULL');
    },

    // needs to be implemented by inheriting classes
    _updateValue(mappedValue, value) {},

    // property apply
    _applyStyleClass(value, oldValue) {
      const classes = this._element.classList;
      if (oldValue && classes.contains(oldValue)) {
        classes.remove(oldValue);
      }
      if (value) {
        classes.add(value);
        this._element.setAttribute('data-state', value);
      } else {
        this._element.removeAttribute('data-state');
      }
      this._syncTileState();
    },

    /**
     * Propagate the normalized state of this component to the enclosing
     * <code>&lt;cv-tile&gt;</code> host so that whole-card effects work without
     * JavaScript. Only the primary child component of a tile is propagated;
     * nested components (e.g. icons inside a value) and popup contents are
     * ignored.
     */
    _syncTileState() {
      const tile = this._getTileParent();
      if (!tile || tile === this._element) {
        return;
      }
      if (this.isInPopup && this.isInPopup()) {
        return;
      }
      if (!this._isPrimaryTileChild(tile)) {
        return;
      }
      const attributes = ['data-state', 'data-value', 'data-pending', 'data-moving', 'data-error'];
      for (const name of attributes) {
        if (this._element.hasAttribute(name)) {
          tile.setAttribute(name, this._element.getAttribute(name));
        } else {
          tile.removeAttribute(name);
        }
      }
    },

    /**
     * @param tile {HTMLElement} the enclosing cv-tile
     * @return {Boolean} true if this component is the primary (outermost) child
     *   of the tile and not nested inside another component
     */
    _isPrimaryTileChild(tile) {
      let node = this._element.parentElement;
      while (node && node !== tile) {
        if (node._instance instanceof cv.ui.structure.tile.components.AbstractComponent) {
          return false;
        }
        node = node.parentElement;
      }
      return node === tile;
    },

    /**
     * Publish the numeric value as CSS custom properties so that designs can
     * style components based on their value.
     *
     * On the component element itself:
     * - <code>--cv-value</code>: the numeric value
     * - <code>--cv-min</code>, <code>--cv-max</code>: the numeric range, if the component has one
     * - <code>--cv-value-fraction</code>: the value scaled to 0..1 inside the range
     *
     * A component with a <code>css-value</code> attribute (e.g. <code>css-value="target"</code>)
     * additionally publishes these properties on its enclosing <code>&lt;cv-tile&gt;</code>
     * as <code>--cv-value-&lt;name&gt;</code>, <code>--cv-value-&lt;name&gt;-min</code>,
     * <code>--cv-value-&lt;name&gt;-max</code> and <code>--cv-value-&lt;name&gt;-fraction</code>.
     *
     * Properties without a value are removed.
     *
     * @param value {var} current value
     */
    _syncCssValue(value) {
      const numeric = this._valueMissing ? null : this.__toNumber(value);
      const range = this._getValueRange();
      const fraction = this.__toFraction(numeric, range);
      this.__setCssNumbers(this._element, {
        '--cv-value': numeric,
        '--cv-min': range ? range.min : null,
        '--cv-max': range ? range.max : null,
        '--cv-value-fraction': fraction
      });

      const key = this._element.getAttribute('css-value');
      const tile = key ? this._getTileParent() : null;
      if (tile && tile !== this._element && this._isPrimaryTileChild(tile)) {
        const prefix = `--cv-value-${key}`;
        this.__setCssNumbers(tile, {
          [prefix]: numeric,
          [`${prefix}-min`]: range ? range.min : null,
          [`${prefix}-max`]: range ? range.max : null,
          [`${prefix}-fraction`]: fraction
        });
      }
    },

    /**
     * @return {{min: Number|null, max: Number|null}|null} numeric range of this component, if it has one
     */
    _getValueRange() {
      if (qx.Class.hasProperty(this.constructor, 'min') && qx.Class.hasProperty(this.constructor, 'max')) {
        return {
          min: this.__toNumber(this.getMin()),
          max: this.__toNumber(this.getMax())
        };
      }
      return null;
    },

    /**
     * @param value {var} any value
     * @return {Number|null} finite number or null
     */
    __toNumber(value) {
      if (typeof value === 'number') {
        return Number.isFinite(value) ? value : null;
      }
      if (typeof value === 'string' && value.trim() !== '') {
        const number = Number(value);
        return Number.isFinite(number) ? number : null;
      }
      return null;
    },

    /**
     * @param value {Number|null} numeric value
     * @param range {{min: Number|null, max: Number|null}|null} numeric range
     * @return {Number|null} value scaled to 0..1 inside the range
     */
    __toFraction(value, range) {
      if (value === null || !range || range.min === null || range.max === null || range.max <= range.min) {
        return null;
      }
      const fraction = (value - range.min) / (range.max - range.min);
      return Math.round(Math.max(0, Math.min(1, fraction)) * 10000) / 10000;
    },

    /**
     * @param element {Element} element that receives the custom properties
     * @param properties {Object} map of CSS custom property names to numeric values
     */
    __setCssNumbers(element, properties) {
      const style = element.style;
      for (const [name, value] of Object.entries(properties)) {
        if (value === null || value === undefined || !Number.isFinite(value)) {
          style.removeProperty(name);
        } else {
          style.setProperty(name, String(value));
        }
      }
    },

    _applyEnabled(value) {
      let blocker = this._element.querySelector(':scope > .blocker');
      if (!blocker) {
        blocker = document.createElement('div');
        blocker.classList.add('blocker');
        this._element.appendChild(blocker);
        blocker.addEventListener('click', ev => {
          ev.preventDefault();
          ev.stopPropagation();
        });
        blocker.addEventListener('pointerdown', ev => {
          ev.preventDefault();
          ev.stopPropagation();
        });
        blocker.addEventListener('pointerup', ev => {
          ev.preventDefault();
          ev.stopPropagation();
        });
      }
      this._element.setAttribute('disabled', value === false ? 'true' : 'false');

      blocker.style.display = value === true ? 'none' : 'block';
    },

    _applyVisibility(value, oldValue) {
      const target = this.isWidget() ? this._element.parentElement : this._element;
      if (oldValue === 'hidden') {
        target.style.opacity = '1.0';
      }
      switch (value) {
        case 'visible':
          target.style.display = null;
          break;

        case 'hidden':
          target.style.opacity = '0';
          break;

        case 'excluded':
          target.style.display = 'none';
          break;
      }
    },

    /**
     * Handles the incoming data from the backend for this widget
     *
     * @param ev {CustomEvent} stateUpdate event fired from a cv-address component
     * @return {Boolean} true of the update has been handled
     */
    onStateUpdate(ev) {
      // noinspection EqualityComparisonWithCoercionJS
      const active = ev.detail.addressValue === null ? !!ev.detail.state : ev.detail.addressValue == ev.detail.state;
      switch (ev.detail.target) {
        case 'enabled':
          this.setEnabled(active);
          ev.stopPropagation();
          return true;

        case 'show-exclude':
          this.setVisibility(active ? 'visible' : 'excluded');
          ev.stopPropagation();
          return true;

        case 'show-hide':
          this.setVisibility(active ? 'visible' : 'hidden');
          ev.stopPropagation();
          return true;

        case 'styling': {
          let styling = '';
          if (ev.detail.targetConfig && ev.detail.targetConfig.length > 0) {
            // use address styling if available
            styling = ev.detail.targetConfig[0];
          } else if (this._element.hasAttribute('styling') && this._element.getAttribute('styling')) {
            // fallback to element styling
            styling = this._element.getAttribute('styling');
          }
          const styleClass = cv.Application.structureController.styleValue(styling, ev.detail.state);
          this.setStyleClass(styleClass);
          ev.stopPropagation();
          return true;
        }

        case 'store':
          // use targetConfig as store key if available, address as fallback
          this._store.set(ev.detail.targetConfig && ev.detail.targetConfig.length === 1 ? ev.detail.targetConfig[0] : ev.detail.address, ev.detail.state);
          ev.stopPropagation();
          return true;

        case '': {
          // only for numbers, and not when the address has already mapped the state to something else
          const missing = this._showMissingValue && !!ev.detail.missing && !!ev.detail.numeric && !ev.detail.mapping;
          // a missing number is decoded to 0, so the value might be the same although the appearance changes
          const forceUpdate = missing !== this._valueMissing && this.getValue() === ev.detail.state;
          this._valueMissing = missing;
          if (forceUpdate) {
            this._applyValue(ev.detail.state);
          } else {
            this.setValue(ev.detail.state);
          }
          if (typeof this.confirmCommand === 'function') {
            this.confirmCommand();
          }
          ev.stopPropagation();
          return true;
        }
      }

      return false;
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    if (typeof this._stopAckTimer === 'function') {
      this._stopAckTimer();
    }
    this._writeAddresses = null;
    this._readAddresses = null;
    this._headerFooterParent = null;
    this._store.clear();
    qx.core.Init.getApplication().removeListener('changeMobile', this.__updateAttributes, this);
  }
});
