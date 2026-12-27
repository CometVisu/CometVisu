/*
 * Copyright (c) 2026, Christian Mayer and the CometVisu contributors.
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

describe('testing the wizard for the features of the visual editor', () => {
  const CONFIG = `<config>
  <cv-meta>
    <cv-backend type="openhab" username="secret"/>
    <cv-backend type="knxd" name="knx"/>
    <cv-mapping name="Warm" type="boolean"><entry range-min="20">true</entry><entry value="*">false</entry></cv-mapping>
    <cv-state-notification/>
  </cv-meta>
  <main>
    <cv-page id="start" name="Start">
      <cv-switch id="plain"><cv-address slot="address" transform="OH:switch">Light</cv-address></cv-switch>
      <cv-info id="used"><cv-address slot="address" mode="read">Temp</cv-address><cv-address slot="tileAddress" transform="OH:number" mode="read" target="show-hide" value="5">Temp</cv-address></cv-info>
      <cv-widget id="own"><cv-tile id="tile"><cv-row><cv-button id="button"><cv-address transform="OH:switch">Light</cv-address></cv-button></cv-row></cv-tile></cv-widget>
      <cv-widget-pair><cv-switch><cv-address slot="address" transform="OH:switch">Light</cv-address></cv-switch><cv-info id="right"><cv-address slot="address" mode="read">Temp</cv-address></cv-info></cv-widget-pair>
    </cv-page>
  </main>
</config>`;
  let appRoot;
  let dialog;
  let preview;
  let root;
  let schema;
  let value;
  let visibility;
  let upToDate;
  let coloring;
  let progress;
  let history;
  let popup;
  let written;
  let done;
  const model = () => cv.data.Model.getInstance();

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
    schema = new cv.ui.manager.model.Schema('/source/resource/visu_config_tile.xsd');
    const loadXml = schema.loadXml;
    schema.loadXml = path =>
      loadXml.call(schema, '/source/' + path.replace('config/custom_visu_config.xsd', 'custom_visu_config.xsd'));
    await new Promise(resolve => {
      schema.onLoaded(resolve);
    });
    const { Wizards } = cv.ui.manager.editor.visual;
    spyOn(Wizards, 'getUrl').and.returnValue('/source/resource/manager/visual-wizards.xml');
    [value, visibility, , upToDate, coloring, progress, , history, popup] = await Wizards.getWizards();
  });

  beforeEach(function () {
    // only exists when the manager is shown
    appRoot = this.createManagerRoot();
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    spyOn(cv.ui.manager.editor.visual.AddressWatcher.prototype, 'watch').and.callFake(function (win, address) {
      const state = { Light: 'ON', Temp: '21', Date: '2026-12-23T10:00:00Z', Image: '/image/'.repeat(9) }[address];
      if (state) {
        this.fireDataEvent('change', state);
      }
    });
    root = new cv.ui.manager.model.XmlElement(
      qx.xml.Document.fromString(CONFIG).documentElement,
      schema.getElementNode('config')
    );
    dialog = new cv.ui.manager.editor.visual.FeatureWizard();
    written = [];
    done = [];
    dialog.set({
      configWriter: content => {
        written.push(content);
        return Promise.resolve('about:blank?preview');
      },
      windowProvider: () => window
    });
    dialog.addListener('done', ev => done.push(ev.getData()));
    preview = dialog.getChildControl('preview');
    spyOn(preview, 'load');
    spyOn(preview, 'showWidget').and.callThrough();
    spyOn(preview, 'updateState').and.callThrough();
    spyOn(preview, 'test');
  });

  afterEach(function () {
    dialog.close();
    dialog.destroy();
    this.flushDisposeQueue();
    appRoot.destroy();
    root.dispose();
  });

  const get = id => {
    const find = element => {
      element.load();
      for (const child of element.getChildren().toArray()) {
        const isElement = child.getNode().nodeType === Node.ELEMENT_NODE;
        const found = isElement && child.getAttribute('id') === id ? child : isElement && find(child);
        if (found) {
          return found;
        }
      }
      return null;
    };
    return find(root);
  };
  const open = id => dialog.openWizard(visibility, get(id));
  const control = id => dialog.getChildControl(id);
  const enterAddress = address => {
    const [row] = control('content').getChildren();
    row.getChildren()[0].setValue(address);
    dialog._update();
  };
  const radios = () =>
    control('content')
      .getChildren()
      .flatMap(child => [child, ...(child.getChildren ? child.getChildren() : [])])
      .filter(child => child instanceof qx.ui.form.RadioButton);
  const shown = () => preview.showWidget.calls.mostRecent().args[0];
  const result = () => {
    const { RESULT_ADDRESS } = cv.ui.manager.editor.visual.FeatureWizard;
    return shown().states.find(({ address }) => address === RESULT_ADDRESS).state;
  };

  it('should lead through all steps and return the value', () => {
    open('plain');
    const before = root.getNode().outerHTML;

    expect(control('next').isEnabled()).toBeFalse();
    expect(control('done').isEnabled()).toBeFalse();
    expect(control('steps').getChildren().map(step => step.isEnabled())).toEqual([true, false, false]);
    enterAddress('Light');

    expect(control('done').isEnabled()).toBeTrue();
    control('next').execute();

    expect(radios().map(radio => radio.getModel())).toEqual(['active', 'inactive']);
    radios()[1].setValue(true);
    control('next').execute();

    expect(control('next').isVisible()).toBeFalse();
    expect(radios().map(radio => radio.getModel())).toEqual(['show-exclude', 'show-hide']);
    radios()[1].setValue(true);
    // nothing has been changed yet
    expect(root.getNode().outerHTML).toBe(before);
    control('done').execute();

    expect(dialog.isVisible()).toBeFalse();
    expect(done.length).toBe(1);
    expect(done[0].wizard).toBe(visibility);
    expect(done[0].element).toBe(get('plain'));
    expect(done[0].value).toEqual({
      address: 'Light',
      transform: 'OH:switch',
      backend: '',
      condition: { type: 'inactive' },
      options: { target: 'show-hide' }
    });
  });

  it('should discard everything when it is cancelled', () => {
    open('plain');
    enterAddress('Light');
    control('cancel').execute();

    expect(dialog.isVisible()).toBeFalse();
    expect(done).toEqual([]);
    expect(get('plain').getNode().children.length).toBe(1);
  });

  it('should show the existing value', () => {
    open('used');

    expect(control('content').getChildren()[0].getChildren()[0].getValue()).toBe('Temp');
    expect(control('steps').getChildren().every(step => step.isEnabled())).toBeTrue();
    control('next').execute();

    expect(radios().find(radio => radio.getValue()).getModel()).toBe('equals');
    // the value is still missing
    const equals = control('content').getChildren()[3].getChildren()[1];

    expect(equals.getValue()).toBe('5');
    equals.setValue('');

    expect(control('done').isEnabled()).toBeFalse();
  });

  it('should show the widget like the condition decides it', () => {
    open('used');
    const [address, state] = preview.test.calls.mostRecent().args;

    expect(address.outerHTML).toBe(
      '<cv-address slot="tileAddress" transform="OH:number" mode="read" target="show-hide" value="5">Temp</cv-address>'
    );

    expect(state).toBe('21');
    // the condition has already been checked, only the result is used here
    const { RESULT_ADDRESS } = cv.ui.manager.editor.visual.FeatureWizard;

    expect(shown().node.querySelector('[target]').outerHTML).toBe(
      `<cv-address slot="tileAddress" mode="read" target="show-hide">${RESULT_ADDRESS}</cv-address>`
    );

    expect(result()).toBeTrue();
    preview.fireDataEvent('result', { active: false, state: '21' });

    expect(result()).toBeFalse();
    // the user can also look at the other result
    const [, current, visible, hidden] = control('preview-states').getChildren();

    expect(current.getLabel().toString()).toContain(visibility.steps[1].values[1].name);
    visible.setValue(true);

    expect(result()).toBeTrue();
    hidden.setValue(true);

    expect(result()).toBeFalse();
    current.setValue(true);
    // an old answer
    preview.fireDataEvent('result', { active: true, state: '5' });

    expect(result()).toBeFalse();
  });

  it('should show parts of a tile together with the tile', () => {
    open('button');
    enterAddress('Light');

    expect(shown().node.nodeName).toBe('cv-widget');
    expect(shown().node.querySelector('cv-button > cv-address[target]')).not.toBeNull();
  });

  it('should mark the edited element if it is only a part of the widget', () => {
    const marked = () =>
      Array.from(shown().node.parentElement.querySelectorAll('[data-cv-edited]')).map(({ id }) => id);
    const before = root.getNode().outerHTML;
    open('button');

    expect(marked()).toEqual(['button']);
    dialog.close();
    open('right');

    expect(shown().node.nodeName).toBe('cv-widget-pair');
    expect(marked()).toEqual(['right']);
    dialog.close();
    dialog.openWizard(history, get('right'));

    expect(marked()).toEqual(['right']);
    dialog.close();
    // nothing else is shown
    for (const id of ['plain', 'own', 'tile']) {
      open(id);

      expect(marked()).toEqual([]);
      dialog.close();
    }

    expect(root.getNode().outerHTML).toBe(before);
  });

  it('should not keep a condition that does not fit to the data type', () => {
    open('used');
    const transform = control('content').getChildren()[1].getChildren()[0];
    transform.setValue(transform.getModel().toArray().find(option => option.getValue() === 'OH:switch'));

    expect(dialog.getValue().condition).toEqual({ type: 'active' });
  });

  it('should use the address and the data type of the chooser', () => {
    open('plain');
    const chooser = control('address-chooser');
    spyOn(chooser, 'open');
    control('content').getChildren()[0].getChildren()[1].execute();
    chooser.fireDataEvent('select', { value: 'hue:lamp:1', hints: { transform: 'OH:thing-status' } });

    expect(dialog.getValue().address).toBe('hue:lamp:1');
    expect(dialog.getValue().transform).toBe('OH:thing-status');
  });

  it('should load a visu without real backends', async () => {
    open('plain');
    await Promise.resolve();
    const doc = new DOMParser().parseFromString(written[0], 'text/xml');
    const backends = Array.from(doc.querySelectorAll('cv-backend'));

    expect(backends.map(node => [node.getAttribute('type'), node.getAttribute('name')])).toEqual([
      ['simulated', 'main'],
      ['simulated', 'knx']
    ]);

    expect(written[0]).not.toContain('secret');
    expect(doc.querySelector('cv-state-notification')).toBeNull();
    expect(doc.querySelector('cv-mapping[name="Warm"]')).not.toBeNull();
    expect(doc.querySelectorAll('main > cv-page > cv-group').length).toBe(1);
    const empty = cv.ui.manager.editor.visual.WidgetPreview.createConfig(
      new DOMParser().parseFromString('<config><main/></config>', 'text/xml'),
      'x'
    );

    // otherwise the one of the server would be used
    expect(empty).toContain('type="simulated"');
  });

  it('should still be usable without a preview', async () => {
    spyOn(dialog, 'error');
    dialog.setConfigWriter(() => Promise.reject(new Error('read only')));
    open('plain');
    await new Promise(resolve => setTimeout(resolve));

    expect(control('preview-message').isVisible()).toBeTrue();
    enterAddress('Light');

    expect(control('done').isEnabled()).toBeTrue();
  });

  it('should ask for the state again when the visu has been loaded', () => {
    const { watch } = cv.ui.manager.editor.visual.AddressWatcher.prototype;
    let win = null;
    watch.and.stub();
    dialog.setWindowProvider(() => win);
    dialog.refreshState();

    expect(watch).not.toHaveBeenCalled();
    open('plain');
    enterAddress('Light');
    win = window;
    watch.calls.reset();
    dialog.refreshState();

    expect(watch).toHaveBeenCalledOnceWith(window, 'Light', '');
    dialog._update();

    expect(watch).toHaveBeenCalledTimes(1);
    // the old window is gone after the next time
    dialog.refreshState();

    expect(watch).toHaveBeenCalledTimes(2);
    dialog.close();
    dialog.refreshState();

    expect(watch).toHaveBeenCalledTimes(2);
  });

  describe('value of a widget', () => {
    const VALUES = `<config>
  <cv-meta>
    <cv-mapping name="Light"><entry value="ON">On</entry><entry value="OFF">Off</entry></cv-mapping>
    <cv-mapping name="Double"><formula>y = 2 * x;</formula></cv-mapping>
    <cv-styling name="Hot"><entry range-min="0" range-max="20">blue</entry></cv-styling>
  </cv-meta>
  <main>
    <cv-page id="start" name="Start">
      <cv-info id="light" mapping="Light"><cv-address slot="address" transform="OH:switch" mode="read">Light</cv-address><cv-address slot="tileAddress" mode="read" target="show-exclude">Hidden</cv-address><span slot="label">Hall (left)</span></cv-info>
      <cv-info id="other" mapping="Light"><cv-address slot="address" mode="read">Light</cv-address></cv-info>
      <cv-info id="temp" styling="Hot"><cv-address slot="address" transform="OH:number" mode="read">Temp</cv-address></cv-info>
      <cv-switch id="switch"><cv-address slot="address" transform="OH:switch">Light</cv-address></cv-switch>
    </cv-page>
  </main>
</config>`;
    const editor = () =>
      control('content')
        .getChildren()
        .find(child => child instanceof cv.ui.manager.editor.visual.ReferenceEditor);
    const list = () => editor().getChildControl('list');
    const field = (index, key) => list().getRow(index).textFields[key];
    const select = (widget, option) =>
      widget.setValue(widget.getModel().toArray().find(entry => entry.getValue() === option));
    const choose = option => select(editor().getChildControl('select'), option);
    const openStep = (id, index, wizard = value) => {
      dialog.openWizard(wizard, get(id));
      dialog._showStep(index);
    };
    const references = () => dialog.getValue().references;
    const NEW = '#new';
    const samples = () =>
      control('preview-states').getUserData('group').getItems().slice(1).map(item => item.getUserData('sample').value);

    beforeEach(() => {
      root.dispose();
      root = new cv.ui.manager.model.XmlElement(
        qx.xml.Document.fromString(VALUES).documentElement,
        schema.getElementNode('config')
      );
    });

    it('should show the widget with its current value', () => {
      openStep('light', 0);
      const { node, states } = shown();

      expect(node.getAttribute('mapping')).toBe('Light');
      expect(states).toContain({ address: 'Light', state: 'ON', backend: null });
      // it might be hidden right now
      expect(node.querySelector('[target]')).toBeNull();
      expect(node.ownerDocument.querySelector('cv-styling[name="Hot"]')).not.toBeNull();
    });

    it('should show the widget with other values', () => {
      openStep('light', 2);

      expect(samples()).toEqual(['ON', 'OFF']);
      control('preview-states').getUserData('group').getItems()[2].execute();
      dialog._update();
      const { RESULT_ADDRESS } = cv.ui.manager.editor.visual.FeatureWizard;

      expect(shown().states).toContain({ address: RESULT_ADDRESS, state: 'OFF', backend: null });
      expect(shown().node.querySelector('cv-address').outerHTML).toBe(
        `<cv-address slot="address" mode="read">${RESULT_ADDRESS}</cv-address>`
      );
      // any other value
      const states = control('preview-states').getChildren();
      const text = states[states.length - 1].getUserData('field');
      text.setValue('7.5');
      dialog._update();

      expect(shown().states).toContain({ address: RESULT_ADDRESS, state: 7.5, backend: null });
      text.setValue('');
      dialog._update();

      expect(shown().node.querySelector('cv-address').textContent).toBe('Light');
      // it is only used for the preview
      expect(dialog.getValue().address).toBe('Light');
    });

    it('should only change a shared mapping here, unless the user wants something else', () => {
      openStep('light', 2);

      expect(editor().getChildControl('scope').isVisible()).toBeFalse();
      field(0, 'content').setValue('Bright');

      expect(references().mapping.name).toBe('Light-2');
      expect(references().mapping.scope).toBe('new');
      expect(references().mapping.node.children[0].textContent).toBe('Bright');
      expect(editor().getChildControl('scope').isVisible()).toBeTrue();
      dialog._update();

      expect(shown().node.getAttribute('mapping')).toBe('Light-2');
      expect(shown().node.ownerDocument.querySelector('[name="Light-2"] > entry').textContent).toBe('Bright');
      editor().getChildControl('scope').getUserData('group').setModelSelection(['all']);

      expect(references().mapping.name).toBe('Light');
      expect(references().mapping.scope).toBe('all');
      // another step and back
      dialog._showStep(3);
      dialog._showStep(2);

      expect(field(0, 'content').getValue()).toBe('Bright');
      expect(editor().getChildControl('scope').isVisible()).toBeTrue();
      field(0, 'content').setValue('On');

      expect(references().mapping).toEqual({ name: 'Light' });
      expect(root.getNode().querySelector('[name="Light"] > entry').textContent).toBe('On');
    });

    it('should not ask if nobody else uses it', () => {
      openStep('temp', 3);
      field(0, 'content').setValue('green');

      expect(references().styling.scope).toBe('all');
      expect(editor().getChildControl('scope').isVisible()).toBeFalse();
      expect(editor().getChildControl('name').isVisible()).toBeFalse();
    });

    it('should not replace the text while the user is typing', () => {
      openStep('light', 2);
      field(0, 'content').setValue('Very ');

      expect(field(0, 'content').getValue()).toBe('Very ');
      expect(references().mapping.node.children[0].textContent).toBe('Very');
    });

    it('should create a new mapping', () => {
      openStep('light', 2);
      choose(NEW);

      // brackets are not possible
      expect(references().mapping.name).toBe('Hall left');
      expect(list().getRow(1)).toBeDefined();
      expect(list().getRow(0).iconButton).toBeUndefined();
      const name = editor().getChildControl('name-field');
      name.setValue('Light');

      expect(control('done').isEnabled()).toBeFalse();
      name.setValue('a(b)');

      expect(name.isValid()).toBeFalse();
      name.setValue('Mine');
      dialog._update();

      expect(control('done').isEnabled()).toBeTrue();
      list().add('other');

      expect(references().mapping.node.children.length).toBe(3);
      control('done').execute();

      expect(done[0].value.references.mapping.name).toBe('Mine');
    });

    it('should suggest icons if the widget shows them', () => {
      openStep('switch', 1);
      choose(NEW);

      expect(field(1, 'content').getValue()).toBe('ri-lightbulb-fill');
      const chooser = control('icon-chooser');
      spyOn(chooser, 'open');
      list().getRow(1).iconButton.execute();
      chooser.fireDataEvent('select', { value: 'ri-sun-line' });

      expect(references().mapping.node.children[1].textContent).toBe('ri-sun-line');
      choose('');

      expect(references().mapping).toEqual({ name: '' });
      expect(editor().getChildControl('entries').isVisible()).toBeFalse();
    });

    it('should offer different ways to show the value', () => {
      const component = () => dialog.getValue().component;
      const details = () => control('content').getChildren()[1].getChildren();
      const row = name => details().find(child => child.getChildren && child.getChildren()[0].getValue() === name);
      const text = name => row(name).getChildren()[1];
      openStep('light', 1);

      expect(radios().map(button => button.getModel())).toEqual(['label', 'cv-icon', 'cv-round-progress', 'meter']);
      expect(radios()[0].getValue()).toBeTrue();
      expect(shown().node.querySelector('[slot="value-component"]')).toBeNull();
      radios()[2].setValue(true);

      expect(shown().node.querySelector('cv-round-progress').outerHTML).toBe(
        '<cv-round-progress slot="value-component" type="semiCircle" min="0" max="100"/>'
      );
      const { options } = value.steps[1].values[2];
      const [, min, max, color] = options.map(({ name }) => name);
      text(min).setValue('-20');
      text(max).setValue('4.5');

      expect(control('done').isEnabled()).toBeFalse();
      text(max).setValue('40');
      text(color).setValue('no color');

      expect(control('done').isEnabled()).toBeFalse();
      text(color).setValue('green');

      expect(control('done').isEnabled()).toBeTrue();
      const gauge = component();
      // the settings are not lost while looking at the others
      radios()[3].setValue(true);

      expect(component()).toEqual({ name: 'meter', options: { min: '0', max: '100' } });
      text(max).setValue('');

      expect(control('done').isEnabled()).toBeFalse();
      radios()[2].setValue(true);

      expect(component()).toEqual(gauge);
      expect(text(min).getValue()).toBe('-20');
      control('done').execute();

      expect(done[0].value.component.options).toEqual({
        type: 'semiCircle',
        min: '-20',
        max: '40',
        'foreground-color': 'green'
      });
    });

    it('should offer values between the minimum and the maximum', () => {
      get('temp').setAttributes({ styling: '' });
      openStep('temp', 1);
      radios()[2].setValue(true);

      expect(samples()).toEqual(['0', '50', '100']);
      dialog.getValue().component.options.min = '-20';
      dialog._update();

      expect(samples()).toEqual(['-20', '40', '100']);
    });

    it('should suggest icons as soon as an icon has been selected', () => {
      openStep('other', 1);
      radios()[1].setValue(true);
      dialog._showStep(2);
      choose(NEW);

      expect(field(0, 'content').getValue()).toMatch(/^ri-/);
    });

    it('should wait until a range is complete', () => {
      openStep('temp', 3);
      field(0, 'min').setValue('30');

      expect(field(0, 'min').isValid()).toBeFalse();
      expect(control('done').isEnabled()).toBeFalse();
      field(0, 'max').setValue('40');

      expect(field(0, 'min').isValid()).toBeTrue();
      expect(control('done').isEnabled()).toBeTrue();
      const [entry] = references().styling.node.children;

      expect([entry.getAttribute('range-min'), entry.getAttribute('range-max')]).toEqual(['30', '40']);
      dialog._update();

      expect(samples()).toEqual(['30']);
    });

    it('should not offer to change a formula', () => {
      openStep('temp', 2);
      choose('Double');

      expect(references().mapping).toEqual({ name: 'Double' });
      expect(editor().getChildControl('hint').isVisible()).toBeTrue();
      expect(editor().getChildControl('entries').isVisible()).toBeFalse();
    });

    it('should have examples for the format', () => {
      openStep('temp', 4);
      const [row] = control('content').getChildren();
      const [, text, examples] = row.getChildren();
      select(examples, '%.1f');

      expect(text.getValue()).toBe('%.1f');
      text.setValue('%.1f K');

      expect(examples.getValue().getValue()).toBe('');
      expect(dialog.getValue().options.format).toBe('%.1f K');
      dialog._update();

      expect(shown().node.getAttribute('format')).toBe('%.1f K');
    });

    it('should create the mapping of a condition', () => {
      dialog.openWizard(visibility, get('temp'));
      dialog.getValue().transform = 'OH:number';
      enterAddress('Temp');
      dialog._showStep(1);
      radios().find(radio => radio.getModel() === 'mapping').setValue(true);

      // nothing is selected yet
      expect(control('done').isEnabled()).toBeFalse();
      choose(NEW);

      expect(control('done').isEnabled()).toBeTrue();
      const { condition } = dialog.getValue();

      expect(condition.type).toBe('mapping');
      expect(condition.node.getAttribute('type')).toBe('boolean');
      // the results have the names of the wizard
      const { resultSelect } = list().getRow(0);

      expect(resultSelect.widget.getValue().getLabel()).toBe(visibility.steps[1].values[0].name);
      select(resultSelect.widget, 'false');

      expect(dialog.getValue().condition.node.children[0].textContent).toBe('false');
      list().add('value');

      expect(dialog.getValue().condition.node.children[1].textContent).toBe('true');
      dialog._update();

      expect(preview.test.calls.mostRecent().args[0].getAttribute('mapping')).toBe(dialog.getValue().condition.mapping);
      radios()[0].setValue(true);

      expect(dialog.getValue().condition).toEqual({ type: 'active' });
      expect(editor().isVisible()).toBeFalse();
    });
  });

  describe('other addresses', () => {
    const RESULT_ADDRESS = 'visual-editor-result';
    const items = () => control('preview-states').getUserData('group').getItems();
    const example = target => shown().node.querySelector(`[target^="${target}"]`);

    it('should show an outdated widget', () => {
      dialog.openWizard(upToDate, get('plain'));

      expect(items().map(item => '' + item.getLabel()).slice(1)).toEqual(upToDate.samples.map(({ name }) => name));
      items()[2].execute();
      dialog._update();

      expect(example('last-update').outerHTML).toBe(
        `<cv-address slot="tileAddress" transform="OH:datetime" mode="read" target="last-update:3600">${RESULT_ADDRESS}</cv-address>`
      );
      const age = () => Date.now() - Date.parse(shown().states.find(({ address }) => address === RESULT_ADDRESS).state);

      expect(age()).toBeGreaterThan(3600 * 1000);
      items()[1].execute();
      dialog._update();

      expect(age()).toBeLessThan(60 * 1000);
    });

    it('should show dates and long texts readable', () => {
      const label = () => '' + items()[0].getLabel();
      dialog.openWizard(upToDate, get('plain'));
      dialog.getValue().transform = 'OH:datetime';
      enterAddress('Date');

      expect(label()).toContain(new Date('2026-12-23T10:00:00Z').toLocaleString());
      dialog.getValue().transform = 'OH:string';
      enterAddress('Image');

      expect(label()).toContain('…');
    });

    it('should need a number for the highest age', () => {
      dialog.openWizard(upToDate, get('plain'));
      enterAddress('Temp');
      dialog._showStep(1);
      const [, text] = control('content').getChildren()[0].getChildren();

      expect(text.getValue()).toBe('3600');
      for (const wrong of ['', 'long', '-1']) {
        text.setValue(wrong);

        expect(control('done').isEnabled()).toBeFalse();
      }
      text.setValue('60');
      control('done').execute();

      expect(done[0].value.options).toEqual({ 'target-config': '60' });
    });

    it('should need a styling for the color', () => {
      dialog.openWizard(coloring, get('used'));
      enterAddress('Light');

      expect(control('done').isEnabled()).toBeFalse();
      dialog._showStep(1);
      const editor = control('content')
        .getChildren()
        .find(child => child instanceof cv.ui.manager.editor.visual.ReferenceEditor);
      const select = editor.getChildControl('select');
      select.setValue(select.getModel().toArray().find(entry => entry.getValue() === '#new'));
      dialog._update();

      expect(control('done').isEnabled()).toBeTrue();
      expect(example('styling').getAttribute('target')).toMatch(/^styling:.+/);
      expect(items().slice(1).map(item => item.getUserData('sample').value)).toEqual(['0', '1']);
    });

    it('should show the progress of a button', () => {
      dialog.openWizard(progress, get('plain'));
      items()[2].execute();
      dialog._update();

      expect(example('progress').textContent).toBe(RESULT_ADDRESS);
      expect(shown().states).toContain({ address: RESULT_ADDRESS, state: 50, backend: null });
    });
  });

  describe('current values', () => {
    let watcher;
    let states;

    beforeEach(() => {
      cv.ui.manager.editor.visual.AddressWatcher.prototype.watch.and.callThrough();
      watcher = new cv.ui.manager.editor.visual.AddressWatcher();
      states = [];
      watcher.addListener('change', ev => states.push(ev.getData()));
    });

    afterEach(() => watcher.dispose());

    it('should follow the value of an address', () => {
      model().onUpdate('watch/1', '01', 'main');
      watcher.watch(window, 'watch/1', 'main');
      model().onUpdate('watch/1', '00', 'main');

      expect(states).toEqual(['01', '00']);
      watcher.watch(window, 'watch/2', 'main');
      model().onUpdate('watch/1', '01', 'main');

      expect(states).toEqual(['01', '00']);
      watcher.stop();
      model().onUpdate('watch/2', '01', 'main');

      expect(states).toEqual(['01', '00']);
    });

    it('should ask the backend for a value the preview does not know', async () => {
      const client = { readState: () => Promise.resolve('ONLINE'), isConnected: () => false };
      spyOn(cv.io.BackendConnections, 'getClient').and.returnValue(client);
      watcher.watch(window, 'watch:unknown:1', 'main');
      await Promise.resolve();

      expect(states).toEqual(['ONLINE']);
      // the preview needs it later
      expect(model().getState('watch:unknown:1', 'main')).toBe('ONLINE');
      client.readState = () => Promise.resolve(null);
      watcher.watch(window, 'watch:unknown:2', 'main');
      await Promise.resolve();

      expect(states).toEqual(['ONLINE']);
    });
  });

  describe('for a chart or a popup', () => {
    const buttons = () =>
      control('preview-states')
        .getChildren()
        .filter(child => child instanceof qx.ui.toolbar.RadioButton);
    const source = () => {
      const [select, row] = control('content').getChildren();
      const [textField, choose] = row.getChildren();
      return { select, textField, choose };
    };
    const selectType = type => {
      const { select } = source();
      select.setValue(select.getModel().toArray().find(option => option.getValue() === type));
    };

    it('should ask for the data source, the time span and the type', () => {
      dialog.openWizard(history, get('used'));
      // the item of the widget
      expect(source().textField.getValue()).toBe('Temp');
      expect(source().choose.isVisible()).toBeTrue();
      expect(buttons()).toEqual([]);
      expect(control('done').isEnabled()).toBeTrue();
      expect(shown().node.querySelector('dataset').getAttribute('src')).toBe('openhab://Temp');
      source().textField.setValue('');
      dialog._update();

      expect(control('next').isEnabled()).toBeFalse();
      expect(control('done').isEnabled()).toBeFalse();
      // it is only sample data
      expect(shown().node.querySelector('dataset')).not.toBeNull();
      selectType('flux');

      expect(source().choose.isVisible()).toBeFalse();
      source().textField.setValue('a@b/c/d');

      expect(dialog.getValue().source).toBe('flux://a@b/c/d');
      selectType('');

      expect(source().textField.getValue()).toBe('flux://a@b/c/d');
      selectType('rrd');

      expect(dialog.getValue().source).toBe('rrd://a@b/c/d');
      source().textField.setValue('temp');
      control('next').execute();

      expect(radios().map(radio => [radio.getModel(), radio.getValue()])).toContain(['day', true]);
      radios()
        .find(radio => radio.getModel() === 'month')
        .setValue(true);
      control('next').execute();

      expect(radios().filter(radio => radio.getValue()).map(radio => radio.getModel())).toEqual(['line', 'true']);
      radios()[1].setValue(true);
      radios()[0].setValue(true);

      expect(shown().node.querySelector('cv-chart').getAttribute('series')).toBe('month');
      control('done').execute();

      expect(done[0].value).toEqual({
        source: 'rrd://temp',
        options: { series: 'month', 'chart-type': '', 'show-area': 'true' }
      });
    });

    it('should offer the items and the RRD files', () => {
      dialog.openWizard(history, get('used'));
      const chooser = control('source-chooser');
      spyOn(chooser, 'open');
      source().choose.execute();

      expect(chooser.getOptionsProvider()).toBeNull();
      expect(['Temp', 'hue:lamp:1', 'number:Lights'].filter(chooser.getFilter())).toEqual(['Temp']);
      chooser.fireDataEvent('select', { value: 'Light' });

      expect(dialog.getValue().source).toBe('openhab://Light');
      selectType('rrd');
      const { Provider } = cv.ui.manager.editor.data;
      spyOn(Provider, 'get').and.returnValue({ data: 'files' });
      source().choose.execute();

      expect(chooser.getFilter()).toBeNull();
      expect(chooser.getOptionsProvider()()).toBe('files');
      expect(Provider.get).toHaveBeenCalledWith('*@rrd');
    });

    it('should show the open popup', () => {
      dialog.openWizard(popup, get('used'));

      expect(buttons().map(button => button.getValue())).toEqual([false, true]);
      expect(control('done').isEnabled()).toBeTrue();
      expect(shown().openPopup).toBeTrue();
      buttons()[0].execute();
      dialog._update();

      expect(shown().openPopup).toBeFalse();
      control('next').execute();
      const [timeout] = control('content')
        .getChildren()
        .flatMap(child => (child.getChildren ? child.getChildren() : []))
        .filter(child => child instanceof qx.ui.form.TextField);
      timeout.setValue('soon');

      expect(control('done').isEnabled()).toBeFalse();
      timeout.setValue('30');
      dialog._update();

      expect(shown().node.querySelector('cv-popup').hasAttribute('auto-close-timeout')).toBeFalse();
      control('done').execute();

      expect(done[0].value.options['auto-close-timeout']).toBe('30');
    });
  });

  it('should use sample data for the charts of the preview', async () => {
    const { WidgetPreview } = cv.ui.manager.editor.visual;
    const widget = document.createElement('div');
    widget.innerHTML = `<cv-address target="flux://a">x</cv-address><cv-address target="popup">y</cv-address>
      <div><dataset src="flux://a"></dataset><h-line src="flux://a"></h-line><dataset src="openhab://b"></dataset></div>`;
    WidgetPreview.replaceSources(widget);
    const sources = Array.from(widget.querySelectorAll('[src]')).map(node => node.getAttribute('src'));

    expect(sources[0]).toMatch(/^plugin\+sample:/);
    expect(sources[1]).toBe(sources[0]);
    expect(sources[2]).not.toBe(sources[0]);
    expect(Array.from(widget.querySelectorAll('[target]')).map(node => node.getAttribute('target'))).toEqual([
      sources[0],
      'popup'
    ]);
    const source = WidgetPreview.createSampleSource();

    expect(source.getRequestConfig()).toEqual({ fetch: false });
    const data = await source.fetchData(1000, 1000 + 7 * 86400, 'week');

    expect(data.length).toBe(7);
    expect(data[1][0]).toBe((1000 + 86400) * 1000);
    expect(data.every(([, state]) => state > 10 && state < 30)).toBeTrue();
  });

  it('should draw the frame around everything that belongs to the edited element', () => {
    const { WidgetPreview } = cv.ui.manager.editor.visual;
    const container = document.createElement('div');
    container.style.cssText = 'position:fixed;left:0;top:0';
    const box = (left, top, width, height, more = '') =>
      `style="display:block;position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;${more}"`;
    container.innerHTML = `
      <div id="button" data-cv-edited ${box(100, 100, 50, 50)}>
        <label ${box(-10, 50, 70, 20)}></label>
        <div ${box(0, 0, 50, 50, 'overflow:hidden')}><div ${box(0, 0, 500, 500)}></div></div>
        <span style="display:none"></span>
        <div class="popup" ${box(0, 0, 50, 300)}></div>
      </div>
      <div id="widget" ${box(200, 100, 150, 90, 'border-radius:18px')}><cv-tile ${box(0, 0, 300, 300)}></cv-tile></div>`;
    document.body.appendChild(container);
    const [button, widget] = ['#button', '#widget'].map(selector => container.querySelector(selector));

    // with the label, but without what is clipped
    expect(WidgetPreview.getFrame(button)).toEqual({ left: 85, top: 95, right: 165, bottom: 175, radius: '6px' });
    expect(WidgetPreview.getFrame(widget)).toEqual({ left: 200, top: 100, right: 350, bottom: 190, radius: '18px' });

    const widgetPreview = new WidgetPreview();
    spyOn(widgetPreview, 'getDocument').and.returnValue(document);
    const frames = () => Array.from(document.querySelectorAll('body > .cv-edited-frame'));
    widgetPreview._updateFrames();

    expect(frames().map(({ style }) => [style.left, style.top, style.width, style.height])).toEqual([
      ['85px', '95px', '80px', '80px']
    ]);
    button.style.left = '110px';
    widgetPreview._updateFrames();

    expect(frames().map(({ style }) => style.left)).toEqual(['95px']);
    // hidden by the feature
    button.style.display = 'none';
    widgetPreview._updateFrames();

    expect(frames()).toEqual([]);
    widgetPreview.destroy();
    container.remove();
  });

  it('should let the visu decide about the condition', () => {
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    const updates = [];
    win.cv = {
      Application: { structureController: { translate: () => {} } },
      data: { Model: { getInstance: () => ({ onUpdate: (...args) => updates.push(args) }) } }
    };
    doc.body.innerHTML = '<cv-meta><cv-mapping name="Warm">old</cv-mapping></cv-meta>';
    const widgetPreview = new cv.ui.manager.editor.visual.WidgetPreview();
    spyOn(widgetPreview, 'getDocument').and.returnValue(doc);
    spyOn(widgetPreview, 'getWindow').and.returnValue(win);
    const results = [];
    widgetPreview.addListener('result', ev => results.push(ev.getData()));
    widgetPreview.test(get('used').getNode().querySelector('[target]'), '21');
    widgetPreview._runTest();

    expect(updates).toEqual([['Temp', '21', null]]);
    // like in the edited config
    expect(doc.querySelectorAll('cv-mapping[name="Warm"]').length).toBe(1);
    expect(doc.querySelector('cv-mapping').children.length).toBe(2);
    const send = detail =>
      doc
        .querySelector('#cv-visual-test > cv-address')
        .dispatchEvent(new win.CustomEvent('stateUpdate', { bubbles: true, detail }));
    send({ addressValue: '5', state: 21 });
    send({ addressValue: '21', state: 21 });
    send({ addressValue: null, state: 0 });
    send({ addressValue: null, state: true });

    expect(results.map(({ active }) => active)).toEqual([false, true, false, true]);
    widgetPreview.test(null);
    widgetPreview._runTest();

    expect(doc.getElementById('cv-visual-test')).toBeNull();
    widgetPreview.destroy();
    frame.remove();
  });
});
