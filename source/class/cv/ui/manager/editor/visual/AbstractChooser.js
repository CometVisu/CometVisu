/* AbstractChooser.js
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
 * Popup with a search field and a list of values the user can choose from.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.AbstractChooser', {
  extend: qx.ui.popup.Popup,
  type: 'abstract',

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super(new qx.ui.layout.VBox(6));
    this.set({ padding: 8, width: 380, height: 420, position: 'left-top', offset: 4 });
    this._createChildControl('search');
    this._createChildControl('message');
    this._createChildControl('list');
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** Data is a map with the key value, and optionally more information */
    select: 'qx.event.type.Data'
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __openCounter: 0,
    __failed: false,

    /**
     * @return {Promise<Map[]>} everything that can be selected, maps with the keys value and text (used for the search)
     */
    _loadItems() {
      throw new Error('Abstract method call: _loadItems');
    },

    /**
     * Show these items
     * @param items {Map[]}
     */
    _showItems(items) {
      throw new Error('Abstract method call: _showItems');
    },

    /**
     * Open this popup next to a widget
     * @param widget {qx.ui.core.Widget}
     */
    async open(widget) {
      const id = ++this.__openCounter;
      const search = this.getChildControl('search');
      search.resetValue();
      this._items = [];
      this._showMessage(this.tr('Loading...'));
      this.placeToWidget(widget, true);
      this.show();
      search.focus();
      let items = [];
      let failed = false;
      try {
        items = await this._loadItems();
      } catch (e) {
        this.error(e);
        failed = true;
      }
      if (id === this.__openCounter && !this.isDisposed()) {
        this._items = items;
        this.__failed = failed;
        this._filter();
      }
    },

    /**
     * @param text {String} what the user is looking for, all words must be contained
     * @return {Map[]}
     */
    _find(text) {
      const words = (text || '').toLowerCase().split(/\s+/).filter(word => word);
      return this._items.filter(item => words.every(word => item.text.includes(word)));
    },

    _filter() {
      const found = this._find(this.getChildControl('search').getValue());
      this._found = found;
      if (found.length > 0) {
        this.getChildControl('message').exclude();
        this.getChildControl('list').show();
        this._showItems(found);
      } else {
        this._showMessage(
          this._items.length > 0
            ? this.tr('Nothing found.')
            : this.__failed
              ? this._getErrorMessage()
              : this._getEmptyMessage()
        );
      }
    },

    _getEmptyMessage() {
      return this.tr('There is nothing to choose from.');
    },

    _getErrorMessage() {
      return this.tr('The list could not be loaded.');
    },

    _showMessage(message) {
      this.getChildControl('message').set({ value: message, visibility: 'visible' });
      this.getChildControl('list').exclude();
    },

    _select(item) {
      if (item) {
        this.hide();
        this.fireDataEvent('select', item);
      }
    },

    _onKeyPress(ev) {
      switch (ev.getKeyIdentifier()) {
        case 'Enter':
          // the search is the only field here, so the best match is wanted
          this._select(this._found && this._found[0]);
          ev.stop();
          break;
        case 'Escape':
          this.hide();
          ev.stop();
          break;
      }
    },

    // overridden
    _createChildControlImpl(id) {
      let control;
      switch (id) {
        case 'search':
          control = new qx.ui.form.TextField();
          control.set({ placeholder: this.tr('Search'), liveUpdate: true });
          control.addListener('changeValue', this._filter, this);
          control.addListener('keypress', this._onKeyPress, this);
          this._add(control);
          break;

        case 'message':
          control = new qx.ui.basic.Label();
          control.set({ rich: true, padding: 10 });
          this._add(control);
          break;
      }
      return control || super._createChildControlImpl(id);
    }
  }
});
