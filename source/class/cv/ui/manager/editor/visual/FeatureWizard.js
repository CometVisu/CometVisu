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
    // some steps need more space than others
    this.addListener('resize', () => this.isVisible() && this.center());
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
     * Function that saves the config for the preview of the widget and returns a promise for the address of the visu
     * that shows it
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
      component: qx.locale.Manager.tr('Display'),
      condition: qx.locale.Manager.tr('Condition'),
      mapping: qx.locale.Manager.tr('Mapping'),
      styling: qx.locale.Manager.tr('Styling'),
      options: qx.locale.Manager.tr('Options'),
      source: qx.locale.Manager.tr('Data source')
    },

    // the feature uses this address in the preview, its value is always the result of the condition
    RESULT_ADDRESS: 'visual-editor-result',

    // time in ms without typing until the text is used
    INPUT_DELAY: 400,

    // values the user can look at
    MAX_SAMPLES: 8,
    MAX_LABEL_LENGTH: 30,

    // elements whose value is an icon, all others need an element for it
    ICON_WIDGETS: ['cv-switch', 'cv-dimmer'],
    ICON_SELECTOR: 'cv-icon.value, cv-icon[slot="value"], cv-icon[slot="value-component"]'
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __wizard: null,
    __element: null,
    // the ones of the wizard that are possible for this widget
    __steps: null,
    // the value that is edited, see cv.ui.manager.editor.visual.Features
    __value: null,
    __step: 0,
    __watcher: null,
    __watched: null,
    // state of the address, undefined if it is not known
    __state: undefined,
    // result of the condition for this state, null if it is not known
    __active: null,
    // what is shown instead of the current value, null for the current one, otherwise a map with the key value, age
    // or open
    __sample: null,
    // settings of the elements that have been selected to show the value, name => options
    __components: null,
    // selection of the current step for a mapping or styling
    __editor: null,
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
      this.__steps = Features.getSteps(wizard, element);
      this.__value = Features.read(wizard, element) || Features.getDefaults(wizard, element);
      this.__components = {};
      // that is what the user wants to configure
      this.__sample = wizard.samples.find(({ open }) => open) || null;
      this.__state = undefined;
      this.__active = null;
      this.__watched = null;
      this.setCaption(`${wizard.name}: ${ElementNames.stripTranslation(ElementNames.getTitle(element.getNode()))}`);
      this.getChildControl('description').setValue(wizard.description);
      this._createStates();
      this._createSteps();
      this._loadPreview(doc);
      const { height } = qx.core.Init.getApplication().getRoot().getInnerSize() || {};
      this.setMaxHeight(height || null);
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
      const { condition } = this.__value;
      if (this.__editor && !this.__editor.isValid()) {
        return false;
      }
      const { component, options: texts } = this.__value;
      const areNumbersValid = (options, current) =>
        options
          .filter(({ isNumber }) => isNumber)
          .every(({ attribute, isSigned, isOptional }) =>
            current[attribute] ? (isSigned ? /^-?\d+$/ : /^\d+$/).test(current[attribute]) : isOptional
          );
      if (
        !this.__steps.every(({ options }) => areNumbersValid(options || [], texts)) ||
        (component && !areNumbersValid(this._getComponent().options, component.options)) ||
        !Features.isComponentValid(this.__element, component)
      ) {
        return false;
      }
      const sameCondition = !!old && JSON.stringify(old.condition) === JSON.stringify(condition);
      return Features.isComplete(Object.assign({}, this.__value, { condition: sameCondition ? null : condition }));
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
      if (wizard.element) {
        this._showElement();
        return;
      }
      const { element, settings } = this._createCopy();
      this.__active = null;
      if (!this.__value.condition) {
        this._showValue();
        return;
      }
      if (this.__state !== undefined && this._isComplete() && Features.write(wizard, element, this.__value, settings)) {
        const address = Features.getAddress(wizard, element);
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
      this._ignoreVisibility(node);
      const states = this._getStates(node);
      states.push({ address: RESULT_ADDRESS, state: this._getShownResult(), backend: null });
      preview.showWidget({ node, states });
      this._updateStates();
    },

    /**
     * Show the widget with its popup or chart
     */
    _showElement() {
      const { Features, WidgetPreview } = cv.ui.manager.editor.visual;
      const { RESULT_ADDRESS } = cv.ui.manager.editor.visual.FeatureWizard;
      const { element, settings } = this._createCopy();
      const value = Object.assign({}, this.__value);
      if (value.source === '') {
        // the preview only shows sample data
        value.source = RESULT_ADDRESS;
      }
      Features.write(this.__wizard, element, value, settings);
      const node = WidgetPreview.getRoot(element.getNode());
      this._ignoreVisibility(node);
      node.querySelectorAll('cv-popup').forEach(popup => popup.removeAttribute('auto-close-timeout'));
      const openPopup = !!(this.__sample && this.__sample.open);
      this.getChildControl('preview').test(null);
      this.getChildControl('preview').showWidget({ node, states: this._getStates(node), openPopup });
    },

    /**
     * Show the widget with its current value, or with the one the user has chosen
     */
    _showValue() {
      const { Features, WidgetPreview } = cv.ui.manager.editor.visual;
      const { RESULT_ADDRESS } = cv.ui.manager.editor.visual.FeatureWizard;
      const { element, settings } = this._createCopy();
      const hasSample = this.__sample !== null;
      const value = Object.assign({}, this.__value);
      const sample = hasSample ? this._getSampleState() : null;
      if (hasSample) {
        Object.assign(value, { address: RESULT_ADDRESS, transform: sample.transform, backend: '' });
      }
      const written = !!value.address && Features.write(this.__wizard, element, value, settings);
      const address = written ? Features.getAddress(this.__wizard, element) : null;
      if (hasSample && address) {
        // the last value that has been received is the one that is shown
        Features.getAddresses(this.__wizard, element)
          .filter(other => other !== address)
          .forEach(other => other.remove());
      }
      const node = WidgetPreview.getRoot(element.getNode());
      this._ignoreVisibility(node);
      const states = this._getStates(node);
      if (hasSample) {
        states.push({ address: RESULT_ADDRESS, state: sample.state, backend: null });
      } else if (address && this.__state !== undefined) {
        states.push({ address: value.address, state: this.__state, backend: value.backend || null });
      }
      this.getChildControl('preview').test(null);
      this.getChildControl('preview').showWidget({ node, states });
      this._updateSamples();
      this._updateStates();
    },

    /**
     * @return {Map} what the preview receives for the selected sample, with the keys state and transform
     */
    _getSampleState() {
      const { value, age } = this.__sample;
      if (age) {
        // a bit older than it is allowed
        const seconds = age === 'old' ? parseInt(this.__value.options['target-config']) + 60 : 0;
        return { state: new Date(Date.now() - (seconds || 0) * 1000).toISOString(), transform: 'OH:datetime' };
      }
      // it is already decoded
      return { state: isNaN(value) ? value : parseFloat(value), transform: '' };
    },

    // The widget might be hidden right now because of another feature
    _ignoreVisibility(node) {
      const { RESULT_ADDRESS } = cv.ui.manager.editor.visual.FeatureWizard;
      for (const address of node.querySelectorAll('[target="show-exclude"], [target="show-hide"]')) {
        if (address.textContent !== RESULT_ADDRESS) {
          address.remove();
        }
      }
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
      for (const setting of MetaFields.getAll(node.ownerDocument, ['cv-mapping', 'cv-styling'])) {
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
      if (root !== node && node.nodeName !== 'cv-tile') {
        // the user has to see which part of the widget is edited
        copy.setAttribute(WidgetPreview.EDITED_ATTRIBUTE, '');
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
          add: setting => !!meta.appendChild(setting),
          remove: setting => setting.remove(),
          replace: (setting, newSetting) => setting.replaceWith(newSetting)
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
      const { address = '', backend = '' } = this.__value;
      const watched = JSON.stringify([address, backend]);
      if (watched !== this.__watched) {
        const win = this._getVisuWindow();
        // the visu might still be loading, see refreshState
        this.__watched = win ? watched : null;
        this.__state = undefined;
        this.__watcher.watch(win, address, backend);
      }
    },

    /**
     * The visu that knows the state of the address has been loaded again
     */
    refreshState() {
      if (this.__value && this.isVisible()) {
        this.__watched = null;
        this._watch();
        this._updatePreview();
        this._updateValueLabel();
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

    // Buttons to see the widget with all results of the condition, or with other values
    _createStates() {
      const states = this.getChildControl('preview-states');
      states.removeAll().forEach(child => child.destroy());
      states.setUserData('samples', null);
      states.setUserData('group', null);
      const { element, samples } = this.__wizard;
      if (element && samples.length === 0) {
        states.add(new qx.ui.basic.Label(this.tr('The preview shows sample data.')));
        return;
      }
      if (element) {
        this._createSamples(samples);
        return;
      }
      if (!this.__value.condition) {
        this._createSamples([]);
        return;
      }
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

    /**
     * @param samples {Map[]} what the user might want to see, with the keys name and value, age or open
     */
    _createSamples(samples) {
      const states = this.getChildControl('preview-states');
      // the text field stays, the user might be typing there
      const old = states.getUserData('samples') ? states.removeAll() : [];
      const container = old[old.length - 1] || this._createSampleField();
      old.slice(0, -1).forEach(child => child.destroy());
      states.setUserData('samples', samples);
      const group = new qx.ui.form.RadioGroup();
      group.setAllowEmptySelection(true);
      states.setUserData('group', group);
      const label = new qx.ui.basic.Label(this.tr('Show the widget'));
      label.setAlignY('middle');
      states.add(label);
      for (const sample of [null, ...samples]) {
        const button = new qx.ui.toolbar.RadioButton(sample === null ? this.tr('as it is now') : sample.name);
        button.setUserData('sample', sample);
        if (sample !== null && sample.value) {
          button.setToolTipText(this.tr('Show it with the value %1', sample.value));
        }
        states.add(button);
        group.add(button);
        button.addListener('execute', () => {
          container.getUserData('field').setValue('');
          this._setSample(sample);
          // a second click would deselect the button
          this._selectSample();
        });
      }
      states.add(container);
      container.setVisibility(this.__wizard.address ? 'visible' : 'excluded');
      if (!this._selectSample()) {
        // its entry has been changed
        container.getUserData('field').setValue(this.__sample.value || '');
      }
    },

    _createSampleField() {
      const container = new qx.ui.container.Composite(new qx.ui.layout.HBox(8));
      const label = new qx.ui.basic.Label(this.tr('with the value'));
      label.setAlignY('middle');
      const field = new qx.ui.form.TextField();
      field.set({ width: 80, liveUpdate: true });
      field.addListener('changeValue', () => {
        const text = (field.getValue() || '').trim();
        // it is also emptied when one of the buttons is used
        if (text) {
          this._setSample({ value: text });
        } else if (!this._selectSample()) {
          this._setSample(null);
        }
      });
      container.add(label);
      container.add(field);
      container.setUserData('field', field);
      return container;
    },

    _setSample(sample) {
      if (!this._isSameSample(sample)) {
        this.__sample = sample;
        this._selectSample();
        this._scheduleUpdate();
      }
    },

    _isSameSample(sample) {
      const current = this.__sample;
      return sample && current
        ? ['value', 'age', 'open'].every(key => (sample[key] || null) === (current[key] || null))
        : sample === current;
    },

    /**
     * @return {Boolean} true if there is a button for the value that is shown
     */
    _selectSample() {
      const group = this.getChildControl('preview-states').getUserData('group');
      const button = group.getItems().find(item => this._isSameSample(item.getUserData('sample')));
      group.setSelection(button ? [button] : []);
      return !!button;
    },

    /**
     * Offer the values that have an entry in the mapping or the styling, and those of the wizard
     */
    _updateSamples() {
      const { Features, MetaFields } = cv.ui.manager.editor.visual;
      const { MAX_SAMPLES } = cv.ui.manager.editor.visual.FeatureWizard;
      const doc = this.__element.getNode().ownerDocument;
      const samples = new Set();
      for (const [attribute, reference] of Object.entries(this.__value.references || {})) {
        const { name, node } = reference;
        const { type } = this.__steps.find(step => step.attribute === attribute);
        const setting =
          node || MetaFields.getAll(doc, ['cv-' + type]).find(other => other.getAttribute('name') === name);
        for (const entry of setting ? setting.querySelectorAll(':scope > entry') : []) {
          const value =
            entry.getAttribute('value') || entry.getAttribute('range-min') || entry.getAttribute('range-max');
          if (value && ![MetaFields.EMPTY_VALUE, MetaFields.OTHER_VALUE].includes(value)) {
            samples.add(value);
          }
        }
      }
      const { component } = this.__value;
      if (samples.size === 0 && component && component.options.max !== undefined) {
        const min = parseInt(component.options.min) || 0;
        const max = parseInt(component.options.max) || 100;
        [min, Math.round((min + max) / 2), max].forEach(value => samples.add('' + value));
      }
      const known = this.__wizard.samples.filter(({ value }) => !samples.has(value));
      if (samples.size === 0 && known.length === 0 && Features.SWITCH_TRANSFORMS.test(this.__value.transform)) {
        samples.add('0').add('1');
      }
      const list = known.concat(Array.from(samples).map(value => ({ name: value, value }))).slice(0, MAX_SAMPLES);
      if (JSON.stringify(list) !== JSON.stringify(this.getChildControl('preview-states').getUserData('samples'))) {
        this._createSamples(list);
      }
    },

    _updateStates() {
      const { MAX_LABEL_LENGTH } = cv.ui.manager.editor.visual.FeatureWizard;
      let name = this.__active === null ? null : this._getResultName(this.__active);
      if (!this.__value.condition && this.__state !== undefined) {
        const text = this._getDecodedDate() || this._getDecodedText() || '' + this.__state;
        // e.g. the URL of an image
        name = text.length > MAX_LABEL_LENGTH ? text.substring(0, MAX_LABEL_LENGTH) + '…' : text;
      }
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
      const getLabel = ({ type, result, name }) =>
        name || STEP_LABELS[result === 'boolean' ? 'condition' : type].translate();
      const steps = this.getChildControl('steps');
      steps.removeAll().forEach(child => child.destroy());
      const group = new qx.ui.form.RadioGroup();
      steps.setUserData('group', group);
      this.__steps.forEach((step, index) => {
        const button = new qx.ui.toolbar.RadioButton(`${index + 1}. ${getLabel(step)}`);
        button.setModel(index);
        steps.add(button, { flex: 1 });
        group.add(button);
      });
      group.addListener('changeSelection', () => this._showStep(group.getModelSelection().getItem(0)));
    },

    _showStep(index) {
      this.__step = index;
      this.getChildControl('steps').getUserData('group').setModelSelection([index]);
      const step = this.__steps[index];
      const content = this.getChildControl('content');
      content.removeAll().forEach(child => child.destroy());
      this.__valueLabel = null;
      this.__editor = null;
      // The focused element might have been removed. The manager would get the keys then.
      this.getChildControl('steps').getChildren()[index].focus();
      this.getChildControl('question').setValue(step.question);
      switch (step.type) {
        case 'address':
          this._createAddressStep(content);
          break;
        case 'source':
          this._createSourceStep(content, step);
          break;
        case 'component':
          this._createComponentStep(content, step);
          break;
        case 'mapping':
        case 'styling':
          if (step.result === 'boolean') {
            this._createConditionStep(content, step);
          } else {
            this._createReferenceStep(content, step);
          }
          break;
        case 'options':
          this._createOptions(content, step.options, this.__value.options);
          break;
      }
      this._updateValueLabel();
      this._updateButtons();
    },

    _updateButtons() {
      const steps = this.__steps;
      const { address, source } = this.__value;
      const hasAddress = address !== '' && source !== '';
      const complete = this._isComplete();
      const isLast = this.__step === steps.length - 1;
      this.getChildControl('back').setEnabled(this.__step > 0);
      this.getChildControl('next').set({
        visibility: isLast ? 'hidden' : 'visible',
        enabled: ['address', 'source'].includes(steps[this.__step].type) ? hasAddress : complete
      });
      this.getChildControl('done').setEnabled(complete);
      this.getChildControl('steps')
        .getChildren()
        .forEach((button, index) =>
          button.setEnabled(index <= this.__step || (hasAddress && (index === 1 || complete)))
        );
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
      const getTransforms = () => {
        const type = ElementFields.getBackendType(doc, value.backend, backends);
        return ElementFields.getTransformOptions(ElementFields.TRANSFORM_PREFIXES[type] || null);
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
          [{ label, value: '' }].concat(
            backends.map(({ name, type }) => ({ label: `${name} (${type})`, value: name }))
          ),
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

    // The user enters the URL without its type
    _createSourceStep(content, { values }) {
      const { ElementFields } = cv.ui.manager.editor.visual;
      const value = this.__value;
      const doc = this.__element.getNode().ownerDocument;
      const getPrefix = ({ id }) => (id ? id + '://' : '');
      const backendType = ElementFields.getBackendType(doc, '');
      let type = value.source
        ? values.find(entry => value.source.startsWith(getPrefix(entry)))
        : values.find(({ id }) => id === backendType) || values.find(({ chooser }) => chooser !== 'address');
      const textField = new qx.ui.form.TextField(value.source.substring(getPrefix(type).length));
      textField.setLiveUpdate(true);
      const row = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const choose = this._createSmallButton('search', this.tr('Choose from a list'), () => {
        const chooser = this.getChildControl('source-chooser');
        const isAddress = type.chooser === 'address';
        const backend = ElementFields.getBackends(doc).find(entry => entry.type === type.id);
        const getClient = this.getClientProvider();
        const { Features } = cv.ui.manager.editor.visual;
        chooser.set({
          clientProvider: getClient && isAddress ? () => getClient(backend ? backend.name : '') : null,
          optionsProvider: isAddress ? null : () => cv.ui.manager.editor.data.Provider.get('*@' + type.chooser).data,
          // there is no history of anything else
          filter: isAddress ? name => Features.ITEM_NAME.test(name) : null
        });
        chooser.setUserData('select', ({ value: name }) => {
          textField.setValue(name);
          textField.focus();
        });
        chooser.open(textField);
      });
      const update = () => {
        const text = (textField.getValue() || '').trim();
        value.source = text && getPrefix(type) + text;
        this._scheduleUpdate();
      };
      const updateType = () => {
        textField.setPlaceholder(type.example ? this.tr('e.g. %1', type.example) : null);
        choose.setVisibility(type.chooser ? 'visible' : 'excluded');
      };
      const typeSelect = this._createSelect(
        values.map(({ id, name }) => ({ label: name, value: id })),
        id => {
          type = values.find(entry => entry.id === id);
          updateType();
          // all other sources need the whole URL
          textField.setValue(id ? value.source.replace(/^[^:]*:\/\//, '') : value.source);
          update();
        }
      );
      typeSelect.update(type.id);
      updateType();
      textField.addListener('changeValue', update);
      content.add(typeSelect.widget);
      row.add(textField, { flex: 1 });
      row.add(choose);
      content.add(row);
      textField.focus();
    },

    /**
     * @param type {String} cv-mapping or cv-styling
     * @return {cv.ui.manager.model.schema.Element} its schema
     */
    _getReferenceSchema(type) {
      let config = this.__element;
      while (config.getParent()) {
        config = config.getParent();
      }
      return config.getSchemaElement().getSchemaElementForElementName('cv-meta').getSchemaElementForElementName(type);
    },

    /**
     * @param type {String} cv-mapping or cv-styling
     * @return {String} the title of the widget, so that the user recognizes the new mapping or styling later
     */
    _getNewName(type) {
      const { ElementNames, MetaFields } = cv.ui.manager.editor.visual;
      const title = ElementNames.stripTranslation(ElementNames.getOwnTitle(this.__element.getNode()) || '');
      // brackets would be parameters
      return title.replace(/[()]/g, '').trim() || MetaFields.DEFINITIONS[type].attributes.name;
    },

    /**
     * @param type {String} cv-mapping or cv-styling
     * @param entries {Array[]} attributes and content of the entries
     * @param attributes {Map?}
     * @return {Element} new mapping or styling
     */
    _createSetting(type, entries, attributes) {
      const doc = document.implementation.createDocument(null, type);
      const node = doc.documentElement;
      for (const [name, value] of Object.entries(Object.assign({ name: this._getNewName(type) }, attributes))) {
        node.setAttribute(name, value);
      }
      for (const [entryAttributes, text] of entries) {
        const entry = node.appendChild(doc.createElement('entry'));
        Object.entries(entryAttributes).forEach(([name, value]) => entry.setAttribute(name, value));
        entry.textContent = text;
      }
      return node;
    },

    _showsIcon() {
      const { ICON_SELECTOR, ICON_WIDGETS } = cv.ui.manager.editor.visual.FeatureWizard;
      const { component } = this.__value;
      if (component) {
        return component.name === 'cv-icon';
      }
      const node = this.__element.getNode();
      return ICON_WIDGETS.includes(node.nodeName) || !!node.querySelector(ICON_SELECTOR);
    },

    // Entries that fit to the value and to the widget, the user only has to adapt them
    _createReferenceNode(type, attribute) {
      const { Features } = cv.ui.manager.editor.visual;
      if (attribute === 'progress-mapping') {
        return this._createSetting(type, [
          [{ value: '0' }, '0'],
          [{ value: '1' }, '100']
        ]);
      }
      const isSwitch = Features.SWITCH_TRANSFORMS.test(this.__value.transform);
      if (type === 'cv-styling') {
        return this._createSetting(
          type,
          isSwitch
            ? [
                [{ value: '0' }, 'inactive'],
                [{ value: '1' }, 'active']
              ]
            : [[{ 'range-min': '0', 'range-max': '100' }, 'active']]
        );
      }
      const showsIcon = this._showsIcon();
      if (isSwitch) {
        return this._createSetting(type, [
          [{ value: '0' }, showsIcon ? 'ri-lightbulb-line' : '' + this.tr('Off')],
          [{ value: '1' }, showsIcon ? 'ri-lightbulb-fill' : '' + this.tr('On')]
        ]);
      }
      const value = this._getDecodedText() || '0';
      return this._createSetting(type, [[{ value }, showsIcon ? 'ri-checkbox-circle-line' : value]]);
    },

    _addReferenceEditor(content, options) {
      const { IconChooser, ReferenceEditor } = cv.ui.manager.editor.visual;
      const editor = new ReferenceEditor(
        Object.assign(
          {
            doc: this.__element.getNode().ownerDocument,
            schemaElement: this._getReferenceSchema(options.type)
          },
          options
        )
      );
      editor.addListener('chooseIcon', ev => {
        const { widget, callback } = ev.getData();
        const chooser = this.getChildControl('icon-chooser');
        chooser.setUserData('select', ({ value }) => callback(value));
        chooser.open(widget);
      });
      if (options.type === 'cv-mapping' && !options.results && !options.withoutIcons) {
        // the fonts are not loaded by the manager
        IconChooser.getIcons().catch(e => this.error(e));
      }
      content.add(editor, { flex: 1 });
      return editor;
    },

    // Mapping or styling of the widget
    _createReferenceStep(content, { attribute, type }) {
      const { Features, MetaFields } = cv.ui.manager.editor.visual;
      const references = this.__value.references;
      const elementName = 'cv-' + type;
      this._addValueLabel(content);
      const node = Features.getHost(this.__element).getNode();
      const isTarget = attribute === Features.TARGET_CONFIG;
      const address = Features.getAddress(this.__wizard, this.__element);
      const own = isTarget ? { node: address && address.getNode(), attribute: 'target' } : { node, attribute };
      this.__editor = this._addReferenceEditor(content, {
        type: elementName,
        reference: references[attribute],
        own,
        names: MetaFields.getAll(node.ownerDocument, [elementName])
          .map(setting => setting.getAttribute('name'))
          .filter(name => name),
        // the address needs one
        emptyLabel: isTarget ? null : this.tr('Default'),
        createNode: () => this._createReferenceNode(elementName, attribute),
        withoutIcons: attribute === 'progress-mapping' || !this._showsIcon()
      });
      this.__editor.addListener('change', ev => {
        references[attribute] = ev.getData();
        this._scheduleUpdate();
      });
    },

    _createConditionStep(content, step) {
      const { Features } = cv.ui.manager.editor.visual;
      const value = this.__value;
      const doc = this.__element.getNode().ownerDocument;
      const group = new qx.ui.form.RadioGroup();
      const inputs = {};
      const { mapping, node, scope, source } = value.condition;
      const mappings = Features.getConditionMappings(doc, mapping && !node ? mapping : source);
      let editor = null;
      const update = () => {
        const type = group.getModelSelection().getItem(0);
        const input = inputs[type];
        value.condition = { type };
        if (type === 'mapping') {
          const { name, ...changes } = editor.getReference();
          Object.assign(value.condition, { mapping: name }, changes);
        } else if (input) {
          value.condition.value = input.getValue();
        }
        Object.entries(inputs).forEach(([key, { widget }]) => widget.setEnabled(key === type));
        // its entries need a lot of space
        if (editor) {
          editor.setVisibility(type === 'mapping' ? 'visible' : 'excluded');
        }
        this.__editor = type === 'mapping' ? editor : null;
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
        }
        if (inputs[type]) {
          inputs[type].widget.setEnabled(value.condition.type === type);
          row.add(inputs[type].widget, { flex: 1 });
        }
        content.add(row);
        if (type === 'mapping') {
          const reference = { name: mapping || '' };
          if (node) {
            Object.assign(reference, { node, scope }, source ? { source } : {});
          }
          const address = Features.getAddress(this.__wizard, this.__element);
          editor = this._addReferenceEditor(content, {
            type: 'cv-mapping',
            reference,
            own: address ? { node: address.getNode(), attribute: 'mapping' } : null,
            names: mappings,
            createNode: () => this._createConditionNode(),
            results: step.values.map(({ id, name }) => ({ value: id, label: name }))
          });
          editor.setMarginLeft(24);
          editor.addListener('change', update);
          editor.setVisibility(value.condition.type === 'mapping' ? 'visible' : 'excluded');
          this.__editor = value.condition.type === 'mapping' ? editor : null;
        }
      }
      group.setModelSelection([value.condition.type]);
      group.addListener('changeSelection', update);
    },

    // The result has to be boolean, any text would be true
    _createConditionNode() {
      const value = parseFloat(this._getDecodedText());
      return this._createSetting(
        'cv-mapping',
        [
          [{ 'range-min': '' + (isNaN(value) ? 1 : Math.floor(value)), 'range-max': '100' }, 'true'],
          [{ value: '*' }, 'false']
        ],
        { type: 'boolean' }
      );
    },

    /**
     * @return {Map} the selected element that shows the value, see
     *   {@link cv.ui.manager.editor.visual.Wizards#getWizards}
     */
    _getComponent() {
      const { values } = this.__steps.find(({ type }) => type === 'component');
      return values.find(({ id }) => id === this.__value.component.name);
    },

    // What shows the value, and its settings
    _createComponentStep(content, { values }) {
      const row = new qx.ui.container.Composite(new qx.ui.layout.Flow(16, 6));
      const details = new qx.ui.container.Composite(new qx.ui.layout.VBox(6));
      const group = new qx.ui.form.RadioGroup();
      const showDetails = () => {
        const { description, options } = this._getComponent();
        details.removeAll().forEach(child => child.destroy());
        const label = new qx.ui.basic.Label(description);
        label.set({ rich: true, opacity: 0.85, allowGrowX: true });
        details.add(label);
        this._createOptions(details, options, this.__value.component.options);
      };
      for (const { id, name } of values) {
        const button = new qx.ui.form.RadioButton(name);
        button.setModel(id);
        group.add(button);
        row.add(button);
      }
      group.setModelSelection([this.__value.component.name]);
      group.addListener('changeSelection', () => {
        const { component } = this.__value;
        const name = group.getModelSelection().getItem(0);
        // the settings are still there if the user only wants to look at the others
        this.__components[component.name] = component.options;
        const { defaults, options } = values.find(({ id }) => id === name);
        this.__value.component = {
          name,
          options:
            this.__components[name] ||
            Object.fromEntries(options.map(({ attribute }) => [attribute, defaults[attribute] || '']))
        };
        showDetails();
        this._update();
      });
      content.add(row);
      content.add(details);
      showDetails();
    },

    // The text is used as it is, the values are only examples
    _createTextOption(content, { attribute, name, values, owner, isNumber, isOptional }, current) {
      const row = new qx.ui.container.Composite(new qx.ui.layout.HBox(8));
      const label = new qx.ui.basic.Label(name);
      label.set({ alignY: 'middle', width: 160 });
      const textField = new qx.ui.form.TextField(current[attribute]);
      const isComponent = current !== this.__value.options;
      const hasDefault = owner === 'widget' || (isComponent && (isOptional || !isNumber));
      textField.set({ liveUpdate: true, minWidth: 0, placeholder: hasDefault ? this.tr('Default') : null });
      row.add(label);
      row.add(textField, { flex: 1 });
      if (values.length > 0) {
        const getExample = () => (values.some(({ id }) => id === textField.getValue()) ? textField.getValue() : '');
        const select = this._createSelect(
          [{ label: this.tr('Examples'), value: '' }].concat(
            values.map(({ id, name: text }) => ({ label: text, value: id }))
          ),
          id => id && textField.setValue(id)
        );
        select.update(getExample());
        select.widget.setMinWidth(0);
        textField.addListener('changeValue', () => select.update(getExample()));
        row.add(select.widget, { flex: 1 });
      }
      textField.addListener('changeValue', () => {
        current[attribute] = (textField.getValue() || '').trim();
        this._scheduleUpdate();
      });
      content.add(row);
    },

    /**
     * @param content {qx.ui.container.Composite}
     * @param options {Map[]} see {@link cv.ui.manager.editor.visual.Wizards#getWizards}
     * @param texts {Map} attribute => value, is changed by the user
     */
    _createOptions(content, options, texts) {
      for (const option of options) {
        const { attribute, name, values, isText } = option;
        if (isText) {
          this._createTextOption(content, option, texts);
          continue;
        }
        // the question of the step already explains a single one
        if (options.length > 1 || texts !== this.__value.options) {
          const title = new qx.ui.basic.Label(name);
          title.setFont('bold');
          content.add(title);
        }
        const current = texts[attribute];
        const choices = values.slice();
        if (current && !values.some(({ id }) => id === current)) {
          // it is possible, but most users do not need it
          const label = cv.ui.manager.editor.visual.ElementFields.getValueLabel(attribute, current);
          choices.push({ id: current, name: label || current });
        }
        const selected = choices.find(({ id, isDefault }) => (current ? id === current : isDefault || id === ''));
        const group = new qx.ui.form.RadioGroup();
        group.setAllowEmptySelection(!selected);
        for (const { id, name: label } of choices) {
          const button = new qx.ui.form.RadioButton(label);
          button.setModel(id);
          group.add(button);
          content.add(button);
        }
        group.setModelSelection(selected ? [selected.id] : []);
        group.addListener('changeSelection', () => {
          const choice = choices.find(({ id }) => id === group.getModelSelection().getItem(0));
          if (!choice) {
            return;
          }
          group.setAllowEmptySelection(false);
          texts[attribute] = choice.isDefault ? '' : choice.id;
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
        const isCondition = this.__steps[this.__step].result === 'boolean';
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

    /**
     * @return {String|null} readable text if the current value is a date
     */
    _getDecodedDate() {
      const value = this._getDecodedValue();
      // it has been created in another window
      return Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value) ? value.toLocaleString() : null;
    },

    _getStateText() {
      const date = this._getDecodedDate();
      if (date) {
        return date;
      }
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
      const { AddressChooser, IconChooser, WidgetPreview } = cv.ui.manager.editor.visual;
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

        case 'icon-chooser':
        case 'address-chooser':
        case 'source-chooser':
          control = id === 'icon-chooser' ? new IconChooser() : new AddressChooser();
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
    this.__steps = null;
    this.__components = null;
    this.__valueLabel = null;
    this.__editor = null;
  }
});
