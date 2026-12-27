/* ReferenceEditor.js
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
 * Selects the mapping or styling of a widget, changes its entries or creates a new one. It works with a copy, the
 * config is not changed. Used by the wizards, see {@link cv.ui.manager.editor.visual.FeatureWizard}.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.ReferenceEditor', {
  extend: qx.ui.core.Widget,
  include: cv.ui.manager.editor.visual.MInputs,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  /**
   * @param options {Map} with these keys:
   *  <li>type: cv-mapping or cv-styling</li>
   *  <li>doc: the config</li>
   *  <li>schemaElement: schema of the mapping or styling</li>
   *  <li>reference: the current one, see {@link cv.ui.manager.editor.visual.Features}</li>
   *  <li>own: where the widget refers to it, a map with the keys node and attribute</li>
   *  <li>names: names that can be selected</li>
   *  <li>emptyLabel: text for no mapping or styling, it has to be selected if there is none</li>
   *  <li>createNode: function that returns the element for a new one</li>
   *  <li>withoutIcons, results: see {@link cv.ui.manager.editor.visual.EntryList}</li>
   */
  construct(options) {
    super();
    this._setLayout(new qx.ui.layout.VBox(6));
    this.__options = options;
    this.__reference = options.reference;
    this.__invalid = new Map();
    ['select', 'name', 'entries', 'hint', 'scope'].forEach(id => this._createChildControl(id));
    this._load();
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** Something has been changed, data is the new reference */
    change: 'qx.event.type.Data',

    /** The user wants to choose an icon, data is a map with the keys widget and callback (gets the name of the icon) */
    chooseIcon: 'qx.event.type.Data'
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    NEW: '#new',
    MAX_LIST_HEIGHT: 190
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __options: null,
    __reference: null,
    // copy that is edited, null if nothing or an unknown one is selected
    __element: null,
    // the entries as they are in the config, null for a new mapping or styling
    __original: null,
    // number of other widgets that use it
    __others: 0,
    // text fields with an error => what the user wanted to change there
    __invalid: null,
    __select: null,
    __updating: false,

    /**
     * @return {Map} see {@link cv.ui.manager.editor.visual.Features}
     */
    getReference() {
      return this.__reference;
    },

    /**
     * @return {Boolean} false if something has to be corrected
     */
    isValid() {
      return this.__invalid.size === 0;
    },

    /**
     * @return {Boolean} true if this reference is a new mapping or styling, or becomes one because it is a copy
     */
    _isNew() {
      const { node, scope } = this.__reference;
      return !!node && scope === 'new';
    },

    _findNode(name) {
      const { doc, type } = this.__options;
      return cv.ui.manager.editor.visual.MetaFields.getAll(doc, [type]).find(
        node => node.getAttribute('name') === name
      );
    },

    /**
     * @param name {String} name of an existing one, NEW, or an empty text
     */
    _select(name) {
      const { MetaFields, ReferenceEditor } = cv.ui.manager.editor.visual;
      const { createNode, doc, type } = this.__options;
      if (name === ReferenceEditor.NEW) {
        const node = createNode();
        const newName = MetaFields.getUniqueName(doc, type, node.getAttribute('name'));
        this.__reference = { name: newName, node, scope: 'new' };
      } else {
        this.__reference = { name };
      }
      this._load();
      this.fireDataEvent('change', this.__reference);
    },

    // Show the current reference
    _load() {
      const { Features } = cv.ui.manager.editor.visual;
      const { doc, own, schemaElement, type } = this.__options;
      const { name, node } = this.__reference;
      this.__invalid.clear();
      this._disposeElement();
      // a changed copy might have another name than the original one
      const existing = this._findNode(this.__reference.source || name);
      this.__original = existing ? this._getContent(existing) : null;
      this.__others = existing ? Features.getOtherUsers(doc, type, existing.getAttribute('name'), own) : 0;
      if (node || existing) {
        const copy = document.implementation.createDocument(null, null);
        copy.appendChild(copy.importNode(node || existing, true));
        this.__element = new cv.ui.manager.model.XmlElement(copy.documentElement, schemaElement);
        this.__element.load();
      }
      this._update();
    },

    _getContent(node) {
      return Array.from(node.children)
        .map(child => child.outerHTML)
        .join('');
    },

    _getField(id) {
      return cv.ui.manager.editor.visual.MetaFields.getFields(this.__element).find(field => field.id === id);
    },

    /**
     * Show everything that depends on the reference
     * @param keepList {Boolean?} true while the user is typing in the list
     */
    _update(keepList) {
      const { ReferenceEditor } = cv.ui.manager.editor.visual;
      const { name, node, source } = this.__reference;
      this.__updating = true;
      this.__select.update(this._isNew() && !source ? ReferenceEditor.NEW : source || name);
      const entries = this.getChildControl('entries');
      const field = this.__element ? this._getField('entries') : null;
      const hasFormula = !!this.__element && !!this._getField('formula');
      if (field && !keepList) {
        const addable = field.addable.filter(kind => kind !== 'formula');
        this.getChildControl('list').update(field.value, addable);
      }
      // the formula is only used if there is no entry for a value, so both can be there
      entries.setVisibility(field && (!hasFormula || field.value.length > 0) ? 'visible' : 'excluded');
      let hint = '';
      if (hasFormula) {
        hint = this.tr('The result is calculated with a formula. It can be changed in the settings of the visu.');
      } else if (!field && name) {
        hint = this.tr('This one is not part of the config, it cannot be changed here.');
      }
      this.getChildControl('hint').set({ value: hint, visibility: hint ? 'visible' : 'excluded' });
      const isNew = this._isNew();
      this.getChildControl('name').setVisibility(isNew ? 'visible' : 'excluded');
      const nameField = this.getChildControl('name-field');
      if (isNew && (nameField.getValue() || '').trim() !== name) {
        nameField.setValue(name);
      }
      // only a question if there is something that could change for the others
      const scope = this.getChildControl('scope');
      const needsScope = !!node && !!this.__original && this.__others > 0;
      scope.setVisibility(needsScope ? 'visible' : 'excluded');
      if (needsScope) {
        this.getChildControl('scope-label').setValue(
          this.trn(
            'It is also used in one other place.',
            'It is also used in %1 other places.',
            this.__others,
            this.__others
          )
        );
        scope.getUserData('group').setModelSelection([this.__reference.scope]);
      }
      this.__updating = false;
    },

    /**
     * The entries have been changed
     * @param keepList {Boolean?} true while the user is typing in the list
     */
    _onChanged(keepList) {
      const { MetaFields } = cv.ui.manager.editor.visual;
      const { doc, type } = this.__options;
      const { name, scope, source } = this.__reference;
      const node = this.__element.getNode();
      const original = source || name;
      if (this.__original !== null && this._getContent(node) === this.__original) {
        // everything is as before
        this.__reference = { name: original };
      } else if (scope) {
        this.__reference = Object.assign({}, this.__reference, { node: node.cloneNode(true) });
      } else if (this.__others > 0) {
        // the other widgets only change if the user wants it
        this.__reference = {
          name: MetaFields.getUniqueName(doc, type, name),
          node: node.cloneNode(true),
          scope: 'new',
          source: name
        };
      } else {
        this.__reference = { name, node: node.cloneNode(true), scope: 'all' };
      }
      this._update(keepList);
      this.fireDataEvent('change', this.__reference);
    },

    _setScope(scope) {
      const { MetaFields } = cv.ui.manager.editor.visual;
      const { doc, type } = this.__options;
      const { name, node, source } = this.__reference;
      const original = source || name;
      this._setInvalid(this.getChildControl('name-field'), null);
      this.__reference =
        scope === 'all'
          ? { name: original, node, scope }
          : { name: MetaFields.getUniqueName(doc, type, original), node, scope, source: original };
      this._update();
      this.fireDataEvent('change', this.__reference);
    },

    _onName() {
      const textField = this.getChildControl('name-field');
      if (this.__updating || !this._isNew()) {
        return;
      }
      const name = (textField.getValue() || '').trim();
      let error = null;
      if (!name) {
        error = this.tr('A name is required.');
      } else if (/[()]/.test(name)) {
        // these would be the parameters of the mapping
        error = this.tr('Brackets are not possible in a name.');
      } else if (this._findNode(name)) {
        error = this.tr('This name is already used.');
      }
      this._setInvalid(textField, error, {});
      if (!error) {
        this.__reference = Object.assign({}, this.__reference, { name });
      }
      this.fireDataEvent('change', this.__reference);
    },

    _setInvalid(widget, error, change) {
      widget.set({ valid: !error, invalidMessage: error ? '' + error : '' });
      if (error) {
        this.__invalid.set(widget, change);
      } else {
        this.__invalid.delete(widget);
      }
    },

    /**
     * @param change {Map} see {@link cv.ui.manager.editor.visual.MetaFields#setEntry}
     * @param widget {qx.ui.form.AbstractField}
     * @return {Boolean} true if the entry has been changed
     */
    _changeEntry(change, widget) {
      const { MetaFields } = cv.ui.manager.editor.visual;
      const field = this._getField('entries');
      const error = MetaFields.validate(field, change);
      this._setInvalid(widget, error, change);
      const { index, key, text } = change;
      if (error || field.value[index][key] === text) {
        return false;
      }
      MetaFields.setEntry(field, change);
      return true;
    },

    _onCommit(ev) {
      const { index, key, text, widget } = ev.getData();
      if (this.__updating) {
        return;
      }
      if (!this._changeEntry({ index, key, text }, widget)) {
        this.fireDataEvent('change', this.__reference);
        return;
      }
      // e.g. the start of a range that did not fit to its old end
      for (const [other, change] of Array.from(this.__invalid)) {
        if (change.key) {
          this._changeEntry(change, other);
        }
      }
      if (key === 'content') {
        this.getChildControl('list').updateIcon(index, text);
      }
      this._onChanged(true);
    },

    _onAdd(ev) {
      const { ElementFields, MetaFields } = cv.ui.manager.editor.visual;
      const { results } = this.__options;
      this.__invalid.clear();
      MetaFields.setEntry(this._getField('entries'), { add: ev.getData() });
      if (results) {
        this._getField('entries')
          .entries.filter(entry => !entry.getNode().textContent)
          .forEach(entry => ElementFields.setContent(entry, results[0].value));
      }
      this._onChanged();
    },

    _onRemove(ev) {
      this.__invalid.clear();
      cv.ui.manager.editor.visual.MetaFields.setEntry(this._getField('entries'), { remove: ev.getData() });
      this._onChanged();
    },

    _onChooseIcon(ev) {
      const { index, widget } = ev.getData();
      const { content } = this.getChildControl('list').getRow(index).textFields;
      this.fireDataEvent('chooseIcon', { widget, callback: icon => content.setValue(icon) });
    },

    _disposeElement() {
      if (this.__element) {
        this.__element.dispose();
        this.__element = null;
      }
    },

    // overridden
    _createChildControlImpl(id) {
      const { EntryList, ReferenceEditor } = cv.ui.manager.editor.visual;
      const { emptyLabel, names, results, type, withoutIcons } = this.__options;
      let control;
      switch (id) {
        case 'select': {
          const options = names.map(name => ({ label: name, value: name }));
          if (emptyLabel || !this.__reference.name) {
            options.unshift({ label: emptyLabel || this.tr('Please select'), value: '' });
          }
          options.push({ label: this.tr('Create new...'), value: ReferenceEditor.NEW });
          this.__select = this._createSelect(options, value => this._select(value));
          control = this.__select.widget;
          control.setMinWidth(0);
          this._add(control);
          break;
        }

        case 'name': {
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox(8));
          const label = new qx.ui.basic.Label(this.tr('Name'));
          label.set({ alignY: 'middle', width: EntryList.CONDITION_WIDTH });
          control.add(label);
          control.add(this.getChildControl('name-field'), { flex: 1 });
          this._add(control);
          break;
        }

        case 'name-field':
          control = new qx.ui.form.TextField();
          control.setLiveUpdate(true);
          control.addListener('changeValue', this._onName, this);
          break;

        case 'entries':
          control = new qx.ui.container.Scroll(this.getChildControl('list'));
          control.set({ maxHeight: ReferenceEditor.MAX_LIST_HEIGHT, scrollbarX: 'off' });
          this._add(control, { flex: 1 });
          break;

        case 'list':
          control = new EntryList(type === 'cv-styling', { liveUpdate: true, results, withoutIcons });
          control.addListener('commit', this._onCommit, this);
          control.addListener('add', this._onAdd, this);
          control.addListener('remove', this._onRemove, this);
          control.addListener('chooseIcon', this._onChooseIcon, this);
          // the container would only be as high as its scrollbar needs it
          control.addListener('resize', ev =>
            this.getChildControl('entries').setHeight(Math.min(ev.getData().height, ReferenceEditor.MAX_LIST_HEIGHT))
          );
          break;

        case 'hint':
          control = new qx.ui.basic.Label();
          control.set({ rich: true, opacity: 0.85 });
          this._add(control);
          break;

        case 'scope': {
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox(12));
          control.add(this.getChildControl('scope-label'));
          const group = new qx.ui.form.RadioGroup();
          control.setUserData('group', group);
          for (const [scope, text] of [
            ['new', this.tr('Only change it here')],
            ['all', this.tr('Change it everywhere')]
          ]) {
            const button = new qx.ui.form.RadioButton(text);
            button.setModel(scope);
            group.add(button);
            control.add(button);
          }
          group.addListener('changeSelection', () => {
            if (!this.__updating) {
              this._setScope(group.getModelSelection().getItem(0));
            }
          });
          this._add(control);
          break;
        }

        case 'scope-label':
          control = new qx.ui.basic.Label();
          control.setAlignY('middle');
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
    this._disposeElement();
    this.__options = null;
    this.__reference = null;
    this.__invalid = null;
    this.__select = null;
  }
});
