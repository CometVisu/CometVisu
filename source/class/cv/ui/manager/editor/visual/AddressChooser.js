/* AddressChooser.js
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
 * Shows the addresses (e.g. group addresses or items) the backend knows
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.AddressChooser', {
  extend: cv.ui.manager.editor.visual.AbstractChooser,

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    /**
     * Function that returns (a promise for) the client of the backend that is asked for its addresses. The default
     * backend of the manager is used without it. A property must not contain the promise itself, it would keep its old
     * value until that is resolved.
     */
    clientProvider: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Function that returns (a promise for) the list that is shown instead of the addresses, maps with the keys label and
     * value
     */
    optionsProvider: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Function that returns true for the values that can be used, default are all
     */
    filter: {
      check: 'Function',
      nullable: true,
      init: null
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    // overridden
    async _loadItems() {
      const [data, things] = await this.__loadOptions();
      const filter = this.getFilter();
      const options = data || [];
      const groups = Object.assign({}, Array.isArray(options) ? { '': options } : options, things);
      const items = [];
      for (const [group, addresses] of Object.entries(groups)) {
        for (const { label, value, hints } of filter ? addresses.filter(option => filter(option.value)) : addresses) {
          items.push({ value, label, group, hints, text: [label, value, group].join(' ').toLowerCase() });
        }
      }
      return items;
    },

    async __loadOptions() {
      const getOptions = this.getOptionsProvider();
      if (getOptions) {
        return [await getOptions(), {}];
      }
      const getClient = this.getClientProvider();
      const client = getClient ? await getClient() : null;
      const { Provider } = cv.ui.manager.editor.data;
      return Promise.all([Provider.get('address@#text', client).data, Provider.getInstance().getThings(client)]);
    },

    // overridden
    _getEmptyMessage() {
      if (this.getOptionsProvider()) {
        return this.tr('There is nothing to choose from. You can enter the name directly into the field.');
      }
      return this.tr(
        'The backend does not provide a list of addresses. You can enter the address directly into the field.'
      );
    },

    // overridden
    _showItems(items) {
      const list = this.getChildControl('list');
      const rows = [];
      let lastGroup = '';
      for (const item of items) {
        if (item.group !== lastGroup) {
          lastGroup = item.group;
          const row = new cv.ui.manager.form.Option(item.group);
          row.setType('group');
          rows.push(row);
        }
        const row = new cv.ui.manager.form.Option(
          item.label && item.label !== item.value ? `${item.label} (${item.value})` : item.value
        );
        row.setUserData('item', item);
        rows.push(row);
      }
      const old = list.getModel();
      this.__updating = true;
      list.setModel(new qx.data.Array(rows));
      list.getSelection().removeAll();
      this.__updating = false;
      if (old) {
        old.forEach(row => row.dispose());
        old.dispose();
      }
    },

    _onChangeSelection() {
      const row = this.getChildControl('list').getSelection().getItem(0);
      if (row && !this.__updating && row.getUserData('item')) {
        this._select(row.getUserData('item'));
      }
    },

    // overridden
    _createChildControlImpl(id) {
      let control;
      switch (id) {
        case 'list':
          control = new qx.ui.list.List();
          control.set({ labelPath: 'label', selectionMode: 'single', itemHeight: 28 });
          control.setDelegate({
            bindItem(controller, item, index) {
              controller.bindProperty('label', 'label', null, item, index);
              controller.bindProperty(
                'type',
                'appearance',
                { converter: type => (type === 'group' ? 'optiongroup' : 'listitem') },
                item,
                index
              );
              controller.bindProperty('type', 'enabled', { converter: type => type !== 'group' }, item, index);
            }
          });
          control.getSelection().addListener('change', this._onChangeSelection, this);
          this._add(control, { flex: 1 });
          break;
      }
      return control || super._createChildControlImpl(id);
    }
  }
});
