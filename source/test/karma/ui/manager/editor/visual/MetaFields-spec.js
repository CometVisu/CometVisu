/* MetaFields-spec.js
 *
 * copyright (c) 2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS
 * FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 51 Franklin Street, Fifth Floor, Boston, MA  02110-1301, USA
 */

describe('testing the settings of the visu in the visual editor', () => {
  const ALL = `<cv-meta>
    <cv-backend type="knxd"/>
    <cv-backend type="mqtt" name="broker" uri="ws://localhost:9001/"/>
    <cv-mapping name="light"><entry value="0">off</entry><entry value="1">ri-lightbulb-line</entry><entry value="*">?</entry></cv-mapping>
    <cv-styling name="color"><entry range-min="0" range-max="10">red</entry></cv-styling>
    <cv-translations><language name="de"><tr key="a">b</tr></language></cv-translations>
  </cv-meta>`;
  const getConfig = meta => `<?xml version="1.0" encoding="UTF-8"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="../visu_config_tile.xsd" version="1">
  ${meta}
  <main>
    <cv-page id="start" name="Start">
      <cv-switch id="a" mapping="light" styling="color"><cv-address slot="address">1/4/0</cv-address></cv-switch>
      <cv-widget><cv-tile><cv-button id="b" mapping="light" progress-mapping="light"><cv-address backend="broker">1/4/1</cv-address></cv-button></cv-tile></cv-widget>
    </cv-page>
  </main>
</config>`;

  let MetaFields;
  let appRoot;
  let editor;
  let file;
  let panel;
  let schema;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
    MetaFields = cv.ui.manager.editor.visual.MetaFields;
    schema = new cv.ui.manager.model.Schema('/source/resource/visu_config_tile.xsd');
    const loadXml = schema.loadXml;
    schema.loadXml = path => loadXml.call(schema, '/source/' + path);
    await new Promise(resolve => {
      schema.onLoaded(resolve);
    });
  });

  const open = async meta => {
    file = new cv.ui.manager.model.FileItem('visu_config_metatest.xml', '/', null);
    file.set({ type: 'file', readable: true, writeable: true, content: getConfig(meta) });
    editor = new cv.ui.manager.editor.Visual();
    spyOn(editor._workerWrapper, 'open');
    spyOn(editor._workerWrapper, 'close');
    spyOn(editor._workerWrapper, 'contentChanged');
    spyOn(editor._workerWrapper, 'validateXmlConfig').and.resolveTo(true);
    spyOn(editor, '_writePreview').and.resolveTo();
    const loaded = new Promise(resolve => {
      spyOn(editor.getChildControl('canvas'), 'load').and.callFake(resolve);
    });
    editor.setFile(file);
    await loaded;
    spyOn(editor, '_reloadPreview').and.callThrough();
    panel = editor.getChildControl('properties');
  };

  beforeEach(() => {
    spyOn(cv.ui.manager.model.Schema, 'getInstance').and.resolveTo(schema);
    appRoot = new qx.ui.container.Composite(new qx.ui.layout.Canvas());
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    spyOn(cv.ui.manager.editor.visual.IconChooser, 'getIcons').and.resolveTo([]);
    spyOn(navigator.clipboard, 'writeText').and.resolveTo();
  });

  afterEach(function () {
    editor.destroy();
    this.flushDisposeQueue();
    appRoot.destroy();
    file.dispose();
  });

  const root = () => editor._root.getNode();
  const query = selector => root().querySelector(selector);
  const rows = () =>
    panel
      .getChildControl('form')
      .getChildren()
      .filter(child => child.getUserData('node'));
  const titles = () => rows().map(row => row.getChildren()[0].getLabel().toString());
  const openSetting = selector => {
    editor.showSettings();
    rows()
      .find(row => row.getUserData('node') === query(selector))
      .getChildren()[0]
      .execute();
  };
  const add = name => panel.fireDataEvent('addSetting', name);
  const list = () => panel.getInput('entries').textField;
  const labels = () => panel.getInput('usage').field.value;

  it('should list all settings except the translations', async () => {
    await open(ALL);
    editor.showSettings();

    expect(panel.isSettings()).toBeTrue();
    expect(titles()).toEqual(['main (knxd)', 'broker (mqtt)', 'light', 'color', 'Look of the visu']);
    expect(panel.getChildControl('back').getVisibility()).toBe('excluded');
    expect(panel.getChildControl('tabs').getChildControl('bar').getVisibility()).toBe('excluded');

    openSetting('cv-mapping');

    expect(editor.getSelected().getNode()).toBe(query('cv-mapping'));
    expect(panel.getChildControl('back').getVisibility()).toBe('visible');
    expect(editor.getChildControl('selection').getValue()).toContain('"light"');

    editor.setSelected(editor._getXmlElement(query('#a')));

    expect(panel.isSettings()).toBeFalse();
  });

  it('should edit the look of the visu', async () => {
    await open(ALL);
    panel.fireDataEvent('openSetting', root());
    panel.setAdvanced(true);

    expect(panel.getInput('@theme')).toBeDefined();
    expect(panel.getInput('@version')).toBeUndefined();
    expect(panel.getChildControl('tabs').getChildControl('bar').getVisibility()).toBe('excluded');
    expect(editor._isActionEnabled('delete')).toBeFalse();
    expect(editor._isActionEnabled('duplicate')).toBeFalse();
    panel._commit('@theme', 'light');

    expect(root().getAttribute('theme')).toBe('light');
    expect(editor._reloadPreview).toHaveBeenCalled();
    editor.handleAction('undo');

    expect(root().hasAttribute('theme')).toBeFalse();
    expect(editor.getSelected().getName()).toBe('config');
  });

  it('should write every theme that can be selected to the config', async () => {
    await open(ALL);
    panel.fireDataEvent('openSetting', root());
    const find = widget =>
      widget instanceof cv.ui.manager.form.VirtualSelectBox
        ? widget
        : (widget.getChildren ? widget.getChildren() : []).map(find).find(found => !!found);
    const select = () => find(panel.getInput('@theme').widget);
    const options = () => select().getModel().toArray().map(option => option.getValue());

    expect(options().sort()).toEqual(['', 'dark', 'light', 'system']);
    for (const theme of ['dark', 'light', 'system']) {
      select().setValue(select().getModel().toArray().find(option => option.getValue() === theme));

      expect(root().getAttribute('theme')).toBe(theme);
      expect(select().getValue().getValue()).toBe(theme);
    }
  });

  it('should show the default value as such, as it is not written to the config', async () => {
    await open(ALL);
    const boolean = { getDefaultValue: () => 'true' };
    const field = { attribute: boolean };
    const options = [
      { label: 'Default', value: '' },
      { label: 'Yes', value: 'true' },
      { label: 'No', value: 'false' }
    ];
    const merged = panel._mergeDefaultOption(field, options);

    expect(merged.value).toBe('true');
    expect(merged.options.map(({ label, value }) => [`${label}`, value])).toEqual([
      ['Default (Yes)', ''],
      ['No', 'false']
    ]);
    boolean.getDefaultValue = () => null;

    expect(panel._mergeDefaultOption(field, options)).toEqual({ options, value: null });
    // with the attribute of a real field
    editor.setSelected(editor._getXmlElement(query('#start')));
    panel.setAdvanced(true);
    const menu = panel.getInput('@menu').field;

    expect(menu.attribute.getDefaultValue()).toBe('true');
    expect(panel._mergeDefaultOption(menu, options).value).toBe('true');
  });

  it('should find mappings that are used with parameters', async () => {
    await open(ALL);
    query('#a').setAttribute('mapping', 'light(10, 2)');
    query('#a').setAttribute('styling', 'color(1)');

    expect(MetaFields.getUsageCount(query('cv-mapping'))).toBe(3);
    // only mappings can have parameters
    expect(MetaFields.getUsageCount(query('cv-styling'))).toBe(0);
    openSetting('cv-mapping');
    panel._commit('@name', 'lamp');

    expect(query('#a').getAttribute('mapping')).toBe('lamp(10, 2)');
    expect(query('#b').getAttribute('mapping')).toBe('lamp');
    editor.undo();

    expect(query('#a').getAttribute('mapping')).toBe('light(10, 2)');
    const edited = editor.editReference(editor._getXmlElement(query('#a')), 'mapping', false);

    expect(edited.getNode()).toBe(query('cv-mapping'));
  });

  it('should not change the entries of a mapping without any input', async () => {
    await open(ALL.replace('>off<', '>off <'));
    openSetting('cv-mapping');
    list().flush();
    editor.showSettings();

    expect(query('entry').textContent).toBe('off ');
    expect(editor.getUnDos().length).toBe(0);
    openSetting('cv-mapping');
    list().getRow(0).textFields.content.getContentElement().setValue('out');
    panel.flush();

    expect(query('entry').textContent).toBe('out');
  });

  it('should create the section for the settings when it does not exist', async () => {
    await open('<!-- a comment -->');
    editor.showSettings();

    expect(titles()).toEqual(['Look of the visu']);

    add('cv-backend');

    expect(root().firstElementChild.nodeName).toBe('cv-meta');
    expect(editor.getSelected().getName()).toBe('cv-backend');
    expect(query('cv-backend').getAttribute('type')).toBe('knxd');
    expect(editor._reloadPreview).toHaveBeenCalled();

    editor.handleAction('undo');

    expect(query('cv-meta')).toBeNull();
    expect(editor.getSelected()).toBeNull();
    expect(panel.isSettings()).toBeTrue();

    editor.handleAction('redo');

    expect(titles()).toEqual(['main (knxd)', 'Look of the visu']);
  });

  it('should add every type of setting', async () => {
    await open(ALL);
    for (const name of Object.keys(MetaFields.DEFINITIONS).filter(name => name !== 'config')) {
      const count = MetaFields.getAll(root().ownerDocument, [name]).length;
      add(name);

      expect(MetaFields.getAll(root().ownerDocument, [name])).toHaveSize(count + 1);
      expect(editor.getSelected().getName()).toBe(name);
    }
    // new ones do not get a name that already exists
    const names = Array.from(root().querySelectorAll('cv-backend')).map(node => node.getAttribute('name'));

    expect(names).toEqual([null, 'broker', 'knxd']);

    // next to the others of the same type
    expect(query('cv-mapping').nextElementSibling.nodeName).toBe('cv-mapping');

    // there can only be one
    add('cv-burn-in');

    expect(root().querySelectorAll('cv-burn-in')).toHaveSize(1);
  });

  it('should explain every type of setting and its fields', async () => {
    const { ElementFields } = cv.ui.manager.editor.visual;
    await open(ALL);
    for (const name of Object.keys(MetaFields.DEFINITIONS).filter(name => name !== 'config')) {
      add(name);
      openSetting(name);
      const element = editor.getSelected();

      expect(panel.getChildControl('form').getChildren()[0].getUserData('explanation')).withContext(name).toBeTrue();
      expect(ElementFields.getExplanation(element)).withContext(name).not.toBe('');
      expect(ElementFields.getManualUrl(element)).withContext(name).toMatch(/\/manual\/config\/.+\.html#/);

      const missing = MetaFields.getFields(element).filter(field => field.label && !field.help);

      // the rules are described by the explanation of the element
      expect(missing.map(field => field.id)).withContext(name).toEqual(name === 'style' ? ['text'] : []);
    }
  });

  it('should edit a backend', async () => {
    await open(ALL);
    openSetting('cv-backend');

    expect(panel.getInput('@name').textField.getPlaceholder()).toBe('main');
    // not needed for KNX
    expect(panel.getInput('@password')).toBeUndefined();

    panel._commit('@type', 'mqtt');

    expect(query('cv-backend').getAttribute('type')).toBe('mqtt');
    expect(panel.getInput('@password').textField).toBeInstanceOf(qx.ui.form.PasswordField);

    panel._commit('@name', 'broker');
    panel._commit('@name', 'system');

    expect(query('cv-backend').hasAttribute('name')).toBeFalse();

    // all addresses without a backend use this one
    panel._commit('@name', 'home');

    expect(query('cv-backend').getAttribute('name')).toBe('home');
    expect(query('cv-backend').getAttribute('default')).toBe('true');
  });

  it('should change the name everywhere', async () => {
    await open(ALL);
    openSetting('cv-mapping');

    expect(labels()).toContain('3');

    panel._commit('@name', '');

    expect(query('cv-mapping').getAttribute('name')).toBe('light');

    panel._commit('@name', 'lamp');

    expect(query('#a').getAttribute('mapping')).toBe('lamp');
    expect(query('#b').getAttribute('mapping')).toBe('lamp');
    expect(query('#b').getAttribute('progress-mapping')).toBe('lamp');
    expect(labels()).toContain('3');

    editor.handleAction('undo');

    expect(query('cv-mapping').getAttribute('name')).toBe('light');
    expect(query('#b').getAttribute('progress-mapping')).toBe('light');
    expect(editor.getSelected().getNode()).toBe(query('cv-mapping'));

    openSetting('cv-backend[name]');
    panel._commit('@name', 'mosquitto');

    expect(query('#b cv-address').getAttribute('backend')).toBe('mosquitto');
  });

  it('should edit the entries of a mapping', async () => {
    await open(ALL);
    openSetting('cv-mapping');
    const entries = () =>
      Array.from(query('cv-mapping').children).map(
        node =>
          (node.getAttribute('value') || node.getAttribute('range-min') + '..' + (node.getAttribute('range-max') || '')) +
          '=' +
          node.textContent
      );

    list().getRow(0).textFields.content.setValue('dark');

    expect(entries()).toEqual(['0=dark', '1=ri-lightbulb-line', '*=?']);

    // the one for all other values stays the last one
    list().add('value');
    list().add('range');

    expect(entries()).toEqual(['0=dark', '1=ri-lightbulb-line', '2=', '0..100=', '*=?']);

    // not a number, or lower than the start
    const { max } = list().getRow(3).textFields;
    max.setValue('abc');

    expect(max.isValid()).toBeFalse();

    max.setValue('-1');

    expect(max.isValid()).toBeFalse();

    max.setValue('');

    expect(entries()[3]).toBe('0..=');

    // already used
    const { value } = list().getRow(2).textFields;
    value.setValue('1');

    expect(value.isValid()).toBeFalse();

    value.setValue('5');
    list().fireDataEvent('remove', 0);

    expect(entries()).toEqual(['1=ri-lightbulb-line', '5=', '0..=', '*=?']);

    list().fireDataEvent('chooseIcon', { index: 1, widget: list().getRow(1).iconButton });
    panel.getInput('entries').select({ value: 'ri-home-line' });

    expect(entries()[1]).toBe('5=ri-home-line');
  });

  it('should edit the formula of a mapping', async () => {
    await open(ALL);
    openSetting('cv-mapping');
    list().add('formula');

    expect(query('cv-mapping').firstElementChild.nodeName).toBe('formula');

    const { textField } = panel.getInput('formula');
    textField.setValue('y = x *;');

    expect(textField.isValid()).toBeFalse();
    expect(query('formula').textContent).toBe('y = x;');

    textField.setValue('y = x * 2;');

    expect(query('formula').textContent).toBe('y = x * 2;');

    panel.fireDataEvent('remove', panel.getInput('formula').field);

    expect(query('formula')).toBeNull();
  });

  it('should edit a styling', async () => {
    await open(ALL);
    openSetting('cv-styling');
    const row = list().getRow(0);

    expect(row.textFields.min.getValue()).toBe('0');

    const green = row.styleButton
      .getMenu()
      .getChildren()
      .find(item => item.getLabel().toString().endsWith('green'));
    green.execute();

    expect(query('cv-styling entry').textContent).toBe('green');
  });

  it('should keep entries that are more than a text', async () => {
    await open('<cv-meta><cv-mapping name="m"><entry value="1"><cv-icon>ri-home-line</cv-icon></entry></cv-mapping></cv-meta>');
    openSetting('cv-mapping');

    expect(list().getRow(0).textFields.content).toBeUndefined();

    panel.flush();

    expect(query('entry').children).toHaveSize(1);
    expect(file.isModified()).toBeFalse();
  });

  it('should edit a notification and its addresses', async () => {
    await open('');
    add('cv-state-notification');
    panel._commit('cv-title-template', 'Door');
    panel._commit('cv-message-template', 'is open');
    panel._commit('cv-address::0', { address: '1/2/3' });
    panel.fireDataEvent('addAddress', null);

    expect(query('cv-title-template').textContent).toBe('Door');
    expect(query('cv-message-template').textContent).toBe('is open');
    expect(query('cv-condition').textContent).toBe('1');
    expect(Array.from(query('cv-addresses').children).map(node => node.textContent)).toEqual(['1/2/3', '-']);

    panel.fireDataEvent('remove', panel.getInput('cv-address::1').field);

    expect(query('cv-addresses').children).toHaveSize(1);
    expect(panel.getInput('cv-address::0').field.removable).toBeFalse();
  });

  it('should choose an additional file from the media folder', async () => {
    await open('<cv-meta><cv-loader type="css"/></cv-meta>');
    const file = (name, more) => Object.assign({ name, type: 'file', readable: true, hasChildren: false }, more);
    const read = spyOn(cv.io.rest.Client.getFsClient(), 'readSync').and.callFake((params, callback) =>
      callback(null, [
        file('b.css'),
        file('image.png'),
        file('a.js'),
        file('secret.css', { readable: false }),
        { name: 'sub', type: 'dir', readable: true, hasChildren: true, children: [file('my style.CSS')] },
        { name: 'empty', type: 'dir', readable: true, hasChildren: false }
      ])
    );
    openSetting('cv-loader');
    const { field, widget } = panel.getInput('@src');
    const open_ = spyOn(qx.ui.menu.Menu.prototype, 'open');
    const button = widget.getChildren()[2].getChildren()[1];
    await panel._openMediaMenu(field, button);

    expect(read.calls.mostRecent().args[0]).toEqual({ path: 'media', recursive: true });

    const items = open_.calls.mostRecent().object.getChildren();

    expect(items.map(item => item.getLabel())).toEqual(['b.css', 'sub/my style.CSS']);

    items[1].execute();

    expect(query('cv-loader').getAttribute('src')).toBe('resource/config/media/sub/my%20style.CSS');
    expect(MetaFields.getTitle(query('cv-loader'))).toBe('my style.CSS');

    // other types have other files
    panel._commit('@type', 'js');
    await panel._openMediaMenu(panel.getInput('@src').field, button);

    expect(open_.calls.mostRecent().object.getChildren().map(item => item.getLabel())).toEqual(['a.js']);

    panel._commit('@type', 'templates');
    await panel._openMediaMenu(panel.getInput('@src').field, button);
    const [hint] = open_.calls.mostRecent().object.getChildren();

    expect(hint.isEnabled()).toBeFalse();
  });

  it('should handle a missing media folder and errors', async () => {
    await open('');
    const { MediaFiles } = cv.ui.manager.editor.visual;
    let error = { status: 404, statusText: 'Not found' };
    spyOn(cv.io.rest.Client.getFsClient(), 'readSync').and.callFake((params, callback) => callback(error, null));

    expect(await MediaFiles.list('css')).toEqual([]);

    error = { status: 403, statusText: 'Forbidden' };
    await expectAsync(MediaFiles.list('css')).toBeRejected();
  });

  it('should upload an additional file', async () => {
    await open('<cv-meta><cv-loader type="css"/></cv-meta>');
    openSetting('cv-loader');
    const upload = spyOn(cv.ui.manager.upload.UploadMgr.prototype, 'uploadFile');
    const error = spyOn(cv.ui.manager.snackbar.Controller, 'error');
    const uploaded = path => qx.event.message.Bus.dispatchByName('cv.manager.file', { action: 'uploaded', path });
    const src = () => query('cv-loader').getAttribute('src');

    panel.uploadMedia(panel.getInput('@src').field, new File(['a'], 'image.png'));

    expect(upload).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);

    panel.uploadMedia(panel.getInput('@src').field, new File(['a'], 'new.css'));

    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload.calls.mostRecent().object.getFolder().getFullPath()).toBe('media');

    // somebody else has uploaded something
    uploaded('media/other.css');

    expect(src()).toBeNull();

    uploaded('media/new.css');

    expect(src()).toBe('resource/config/media/new.css');

    // the file has been replaced
    editor._reloadPreview.calls.reset();
    panel.uploadMedia(panel.getInput('@src').field, new File(['b'], 'new.css'));
    uploaded('media/new.css');

    expect(editor._reloadPreview).toHaveBeenCalledTimes(1);
    expect(editor.getUnDos()).toHaveSize(1);
  });

  it('should edit CSS rules without their indentation in the file', async () => {
    await open('<cv-meta><style>\n      :root {\n        --a: 1;\n      }\n    </style></cv-meta>');
    openSetting('style');
    const { textField } = panel.getInput('text');

    expect(textField.getValue()).toBe(':root {\n  --a: 1;\n}');

    panel.flush();

    expect(file.isModified()).toBeFalse();

    textField.setValue(':root {\n  --a: 2;\n}');

    expect(query('style').textContent).toBe(':root {\n  --a: 2;\n}');
  });

  it('should only delete settings that are used after a confirmation', async () => {
    await open(ALL);
    let answer;
    const confirm = spyOn(qxl.dialog.Dialog, 'confirm').and.callFake((message, callback, context) => {
      answer = value => callback.call(context, value);
    });
    openSetting('cv-mapping');
    editor.handleAction('delete');

    expect(confirm).toHaveBeenCalledTimes(1);

    answer(false);

    expect(query('cv-mapping')).not.toBeNull();

    editor.handleAction('delete');
    answer(true);

    expect(query('cv-mapping')).toBeNull();
    // the list is shown again
    expect(editor.getSelected()).toBeNull();
    expect(titles()).toEqual(['main (knxd)', 'broker (mqtt)', 'color', 'Look of the visu']);

    query('#a').removeAttribute('styling');
    panel.fireDataEvent('deleteSetting', query('cv-styling'));

    expect(confirm).toHaveBeenCalledTimes(2);
    expect(query('cv-styling')).toBeNull();
  });

  it('should duplicate, copy and paste settings', async () => {
    await open(ALL);
    const names = () => Array.from(root().querySelectorAll('cv-mapping')).map(node => node.getAttribute('name'));
    openSetting('cv-mapping');
    editor.handleAction('duplicate');

    expect(names()).toEqual(['light', 'light-2']);

    editor.setClipboard(editor.getSelected().clone());
    editor.setSelected(editor._getXmlElement(query('#a')));
    editor._onPaste();

    expect(names()).toEqual(['light', 'light-2', 'light-3']);
    expect(panel.isSettings()).toBeTrue();
  });

  it('should add widgets to the page while a setting is selected', async () => {
    await open(ALL);
    editor.getChildControl('pages').setSelection([editor.getChildControl('pages').getSelectables(true)[0]]);
    openSetting('cv-mapping');

    expect(editor._findPlace('cv-switch').target.getNode()).toBe(query('cv-page'));
  });

  it('should not change settings of a file that is not writeable', async () => {
    await open(ALL);
    file.setWriteable(false);
    add('cv-mapping');

    expect(root().querySelectorAll('cv-mapping')).toHaveSize(1);
  });
});
