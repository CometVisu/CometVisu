/* FeatureWizard.js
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
 * Dialog that configures a feature of a widget step by step, with a preview of the widget. The steps are defined by the
 * wizard, see {@link cv.ui.manager.editor.visual.Wizards}.
 *
 * It does not change the config. The preview shows a copy, and the new value is sent with the event {@link #done}.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.FeatureWizard', {
  extend: qx.ui.window.Window,
  include: cv.ui.manager.editor.visual.MInputs,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this.set({
      layout: new qx.ui.layout.VBox(10),
      modal: true,
      showMinimize: false,
      showMaximize: false,
      allowMinimize: false,
      allowMaximize: false,
      resizable: false,
      contentPadding: 16,
      centerOnAppear: true
    });
    this.getChildControl('captionbar').setPadding(8, 8, 8, 16);
    this.getChildControl('close-button').set({ icon: cv.theme.dark.Images.getIcon('close', 18), padding: 4 });
    this.__watcher = new cv.ui.manager.editor.visual.AddressWatcher();
    this.__watcher.addListener('change', this._onState, this);
    ['description', 'preview-box', 'preview-states', 'steps', 'question', 'content', 'buttons'].forEach(id =>
      this._createChildControl(id)
    );
    this.addListener('keydown', this._onKey, this);
    this.addListener('keypress', this._onKey, this);
    this.addListener('changeVisibility', ev => {
      if (ev.getData() !== 'visible') {
        this._stop();
      }
    });
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** The user is finished, data is a map with the keys wizard, element and value */
    done: 'qx.event.type.Data'
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    /**
     * Function that saves the config for the preview of the widget and returns a promise for the address of the visu that
     * shows it
     */
    configWriter: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Function that returns the window of the big preview, that one is connected to the backends
     */
    windowProvider: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Function that returns (a promise for) the client of a backend, gets its name as parameter
     */
    clientProvider: {
      check: 'Function',
      nullable: true,
      init: null
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    STEP_LABELS: {
      address: qx.locale.Manager.tr('Address'),
      mapping: qx.locale.Manager.tr('Condition'),
      options: qx.locale.Manager.tr('Options')
    },

    // the feature uses this address in the preview, its value is always the result of the condition
    RESULT_ADDRESS: 'visual-editor-result',

    // time in ms without typing until the text is used
    INPUT_DELAY: 400
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __wizard: null,
    __element: null,
    // the value that is edited, see cv.ui.manager.editor.visual.Features
    __value: null,
    __step: 0,
    __watcher: null,
    __watched: null,
    // state of the address, undefined if it is not known
    __state: undefined,
    // result of the condition for this state, null if it is not known
    __active: null,
    __updateTimer: null,
    __valueLabel: null,
    // shown instead of the preview while it is not available
    __message: null,
    __counter: 0,

    /**
     * @param wizard {Map}
     * @param element {cv.ui.manager.model.XmlElement} widget
     */
    openWizard(wizard, element) {
      const { ElementNames, Features } = cv.ui.manager.editor.visual;
      const doc = element.getNode().ownerDocument;
      this.__wizard = wizard;
      this.__element = element;
      this.__value = Features.read(wizard, element) || Features.getDefaults(wizard, doc);
      this.__state = undefined;
      this.__active = null;
      this.__watched = null;
      this.setCaption(`${wizard.name}: ${ElementNames.stripTranslation(ElementNames.getTitle(element.getNode()))}`);
      this.getChildControl('description').setValue(wizard.description);
      this._createStates();
      this._createSteps();
      this._loadPreview(doc);
      this.open();
      this._showStep(0);
      this._update();
    },

    /**
     * @return {Map} the current value of the feature
     */
    getValue() {
      return this.__value;
    },

    _stop() {
      this.__counter++;
      clearTimeout(this.__updateTimer);
      this.__updateTimer = null;
      this.__watcher.stop();
      this.__watched = null;
      // its scripts are not needed anymore
      this.getChildControl('preview').unload();
    },

    _done() {
      const value = this.__value;
      if (this._isComplete()) {
        this.close();
        this.fireDataEvent('done', { wizard: this.__wizard, element: this.__element, value });
      }
    },

    _isComplete() {
      const { Features } = cv.ui.manager.editor.visual;
      const old = Features.read(this.__wizard, this.__element);
      const { address, condition } = this.__value;
      const sameCondition = !!old && JSON.stringify(old.condition) === JSON.stringify(condition);
      return Features.isComplete({ address, condition: sameCondition ? null : condition });
    },

    // The manager must not undo something or save the file while the wizard is open
    _onKey(ev) {
      if (ev.isCtrlOrCommandPressed()) {
        ev.stopPropagation();
      } else if (ev.getKeyIdentifier() === 'Escape' && ev.getType() === 'keypress') {
        this.close();
        ev.stop();
      }
    },

    /*
    ***********************************************
      PREVIEW
    ***********************************************
    */

    async _loadPreview(doc) {
      const { WidgetPreview } = cv.ui.manager.editor.visual;
      const id = ++this.__counter;
      const pageId = 'visual-editor-' + Date.now().toString(36);
      this.__message = this.tr('Loading...');
      this.getChildControl('preview').setOpacity(0);
      this._updateMessage();
      try {
        const url = await this.getConfigWriter()(WidgetPreview.createConfig(doc, pageId));
        if (id === this.__counter && !this.isDisposed()) {
          this.getChildControl('preview').load(url, pageId);
        }
      } catch (e) {
        this.error(e);
        if (id === this.__counter && !this.isDisposed()) {
          this._onPreviewFailed();
        }
      }
    },

    _onPreviewReady() {
      this.__message = null;
      this.getChildControl('preview').setOpacity(1);
      this._updateMessage();
    },

    // everything else can still be used
    _onPreviewFailed() {
      this.__message = this.tr('The preview could not be loaded.');
      this._updateMessage();
    },

    // An empty preview would look like an error
    _updateMessage() {
      let text = this.__message;
      if (!text && !this.getChildControl('preview').isWidgetVisible()) {
        text = this._getResultName(false);
      } else if (!text && this.__element.getName() === 'cv-dynamic') {
        text = this.tr('The preview cannot show the content of this element.');
      }
      this.getChildControl('preview-message').set({ value: text || '', visibility: text ? 'visible' : 'excluded' });
    },

    /**
     * Something has been changed, use it soon
     */
    _scheduleUpdate() {
      this._updateButtons();
      clearTimeout(this.__updateTimer);
      this.__updateTimer = setTimeout(
        () => this._update(),
        cv.ui.manager.editor.visual.FeatureWizard.INPUT_DELAY
      );
    },

    _update() {
      clearTimeout(this.__updateTimer);
      this.__updateTimer = null;
      this._updateButtons();
      this._watch();
      this._updatePreview();
      this._updateValueLabel();
    },

    /**
     * Show the widget with the feature like it would be written to the config
     */
    _updatePreview() {
      const { Features, WidgetPreview } = cv.ui.manager.editor.visual;
      const { RESULT_ADDRESS } = cv.ui.manager.editor.visual.FeatureWizard;
      const preview = this.getChildControl('preview');
      const wizard = this.__wizard;
      const { element, settings } = this._createCopy();
      this.__active = null;
      if (this.__state !== undefined && this._isComplete() && Features.write(wizard, element, this.__value, settings)) {
        const [address] = Features.getAddresses(wizard, element);
        preview.test(address.getNode().cloneNode(true), this.__state);
      } else {
        preview.test(null);
      }
      // the condition has been checked with the real address, only its result is needed for the widget
      const copy = this._createCopy();
      Features.remove(wizard, copy.element, copy.settings);
      const value = {
        address: RESULT_ADDRESS,
        transform: '',
        backend: '',
        condition: { type: 'active' },
        options: this.__value.options
      };
      Features.write(wizard, copy.element, value, copy.settings);
      const node = WidgetPreview.getRoot(copy.element.getNode());
      const states = this._getStates(node);
      states.push({ address: RESULT_ADDRESS, state: this._getShownResult(), backend: null });
      preview.showWidget({ node, states });
      this._updateStates();
    },

    /**
     * @return {Map} with the keys element (copy of the widget in a config of its own) and settings, see
     *   {@link cv.ui.manager.editor.visual.Features#write}
     */
    _createCopy() {
      const { MetaFields, WidgetPreview } = cv.ui.manager.editor.visual;
      const node = this.__element.getNode();
      const root = WidgetPreview.getRoot(node);
      const doc = document.implementation.createDocument(null, 'config');
      const append = (parent, name) => parent.appendChild(doc.createElement(name));
      const meta = append(doc.documentElement, 'cv-meta');
      for (const setting of MetaFields.getAll(node.ownerDocument, ['cv-mapping'])) {
        meta.appendChild(doc.importNode(setting, true));
      }
      const translations = node.ownerDocument.querySelector(':root > cv-meta > cv-translations');
      if (translations) {
        meta.appendChild(doc.importNode(translations, true));
      }
      let parent = append(append(append(doc.documentElement, 'main'), 'cv-page'), 'cv-group');
      if (WidgetPreview.COMPONENTS.includes(root.nodeName)) {
        parent = append(append(append(parent, 'cv-widget'), 'cv-tile'), 'cv-row');
      }
      let copy = parent.appendChild(doc.importNode(root, true));
      const path = [];
      for (let current = node; current !== root; current = current.parentElement) {
        path.unshift(Array.from(current.parentElement.children).indexOf(current));
      }
      for (const index of path) {
        copy = copy.children[index];
      }

      let config = this.__element;
      while (config.getParent()) {
        config = config.getParent();
      }
      const rootElement = new cv.ui.manager.model.XmlElement(doc.documentElement, config.getSchemaElement());
      const find = target => {
        if (target === doc.documentElement) {
          return rootElement;
        }
        const parentElement = find(target.parentElement);
        parentElement.load();
        return parentElement
          .getChildren()
          .toArray()
          .find(child => child.getNode() === target);
      };
      return {
        element: find(copy),
        settings: {
          add: mapping => !!meta.appendChild(mapping),
          remove: mapping => mapping.remove()
        }
      };
    },

    _getStates(node) {
      const win = this._getVisuWindow();
      if (!win) {
        return [];
      }
      const model = win.cv.data.Model.getInstance();
      return Array.from(node.querySelectorAll('cv-address'))
        .map(element => {
          const address = element.textContent.trim();
          const backend = element.getAttribute('backend');
          return { address, state: model.getState(address, backend), backend };
        })
        .filter(({ state }) => state !== undefined);
    },

    /**
     * @return {Window|null} window of the big preview, if it is ready
     */
    _getVisuWindow() {
      const getWindow = this.getWindowProvider();
      const win = getWindow ? getWindow() : null;
      return win && win.cv && win.cv.data && win.cv.data.Model && win.cv.Transform ? win : null;
    },

    /**
     * @return {Boolean} result of the condition that is shown in the preview
     */
    _getShownResult() {
      const shown = this.getChildControl('preview-states').getUserData('group').getModelSelection().getItem(0);
      return shown === 'current' ? this.__active !== false : shown === 'true';
    },

    _watch() {
      const { address, backend } = this.__value;
      const watched = JSON.stringify([address, backend]);
      if (watched !== this.__watched) {
        this.__watched = watched;
        this.__state = undefined;
        this.__watcher.watch(this._getVisuWindow(), address, backend);
      }
    },

    _onState(ev) {
      this.__state = ev.getData();
      this._updatePreview();
      this._updateValueLabel();
    },

    _onResult(ev) {
      const { active, state } = ev.getData();
      if (state === this.__state) {
        this.__active = active;
        this._updateShownResult();
        this._updateStates();
        this._updateValueLabel();
      }
    },

    _updateShownResult() {
      const { RESULT_ADDRESS } = cv.ui.manager.editor.visual.FeatureWizard;
      this.getChildControl('preview').updateState(RESULT_ADDRESS, this._getShownResult());
    },

    // Buttons to see the widget with all results of the condition
    _createStates() {
      const states = this.getChildControl('preview-states');
      states.removeAll().forEach(child => child.destroy());
      const group = new qx.ui.form.RadioGroup();
      states.setUserData('group', group);
      const label = new qx.ui.basic.Label(this.tr('Show the widget'));
      label.setAlignY('middle');
      states.add(label);
      const add = (id, text) => {
        const button = new qx.ui.toolbar.RadioButton(text);
        button.setModel(id);
        states.add(button);
        group.add(button);
      };
      add('current', this.tr('as it is now'));
      const step = this.__wizard.steps.find(({ result }) => result === 'boolean');
      (step ? step.values : []).forEach(({ id, name }) => add(id, name));
      group.addListener('changeSelection', this._updateShownResult, this);
    },

    _updateStates() {
      const name = this.__active === null ? null : this._getResultName(this.__active);
      const [button] = this.getChildControl('preview-states').getUserData('group').getItems();
      button.setLabel(name ? this.tr('as it is now (%1)', name) : this.tr('as it is now'));
    },

    /**
     * @param active {Boolean}
     * @return {String|null} name of the result, e.g. visible
     */
    _getResultName(active) {
      const step = this.__wizard.steps.find(({ result }) => result === 'boolean');
      const value = step && step.values.find(({ id }) => id === '' + active);
      return value ? value.name : null;
    },

    /*
    ***********************************************
      STEPS
    ***********************************************
    */

    _createSteps() {
      const { STEP_LABELS } = cv.ui.manager.editor.visual.FeatureWizard;
      const steps = this.getChildControl('steps');
      steps.removeAll().forEach(child => child.destroy());
      const group = new qx.ui.form.RadioGroup();
      steps.setUserData('group', group);
      this.__wizard.steps.forEach(({ type }, index) => {
        const button = new qx.ui.toolbar.RadioButton(`${index + 1}. ${STEP_LABELS[type].translate()}`);
        button.setModel(index);
        steps.add(button, { flex: 1 });
        group.add(button);
      });
      group.addListener('changeSelection', () => this._showStep(group.getModelSelection().getItem(0)));
    },

    _showStep(index) {
      this.__step = index;
      this.getChildControl('steps').getUserData('group').setModelSelection([index]);
      const step = this.__wizard.steps[index];
      const content = this.getChildControl('content');
      content.removeAll().forEach(child => child.destroy());
      this.__valueLabel = null;
      this.getChildControl('question').setValue(step.question);
      switch (step.type) {
        case 'address':
          this._createAddressStep(content);
          break;
        case 'mapping':
          this._createConditionStep(content);
          break;
        case 'options':
          this._createOptionsStep(content, step);
          break;
      }
      this._updateValueLabel();
      this._updateButtons();
    },

    _updateButtons() {
      const { steps } = this.__wizard;
      const hasAddress = !!this.__value.address;
      const complete = this._isComplete();
      const isLast = this.__step === steps.length - 1;
      this.getChildControl('back').setEnabled(this.__step > 0);
      this.getChildControl('next').set({
        visibility: isLast ? 'hidden' : 'visible',
        enabled: steps[this.__step].type === 'address' ? hasAddress : complete
      });
      this.getChildControl('done').setEnabled(complete);
      this.getChildControl('steps')
        .getChildren()
        .forEach((button, index) => button.setEnabled(index <= this.__step || (hasAddress && (index === 1 || complete))));
    },

    _createAddressStep(content) {
      const { ElementFields, Features } = cv.ui.manager.editor.visual;
      const value = this.__value;
      const doc = this.__element.getNode().ownerDocument;
      const backends = ElementFields.getBackends(doc);
      const row = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const textField = new qx.ui.form.TextField(value.address);
      textField.set({ liveUpdate: true, placeholder: this.tr('Required, not configured yet') });
      textField.addListener('changeValue', () => {
        value.address = (textField.getValue() || '').trim();
        this._scheduleUpdate();
      });
      const setTransform = transform => {
        value.transform = transform;
        const { condition } = value;
        if (condition && !Features.getConditionTypes(transform).includes(condition.type)) {
          // makes no sense for this data type
          value.condition = { type: 'active' };
        }
      };
      const choose = this._createSmallButton('search', this.tr('Choose an address'), () => {
        const chooser = this.getChildControl('address-chooser');
        const getClient = this.getClientProvider();
        chooser.setClientProvider(getClient ? () => getClient(value.backend) : null);
        chooser.setUserData('select', ({ value: address, hints }) => {
          if (hints && hints.transform) {
            setTransform(hints.transform);
            transformSelect.update(hints.transform);
          }
          textField.setValue(address);
          this._update();
          textField.focus();
        });
        chooser.open(textField);
      });
      row.add(textField, { flex: 1 });
      row.add(choose);
      content.add(row);

      const second = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const transforms = cv.ui.manager.editor.data.Provider.get('cv-address@transform').data;
      const getTransforms = () => {
        const prefix = ElementFields.TRANSFORM_PREFIXES[ElementFields.getBackendType(doc, value.backend, backends)];
        return [{ label: this.tr('No data type'), value: '' }].concat(
          transforms.filter(entry => entry.value && (!prefix || entry.value.startsWith(prefix + ':')))
        );
      };
      const transformSelect = this._createSelect(getTransforms(), transform => {
        setTransform(transform);
        this._update();
      });
      transformSelect.update(value.transform);
      transformSelect.widget.set({ minWidth: 0, toolTipText: this.tr('Data type') });
      second.add(transformSelect.widget, { flex: 1 });
      if (backends.length > 1 || value.backend) {
        const defaultBackend = backends.find(({ isDefault }) => isDefault);
        const label = defaultBackend
          ? this.tr('Default backend (%1)', defaultBackend.name)
          : this.tr('Default backend');
        const backendSelect = this._createSelect(
          [{ label, value: '' }].concat(backends.map(({ name, type }) => ({ label: `${name} (${type})`, value: name }))),
          backend => {
            value.backend = backend;
            transformSelect.setOptions(getTransforms());
            transformSelect.update(value.transform);
            this._update();
          }
        );
        backendSelect.update(value.backend);
        backendSelect.widget.set({ minWidth: 0, toolTipText: this.tr('Backend') });
        second.add(backendSelect.widget, { flex: 1 });
      }
      content.add(second);
      this._addValueLabel(content);
      textField.focus();
    },

    _createConditionStep(content) {
      const { Features } = cv.ui.manager.editor.visual;
      const value = this.__value;
      const doc = this.__element.getNode().ownerDocument;
      const group = new qx.ui.form.RadioGroup();
      const inputs = {};
      const mappings = Features.getConditionMappings(doc, value.condition.mapping);
      const update = () => {
        const type = group.getModelSelection().getItem(0);
        const input = inputs[type];
        value.condition = { type };
        if (input) {
          value.condition[type === 'mapping' ? 'mapping' : 'value'] = input.getValue();
        }
        Object.entries(inputs).forEach(([key, { widget }]) => widget.setEnabled(key === type));
        this._scheduleUpdate();
      };
      this._addValueLabel(content);
      for (const type of Features.getConditionTypes(value.transform, value.condition.type)) {
        const row = new qx.ui.container.Composite(new qx.ui.layout.HBox(8));
        const label = Features.getConditionLabel(value.transform, type);
        const button = new qx.ui.form.RadioButton(this.tr('The value %1', label));
        button.set({ model: type, alignY: 'middle', width: 290 });
        group.add(button);
        row.add(button);
        if (type === 'equals' || type === 'not') {
          const textField = new qx.ui.form.TextField(
            value.condition.type === type ? value.condition.value : this._getDecodedText()
          );
          textField.setLiveUpdate(true);
          textField.addListener('changeValue', update);
          inputs[type] = { widget: textField, getValue: () => (textField.getValue() || '').trim() };
        } else if (type === 'mapping') {
          let selected = value.condition.mapping || mappings[0];
          const select = this._createSelect(
            mappings.map(name => ({ label: name, value: name })),
            name => {
              selected = name;
              update();
            }
          );
          if (selected) {
            select.update(selected);
          }
          inputs[type] = { widget: select.widget, getValue: () => selected };
          if (mappings.length === 0) {
            button.set({
              enabled: false,
              toolTipText: this.tr('There is no mapping yet whose data type is boolean or a number.')
            });
          }
        }
        if (inputs[type]) {
          inputs[type].widget.setEnabled(value.condition.type === type);
          row.add(inputs[type].widget, { flex: 1 });
        }
        content.add(row);
      }
      group.setModelSelection([value.condition.type]);
      group.addListener('changeSelection', update);
    },

    _createOptionsStep(content, { options }) {
      for (const { attribute, name, values } of options) {
        if (options.length > 1) {
          const title = new qx.ui.basic.Label(name);
          title.setFont('bold');
          content.add(title);
        }
        const group = new qx.ui.form.RadioGroup();
        for (const { id, name: label } of values) {
          const button = new qx.ui.form.RadioButton(label);
          button.setModel(id);
          group.add(button);
          content.add(button);
        }
        group.setModelSelection([this.__value.options[attribute]]);
        group.addListener('changeSelection', () => {
          this.__value.options[attribute] = group.getModelSelection().getItem(0);
          this._update();
        });
      }
    },

    _addValueLabel(content) {
      this.__valueLabel = new qx.ui.basic.Label();
      this.__valueLabel.set({ rich: true, opacity: 0.85, allowGrowX: true });
      content.add(this.__valueLabel);
    },

    _updateValueLabel() {
      const label = this.__valueLabel;
      if (!label) {
        return;
      }
      if (!this.__value.address) {
        label.setValue(this.tr('The current value is shown here as soon as there is an address.'));
      } else if (this.__state === undefined) {
        label.setValue(this.tr('Current value: not known yet'));
      } else {
        const text = this._getStateText();
        const result = this.__active === null ? null : this._getResultName(this.__active);
        const isCondition = this.__wizard.steps[this.__step].type === 'mapping';
        label.setValue(
          this.tr('Current value: %1', `<b>${qx.bom.String.escape(text)}</b>`) +
            (result && isCondition ? ` → ${qx.bom.String.escape(result)}` : '')
        );
      }
    },

    /**
     * @return {var} the current value like the widgets get it
     */
    _getDecodedValue() {
      const win = this._getVisuWindow();
      if (!win || this.__state === undefined) {
        return undefined;
      }
      try {
        return win.cv.Transform.decode({ transform: this.__value.transform || 'raw' }, this.__state);
      } catch (e) {
        // the data type does not fit
        this.debug(e);
        return this.__state;
      }
    },

    _getDecodedText() {
      const value = this._getDecodedValue();
      return ['string', 'number', 'boolean'].includes(typeof value) ? '' + value : '';
    },

    _getStateText() {
      const raw = '' + this.__state;
      const { transform } = this.__value;
      const decoded = this._getDecodedText();
      if (!decoded) {
        return raw;
      }
      // the raw value on the KNX bus only consists of bytes
      return decoded === raw || transform.startsWith('DPT') ? decoded : `${raw} (${decoded})`;
    },

    // overridden
    _createChildControlImpl(id) {
      const { AddressChooser, WidgetPreview } = cv.ui.manager.editor.visual;
      let control;
      switch (id) {
        case 'description':
          control = new qx.ui.basic.Label();
          control.set({ rich: true, opacity: 0.85 });
          this.add(control);
          break;

        case 'preview-box':
          control = new qx.ui.container.Composite(new qx.ui.layout.Canvas());
          control.set({ decorator: 'cv-visual-field', padding: 4 });
          control.add(this.getChildControl('preview'), { edge: 0 });
          control.add(this.getChildControl('preview-message'), { left: 0, right: 0, top: '40%' });
          this.add(control);
          break;

        case 'preview':
          control = new WidgetPreview();
          control.setDecorator(null);
          control.addListener('changeWidgetVisible', this._updateMessage, this);
          control.addListener('ready', this._onPreviewReady, this);
          control.addListener('failed', this._onPreviewFailed, this);
          control.addListener('result', this._onResult, this);
          break;

        case 'preview-message':
          control = new qx.ui.basic.Label();
          control.set({ textAlign: 'center', allowGrowX: true, opacity: 0.7, zIndex: 20 });
          break;

        case 'preview-states':
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox(8));
          this.add(control);
          break;

        case 'steps':
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
          control.setMarginTop(8);
          this.add(control);
          break;

        case 'question':
          control = new qx.ui.basic.Label();
          control.set({ rich: true, font: 'bold' });
          this.add(control);
          break;

        case 'content':
          control = new qx.ui.container.Composite(new qx.ui.layout.VBox(6));
          // the buttons should not move from one step to the next
          control.setMinHeight(190);
          this.add(control, { flex: 1 });
          break;

        case 'buttons':
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox(8));
          control.add(this.getChildControl('cancel'));
          control.add(new qx.ui.core.Spacer(), { flex: 1 });
          control.add(this.getChildControl('back'));
          control.add(this.getChildControl('next'));
          control.add(this.getChildControl('done'));
          this.add(control);
          break;

        case 'cancel':
          control = new qx.ui.form.Button(this.tr('Cancel'));
          control.addListener('execute', () => this.close());
          break;

        case 'back':
          control = new qx.ui.form.Button(this.tr('Back'));
          control.addListener('execute', () => this._showStep(this.__step - 1));
          break;

        case 'next':
          control = new qx.ui.form.Button(this.tr('Next'));
          control.addListener('execute', () => this._showStep(this.__step + 1));
          break;

        case 'done':
          control = new qx.ui.form.Button(this.tr('Done'));
          control.addListener('execute', this._done, this);
          break;

        case 'address-chooser':
          control = new AddressChooser();
          control.addListener('select', ev => control.getUserData('select')(ev.getData()));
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
    clearTimeout(this.__updateTimer);
    this._disposeObjects('__watcher');
    this.__wizard = null;
    this.__element = null;
    this.__valueLabel = null;
  }
});
