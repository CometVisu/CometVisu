/* EntryList.js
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
 * Table with the entries of a mapping or styling. It does not change anything itself, that is done by the owner when it
 * receives one of the events.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.EntryList', {
  extend: qx.ui.core.Widget,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  /**
   * @param isStyling {Boolean} true if the values have a style instead of a text or icon
   */
  construct(isStyling) {
    super();
    this._setLayout(new qx.ui.layout.VBox(4));
    this.__isStyling = isStyling;
    this.__rows = [];
    this.__menus = [];
    this._createChildControl('header');
    this._createChildControl('rows');
    this._createChildControl('add');
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** The user has entered something, data is a map with the keys index, key, text and widget */
    commit: 'qx.event.type.Data',

    /** Data is the kind of the new entry */
    add: 'qx.event.type.Data',

    /** Data is the index of the entry */
    remove: 'qx.event.type.Data',

    /** The user wants to choose an icon, data is a map with the keys index and widget */
    chooseIcon: 'qx.event.type.Data'
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    CONDITION_WIDTH: 104,

    KINDS: {
      value: qx.locale.Manager.tr('Value'),
      range: qx.locale.Manager.tr('Range of values'),
      empty: qx.locale.Manager.tr('No value'),
      other: qx.locale.Manager.tr('All other values'),
      formula: qx.locale.Manager.tr('Formula')
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __isStyling: false,
    __rows: null,
    __signature: null,
    __updating: false,
    __menus: null,
    __focusLast: false,
    // index and kind of the entry the user has just added
    __added: -1,
    __addedKind: null,

    /**
     * Show the current entries
     * @param entries {Map[]} see {@link cv.ui.manager.editor.visual.MetaFields#getEntries}
     * @param addable {String[]} kinds of entries that can be added
     */
    update(entries, addable) {
      this.__updating = true;
      // the rows stay the same if only the values have changed, otherwise the focus would be lost
      const signature = JSON.stringify([entries.map(({ kind, simple }) => [kind, simple]), addable]);
      if (signature !== this.__signature) {
        this.__signature = signature;
        this._rebuild(entries, addable);
      }
      entries.forEach((entry, index) => {
        const row = this.__rows[index];
        for (const [key, textField] of Object.entries(row.textFields)) {
          textField.set({ value: entry[key], valid: true, invalidMessage: '' });
        }
        if (row.iconButton) {
          const html = cv.ui.manager.editor.visual.IconChooser.getHtml(entry.content, 18);
          row.iconButton.set({ label: html || null, show: html ? 'label' : 'icon' });
        }
      });
      this.__updating = false;
      if (this.__focusLast) {
        this.__focusLast = false;
        this.focusRow(this.__added);
      }
    },

    /**
     * Apply everything the user has typed
     */
    flush() {
      this.__rows.forEach(({ textFields }, index) => {
        for (const [key, textField] of Object.entries(textFields)) {
          this._commit(index, key, textField);
        }
      });
    },

    /**
     * @param index {Number}
     * @return {Map|undefined} with the keys textFields, iconButton and styleButton
     */
    getRow(index) {
      return this.__rows[index];
    },

    /**
     * @param index {Number}
     */
    focusRow(index) {
      const row = this.__rows[index];
      const [textField] = row ? Object.values(row.textFields) : [];
      if (textField) {
        textField.focus();
        textField.selectAllText();
      }
    },

    _commit(index, key, textField) {
      if (!this.__updating) {
        this.fireDataEvent('commit', { index, key, text: (textField.getValue() || '').trim(), widget: textField });
      }
    },

    _rebuild(entries, addable) {
      const old = this.__rows.length;
      const rows = this.getChildControl('rows');
      this._destroyMenus();
      rows.removeAll().forEach(row => row.destroy());
      this.__rows = entries.map((entry, index) => {
        const row = this._createRow(entry, index);
        rows.add(row.widget);
        return row;
      });
      this.getChildControl('header').setVisibility(entries.length > 0 ? 'visible' : 'excluded');
      if (entries.length !== old + 1) {
        this.__focusLast = false;
      } else {
        // the one for all other values stays the last one
        const last = entries.length - 1;
        this.__added = last > 0 && entries[last].kind === 'other' && this.__addedKind !== 'other' ? last - 1 : last;
      }

      const menu = new qx.ui.menu.Menu();
      for (const kind of addable) {
        if (kind === 'formula') {
          menu.addSeparator();
        }
        const item = new qx.ui.menu.Button(cv.ui.manager.editor.visual.EntryList.KINDS[kind].translate());
        item.setUserData('kind', kind);
        item.addListener('execute', () => this.add(kind));
        menu.add(item);
      }
      this.getChildControl('add').setMenu(menu);
      this.__menus.push(menu);
    },

    /**
     * @param kind {String} one of the KINDS
     */
    add(kind) {
      this.__focusLast = kind !== 'formula';
      this.__addedKind = kind;
      this.fireDataEvent('add', kind);
    },

    _createTextField(index, key) {
      const textField = new qx.ui.form.TextField();
      textField.setMinWidth(0);
      textField.addListener('changeValue', () => this._commit(index, key, textField));
      return textField;
    },

    _createRow({ kind, simple, content }, index) {
      const { EntryList } = cv.ui.manager.editor.visual;
      const widget = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const row = { widget, textFields: {} };

      const condition = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      condition.set({ width: EntryList.CONDITION_WIDTH, allowGrowX: false, allowShrinkX: false });
      switch (kind) {
        case 'value':
          row.textFields.value = this._createTextField(index, 'value');
          condition.add(row.textFields.value, { flex: 1 });
          break;
        case 'range': {
          row.textFields.min = this._createTextField(index, 'min');
          row.textFields.max = this._createTextField(index, 'max');
          row.textFields.min.setToolTipText(this.tr('Lowest value of the range'));
          row.textFields.max.set({ placeholder: '∞', toolTipText: this.tr('Highest value of the range') });
          const to = new qx.ui.basic.Label('–');
          to.setAlignY('middle');
          condition.add(row.textFields.min, { flex: 1 });
          condition.add(to);
          condition.add(row.textFields.max, { flex: 1 });
          break;
        }
        default: {
          const label = new qx.ui.basic.Label(EntryList.KINDS[kind].translate());
          label.setAlignY('middle');
          condition.add(label);
          break;
        }
      }
      widget.add(condition);

      if (simple) {
        row.textFields.content = this._createTextField(index, 'content');
        widget.add(row.textFields.content, { flex: 1 });
        if (this.__isStyling) {
          row.styleButton = this._createStyleButton(index);
          widget.add(row.styleButton);
        } else {
          row.iconButton = this._createSmallButton('image_search', this.tr('Choose an icon...'), () =>
            this.fireDataEvent('chooseIcon', { index, widget: row.iconButton })
          );
          row.iconButton.setRich(true);
          widget.add(row.iconButton);
        }
      } else {
        const label = new qx.ui.basic.Label(content);
        label.set({ alignY: 'middle', allowGrowX: true, minWidth: 0 });
        label.setToolTipText(this.tr('This content can only be changed in the source code.'));
        widget.add(label, { flex: 1 });
      }
      widget.add(this._createSmallButton('delete', this.tr('Remove'), () => this.fireDataEvent('remove', index)));
      return row;
    },

    _createStyleButton(index) {
      const menu = new qx.ui.menu.Menu();
      for (const [name, color] of Object.entries(cv.ui.manager.editor.visual.MetaFields.STYLES)) {
        const item = new qx.ui.menu.Button(
          '<span style="display:inline-block;width:12px;height:12px;margin-right:8px;vertical-align:middle;' +
            `border:1px solid #888;background-color:${color || 'transparent'}"></span>${name}`
        );
        item.getChildControl('label').setRich(true);
        item.addListener('execute', () => this.getRow(index).textFields.content.setValue(name));
        menu.add(item);
      }
      this.__menus.push(menu);
      const button = new qx.ui.form.MenuButton(null, cv.theme.dark.Images.getIcon('palette', 18), menu);
      button.set({ padding: 4, minWidth: 0, toolTipText: this.tr('Choose a color') });
      return button;
    },

    _createSmallButton(icon, toolTip, callback) {
      const button = new qx.ui.form.Button(null, cv.theme.dark.Images.getIcon(icon, 18));
      button.set({ padding: 4, minWidth: 0, toolTipText: toolTip });
      button.addListener('execute', callback);
      return button;
    },

    // menus are not children of this widget
    _destroyMenus() {
      this.__menus.forEach(menu => menu.destroy());
      this.__menus = [];
    },

    // overridden
    _createChildControlImpl(id) {
      let control;
      switch (id) {
        case 'header': {
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
          const condition = new qx.ui.basic.Label(this.tr('Value'));
          condition.set({ width: cv.ui.manager.editor.visual.EntryList.CONDITION_WIDTH, font: 'small' });
          const content = new qx.ui.basic.Label(this.__isStyling ? this.tr('Color') : this.tr('Text or icon'));
          content.setFont('small');
          control.add(condition);
          control.add(content, { flex: 1 });
          this._add(control);
          break;
        }

        case 'rows':
          control = new qx.ui.container.Composite(new qx.ui.layout.VBox(4));
          this._add(control);
          break;

        case 'add':
          control = new qx.ui.form.MenuButton(this.tr('Add'), cv.theme.dark.Images.getIcon('add', 18));
          control.setIconPosition('left');
          control.setAlignX('left');
          this._add(control);
          break;
      }
      return control || super._createChildControlImpl(id);
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this._destroyMenus();
    this.__rows = null;
  }
});
