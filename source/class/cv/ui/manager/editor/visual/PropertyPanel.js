/* PropertyPanel.js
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
 * Form to edit the selected element of the visual editor. It is shown next to the preview, every change is applied
 * immediately.
 *
 * The fields are described by {@link cv.ui.manager.editor.visual.ElementFields}. This panel does not change the config,
 * that is done by the editor when it receives one of the events.
 *
 * Without an element it can also show a list of the settings of the visu, see {@link #settings}.
 *
 * Experts can also edit the XML of the element, or of the whole config if there is none. That text is applied by
 * {@link #sourceApplier} as soon as the user stops typing for a moment, and the form cannot be shown again as long as
 * the text is not valid.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.PropertyPanel', {
  extend: qx.ui.core.Widget,
  include: cv.ui.manager.editor.visual.MInputs,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this._setLayout(new qx.ui.layout.VBox());
    this.set({ minWidth: cv.ui.manager.editor.visual.PropertyPanel.MIN_WIDTH, backgroundColor: 'surface' });
    this.__inputs = new Map();
    this.__openHelp = new Set();
    this._createChildControl('header');
    this._createChildControl('tabs');
    this.protectTextFields(this);
    this.refresh();
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** Data is a map with the keys field and value */
    change: 'qx.event.type.Data',

    /** The user is typing XML that is not applied yet, or it has been applied or discarded, see isSourceApplied */
    changeSourceApplied: 'qx.event.type.Data',

    /** Remove the child element of a field, data is the field */
    remove: 'qx.event.type.Data',

    /** Edit the child element of a field, data is the field */
    edit: 'qx.event.type.Data',

    /** Replace the child element of a field with another one, data is the field */
    replace: 'qx.event.type.Data',

    /** Configure a feature of the element with its wizard, data is the wizard */
    openFeature: 'qx.event.type.Data',

    /** Remove a feature of the element, data is its wizard */
    removeFeature: 'qx.event.type.Data',

    /** Add another address, data is the name of the slot */
    addAddress: 'qx.event.type.Data',

    /** Edit a setting of the visu, data is its node */
    openSetting: 'qx.event.type.Data',

    /** Add a setting, data is the name of the element */
    addSetting: 'qx.event.type.Data',

    /** Delete a setting, data is its node */
    deleteSetting: 'qx.event.type.Data',

    /** The user wants to see the list of the settings again */
    showSettings: 'qx.event.type.Event',

    /**
     * The user wants to edit the mapping or styling that is selected in a field, or a new one for this field.
     * Data is a map with the keys field and isNew.
     */
    editReference: 'qx.event.type.Data',

    /** The user wants to go back to the element the setting is used by, see {@link #origin} */
    showOrigin: 'qx.event.type.Event',

    /** The user wants to edit the element that contains the current one */
    showParent: 'qx.event.type.Event',

    /** The user wants to see the source of the whole config instead of the one of an element */
    showWholeConfig: 'qx.event.type.Event',

    /** The user wants to add an element to the current one, data is its name */
    addChild: 'qx.event.type.Data',

    /** The user wants to add a value to an element that can have any, data is its name */
    addValue: 'qx.event.type.Data',

    /**
     * The user wants to move a child element, data is a map with the keys field, target and position (before or after)
     */
    moveChild: 'qx.event.type.Data',

    /** A file that is used by the config has another content now */
    reloadPreview: 'qx.event.type.Event',

    /** The user wants to add what is missing, data is the action of the hint, see {@link #hintProvider} */
    hintAction: 'qx.event.type.Data',

    /** The user wants to leave the form with the keyboard */
    leave: 'qx.event.type.Event',

    /** The user wants to hide this panel */
    close: 'qx.event.type.Event'
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    element: {
      check: 'cv.ui.manager.model.XmlElement',
      nullable: true,
      init: null,
      apply: '_applyElement'
    },

    /**
     * True while the settings of the visu (the content of cv-meta) are edited. The list with all of them is shown when
     * there is no element.
     */
    settings: {
      check: 'Boolean',
      init: false,
      apply: '_applySettings'
    },

    /**
     * Function that returns (a promise for) the client of a backend of the edited config. Gets the name of the backend
     * as parameter, it is empty for the default one.
     */
    clientProvider: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Function that returns the document that contains the settings, or null
     */
    documentProvider: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Function that returns the definition of the form field for a schema attribute
     */
    attributeDefinition: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * The features that can be configured with a wizard, see {@link cv.ui.manager.editor.visual.Wizards#getWizards}
     */
    wizards: {
      check: 'Array',
      nullable: true,
      init: null,
      apply: 'refresh'
    },

    /**
     * False if the settings of the visu cannot be changed
     */
    editable: {
      check: 'Boolean',
      init: true,
      apply: 'refresh'
    },

    /**
     * Function that checks a value before it is applied, returns an error message or null
     */
    validator: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Show also the settings most users do not need
     */
    advanced: {
      check: 'Boolean',
      init: false,
      apply: 'refresh'
    },

    /**
     * Show the form or the XML of the element
     */
    mode: {
      check: ['form', 'source'],
      init: 'form',
      apply: '_applyMode',
      event: 'changeMode'
    },

    /**
     * True if only the source can be shown, because the config cannot be read
     */
    sourceOnly: {
      check: 'Boolean',
      init: false,
      apply: '_applySourceOnly'
    },

    /**
     * Function that returns the XML of an element, or of the whole config without an element. Null if there is nothing
     * to show.
     */
    sourceProvider: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Function that gets the element (null for the whole config) and its new XML, checks it and applies it if it is
     * valid. Returns a promise with the errors (maps with the keys message, line, startColumn and endColumn), or with
     * null when the result is not needed anymore. The XML has been applied nevertheless if all errors have the key
     * existing.
     */
    sourceApplier: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Function that gets the element and its XML, and returns a promise with the errors it already has, like
     * {@link #sourceApplier}, but without changing anything
     */
    sourceChecker: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Function that gets the element and returns the XML in front of it that the suggestions in the source need,
     * see {@link cv.ui.manager.editor.visual.SourceEditor#completionContext}
     */
    sourceContext: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Element whose form has opened the setting that is shown, the user gets back to it instead of the list
     */
    origin: {
      check: 'cv.ui.manager.model.XmlElement',
      nullable: true,
      init: null,
      apply: '_updateBackButton'
    },

    /**
     * Function that gets the element and returns what is still missing to use it, or null. This is a map with the keys
     * message, label (of the button) and action (what the button does, there is none without it).
     */
    hintProvider: {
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
    // time in ms without typing until the XML is applied
    SOURCE_DELAY: 500,
    MIN_WIDTH: 330,
    // value of the option that creates a new mapping or styling
    NEW_REFERENCE: '#new'
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    // field ID => input, see _createInput
    __inputs: null,
    __signature: null,
    __updating: false,
    __chooserInput: null,
    __flushing: false,
    // something has been changed while flushing
    __refreshNeeded: false,
    // IDs of the fields whose explanation is shown
    __openHelp: null,
    // menus are not children of this panel
    __popups: null,
    // element whose XML is shown, null is the whole config and undefined nothing
    __sourceElement: undefined,
    // errors of the text that is shown, null while it is checked
    __sourceErrors: null,
    __sourceTimer: null,
    __sourcePromise: null,
    __sourceApplied: true,
    // what is shown below the source, see _showSourceErrors
    __shownErrors: null,
    __errorIndex: 0,
    __isErrorRevealed: false,
    __errorMessage: '',
    __switching: false,

    _applyElement() {
      this._commitTexts();
      this.__openHelp.clear();
      this._showContent();
    },

    _applySettings() {
      this._showContent();
    },

    _showContent() {
      if (this._isSettingsList() && this.getMode() === 'source') {
        // the user wants to see the list, its source is the whole config
        this.setMode('form');
      }
      this._updateBackButton();
      this.refresh();
    },

    _updateBackButton() {
      const target = this._getParent() || (this.isSettings() && this.getOrigin());
      const hasList = this.isSettings() && !this._isSettingsList();
      let toolTipText = this.tr('All settings of the visu');
      if (target) {
        toolTipText = cv.ui.manager.editor.visual.ElementNames.getTitle(target.getNode());
      } else if (this._isBelowConfig()) {
        toolTipText = this.tr('Whole configuration');
      }
      this.getChildControl('back').set({
        visibility: target || hasList || this._isBelowConfig() ? 'visible' : 'excluded',
        toolTipText
      });
    },

    /**
     * @return {Boolean} true if the source of the whole config is the next one around the source that is shown
     */
    _isBelowConfig() {
      return this.getMode() === 'source' && !this.isSettings() && !this._isWholeConfig() && !this._getParent();
    },

    _onBack() {
      if (this._getParent()) {
        this.fireEvent('showParent');
      } else if (this._isBelowConfig()) {
        this.fireEvent('showWholeConfig');
      } else {
        this.fireEvent(this.getOrigin() ? 'showOrigin' : 'showSettings');
      }
    },

    /**
     * @return {cv.ui.manager.model.XmlElement|null} the element that contains the current one, if it can also be edited
     */
    _getParent() {
      const element = this.getElement();
      const parent = element && !this.isSettings() && element.getName() !== 'cv-page' ? element.getParent() : null;
      return parent && !['config', 'main'].includes(parent.getName()) ? parent : null;
    },

    /**
     * @return {Boolean} true if the source is the one of the whole config
     */
    _isWholeConfig() {
      const element = this.getElement();
      return !element || !element.getParent();
    },

    _updateTitle() {
      const element = this.getElement();
      let title = this._isSettingsList() ? this.tr('Settings of the visu') : this.tr('Properties');
      if (this.getMode() === 'source' && this._isWholeConfig()) {
        title = this.tr('Whole configuration');
      } else if (element) {
        title = cv.ui.manager.editor.visual.ElementNames.getTypeName(element.getName());
      }
      this.getChildControl('title').setValue(title);
    },

    _isSettingsList() {
      return this.isSettings() && !this.getElement();
    },

    /**
     * Show the current state of the element
     */
    refresh() {
      if (this.__flushing) {
        // the inputs are still needed
        this.__refreshNeeded = true;
        return;
      }
      this.__refreshNeeded = false;
      const { ElementFields } = cv.ui.manager.editor.visual;
      const element = this.getElement();
      const fields = element ? ElementFields.getFields(element) : [];
      const addable = element ? ElementFields.getAddableAddresses(element) : [];
      const children = element ? ElementFields.getAddableElements(element) : [];
      const settings = this._isSettingsList() ? this._getSettings() : null;
      const getHint = this.getHintProvider();
      const hint = element && getHint ? getHint(element) : null;
      // it is not necessary to create everything again if only the values have changed, that would also take the focus
      const features = element ? this._getFeatures(element) : [];
      const hasWizards = this._moveAddresses(element, fields);
      const signature = JSON.stringify([
        element && element.toHashCode(),
        element && element.isEditable(),
        this.isEditable(),
        this.isAdvanced(),
        fields.map(field => [field.id, field.type, field.label, field.section]),
        addable,
        children,
        hint,
        features.map(({ wizard, text }) => [wizard.id, wizard.name, text]),
        hasWizards,
        settings && settings.map(({ id, title, usage }) => [id, title, usage])
      ]);
      this.__updating = true;
      if (signature !== this.__signature) {
        this.__signature = signature;
        this._rebuild(element, fields, addable, settings, children, hint, features, hasWizards);
      }
      for (const field of fields) {
        const input = this.__inputs.get(field.id);
        if (input) {
          input.field = field;
          input.update(field);
          input.updateHelp(field);
        }
      }
      this.__updating = false;
      this._updateTitle();
      this._refreshSource();
    },

    /*
    ***********************************************
      SOURCE
    ***********************************************
    */

    /**
     * @return {Boolean} false if the XML that is shown has not been applied yet, or if it is not valid
     */
    isSourceApplied() {
      return (
        this.getMode() !== 'source' ||
        (!this.__sourceTimer && Array.isArray(this.__sourceErrors) && this.__sourceErrors.length === 0)
      );
    },

    _updateSourceApplied() {
      const applied = this.isSourceApplied();
      if (applied !== this.__sourceApplied) {
        this.__sourceApplied = applied;
        this.fireDataEvent('changeSourceApplied', applied);
      }
    },

    /**
     * @return {String|null} the XML that has not been applied yet
     */
    getPendingSource() {
      return this.isSourceApplied() ? null : this.getChildControl('source').getValue();
    },

    /**
     * Forget the XML that is shown, another config is loaded
     */
    resetSource() {
      this._cancelSource();
      this.__sourceElement = undefined;
      this.getChildControl('source').set({ readOnly: true });
      this.getChildControl('source').setValue('');
      this._showSourceErrors([]);
      this.setSourceOnly(false);
    },

    _applySourceOnly(value) {
      this.getTab('form').setEnabled(!value);
      this.getChildControl('close').setVisibility(value ? 'excluded' : 'visible');
      if (value) {
        this.setMode('source');
      }
    },

    /**
     * Continue with XML that has not been applied yet
     * @param source {String} see {@link #getPendingSource}
     */
    setPendingSource(source) {
      this.setMode('source');
      this.getChildControl('source').setValue(source);
      this._onSourceInput();
    },

    /**
     * Apply the XML that has been typed, without waiting for the user to stop typing
     * @return {Promise<Boolean>} true if the XML is valid and has been applied
     */
    async applySource() {
      if (this.getMode() !== 'source' || this.__sourceElement === undefined) {
        return true;
      }
      if (this.__sourceTimer) {
        this._applySource();
      }
      // the text might be changed while it is checked
      while (this.__sourcePromise) {
        const promise = this.__sourcePromise;
        await promise;
        if (promise === this.__sourcePromise) {
          break;
        }
      }
      return this.isSourceApplied();
    },

    /**
     * Show the form again, which is only possible when the XML is valid
     * @return {Promise<Boolean>} true if the form is shown
     */
    async showForm() {
      if (this.getMode() === 'form') {
        return true;
      }
      if (await this.applySource()) {
        this.setMode('form');
        return true;
      }
      this.getChildControl('source').focus();
      return false;
    },

    _applyMode(mode) {
      const source = mode === 'source';
      this.__switching = true;
      this.getChildControl('tabs').setSelection([this.getTab(mode)]);
      this.__switching = false;
      this.__sourceElement = undefined;
      this._updateBackButton();
      if (source) {
        this.flush();
        this._updateTitle();
        this._refreshSource();
      } else {
        this._cancelSource();
        this.refresh();
      }
    },

    /**
     * @param mode {String} 'form' or 'source'
     * @return {qx.ui.tabview.Page}
     */
    getTab(mode) {
      return this.getChildControl('tabs')
        .getChildren()
        .find(page => page.getUserData('mode') === mode);
    },

    _onTabChange(mode) {
      if (this.__switching || mode === this.getMode()) {
        return;
      }
      if (mode === 'source') {
        this.setMode('source');
        this.getChildControl('source').focus();
        return;
      }
      // stays in the source until it is clear that the XML is valid
      this.__switching = true;
      this.getChildControl('tabs').setSelection([this.getTab('source')]);
      this.__switching = false;
      this.showForm();
    },

    /**
     * Show the XML of the element or of the whole config, unless the user is changing it
     */
    _refreshSource() {
      if (this.getMode() !== 'source') {
        return;
      }
      const element = this.getElement();
      const editor = this.getChildControl('source');
      const provider = this.getSourceProvider();
      const isOther = element !== this.__sourceElement;
      if (isOther) {
        this._cancelSource();
        this.__sourceElement = element;
      }
      // changes from somewhere else, e.g. undo, are shown as long as the user is not typing
      if (isOther || (this.isSourceApplied() && !editor.hasFocus())) {
        const content = provider ? provider(element) : null;
        const text = content || '';
        const isChanged = isOther || text !== editor.getValue();
        editor.set({ readOnly: content === null || !(element ? element.isEditable() : this.isEditable()) });
        editor.setValue(text);
        if (isChanged) {
          this._showSourceErrors([]);
          if (content !== null) {
            this._checkExistingSource(element, text, isOther);
          }
        }
      }
    },

    /**
     * Show the errors the element already has, e.g. from the text editor. They do not prevent the user from leaving,
     * but the XML is not applied before they are fixed.
     * @param element {cv.ui.manager.model.XmlElement|null}
     * @param text {String} its XML
     * @param reveal {Boolean} scroll to the first error
     */
    _checkExistingSource(element, text, reveal) {
      const checker = this.getSourceChecker();
      if (!checker) {
        return;
      }
      Promise.resolve(checker(element, text))
        .catch(e => {
          this.error(e);
          return null;
        })
        .then(errors => {
          const isCurrent =
            !this.isDisposed() &&
            element === this.__sourceElement &&
            text === this.getChildControl('source').getValue() &&
            this.isSourceApplied();
          if (isCurrent && errors && errors.length > 0) {
            this._showSourceErrors(errors, true);
            if (reveal) {
              this._showNextError();
            }
          }
        });
    },

    _cancelSource() {
      if (this.__sourceTimer) {
        clearTimeout(this.__sourceTimer);
        this.__sourceTimer = null;
      }
      this.__sourcePromise = null;
      this.__sourceErrors = [];
      this._updateSourceApplied();
    },

    _onSourceInput() {
      this.__sourceErrors = null;
      if (this.__sourceTimer) {
        clearTimeout(this.__sourceTimer);
      }
      this.__sourceTimer = setTimeout(
        () => this._applySource(),
        cv.ui.manager.editor.visual.PropertyPanel.SOURCE_DELAY
      );
      this.getChildControl('source-message').set({
        value: this.tr('Checking...'),
        textColor: null,
        visibility: 'visible'
      });
      this.getChildControl('next-error').exclude();
      this._updateSourceApplied();
    },

    _applySource() {
      if (this.__sourceTimer) {
        clearTimeout(this.__sourceTimer);
        this.__sourceTimer = null;
      }
      const element = this.__sourceElement;
      const applier = this.getSourceApplier();
      const text = this.getChildControl('source').getValue();
      if (element === undefined || !applier) {
        return;
      }
      const promise = Promise.resolve(applier(element, text))
        .catch(e => {
          this.error(e);
          return [{ message: '' + e }];
        })
        .then(errors => {
          const isCurrent =
            promise === this.__sourcePromise &&
            !this.isDisposed() &&
            element === this.__sourceElement &&
            text === this.getChildControl('source').getValue();
          if (isCurrent) {
            this.__sourcePromise = null;
            if (errors) {
              this._showSourceErrors(errors, errors.length > 0 && errors.every(error => error.existing));
            }
          }
        });
      this.__sourcePromise = promise;
    },

    /**
     * @param errors {Map[]} see {@link #sourceApplier}
     * @param existing {Boolean?} true if these errors are not caused by what the user has changed since the XML has
     *   been applied, they do not prevent the user from doing something else
     */
    _showSourceErrors(errors, existing) {
      this.__sourceErrors = existing ? [] : errors;
      this.getChildControl('source').setErrors(errors);
      this.__shownErrors = errors;
      this.__errorIndex = 0;
      this.__isErrorRevealed = false;
      if (!existing) {
        this.__errorMessage = this.tr('The XML is not valid, so it is not applied.');
      } else if (this.isSourceOnly()) {
        this.__errorMessage = this.tr('The configuration cannot be read because of this error.');
      } else if (this._isWholeConfig()) {
        this.__errorMessage = this.tr(
          'This configuration has errors. Changes are applied as long as there are no more of them.'
        );
      } else {
        this.__errorMessage = this.tr('This element already has errors. Changes are only applied when they are fixed.');
      }
      this._updateSourceMessage();
      this._updateSourceApplied();
    },

    _updateSourceMessage() {
      const { length } = this.__shownErrors;
      const error = this.__shownErrors[this.__errorIndex];
      let message = '';
      if (error) {
        const count = length > 1 ? this.tr('Error %1 of %2', this.__errorIndex + 1, length) + ', ' : '';
        const line = error.line ? this.tr('Line %1', error.line) + ': ' : '';
        message = this.__errorMessage + '<br/>' + qx.bom.String.escape(count + line + error.message);
      }
      this.getChildControl('source-message').set({
        value: message,
        textColor: 'invalid-color',
        visibility: message ? 'visible' : 'excluded'
      });
      this.getChildControl('next-error').set({
        label: length > 1 ? this.tr('Next error') : this.tr('Show error'),
        visibility: message ? 'visible' : 'excluded'
      });
    },

    /**
     * Scroll to the error that is described below the source, or to the next one if that has already been done
     */
    _showNextError() {
      if (this.__shownErrors.length === 0) {
        return;
      }
      if (this.__isErrorRevealed) {
        this.__errorIndex = (this.__errorIndex + 1) % this.__shownErrors.length;
        this._updateSourceMessage();
      }
      this.__isErrorRevealed = true;
      this.getChildControl('source').showError(this.__shownErrors[this.__errorIndex]);
    },

    /**
     * Apply everything the user has typed, normally that happens when the input field loses the focus
     */
    flush() {
      this._commitTexts();
      if (!this.__refreshNeeded) {
        return;
      }
      // the fields have to know what has been added for them, or it would be added again
      const focused = qx.ui.core.FocusHandler.getInstance().getFocusedWidget();
      const id = Array.from(this.__inputs.keys()).find(key => {
        const { textField } = this.__inputs.get(key);
        return textField && textField === focused;
      });
      const input = this.__inputs.get(id);
      this.refresh();
      if (input && this.__inputs.has(id) && this.__inputs.get(id) !== input) {
        // the user might want to continue typing
        this.__inputs.get(id).focus();
      }
    },

    _commitTexts() {
      if (this.__sourceTimer) {
        this._applySource();
      }
      this.__flushing = true;
      for (const { textField, commitText } of this.__inputs.values()) {
        if (textField && textField.isEnabled() && !this._isUntouched(textField)) {
          commitText();
        }
      }
      this.__flushing = false;
    },

    /**
     * What is shown is not always the same as in the config, e.g. without spaces at the end. That is no change of the
     * user.
     * @param textField {qx.ui.core.Widget}
     * @return {Boolean} true if the user has not changed the text
     */
    _isUntouched(textField) {
      const { EntryList } = cv.ui.manager.editor.visual;
      const applied = textField.getUserData('applied');
      return typeof applied === 'string' && EntryList.isSameText(textField, applied);
    },

    /**
     * Set the focus to the first text, so that the one of a template can be replaced by typing. Without any text it is
     * the first field.
     */
    focusFirst() {
      const inputs = this.getInputs();
      const first = inputs.find(({ field }) => field.type === 'text' && field.value) || inputs[0];
      if (first) {
        first.focus();
      }
    },

    /**
     * @return {Map[]} the inputs of all fields that are shown
     */
    getInputs() {
      return Array.from(this.__inputs.values());
    },

    /**
     * @param id {String} ID of a field
     * @return {Map|undefined}
     */
    getInput(id) {
      return this.__inputs.get(id);
    },

    /*
    ***********************************************
      FORM
    ***********************************************
    */

    _rebuild(element, fields, addable, settings, children = [], hint = null, features = [], hasWizards = false) {
      const form = this.getChildControl('form');
      this.__inputs.clear();
      this._destroyPopups();
      form.removeAll().forEach(child => child.destroy());
      if (settings) {
        this._createSettingsList(settings).forEach(widget => form.add(widget));
        return;
      }
      if (!element) {
        const hint = new qx.ui.basic.Label(this.tr('Select an element in the preview to edit it.'));
        hint.set({ rich: true });
        form.add(hint);
        return;
      }
      const explanation = this._createExplanation(element);
      if (explanation) {
        form.add(explanation);
      }
      if (hint) {
        form.add(this._createHint(hint));
      }
      const editable = element.isEditable();
      const addresses = fields.filter(field => field.section === 'addresses');
      const add = field => {
        const input = this._createInput(field, editable);
        input.field = field;
        this.__inputs.set(field.id, input);
        form.add(input.widget);
      };
      fields.filter(field => field.section === 'general').forEach(add);
      // widgets work without additional elements
      const advancedAddresses = fields.filter(field => field.section === 'advanced-addresses');
      const isWidget = addable.some(slot => slot) || [...addresses, ...advancedAddresses].some(({ slot }) => slot);
      if (children.length > 0 && !isWidget) {
        form.add(this._createAddChildButton(children));
      }

      const addAddresses = (list, canAdd) => {
        if (list.length > 0 || canAdd) {
          form.add(this._createTitle(this.tr('Addresses')));
          list.forEach(add);
          if (canAdd) {
            form.add(this._createAddButton(addable, addresses.length + advancedAddresses.length > 0));
          }
        }
      };
      const canAddAdvanced = hasWizards && addable.length > 0;
      addAddresses(addresses, !hasWizards && addable.length > 0);

      if (features.length > 0) {
        form.add(this._createTitle(this.tr('Features')));
        this._createFeatures(features, editable).forEach(widget => form.add(widget));
      }

      if (!this._isSettingsList() && editable && element.getSchemaElement().isAnyAttributeAllowed()) {
        form.add(this._createAddValue(fields));
      } else if (fields.length === 0 && addable.length === 0 && children.length === 0) {
        const hint = new qx.ui.basic.Label(
          this.tr('This element has no settings here. It can be edited in the source code.')
        );
        hint.set({ rich: true });
        form.add(hint);
      }

      const advanced = fields.filter(field => field.section === 'advanced');
      if (advanced.length > 0 || advancedAddresses.length > 0 || canAddAdvanced || (isWidget && children.length > 0)) {
        const button = new qx.ui.form.Button(
          this.tr('Advanced'),
          cv.theme.dark.Images.getIcon(this.isAdvanced() ? 'drop-up' : 'drop-down', 18)
        );
        button.set({ marginTop: 12, iconPosition: 'right', center: true });
        button.addListener('execute', () => this.toggleAdvanced());
        form.add(button);
        if (this.isAdvanced()) {
          addAddresses(advancedAddresses, canAddAdvanced);
          advanced.forEach(add);
          if (isWidget && children.length > 0) {
            form.add(this._createAddChildButton(children));
          }
        }
      }
    },

    /**
     * Most users do not need the fields of the addresses that are configured in a wizard
     * @param element {cv.ui.manager.model.XmlElement|null}
     * @param fields {Map[]} their section is changed
     * @return {Boolean} true if the element has wizards for its addresses
     */
    _moveAddresses(element, fields) {
      if (!element || this.isSettings()) {
        return false;
      }
      const { ElementFields, Features } = cv.ui.manager.editor.visual;
      const { nodes, slots, isUsed } = Features.getConfigurable(this.getWizards() || [], element);
      for (const field of isUsed ? fields.filter(({ section }) => section === 'addresses') : []) {
        const { child, slot } = field;
        const isCovered = child ? nodes.includes(child.getNode()) : slots.includes(slot);
        if (isCovered || ElementFields.ADVANCED_SLOTS.includes(slot)) {
          field.section = 'advanced-addresses';
        }
      }
      return isUsed;
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {Map[]} features the element has or can have, with the keys wizard, text (null if it is not used) and
     *   removable
     */
    _getFeatures(element) {
      const { Features } = cv.ui.manager.editor.visual;
      return this.isSettings()
        ? []
        : (this.getWizards() || [])
            .filter(wizard => Features.isAvailable(wizard, element))
            .map(wizard => {
              const value = Features.read(wizard, element);
              // the widget makes no sense without a required one, so it must not only be in the menu
              const missing = wizard.required ? '' + this.tr('Not configured yet') : null;
              return {
                wizard,
                removable: Features.isRemovable(wizard, element),
                text: value ? Features.describe(value, wizard) : missing
              };
            });
    },

    /**
     * @param features {Map[]} see {@link #_getFeatures}
     * @param editable {Boolean}
     * @return {qx.ui.core.Widget[]}
     */
    _createFeatures(features, editable) {
      const { IconChooser } = cv.ui.manager.editor.visual;
      const escape = text => qx.bom.String.escape(text);
      const widgets = features
        .filter(({ text }) => text !== null)
        .map(({ wizard, text, removable }) => {
          const row = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
          const button = new qx.ui.form.Button(
            `${IconChooser.getHtml(wizard.icon, 18)} <b>${escape(wizard.name)}</b><br/><small>${escape(text)}</small>`
          );
          button.set({ rich: true, center: false, minWidth: 0, toolTipText: wizard.description });
          button.addListener('execute', () => this.fireDataEvent('openFeature', wizard));
          row.add(button, { flex: 1 });
          if (removable) {
            const remove = () => this.fireDataEvent('removeFeature', wizard);
            row.add(this._createSmallButton('delete', this.tr('Remove'), remove));
          }
          row.setUserData('feature', wizard.id);
          row.setEnabled(editable);
          return row;
        });
      const unused = features.filter(({ text }) => text === null);
      if (unused.length > 0) {
        const menu = new qx.ui.menu.Menu();
        this.__popups.push(menu);
        for (const { wizard } of unused) {
          const item = new qx.ui.menu.Button(wizard.name);
          item.setToolTipText(wizard.description);
          item.setUserData('feature', wizard.id);
          item.addListener('execute', () => this.fireDataEvent('openFeature', wizard));
          menu.add(item);
        }
        const button = new qx.ui.form.MenuButton(this.tr('Add feature'), cv.theme.dark.Images.getIcon('add', 18), menu);
        button.set({ alignX: 'left', iconPosition: 'left', enabled: editable });
        button.setUserData('add', 'feature');
        widgets.push(button);
      }
      return widgets;
    },

    /**
     * @return {Map[]} all settings of the visu, with the keys node, id, title and usage
     */
    _getSettings() {
      const { MetaFields, ElementNames } = cv.ui.manager.editor.visual;
      const getDocument = this.getDocumentProvider();
      const doc = getDocument ? getDocument() : null;
      if (!doc) {
        return [];
      }
      return [doc.documentElement, ...MetaFields.getAll(doc)].map(node => ({
        node,
        // the same node is still used after its content has been changed
        id: qx.core.ObjectRegistry.toHashCode(node),
        title: MetaFields.getTitle(node) || ElementNames.getTypeName(node.nodeName),
        usage: MetaFields.getUsageCount(node)
      }));
    },

    /**
     * @param settings {Map[]} see {@link #_getSettings}
     * @return {qx.ui.core.Widget[]}
     */
    _createSettingsList(settings) {
      const { MetaFields, ElementNames } = cv.ui.manager.editor.visual;
      const getDocument = this.getDocumentProvider();
      const doc = getDocument ? getDocument() : null;
      const widgets = [];
      for (const { names, label, help, add } of MetaFields.GROUPS) {
        widgets.push(this._createTitle(label.translate()));
        if (help) {
          const description = new qx.ui.basic.Label(help.translate());
          description.set({ rich: true, font: 'small' });
          widgets.push(description);
        }
        for (const setting of settings.filter(({ node }) => names.includes(node.nodeName))) {
          widgets.push(this._createSettingRow(setting, names.length > 1));
        }

        if (!add) {
          // always exists
          continue;
        }
        const icon = cv.theme.dark.Images.getIcon('add', 18);
        let button;
        if (names.length === 1) {
          button = new qx.ui.form.Button(add.translate(), icon);
          button.addListener('execute', () => this.fireDataEvent('addSetting', names[0]));
        } else {
          const menu = new qx.ui.menu.Menu();
          for (const name of names) {
            const item = new qx.ui.menu.Button(ElementNames.getTypeName(name));
            item.setEnabled(!!doc && MetaFields.canAdd(doc, name));
            item.addListener('execute', () => this.fireDataEvent('addSetting', name));
            menu.add(item);
          }
          button = new qx.ui.form.MenuButton(add.translate(), icon, menu);
          this.__popups.push(menu);
        }
        button.set({ alignX: 'left', iconPosition: 'left', enabled: !!doc && this.isEditable() });
        button.setUserData('add', names[0]);
        widgets.push(button);
      }
      return widgets;
    },

    _createSettingRow({ node, title }, showType) {
      const { ElementNames } = cv.ui.manager.editor.visual;
      const row = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const type = ElementNames.getTypeName(node.nodeName);
      const button = new qx.ui.form.Button(showType && title !== type ? `${type}: ${title}` : title);
      button.set({ center: false, minWidth: 0 });
      button.addListener('execute', () => this.fireDataEvent('openSetting', node));
      const remove = this._createSmallButton('delete', this.tr('Delete'), () =>
        this.fireDataEvent('deleteSetting', node)
      );
      remove.set({ enabled: this.isEditable(), visibility: node.nodeName === 'config' ? 'excluded' : 'visible' });
      row.add(button, { flex: 1 });
      row.add(remove);
      row.setUserData('node', node);
      return row;
    },

    _destroyPopups() {
      (this.__popups || []).forEach(popup => popup.destroy());
      this.__popups = [];
    },

    _createTitle(text) {
      const title = new qx.ui.basic.Label(text);
      title.set({ font: 'bold', marginTop: 12 });
      return title;
    },

    /**
     * @param slots {String[]} slots another address can be added to
     * @param hasAddresses {Boolean} true if there already are addresses
     */
    _createAddButton(slots, hasAddresses) {
      const { ElementFields } = cv.ui.manager.editor.visual;
      const icon = cv.theme.dark.Images.getIcon('add', 18);
      const label = hasAddresses ? this.tr('Add another address') : this.tr('Add address');
      let button;
      if (slots.length === 1) {
        button = new qx.ui.form.Button(label, icon);
        button.addListener('execute', () => this.fireDataEvent('addAddress', slots[0]));
      } else {
        const menu = new qx.ui.menu.Menu();
        for (const slot of slots) {
          const item = new qx.ui.menu.Button(ElementFields.getSlotLabel(slot));
          item.addListener('execute', () => this.fireDataEvent('addAddress', slot));
          menu.add(item);
        }
        button = new qx.ui.form.MenuButton(label, icon, menu);
        this.__popups.push(menu);
      }
      button.set({ alignX: 'left', iconPosition: 'left' });
      return button;
    },

    /**
     * @param names {String[]} names of the elements
     * @return {qx.ui.form.MenuButton}
     */
    _createAddChildButton(names) {
      const { ElementNames } = cv.ui.manager.editor.visual;
      const menu = new qx.ui.menu.Menu();
      this.__popups.push(menu);
      names
        .map(name => ({ name, label: ElementNames.getTypeName(name) }))
        .sort((a, b) => a.label.localeCompare(b.label))
        .forEach(({ name, label }) => {
          const button = new qx.ui.menu.Button(label === name ? name : `${label} (${name})`);
          button.addListener('execute', () => this.fireDataEvent('addChild', name));
          menu.add(button);
        });
      const button = new qx.ui.form.MenuButton(this.tr('Add element'), cv.theme.dark.Images.getIcon('add', 18), menu);
      button.setIconPosition('left');
      return button;
    },

    /**
     * @param fields {Map[]} the existing ones
     * @return {qx.ui.container.Composite} input for the name of a new value
     */
    _createAddValue(fields) {
      const { ElementFields } = cv.ui.manager.editor.visual;
      const container = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const name = new qx.ui.form.TextField();
      name.set({ placeholder: this.tr('Name of another value'), minWidth: 0 });
      const add = () => {
        const value = (name.getValue() || '').trim();
        if (!value) {
          name.focus();
          return;
        }
        let error = null;
        if (!ElementFields.isValidName(value)) {
          error = this.tr('A name starts with a letter and contains only letters, digits, - and _.');
        } else if (fields.some(field => field.name === value)) {
          error = this.tr('This value already exists.');
        }
        name.set({ valid: !error, invalidMessage: error || '' });
        if (!error) {
          this.fireDataEvent('addValue', value);
        }
      };
      name.addListener('keypress', ev => {
        if (ev.getKeyIdentifier() === 'Enter') {
          add();
        }
      });
      container.add(name, { flex: 1 });
      container.add(this._createSmallButton('add', this.tr('Add value'), add));
      return container;
    },

    /**
     * @param field {Map}
     * @param editable {Boolean}
     * @return {Map} with the keys widget, update(field), updateHelp(field), focus() and for text fields also textField
     *   and commitText()
     */
    _createInput(field, editable) {
      let input;
      switch (field.type) {
        case 'icon':
          input = this._createIconInput(field);
          break;
        case 'address':
          input = this._createAddressInput(field);
          break;
        case 'address-value':
          input = this._createAddressValueInput(field);
          break;
        case 'element':
          input = this._createElementInput(field);
          break;
        case 'sorting':
          input = this._createSortingInput(field);
          break;
        case 'attribute':
          input = this._createAttributeInput(field);
          break;
        case 'entries':
          input = this._createEntriesInput(field);
          break;
        case 'media':
          input = this._createMediaInput(field);
          break;
        case 'code':
          input = this._createCodeInput(field);
          break;
        case 'info':
          input = this._createInfo();
          break;
        default:
          input = this._createTextInput(field);
          break;
      }
      const container = new qx.ui.container.Composite(new qx.ui.layout.VBox(2));
      input.updateHelp = () => {};
      if (field.label) {
        this._addLabel(container, field, input);
        // shows what belongs together, addresses consist of several inputs and are marked additionally
        const decorator = field.type === 'address' ? 'cv-visual-address' : 'cv-visual-field';
        container.set({ decorator, padding: [6, 8, 8, 10] });
      }
      container.add(input.widget);
      container.setEnabled(editable);
      input.widget = container;
      return input;
    },

    /**
     * Add the label of a field, with a button that shows its explanation directly below of it
     * @param container {qx.ui.container.Composite}
     * @param field {Map}
     * @param field.id {String}
     * @param field.label {String}
     * @param field.type {String}
     * @param input {Map} gets the method updateHelp
     */
    _addLabel(container, { id, label: text, type }, input) {
      const row = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const label = new qx.ui.basic.Label(text);
      label.set({ alignY: 'middle', font: type === 'address' ? 'bold' : 'default' });
      row.add(label);
      const help = this._createHelpLabel('');
      help.set({ marginBottom: 4, opacity: 0.85 });
      const button = this._createSmallButton('help', null, () => {
        if (!this.__openHelp.delete(id)) {
          this.__openHelp.add(id);
        }
        showHelp();
      });
      const showHelp = () => {
        const isOpen = this.__openHelp.has(id) && !!help.getValue();
        help.setVisibility(isOpen ? 'visible' : 'excluded');
        button.getContentElement().setAttribute('aria-expanded', '' + isOpen);
      };
      // it can also be read if the config cannot be changed, and what has been typed is not applied by a click
      button.set({ icon: cv.theme.dark.Images.getIcon('help', 16), enabled: true, keepFocus: true });
      button.resetPadding();
      button.setAppearance('cv-visual-help-button');
      // a tool tip would cover the field
      button.getContentElement().setAttribute('aria-label', '' + this.tr('Explain this setting'));
      row.add(button);
      container.add(row);
      container.add(help);
      input.updateHelp = ({ help: html }) => {
        help.setValue(html || '');
        button.setVisibility(html ? 'visible' : 'excluded');
        showHelp();
      };
    },

    _createHelpLabel(html) {
      const label = new qx.ui.basic.Label(html);
      // links can be used and the text can be copied
      label.set({ rich: true, font: 'small', enabled: true, selectable: true, allowGrowX: true });
      return label;
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {qx.ui.basic.Label|null} describes what the element is used for, with a link to the manual
     */
    _createExplanation(element) {
      const { ElementFields } = cv.ui.manager.editor.visual;
      const parts = [];
      const text = ElementFields.getExplanation(element);
      if (text) {
        parts.push(text);
      }
      const url = ElementFields.getManualUrl(element);
      if (url) {
        parts.push(
          `<a class="doclink" target="_blank" rel="noopener" href="${url}">${this.tr('More in the manual')}</a>`
        );
      }
      if (parts.length === 0) {
        return null;
      }
      const label = this._createHelpLabel(parts.join('<br/>'));
      label.setUserData('explanation', true);
      return label;
    },

    /**
     * @param hint {Map} see {@link #hintProvider}
     * @param hint.message {String}
     * @param hint.label {String?}
     * @param hint.action {String?}
     * @param hint.icon {String?}
     * @return {qx.ui.container.Composite} box that tells the user what is still missing, with a button to add it
     */
    _createHint({ message, label, action, icon = 'add' }) {
      const box = new qx.ui.container.Composite(new qx.ui.layout.VBox(8));
      box.set({ decorator: 'cv-visual-address', padding: [6, 8, 8, 10], marginTop: 4 });
      box.setUserData('hint', true);
      const text = new qx.ui.basic.Label(message);
      text.set({ rich: true, allowGrowX: true });
      box.add(text);
      if (action) {
        const button = new qx.ui.form.Button(label, cv.theme.dark.Images.getIcon(icon, 18));
        button.setAlignX('left');
        button.addListener('execute', () => this.fireDataEvent('hintAction', action));
        box.add(button);
      }
      return box;
    },

    /**
     * Tell the editor about a new value
     * @param id {String} ID of the field
     * @param value {String|Map}
     * @param widget {qx.ui.form.IForm?} shows the error message if the value is not valid
     * @return {Boolean} true if the value is valid
     */
    _commit(id, value, widget) {
      const input = this.__inputs.get(id);
      if (this.__updating || !input) {
        return false;
      }
      const validator = this.getValidator();
      const error = validator ? validator(input.field, value) : null;
      if (widget) {
        widget.set({ valid: !error, invalidMessage: error || '' });
      }
      if (!error && this._isChanged(input.field, value)) {
        this.fireDataEvent('change', { field: input.field, value });
      }
      return !error;
    },

    _isChanged(field, value) {
      if (field.type === 'entries') {
        const entry = field.value[value.index];
        return !!entry && entry[value.key] !== value.text;
      }
      return typeof value === 'object'
        ? Object.keys(value).some(key => value[key] !== field.value[key])
        : value !== field.value;
    },

    /**
     * @param commit {Function} called with the text and the text field after the user has entered something
     * @param textField {qx.ui.form.AbstractField?} default is a new one
     * @return {Map} with the keys textField and commitText, the latter can be used to apply the text earlier
     */
    _createTextField(commit, textField = new qx.ui.form.TextField()) {
      const commitText = () => commit((textField.getValue() || '').trim(), textField);
      textField.addListener('changeValue', () => {
        if (!this.__updating) {
          commitText();
        }
      });
      return { textField, commitText };
    },

    _setText(textField, value) {
      textField.set({ value, valid: true, invalidMessage: '' });
      textField.setUserData('applied', value || '');
    },

    /**
     * @param target {Element} DOM element
     * @return {qx.ui.form.AbstractField|null} text field of the form that shows a value of the config
     */
    _getTextField(target) {
      const widget = qx.ui.core.Widget.getWidgetByElement(target);
      return widget instanceof qx.ui.form.AbstractField && typeof widget.getUserData('applied') === 'string'
        ? widget
        : null;
    },

    /**
     * The history of the browser only knows what has been typed in this field, but not that it has been applied. So it
     * is only used until then. Escape discards the text.
     * @param ev {qx.event.type.KeySequence}
     * @return {Boolean} true if the shortcut of the editor should be used
     */
    _onFieldKey(ev) {
      const target = ev.getOriginalTarget();
      const textField = this._getTextField(target);
      if (!textField) {
        return false;
      }
      const applied = textField.getUserData('applied');
      const isChanged = target.value !== applied;
      const key = ev.getKeyIdentifier();
      if (key === 'Escape') {
        if (ev.getType() === 'keydown') {
          if (isChanged) {
            this.__updating = true;
            this._setText(textField, applied);
            target.value = applied;
            this.__updating = false;
          } else {
            this.fireEvent('leave');
          }
        }
        ev.preventDefault();
        ev.stopPropagation();
      } else if (ev.isCtrlOrCommandPressed() && ['Z', 'Y'].includes(key) && !isChanged) {
        ev.preventDefault();
        return true;
      }
      return false;
    },

    _createTextInput({ id, attribute, password }) {
      const { textField, commitText } = this._createTextField(
        (value, widget) => this._commit(id, value, widget),
        password ? new qx.ui.form.PasswordField() : undefined
      );
      if (attribute && attribute.getDefaultValue()) {
        textField.setPlaceholder('' + attribute.getDefaultValue());
      }
      return {
        widget: textField,
        textField,
        commitText,
        update: ({ value, placeholder }) => {
          this._setText(textField, value);
          if (placeholder !== undefined) {
            textField.setPlaceholder(placeholder);
          }
        },
        focus: () => {
          textField.focus();
          textField.selectAllText();
        }
      };
    },

    // URL of a file, usually from the media folder
    _createMediaInput({ id }) {
      const container = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const { textField, commitText } = this._createTextField((value, widget) => this._commit(id, value, widget));
      textField.set({ placeholder: 'resource/config/media/...', minWidth: 0 });
      const choose = this._createSmallButton('folder_open', this.tr('Choose a file from the media folder'), () =>
        this._openMediaMenu(this.__inputs.get(id).field, choose)
      );
      const upload = this._createSmallButton('cloud_upload', this.tr('Upload a file to the media folder'), () => {
        const { field } = this.__inputs.get(id);
        cv.ui.manager.editor.visual.MediaFiles.chooseLocalFile(field.mediaType, file => this.uploadMedia(field, file));
      });
      container.add(textField, { flex: 1 });
      container.add(choose);
      container.add(upload);
      return {
        widget: container,
        textField,
        commitText,
        update: ({ value }) => this._setText(textField, value),
        focus: () => textField.focus()
      };
    },

    /**
     * Show the files of the media folder that can be used for a field
     * @param field {Map}
     * @param button {qx.ui.form.Button}
     */
    async _openMediaMenu(field, button) {
      const { MediaFiles } = cv.ui.manager.editor.visual;
      let files;
      try {
        files = await MediaFiles.list(field.mediaType);
      } catch (e) {
        this.error(e);
        cv.ui.manager.snackbar.Controller.error(this.tr('The files in the media folder could not be loaded.'));
        return;
      }
      if (this.isDisposed() || button.isDisposed()) {
        // something else is edited in the meantime
        return;
      }
      const menu = new qx.ui.menu.Menu();
      for (const path of files) {
        const item = new qx.ui.menu.Button(path.substring(MediaFiles.FOLDER.length + 1));
        item.addListener('execute', () => this._setMedia(field, path));
        menu.add(item);
      }
      if (files.length === 0) {
        const hint = new qx.ui.menu.Button(
          this.tr('There is no %1 file in the media folder yet.', MediaFiles.getSuffixes(field.mediaType).join(' / '))
        );
        hint.setEnabled(false);
        menu.add(hint);
      }
      this.__popups.push(menu);
      menu.setOpener(button);
      // the tool tip would cover the first files
      button.setBlockToolTip(true);
      qx.ui.tooltip.Manager.getInstance().setCurrent(null);
      menu.addListenerOnce('disappear', () => {
        if (!button.isDisposed()) {
          button.setBlockToolTip(false);
        }
      });
      menu.open();
    },

    /**
     * Upload a file to the media folder and use it
     * @param field {Map} field that gets its URL
     * @param file {File}
     */
    uploadMedia(field, file) {
      const { MediaFiles } = cv.ui.manager.editor.visual;
      if (!MediaFiles.isAllowed(file.name, field.mediaType)) {
        cv.ui.manager.snackbar.Controller.error(
          this.tr('Please choose a %1 file.', MediaFiles.getSuffixes(field.mediaType).join(' / '))
        );
        return;
      }
      MediaFiles.upload(file, path => {
        if (!this.isDisposed()) {
          this._setMedia(field, path);
        }
      });
    },

    _setMedia(field, path) {
      const value = cv.ui.manager.editor.visual.MediaFiles.getUrl(path);
      // the user might have changed it, or edits something else in the meantime
      if (field.element.getAttribute(field.name) === value) {
        this.fireEvent('reloadPreview');
      } else {
        this.fireDataEvent('change', { field, value });
      }
    },

    // Text with several lines
    _createCodeInput({ id, removable }) {
      const container = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const { textField, commitText } = this._createTextField(
        (value, widget) => this._commit(id, value, widget),
        new qx.ui.form.TextArea()
      );
      textField.set({ height: removable ? 80 : 300, wrap: false, minWidth: 0 });
      textField.getContentElement().setStyle('fontFamily', 'monospace');
      container.add(textField, { flex: 1 });
      if (removable) {
        const remove = this._createSmallButton('delete', this.tr('Remove'), () =>
          this.fireDataEvent('remove', this.__inputs.get(id).field)
        );
        remove.setAllowGrowY(false);
        container.add(remove);
      }
      return {
        widget: container,
        textField,
        commitText,
        update: ({ value }) => this._setText(textField, value),
        focus: () => textField.focus()
      };
    },

    _createInfo() {
      const label = new qx.ui.basic.Label();
      label.set({ rich: true, font: 'small' });
      return { widget: label, update: ({ value }) => label.setValue(value), focus: () => {} };
    },

    // The entries of a mapping or styling
    _createEntriesInput({ id, isStyling }) {
      const list = new cv.ui.manager.editor.visual.EntryList(isStyling);
      const change = value => this.fireDataEvent('change', { field: this.__inputs.get(id).field, value });
      let chosen = 0;
      list.addListener('commit', ev => {
        const { index, key, text, widget } = ev.getData();
        this._commit(id, { index, key, text }, widget);
      });
      list.addListener('add', ev => change({ add: ev.getData() }));
      list.addListener('remove', ev => change({ remove: ev.getData() }));
      list.addListener('chooseIcon', ev => {
        chosen = ev.getData().index;
        this._openChooser('icon-chooser', id, ev.getData().widget);
      });
      if (!isStyling) {
        // the fonts are not loaded by the manager
        cv.ui.manager.editor.visual.IconChooser.getIcons().catch(e => this.error(e));
      }
      return {
        widget: list,
        textField: list,
        commitText: () => list.flush(),
        update: ({ value, addable }) => list.update(value, addable),
        select: ({ value }) => this._commit(id, { index: chosen, key: 'content', text: value }),
        // after an icon has been chosen
        focus: () => list.focusRow(chosen)
      };
    },

    _createAttributeInput(field) {
      const { id, attribute } = field;
      if (id === '@open') {
        const checkBox = new qx.ui.form.CheckBox();
        checkBox.addListener('changeValue', ev => this._commit(id, ev.getData() ? 'true' : ''));
        return {
          widget: checkBox,
          update: ({ value }) => checkBox.setValue(value === 'true'),
          focus: () => checkBox.focus()
        };
      }
      const getDefinition = this.getAttributeDefinition();
      const definition = getDefinition ? getDefinition(field.element, attribute) : { type: 'TextField' };
      let options;
      if (field.options) {
        options = field.options;
      } else if (definition.type === 'CheckBox') {
        options = [
          { label: this.tr('Default'), value: '' },
          { label: this.tr('Yes'), value: 'true' },
          { label: this.tr('No'), value: 'false' }
        ];
      } else if (definition.type.endsWith('SelectBox') && Array.isArray(definition.options)) {
        const isReference = !!cv.ui.manager.editor.visual.MetaFields.getReferenceType(field.name);
        const emptyLabel = isReference ? this.tr('None') : this.tr('Default');
        options = definition.options.map(({ label, value }) => ({ label: value === '' ? emptyLabel : label, value }));
        if (isReference) {
          return this._createReferenceInput(field, options);
        }
      } else {
        return this._createTextInput(field);
      }
      const defaultValue = this._mergeDefaultOption(field, options);
      const { widget, update, focus } = this._createSelect(defaultValue.options, value => this._commit(id, value));
      return { widget, focus, update: ({ value }) => update(value === defaultValue.value ? '' : value) };
    },

    /**
     * A default value is not written to the config, it is the same as no value. Therefore it must not be another
     * option, the selection would seem to be lost otherwise.
     * @param field {Map} its attribute is the one of the schema
     * @param field.attribute {cv.ui.manager.model.schema.Attribute}
     * @param options {Map[]}
     * @return {Map} options, and the default value if there is one that can be selected
     */
    _mergeDefaultOption({ attribute }, options) {
      const value = attribute && attribute.getDefaultValue();
      const defaultOption = value && options.find(option => option.value === value);
      if (!defaultOption || !options.some(option => option.value === '')) {
        return { options, value: null };
      }
      return {
        options: options
          .filter(option => option !== defaultOption)
          .map(option =>
            option.value === '' ? { value: '', label: this.tr('Default (%1)', '' + defaultOption.label) } : option
          ),
        value
      };
    },

    /**
     * Select a mapping or styling, edit it or create a new one
     * @param field {Map}
     * @param field.id {String}
     * @param field.name {String} of the attribute
     * @param options {Map[]} the existing ones
     */
    _createReferenceInput({ id, name }, options) {
      const { MetaFields, PropertyPanel } = cv.ui.manager.editor.visual;
      const { NEW_REFERENCE } = PropertyPanel;
      const names = options.map(({ value }) => value).filter(value => value);
      const open = isNew => this.fireDataEvent('editReference', { field: this.__inputs.get(id).field, isNew });
      const select = this._createSelect(
        options.concat({ label: this.tr('Create new...'), value: NEW_REFERENCE }),
        value => {
          if (value === NEW_REFERENCE) {
            // this form is replaced, the list has to be closed before
            qx.event.Timer.once(() => !this.isDisposed() && this.__inputs.has(id) && open(true), this, 0);
          } else {
            this._commit(id, value);
          }
        }
      );
      const container = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      select.widget.setMinWidth(0);
      container.add(select.widget, { flex: 1 });
      const button = this._createSmallButton('edit', this.tr('Edit'), () => open(false));
      container.add(button);
      return {
        widget: container,
        focus: select.focus,
        update: ({ value }) => {
          select.update(value);
          button.setVisibility(names.includes(MetaFields.getReferencedName(name, value)) ? 'visible' : 'excluded');
        }
      };
    },

    _createIconInput({ id }) {
      const container = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const button = new qx.ui.form.Button();
      button.set({ rich: true, center: false, minWidth: 0, minHeight: 34 });
      button.addListener('execute', () => this._openChooser('icon-chooser', id, button));
      const clear = this._createSmallButton('delete', this.tr('Remove'), () => this._commit(id, ''));
      container.add(button, { flex: 1 });
      container.add(clear);
      // the fonts are not loaded by the manager
      cv.ui.manager.editor.visual.IconChooser.getIcons().catch(e => this.error(e));
      return {
        widget: container,
        update: ({ value }) => {
          const html = cv.ui.manager.editor.visual.IconChooser.getHtml(value, 22);
          button.setLabel(
            value ? `${html}${html ? '&nbsp; ' : ''}${qx.bom.String.escape(value)}` : '' + this.tr('Choose an icon...')
          );
          clear.setVisibility(value ? 'visible' : 'excluded');
        },
        select: ({ value }) => this._commit(id, value),
        focus: () => button.focus()
      };
    },

    _createAddressInput({ id, required }) {
      const container = new qx.ui.container.Composite(new qx.ui.layout.VBox(4));
      const first = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const second = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      container.add(first);
      container.add(second);

      const { textField, commitText } = this._createTextField((address, widget) =>
        this._commit(id, { address }, widget)
      );
      textField.setPlaceholder(required ? this.tr('Required, not configured yet') : this.tr('Not configured yet'));
      const choose = this._createSmallButton('search', this.tr('Choose an address'), () =>
        this._openChooser('address-chooser', id, textField)
      );
      const remove = this._createSmallButton('delete', this.tr('Remove'), () =>
        this.fireDataEvent('remove', this.__inputs.get(id).field)
      );
      first.add(textField, { flex: 1 });
      first.add(choose);
      first.add(remove);

      const { ElementFields } = cv.ui.manager.editor.visual;
      const transform = this._createSelect(ElementFields.getTransformOptions(null), value =>
        this._commit(id, { transform: value })
      );
      transform.widget.setToolTipText(this.tr('Data type'));
      const mode = this._createSelect(
        [
          { label: this.tr('Read and write'), value: 'readwrite' },
          { label: this.tr('Only read'), value: 'read' },
          { label: this.tr('Only write'), value: 'write' },
          { label: this.tr('Disabled'), value: 'disable' }
        ],
        // this is the default
        value => this._commit(id, { mode: value === 'readwrite' ? '' : value })
      );
      const edit = this._createSmallButton('edit', this.tr('More settings'), () =>
        this.fireDataEvent('edit', this.__inputs.get(id).field)
      );
      transform.widget.setMinWidth(0);
      mode.widget.setMinWidth(0);
      second.add(transform.widget, { flex: 1 });
      second.add(mode.widget, { flex: 1 });
      second.add(edit);

      // only shown if there is a backend to choose
      const backend = this._createSelect([], value => this._commit(id, { backend: value }));
      backend.widget.set({ minWidth: 0, toolTipText: this.tr('Backend') });
      container.add(backend.widget);
      return {
        widget: container,
        textField,
        commitText,
        update: ({ value, child, removable, backends, transformPrefix }) => {
          this._setText(textField, value.address);
          const defaultBackend = backends.find(entry => entry.isDefault);
          backend.setOptions(
            [
              {
                label: defaultBackend
                  ? this.tr('Default backend (%1)', defaultBackend.name)
                  : this.tr('Default backend'),
                value: ''
              }
            ].concat(backends.map(({ name, type }) => ({ label: `${name} (${type})`, value: name })))
          );
          backend.update(value.backend);
          backend.widget.setVisibility(
            child && (value.backend || backends.length > 0) ? 'visible' : 'excluded'
          );
          transform.setOptions(ElementFields.getTransformOptions(transformPrefix));
          transform.update(value.transform);
          mode.update(value.mode);
          second.setVisibility(child ? 'visible' : 'excluded');
          remove.setVisibility(removable ? 'visible' : 'excluded');
        },
        select: ({ value, hints }) => this._commit(id, Object.assign({ address: value }, this._getHints(hints))),
        focus: () => textField.focus()
      };
    },

    // An address in the value of an attribute, its data type and mode are defined elsewhere
    _createAddressValueInput(field) {
      const { id } = field;
      const input = this._createTextInput(field);
      const { textField } = input;
      textField.setPlaceholder(this.tr('Not configured yet'));
      const container = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      container.add(textField, { flex: 1 });
      container.add(
        this._createSmallButton('search', this.tr('Choose an address'), () =>
          this._openChooser('address-chooser', id, textField)
        )
      );
      return Object.assign(input, { widget: container, select: ({ value }) => this._commit(id, value) });
    },

    /**
     * @param hints {Map?} additional information about an address
     * @return {Map}
     */
    _getHints(hints) {
      return hints && hints.transform ? { transform: hints.transform } : {};
    },

    // The entries of a list are sorted automatically
    _createSortingInput({ id }) {
      const container = new qx.ui.container.Composite(new qx.ui.layout.VBox(4));
      const label = new qx.ui.basic.Label();
      label.set({ rich: true, font: 'small' });
      const button = new qx.ui.form.Button(this.tr('Use own order'));
      button.addListener('execute', () => this._commit(id, ''));
      container.add(label);
      container.add(button);
      return {
        widget: container,
        update: ({ value }) =>
          label.setValue(this.tr('The entries are sorted automatically by "%1".', qx.bom.String.escape(value))),
        focus: () => button.focus()
      };
    },

    // Child element that has no field of its own
    _createElementInput({ id }) {
      const container = new qx.ui.container.Composite(new qx.ui.layout.HBox(4));
      const label = new qx.ui.basic.Label();
      label.set({ alignY: 'middle', allowGrowX: true });
      const edit = this._createSmallButton('edit', this.tr('Edit'), () =>
        this.fireDataEvent('edit', this.__inputs.get(id).field)
      );
      const createMove = (icon, toolTip, key, position) =>
        this._createSmallButton(icon, toolTip, () => {
          const { field } = this.__inputs.get(id);
          if (field[key]) {
            this.fireDataEvent('moveChild', { field, target: field[key], position });
          }
        });
      const up = createMove('drop-up', this.tr('Move up'), 'previous', 'before');
      const down = createMove('drop-down', this.tr('Move down'), 'next', 'after');
      const replace = this._createSmallButton('swap_horiz', this.tr('Replace with another widget'), () =>
        this.fireDataEvent('replace', this.__inputs.get(id).field)
      );
      const remove = this._createSmallButton('delete', this.tr('Remove'), () =>
        this.fireDataEvent('remove', this.__inputs.get(id).field)
      );
      container.add(label, { flex: 1 });
      container.add(up);
      container.add(down);
      container.add(edit);
      container.add(replace);
      container.add(remove);
      return {
        widget: container,
        update: ({ value, child, removable, replaceable, previous, next }) => {
          label.setValue(value);
          // both keep their place if there is only one direction
          up.setVisibility(previous || next ? 'visible' : 'excluded');
          down.setVisibility(previous || next ? 'visible' : 'excluded');
          up.setEnabled(!!previous);
          down.setEnabled(!!next);
          edit.setVisibility(child.isShowEditButton() ? 'visible' : 'excluded');
          replace.setVisibility(replaceable ? 'visible' : 'excluded');
          remove.setVisibility(removable ? 'visible' : 'excluded');
        },
        focus: () => edit.focus(),
        focusMove: position => {
          const [button, other] = position === 'before' ? [up, down] : [down, up];
          (button.isEnabled() ? button : other).focus();
        }
      };
    },

    /*
    ***********************************************
      EVENT HANDLERS
    ***********************************************
    */

    _openChooser(chooserId, fieldId, widget) {
      this.__chooserInput = fieldId;
      const chooser = this.getChildControl(chooserId);
      if (chooserId === 'icon-chooser') {
        chooser.setPreferred(this._getUsedIcons());
      } else {
        const { value } = this.__inputs.get(fieldId).field;
        const getClient = this.getClientProvider();
        chooser.setClientProvider(getClient ? () => getClient((value && value.backend) || '') : null);
      }
      chooser.open(widget);
    },

    _onChosen(ev) {
      const input = this.__inputs.get(this.__chooserInput);
      if (input) {
        input.select(ev.getData());
        input.focus();
      }
    },

    /**
     * @return {String[]} icons that are already used in this config
     */
    _getUsedIcons() {
      const document = this.getElement().getNode().ownerDocument;
      const icons = Array.from(document.querySelectorAll('main cv-icon')).map(node => node.textContent.trim());
      document.querySelectorAll('main *[icon]').forEach(node => icons.push(node.getAttribute('icon')));
      return Array.from(new Set(icons.filter(icon => icon)));
    },

    toggleAdvanced() {
      this.flush();
      this.setAdvanced(!this.isAdvanced());
    },

    /**
     * The clipboard and the history of the browser are used as long as the user is typing, not those of the editor
     * @param widget {qx.ui.core.Widget} contains the text fields
     */
    protectTextFields(widget) {
      const onKey = ev => {
        const target = ev.getOriginalTarget();
        if (this._onFieldKey(ev)) {
          return;
        }
        if (
          ev.isCtrlOrCommandPressed() &&
          ['Z', 'Y', 'X', 'C', 'V'].includes(ev.getKeyIdentifier()) &&
          ((target.nodeName === 'INPUT' && ['text', 'password'].includes(target.type)) ||
            target.nodeName === 'TEXTAREA' ||
            (target.closest && target.closest('.monaco-editor')))
        ) {
          ev.stopPropagation();
        }
      };
      // the commands of the manager use both events
      widget.addListener('keydown', onKey);
      widget.addListener('keypress', onKey);
    },

    // overridden
    _createTab(mode, label, icon, content) {
      const page = new qx.ui.tabview.Page(label, cv.theme.dark.Images.getIcon(icon, 18));
      page.setLayout(new qx.ui.layout.Grow());
      page.setUserData('mode', mode);
      page.setAppearance('cv-visual-tab');
      page.add(content);
      return page;
    },

    _createChildControlImpl(id) {
      const { AddressChooser, IconChooser } = cv.ui.manager.editor.visual;
      let control;
      switch (id) {
        case 'header': {
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox());
          control.setPadding(8);
          control.add(this.getChildControl('back'));
          control.add(this.getChildControl('title'), { flex: 1 });
          control.add(this.getChildControl('close'));
          this._add(control);
          break;
        }

        case 'close':
          control = this._createSmallButton('close', this.tr('Close'), () => this.fireEvent('close'));
          break;

        case 'back':
          control = this._createSmallButton('arrow_back', this.tr('All settings of the visu'), () => this._onBack());
          control.set({ marginRight: 8, visibility: 'excluded' });
          break;

        case 'tabs': {
          control = new qx.ui.tabview.TabView();
          control.setContentPadding(0);
          // the pages are no child controls, otherwise their buttons would not look like tabs
          control.add(this._createTab('form', this.tr('Form'), 'edit', this.getChildControl('scroll')));
          const sourceTab = this._createTab(
            'source',
            this.tr('Source code'),
            'code',
            this.getChildControl('source-box')
          );
          sourceTab.getChildControl('button').setToolTipText(
            this.tr(
              'Edit the XML of the selected element, or of the whole configuration if nothing is selected. For experts.'
            )
          );
          control.add(sourceTab);
          control.addListener('changeSelection', ev => {
            const [page] = ev.getData();
            if (page) {
              this._onTabChange(page.getUserData('mode'));
            }
          });
          this._add(control, { flex: 1 });
          break;
        }

        case 'source-box':
          control = new qx.ui.container.Composite(new qx.ui.layout.VBox(8));
          control.set({ padding: [12, 12, 12, 12] });
          control.add(this.getChildControl('source'), { flex: 1 });
          control.add(this.getChildControl('source-message'));
          control.add(this.getChildControl('next-error'));
          break;

        case 'source':
          control = new cv.ui.manager.editor.visual.SourceEditor();
          control.addListener('input', this._onSourceInput, this);
          control.setCompletionContext(() => {
            const getContext = this.getSourceContext();
            return getContext && this.__sourceElement ? getContext(this.__sourceElement) : '';
          });
          break;

        case 'next-error':
          control = new qx.ui.form.Button();
          control.set({ allowGrowX: false, visibility: 'excluded' });
          control.addListener('execute', () => {
            this._showNextError();
            this.getChildControl('source').focus();
          });
          break;

        case 'source-message':
          control = new qx.ui.basic.Label();
          control.set({ rich: true, textColor: 'invalid-color', visibility: 'excluded', allowGrowX: true });
          break;

        case 'title':
          control = new qx.ui.basic.Label();
          control.set({ font: 'bold', alignY: 'middle', allowGrowX: true });
          break;

        case 'scroll':
          control = new qx.ui.container.Scroll();
          control.setScrollbarX('off');
          control.add(this.getChildControl('form'));
          break;

        case 'form':
          control = new qx.ui.container.Composite(new qx.ui.layout.VBox(8));
          control.set({ padding: [12, 12, 20, 12] });
          break;

        case 'icon-chooser':
        case 'address-chooser':
          control = id === 'icon-chooser' ? new IconChooser() : new AddressChooser();
          control.addListener('select', this._onChosen, this);
          this.protectTextFields(control);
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
    this._cancelSource();
    this._destroyPopups();
    this.__inputs = null;
  }
});
