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
      <cv-widget id="own"><cv-tile><cv-row><cv-button id="button"><cv-address transform="OH:switch">Light</cv-address></cv-button></cv-row></cv-tile></cv-widget>
    </cv-page>
  </main>
</config>`;
  let appRoot;
  let dialog;
  let preview;
  let root;
  let schema;
  let visibility;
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
    [visibility] = await Wizards.getWizards();
  });

  beforeEach(function () {
    // only exists when the manager is shown
    appRoot = this.createManagerRoot();
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    spyOn(cv.ui.manager.editor.visual.AddressWatcher.prototype, 'watch').and.callFake(function (win, address) {
      const state = { Light: 'ON', Temp: '21' }[address];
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
