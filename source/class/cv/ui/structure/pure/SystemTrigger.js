/* SystemTrigger.js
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
 * Invisible bridge between a backend address (e.g. a KNX group address) and a
 * system target.
 *
 * It lets a group address switch the design, the light/dark theme or the
 * current page. The incoming value can either be the plain name (e.g.
 * "metal") or a number that is mapped to a name through the
 * <code>select</code> attribute (e.g. select="pure,metal,discreet" maps
 * 0 to pure, 1 to metal and 2 to discreet). Changes of the target made
 * elsewhere in the UI are sent back to the address (as the mapped number if
 * <code>select</code> is set).
 */
qx.Class.define('cv.ui.structure.pure.SystemTrigger', {
  extend: cv.ui.structure.pure.AbstractWidget,
  include: [cv.ui.common.BasicUpdate, cv.ui.common.Operate],

  /*
  ******************************************************
    PROPERTIES
  ******************************************************
  */
  properties: {
    /**
     * System target that is controlled: the design, the light/dark theme or
     * the current page.
     */
    target: {
      check: ['design', 'theme', 'page'],
      init: 'design'
    },

    /**
     * Optional comma separated list of names. When set, the numeric address
     * value is used as index into this list, and a name is sent back as its
     * index.
     */
    select: {
      check: 'String',
      nullable: true,
      init: null
    },

    /**
     * Optional comma separated list of client ID patterns. When set, the
     * element only acts on clients whose ID matches one of the patterns.
     * Patterns support "*" (any number of characters) and "?" (one
     * character), e.g. "visu-*" or "visu-?".
     */
    whitelist: {
      check: 'String',
      nullable: true,
      init: null
    },

    /**
     * Optional comma separated list of client ID patterns. Clients whose ID
     * matches one of these patterns never act, regardless of the whitelist.
     */
    blacklist: {
      check: 'String',
      nullable: true,
      init: null
    },

    /**
     * Optional trigger value. When set, the action is only performed when the
     * decoded address value equals this value (booleans are compared as 1/0).
     */
    triggerValue: {
      check: 'String',
      nullable: true,
      init: null
    }
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    /** last value we applied to / received from the target */
    __lastTargetValue: null,

    // overridden: the element is invisible
    getDomString() {
      return '<div class="widget systemtrigger" style="display:none"></div>';
    },

    // overridden
    _onDomReady() {
      if (this.$$domReady) {
        // do not add the listeners twice
        return;
      }
      super._onDomReady();

      if (!this._isClientAllowed()) {
        return;
      }

      // Subscribe manually instead of using the Update mixin: for a single
      // select entry the mere arrival of a real bus message triggers the
      // action, so the value cached at startup (getState) must be ignored.
      const model = cv.data.Model.getInstance();
      const addresses = this.getAddress() || {};
      Object.getOwnPropertyNames(addresses).forEach(address => {
        const settings = addresses[address];
        if (!cv.data.Model.isReadAddress(settings)) {
          return;
        }
        if (this._shouldApplyCachedValue()) {
          const state = model.getState(address);
          if (state !== undefined) {
            this._update(address, state);
          }
        }
        model.addUpdateListener(address, this._update, this, settings.backendType);
      }, this);

      if (this.getTarget() === 'theme') {
        model.addUpdateListener('theme', this.__onThemeChange, this, 'system');
      } else if (this.getTarget() === 'page') {
        qx.event.message.Bus.subscribe('path.pageChanged', this.__onPageChange, this);
      }
    },

    /**
     * Whether the value cached in the model may be applied on startup. With a
     * single select entry only a real bus message should trigger the action,
     * so the cached value must be ignored.
     *
     * @return {Boolean} true when the cached value may be applied
     */
    _shouldApplyCachedValue() {
      return this.__getSelectOptions().length !== 1;
    },

    /**
     * Check whether the current client is allowed to act. When a whitelist is
     * set only matching clients act, blacklisted clients never act.
     *
     * @return {Boolean} true when this client may act
     */
    _isClientAllowed() {
      const clientID = cv.Config.clientID;
      const blacklist = this.__getPatterns('blacklist');
      if (clientID !== null && clientID !== undefined && blacklist.length && this.__matchesAny(clientID, blacklist)) {
        return false;
      }
      const whitelist = this.__getPatterns('whitelist');
      if (whitelist.length) {
        return clientID !== null && clientID !== undefined && this.__matchesAny(clientID, whitelist);
      }
      return true;
    },

    /**
     * Split a comma separated pattern list.
     * @param property {String} "whitelist" or "blacklist"
     * @return {String[]} the patterns
     */
    __getPatterns(property) {
      const value = property === 'whitelist' ? this.getWhitelist() : this.getBlacklist();
      return value
        ? value
            .split(',')
            .map(item => item.trim())
            .filter(item => item !== '')
        : [];
    },

    /**
     * Test the client ID against the patterns.
     * "*" matches any number of characters, "?" matches a single character.
     *
     * @param clientID {String} the client ID
     * @param patterns {String[]} patterns to test
     * @return {Boolean} true when at least one pattern matches
     */
    __matchesAny(clientID, patterns) {
      return patterns.some(pattern => this.__patternToRegExp(pattern).test(clientID));
    },

    /**
     * Convert a simple placeholder pattern into a RegExp.
     * @param pattern {String} pattern with "*" and "?" placeholders
     * @return {RegExp} the compiled expression
     */
    __patternToRegExp(pattern) {
      const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');
      return new RegExp('^' + escaped.replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
    },

    /**
     * Parse the select list into an array of names.
     * @return {String[]} the select options
     */
    __getSelectOptions() {
      const select = this.getSelect();
      return select
        ? select
            .split(',')
            .map(item => item.trim())
            .filter(item => item !== '')
        : [];
    },

    /**
     * Convert an incoming address value to the value used for the target.
     * Numbers are used as index into the select list (when present), all
     * other values are used as plain names.
     *
     * @param raw {var} decoded address value
     * @return {String|null} the target value or null when it cannot be mapped
     */
    __toTargetValue(raw) {
      if (raw === null || raw === undefined) {
        return null;
      }
      const options = this.__getSelectOptions();
      if (options.length === 1) {
        // Single entry: the content is irrelevant, every real bus message
        // triggers this entry.
        return options[0];
      }
      if (options.length > 1) {
        let index = NaN;
        if (typeof raw === 'boolean') {
          // DPT:1.001 and similar: true == 1, false == 0
          index = raw ? 1 : 0;
        } else if (typeof raw === 'number') {
          index = raw;
        } else {
          const text = String(raw).trim();
          if (/^(true|false)$/i.test(text)) {
            index = text.toLowerCase() === 'true' ? 1 : 0;
          } else if (/^-?\d+$/.test(text)) {
            index = parseInt(text, 10);
          }
        }
        if (!Number.isNaN(index)) {
          return options[index] !== undefined ? options[index] : null;
        }
      }
      return String(raw);
    },

    /**
     * Check an incoming value against the optional trigger value.
     * @param raw {var} decoded address value
     * @return {Boolean} true when the value may trigger the action
     */
    __matchesTriggerValue(raw) {
      const expected = this.getTriggerValue();
      if (expected === null || expected === undefined || expected === '') {
        return true;
      }
      const actual = typeof raw === 'boolean' ? (raw ? '1' : '0') : String(raw);
      return actual === String(expected);
    },

    // overridden
    _update(address, data) {
      if (!this._isClientAllowed()) {
        return;
      }
      const raw = this.applyTransform(address, data);
      if (!this.__matchesTriggerValue(raw)) {
        return;
      }
      const value = this.__toTargetValue(raw);
      if (value === null || value === undefined || value === '') {
        return;
      }
      this.__applyTarget(value);
    },

    /**
     * Apply a value to the configured system target.
     * @param value {String} target value
     */
    __applyTarget(value) {
      value = String(value);
      this.__lastTargetValue = value;
      const system = cv.io.BackendConnections.getClient('system');
      if (!system) {
        return;
      }
      if (this.getTarget() === 'page') {
        system.write('nav:current-page', value);
      } else {
        system.write(this.getTarget(), value);
      }
    },

    /**
     * Send a target change back to the address (mapped to its index when a
     * select list is configured).
     * @param value {String} target value
     */
    __sendToAddress(value) {
      if (!this._isClientAllowed()) {
        return;
      }
      value = String(value);
      let out = value;
      const options = this.__getSelectOptions();
      if (options.length) {
        const index = options.indexOf(value);
        if (index === -1) {
          return;
        }
        out = index;
      }
      this.__lastTargetValue = value;
      this.sendToBackend(out, address => cv.data.Model.isWriteAddress(address));
    },

    __onThemeChange(address, theme) {
      if (theme === this.__lastTargetValue) {
        return;
      }
      this.__sendToAddress(theme);
    },

    __onPageChange(ev) {
      const page = ev.getData();
      const { name } = cv.data.Model.getInstance().getWidgetData(page);
      // pages can be configured by their path and by their name
      if ([page, name].includes(this.__lastTargetValue)) {
        return;
      }
      this.__sendToAddress(this.__getSelectOptions().includes(name) ? name : page);
    }
  },

  /*
  ******************************************************
    DESTRUCTOR
  ******************************************************
  */
  destruct() {
    const model = cv.data.Model.getInstance();
    const addresses = this.getAddress() || {};
    Object.getOwnPropertyNames(addresses).forEach(address => {
      model.removeUpdateListener(address, this._update, this, addresses[address].backendType);
    });
    model.removeUpdateListener('theme', this.__onThemeChange, this, 'system');
    qx.event.message.Bus.unsubscribe('path.pageChanged', this.__onPageChange, this);
  },

  defer(statics) {
    cv.ui.structure.WidgetFactory.registerClass('systemtrigger', statics);
  }
});
