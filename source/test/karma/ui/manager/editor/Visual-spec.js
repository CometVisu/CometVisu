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

describe('testing the visual editor', () => {
  const CONFIG = `<?xml version="1.0" encoding="UTF-8"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="../visu_config_tile.xsd" version="1">
  <main>
    <cv-page id="start" name="Start">
      <cv-group id="g1" name="One" open="true">
        <cv-switch id="a"><cv-address slot="address">1/4/0</cv-address></cv-switch>
        <cv-switch id="b"><cv-address slot="address">1/4/1</cv-address></cv-switch>
        <cv-switch id="c"><cv-address slot="address">1/4/2</cv-address></cv-switch>
      </cv-group>
      <cv-group id="g2" name="Two" open="true"/>
      <cv-page id="sub" name="Sub"/>
    </cv-page>
  </main>
</config>`;

  let appRoot;
  let editor;
  let file;
  let previewContent;
  let schema;
  let updates;
  let elementForm;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // usually done by the manager, the theme is needed for the icons
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
    schema = new cv.ui.manager.model.Schema('/source/resource/visu_config_tile.xsd');
    // the test server has no /resource path
    const loadXml = schema.loadXml;
    schema.loadXml = path => loadXml.call(schema, '/source/' + path);
    await new Promise(resolve => {
      schema.onLoaded(resolve);
    });
  });

  beforeEach(async function () {
    spyOn(cv.ui.manager.model.Schema, 'getInstance').and.resolveTo(schema);
    file = new cv.ui.manager.model.FileItem('visu_config_visualtest.xml', '/', null);
    file.set({ type: 'file', readable: true, writeable: true, content: CONFIG });
    // only exists when the manager is shown
    appRoot = this.createManagerRoot();
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    spyOn(cv.ui.manager.editor.visual.IconChooser, 'getIcons').and.resolveTo([]);
    spyOn(cv.ui.manager.editor.visual.Templates, 'getUrl').and.returnValue(
      '/source/resource/manager/visual-templates.xml'
    );
    spyOn(cv.ui.manager.editor.visual.Wizards, 'getUrl').and.returnValue(
      '/source/resource/manager/visual-wizards.xml'
    );
    editor = new cv.ui.manager.editor.Visual();
    spyOn(editor._workerWrapper, 'open');
    spyOn(editor._workerWrapper, 'close');
    spyOn(editor._workerWrapper, 'contentChanged');
    spyOn(editor._workerWrapper, 'validateXmlConfig').and.resolveTo(true);
    const loaded = new Promise(resolve => {
      spyOn(editor.getChildControl('canvas'), 'load').and.callFake(resolve);
    });
    const canvas = editor.getChildControl('canvas');
    updates = [];
    elementForm = cv.ui.manager.form.ElementForm;
    for (const name of ['sync', 'refresh']) {
      spyOn(canvas, name).and.callFake(elem => {
        updates.push(name + ' ' + (elem.id || elem.nodeName));
        return true;
      });
    }
    spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    spyOn(editor, '_writePreview').and.callFake(content => {
      previewContent = content;
      return Promise.resolve();
    });
    editor.setFile(file);
    await loaded;
  });

  afterEach(function () {
    cv.ui.manager.form.ElementForm = elementForm;
    editor.destroy();
    this.flushDisposeQueue();
    appRoot.destroy();
    file.dispose();
  });

  const node = id => editor._root.getNode().querySelector('#' + id);
  const order = id => Array.from(node(id).children).map(child => child.id).join('');

  it('should only mark the elements that can be edited, and only in the preview', () => {
    const preview = new DOMParser().parseFromString(previewContent, 'text/xml');
    const marked = Array.from(preview.querySelectorAll('[data-cv-src]'));

    expect(marked.map(elem => elem.id)).toEqual(['start', 'g1', 'a', 'b', 'c', 'g2', 'sub']);
    expect(new Set(marked.map(elem => elem.getAttribute('data-cv-src'))).size).toBe(7);
    for (const elem of marked) {
      expect(editor._sourceMap.getNode(elem.getAttribute('data-cv-src'))).toBe(node(elem.id));
    }

    expect(editor.getCurrentContent()).not.toContain('data-cv-src');
  });

  it('should move elements inside a container and undo it in both directions', () => {
    for (const [id, target, position, expected] of [
      ['c', 'a', 'before', 'cab'],
      ['a', 'c', 'after', 'bca'],
      ['b', 'a', 'before', 'bac']
    ]) {
      expect(editor.move(node(id), node(target), position)).toBeTrue();
      expect(order('g1')).toBe(expected);
      expect(file.isModified()).toBeTrue();

      editor.undo();

      expect(order('g1')).toBe('abc');
      expect(file.isModified()).toBeFalse();

      editor.redo();

      expect(order('g1')).toBe(expected);

      editor.undo();
    }
  });

  it('should move elements between containers', () => {
    expect(editor.move(node('b'), node('g2'), 'inside')).toBeTrue();
    expect(editor.move(node('a'), node('b'), 'after')).toBeTrue();
    expect(order('g1')).toBe('c');
    expect(order('g2')).toBe('ba');

    editor.undo();
    editor.undo();

    expect(order('g1')).toBe('abc');
    expect(order('g2')).toBe('');
    expect(file.isModified()).toBeFalse();
  });

  it('should reject moves that are not possible', () => {
    // into itself or its own content
    expect(editor.canDrop(node('g1'), node('g1'), 'inside')).toBeFalse();
    expect(editor.canDrop(node('g1'), node('a'), 'before')).toBeFalse();
    // already there
    expect(editor.canDrop(node('a'), node('b'), 'before')).toBeFalse();
    expect(editor.canDrop(node('b'), node('a'), 'after')).toBeFalse();
    expect(editor.canDrop(node('a'), node('g1'), 'inside')).toBeFalse();
    // not allowed by the schema
    expect(editor.canDrop(node('sub'), node('g1'), 'inside')).toBeFalse();
    expect(editor.move(node('sub'), node('a'), 'before')).toBeFalse();
    expect(file.isModified()).toBeFalse();
  });

  it('should not move anything in read-only files', () => {
    expect(editor.canMove(node('a'))).toBeTrue();
    expect(editor.canMove(node('sub'))).toBeFalse();
    file.setWriteable(false);

    expect(editor.canMove(node('a'))).toBeFalse();
  });

  it('should load another file with the same content', async () => {
    const other = new cv.ui.manager.model.FileItem('visu_config_other.xml', '/', null);
    other.set({ type: 'file', readable: true, writeable: true, content: CONFIG });
    const oldRoot = editor._root;
    const loaded = new Promise(resolve => {
      editor.getChildControl('canvas').load.and.callFake(resolve);
    });
    editor.setFile(other);
    await loaded;

    expect(editor._root).not.toBeNull();
    expect(editor._root).not.toBe(oldRoot);
  });

  const element = id => editor._getXmlElement(node(id));
  const select = id => editor.setSelected(element(id));
  const properties = () => editor.getChildControl('properties');
  // like a user who leaves the field afterwards
  const enter = (id, value) => properties().getInput(id).textField.setValue(value);
  const type = (id, value) => properties().getInput(id).textField.getContentElement().setValue(value);
  // forms are answered immediately
  const answer = data => {
    const forms = [];
    cv.ui.manager.form.ElementForm = function (config) {
      forms.push(config);
      this.show = () => this;
      this.promise = () => Promise.resolve(data.shift());
      this.destroy = () => {};
    };
    return forms;
  };
  const wait = () =>
    new Promise(resolve => {
      setTimeout(resolve, 0);
    });

  it('should delete elements', () => {
    select('b');
    editor.handleAction('delete');

    expect(order('g1')).toBe('ac');
    expect(updates).toEqual(['sync b']);
    // to delete the next one with the same key
    expect(editor.getSelected().getNode()).toBe(node('c'));
    expect(file.isModified()).toBeTrue();

    editor.handleAction('delete');
    editor.handleAction('delete');

    expect(order('g1')).toBe('');
    expect(editor.getSelected().getNode()).toBe(node('g1'));

    for (const expected of ['a', 'ac', 'abc']) {
      editor.handleAction('undo');

      expect(order('g1')).toBe(expected);
    }

    expect(file.isModified()).toBeFalse();
  });

  it('should duplicate elements with unique IDs', () => {
    select('a');
    editor.handleAction('duplicate');

    expect(order('g1')).toBe('aa-2bc');
    expect(editor.getSelected().getNode()).toBe(node('a-2'));
    editor.handleAction('duplicate');

    expect(order('g1')).toBe('aa-2a-3bc');

    select('g1');
    editor.handleAction('duplicate');
    const ids = Array.from(editor._root.getNode().querySelectorAll('[id]')).map(elem => elem.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(order('start')).toBe('g1g1-2g2sub');
    expect(node('g1-2').children.length).toBe(5);

    editor.undo();
    editor.undo();
    editor.undo();

    expect(order('g1')).toBe('abc');
    expect(file.isModified()).toBeFalse();
  });

  it('should paste at the selected place', () => {
    select('c');
    editor.handleAction('cut');

    expect(order('g1')).toBe('ab');

    // into the selected group
    select('g2');
    editor.handleAction('paste');

    // it is still the same ID, because the element has been cut
    expect(order('g2')).toBe('c');

    // the clipboard can be used several times, after the selected widget
    select('a');
    editor.handleAction('paste');

    expect(order('g1')).toBe('ac-2b');

    // nothing selected -> into the page that is shown
    editor.resetSelected();
    editor.handleAction('paste');

    expect(order('start')).toBe('g1g2subc-3');
  });

  it('should paste pages next to the current page', () => {
    spyOn(editor, '_reloadPreview');
    select('sub');
    editor.handleAction('copy');
    select('a');
    editor.handleAction('paste');

    // not allowed in groups
    expect(order('g1')).toBe('abc');
    expect(node('sub-2').previousElementSibling).toBe(node('start'));
    expect(editor._reloadPreview).toHaveBeenCalledTimes(1);
    expect(updates).toEqual([]);
  });

  it('should let experts choose from all elements', async () => {
    const forms = answer([{ type: 'cv-switch' }]);
    select('a');
    editor.createOther();
    await wait();
    await wait();
    const names = forms[0].formData.type.options.map(option => option.value);

    expect(names).toContain('cv-switch');
    expect(names.filter(name => name.startsWith('#'))).toEqual([]);
    expect(node('g1').children.length).toBe(4);
    const added = node('g1').children[1];

    expect(added.nodeName).toBe('cv-switch');
    expect(editor.getSelected().getNode()).toBe(added);
    expect(updates).toEqual(['sync cv-switch']);
    // only the type had to be chosen, everything else is edited next to the preview
    expect(forms.length).toBe(1);
    expect(properties().getElement().getNode()).toBe(added);
    // would be invalid without it
    expect(added.querySelector('cv-address').getAttribute('slot')).toBe('address');

    editor.undo();

    expect(order('g1')).toBe('abc');
  });

  it('should suggest an ID for new pages', async () => {
    answer([{ type: 'cv-page' }]);
    spyOn(editor, '_reloadPreview');
    editor.createOther();
    await wait();
    await wait();

    expect(node('page').parentNode).toBe(node('start'));
    expect(editor._reloadPreview).toHaveBeenCalledTimes(1);
    expect(editor._getUniqueId('page')).toBe('page-2');
  });

  it('should edit child elements like all others', () => {
    properties().setAdvanced(true);
    select('a');
    const { field } = properties().getInput('cv-address:address:0');
    properties().fireDataEvent('edit', field);

    expect(editor.getSelected()).toBe(field.child);
    // that is what the user sees in the preview
    expect(editor.getChildControl('canvas')._selected).toBe(node('a'));
    properties().setAdvanced(true);
    properties()._commit('@delay', '5');

    expect(field.child.getAttribute('delay')).toBe('5');
    expect(updates).toEqual(['refresh a']);
    editor.handleAction('undo');

    expect(node('a').firstElementChild.hasAttribute('delay')).toBeFalse();
    expect(updates).toEqual(['refresh a', 'refresh a']);
    expect(editor.getSelected()).toBe(field.child);

    expect(properties().getChildControl('back').getVisibility()).toBe('visible');
    properties().getChildControl('back').execute();

    expect(editor.getSelected()).toBe(element('a'));
    properties().getChildControl('back').execute();

    expect(editor.getSelected()).toBe(element('g1'));
  });

  it('should apply every change of the properties as one step', () => {
    properties().setAdvanced(true);
    select('a');
    const before = editor.getCurrentContent();
    enter('span:primaryLabel', 'Light');

    expect(node('a').querySelector('span[slot="primaryLabel"]').textContent).toBe('Light');
    expect(updates).toEqual(['refresh a']);
    expect(file.isModified()).toBeTrue();

    // several changes at once
    properties()._commit('cv-address:address:0', { address: '1/2/3', transform: 'DPT:1.001' });

    expect(node('a').querySelector('cv-address').outerHTML).toBe(
      '<cv-address slot="address" transform="DPT:1.001">1/2/3</cv-address>'
    );

    expect(editor.getUnDos().length).toBe(2);
    const after = editor.getCurrentContent();

    editor.handleAction('undo');

    expect(node('a').querySelector('cv-address').outerHTML).toBe('<cv-address slot="address">1/4/0</cv-address>');
    expect(properties().getInput('cv-address:address:0').textField.getValue()).toBe('1/4/0');
    expect(properties().getInput('span:primaryLabel').textField.getValue()).toBe('Light');

    editor.handleAction('undo');

    expect(editor.getCurrentContent()).toBe(before);
    expect(file.isModified()).toBeFalse();
    expect(editor.getSelected()).toBe(element('a'));

    editor.handleAction('redo');
    editor.handleAction('redo');

    expect(editor.getCurrentContent()).toBe(after);
  });

  it('should render the page again if its name is changed', () => {
    spyOn(editor, '_reloadPreview');
    select('sub');
    enter('@name', 'Other');

    expect(node('sub').getAttribute('name')).toBe('Other');
    expect(editor._reloadPreview).toHaveBeenCalledTimes(1);
    expect(updates).toEqual([]);
  });

  it('should reject invalid values', () => {
    properties().setAdvanced(true);
    select('a');
    enter('cv-address:address:0', '?!');
    const { textField } = properties().getInput('cv-address:address:0');

    expect(textField.isValid()).toBeFalse();
    expect(node('a').querySelector('cv-address').textContent).toBe('1/4/0');

    enter('cv-address:address:0', '1/4/9');

    expect(textField.isValid()).toBeTrue();

    select('sub');
    properties().setAdvanced(true);
    enter('@id', 'start');

    expect(properties().getInput('@id').textField.isValid()).toBeFalse();
    enter('@id', '');

    expect(properties().getInput('@id').textField.isValid()).toBeFalse();
    expect(node('sub')).not.toBeNull();
    expect(editor.getUnDos().length).toBe(1);
  });

  it('should not lose what has been typed when something else happens', () => {
    select('a');
    // the event is not fired before the field loses the focus
    type('span:primaryLabel', 'Typed');
    select('b');

    expect(node('a').textContent).toContain('Typed');
    expect(node('b').textContent).not.toContain('Typed');
    expect(editor.getSelected()).toBe(element('b'));
    expect(properties().getElement()).toBe(element('b'));

    spyOn(editor, 'save').and.callFake(() => {
      expect(node('b').textContent).toContain('Saved');
    });
    type('span:primaryLabel', 'Saved');
    editor.handleAction('save');

    expect(editor.save).toHaveBeenCalled();
    // needed to save the file, the worker is too slow for that
    expect(file.getHash()).toBe(cv.ui.manager.editor.AbstractXmlEditor.getHash(editor.getCurrentContent()));
  });

  it('should calculate the checksum of the content', () => {
    expect(cv.ui.manager.editor.AbstractXmlEditor.getHash('123456789')).toBe(0xcbf43926);
    expect(cv.ui.manager.editor.AbstractXmlEditor.getHash('')).toBe(0);
  });

  it('should only offer the data types of the backend', () => {
    properties().setAdvanced(true);
    const doc = editor._root.getNode().ownerDocument;
    doc.documentElement.insertAdjacentHTML(
      'afterbegin',
      '<cv-meta><cv-backend type="knxd"/><cv-backend type="openhab" name="oh"/></cv-meta>'
    );
    select('a');
    const input = properties().getInput('cv-address:address:0');
    const [, second, backend] = input.widget.getChildren()[2].getChildren();
    const values = box =>
      box
        .getModel()
        .toArray()
        .map(option => option.getValue());
    const prefixes = () => [
      ...new Set(
        values(second.getChildren()[0])
          .filter(value => value)
          .map(value => value.split(':')[0])
      )
    ];

    expect(prefixes()).toEqual(['DPT']);
    // it belongs to the address, not to the advanced settings
    expect(backend.isVisible()).toBeTrue();

    expect(
      properties().getInput('cv-address:address:0').widget.getChildren()[2].getChildren()[2].isVisible()
    ).toBeTrue();
    expect(values(properties().getInput('cv-address:address:0').widget.getChildren()[2].getChildren()[2])).toEqual([
      '',
      'main',
      'oh'
    ]);

    properties().fireDataEvent('change', {
      field: properties().getInput('cv-address:address:0').field,
      value: { backend: 'oh' }
    });

    expect(node('a').querySelector('cv-address').getAttribute('backend')).toBe('oh');
    const transforms = properties()
      .getInput('cv-address:address:0')
      .widget.getChildren()[2]
      .getChildren()[1]
      .getChildren()[0];

    expect([...new Set(values(transforms).filter(value => value).map(value => value.split(':')[0]))]).toEqual(['OH']);
  });

  it('should ask the backend an address belongs to for its addresses', async () => {
    properties().setAdvanced(true);
    // the preview knows the backends of the edited config
    const clients = { '': { hasProvider: () => false }, oh: { hasProvider: () => false } };
    spyOn(editor.getChildControl('canvas'), 'getClient').and.callFake(name => Promise.resolve(clients[name]));
    const get = spyOn(cv.ui.manager.editor.data.Provider, 'get').and.callThrough();
    get.withArgs('address@#text', jasmine.anything()).and.returnValue({ data: [] });
    select('a');
    const chooser = properties().getChildControl('address-chooser');
    spyOn(chooser, 'placeToWidget');
    const id = 'cv-address:address:0';
    const getAskedClient = async () => {
      get.calls.reset();
      properties()._openChooser('address-chooser', id, null);
      await new Promise(resolve => setTimeout(resolve));
      return get.calls.mostRecent().args[1];
    };

    expect(await getAskedClient()).toBe(clients['']);
    properties().fireDataEvent('change', { field: properties().getInput(id).field, value: { backend: 'oh' } });

    expect(await getAskedClient()).toBe(clients.oh);
    chooser.hide();
  });

  it('should show the explanations of the fields', () => {
    properties().setAdvanced(true);
    select('a');
    const form = properties().getChildControl('form');
    const parts = id => {
      const [row, help] = properties().getInput(id).widget.getChildren();
      return { button: row.getChildren()[1], help };
    };
    const isOpen = id => parts(id).help.getVisibility() === 'visible';

    expect(form.getChildren()[0].getUserData('explanation')).toBeTrue();
    expect(form.getChildren()[0].getValue()).toContain('Switches something on and off');
    expect(form.getChildren()[0].getValue()).toContain('More in the manual</a>');
    expect(isOpen('cv-address:address:0')).toBeFalse();

    parts('cv-address:address:0').button.execute();

    expect(isOpen('cv-address:address:0')).toBeTrue();
    expect(parts('cv-address:address:0').help.getValue()).toContain('Address that is switched by a click');
    expect(isOpen('span:primaryLabel')).toBeFalse();

    // still open when the form is created again
    properties().toggleAdvanced();
    properties().toggleAdvanced();

    expect(isOpen('cv-address:address:0')).toBeTrue();
    parts('cv-address:address:0').button.execute();

    expect(isOpen('cv-address:address:0')).toBeFalse();

    parts('span:primaryLabel').button.execute();
    select('b');
    select('a');

    expect(isOpen('span:primaryLabel')).toBeFalse();
  });

  it('should also explain the fields that cannot be changed', () => {
    file.setWriteable(false);
    select('a');
    const { widget } = properties().getInput('span:primaryLabel');

    expect(widget.isEnabled()).toBeFalse();
    expect(widget.getChildren()[0].getChildren()[1].isEnabled()).toBeTrue();
  });

  it('should add and remove addresses', () => {
    properties().setAdvanced(true);
    select('a');
    properties().fireDataEvent('addAddress', 'tileAddress');
    const added = node('a').querySelector('[slot="tileAddress"]');

    expect(added.textContent).toBe('-');
    expect(properties().getInput('cv-address:tileAddress:0').textField.getValue()).toBe('');

    properties().fireDataEvent('remove', properties().getInput('cv-address:tileAddress:0').field);

    expect(node('a').querySelector('[slot="tileAddress"]')).toBeNull();
    expect(properties().getInput('cv-address:tileAddress:0')).toBeUndefined();
    editor.undo();

    expect(node('a').querySelector('[slot="tileAddress"]')).toBe(added);
    expect(properties().getInput('cv-address:tileAddress:0')).toBeDefined();
  });

  it('should not change the options of a provider', () => {
    properties().setAdvanced(true);
    select('a');
    const { child } = properties().getInput('cv-address:address:0').field;
    const attribute = child.getSchemaElement().getAllowedAttributes().transform;
    const count = () => editor._getAttributeFormDefinition(child, attribute).options.length;

    expect(count()).toBe(count());
  });

  it('should show the properties again', () => {
    select('a');
    properties().fireEvent('close');

    expect(properties().isVisible()).toBeFalse();
    editor.handleAction('edit');

    expect(properties().isVisible()).toBeTrue();
  });

  it('should not change read-only files', () => {
    select('a');
    file.setWriteable(false);
    properties().refresh();
    enter('span:primaryLabel', 'Light');

    expect(properties().getInput('span:primaryLabel').textField.isEnabled()).toBeFalse();
    expect(node('a').textContent).not.toContain('Light');
    expect(editor.getUnDos().length).toBe(0);
  });

  it('should update the widget when something inside of it has been changed', () => {
    const address = editor._getXmlElement(node('a').firstElementChild);
    address.remove();
    editor.undo();

    expect(updates).toEqual(['refresh a']);
  });

  it('should render everything again when that is not possible for a single element', () => {
    editor.getChildControl('canvas').sync.and.returnValue(false);
    spyOn(editor, '_reloadPreview');
    select('a');
    editor.handleAction('delete');

    expect(editor._reloadPreview).toHaveBeenCalledTimes(1);
  });

  it('should only enable the actions that are possible', () => {
    const states = () =>
      cv.ui.manager.editor.Visual.TOOLBAR.filter(name => editor.getChildControl(name + '-button').isEnabled()).join();

    editor._onCanvasReady();

    // into the current page
    expect(states()).toBe('create');
    select('a');

    expect(states()).toBe('create,duplicate,delete,edit');
    expect(editor._isActionEnabled('paste')).toBeFalse();
    editor.handleAction('copy');

    expect(editor._isActionEnabled('paste')).toBeTrue();

    file.setWriteable(false);
    editor._updateActions();

    expect(states()).toBe('');
    for (const name of ['delete', 'duplicate', 'paste', 'cut', 'create', 'edit']) {
      editor.handleAction(name);
    }

    expect(order('g1')).toBe('abc');
  });

  const pages = () => {
    const list = parent =>
      Array.from(parent.children)
        .filter(child => child.nodeName === 'cv-page')
        .map(page => page.id + (page.querySelector('cv-page') ? `(${list(page)})` : ''))
        .join(' ');
    return list(editor._root.getNode().querySelector('main'));
  };
  const template = async id =>
    (await cv.ui.manager.editor.visual.Templates.getTemplates()).find(item => item.id === id);
  const choose = async id =>
    editor.getChildControl('template-chooser').fireDataEvent('select', { value: id, template: await template(id) });

  it('should add templates at the selected place', async () => {
    select('a');
    await choose('shutter');
    const added = editor.getSelected().getNode();

    expect(added.nodeName).toBe('cv-shutter');
    expect(added.previousElementSibling).toBe(node('a'));
    expect(updates).toEqual(['sync cv-shutter']);
    expect(editor.getChildControl('selection').getValue()).toBe('Shutter "Shutter"');
    expect(properties().getElement()).toBe(editor.getSelected());
    // texts can be changed right away
    enter('span:primaryLabel', 'Window');

    expect(editor.getChildControl('selection').getValue()).toBe('Shutter "Window"');

    // into groups
    select('g2');
    await choose('switch');

    expect(node('g2').children.length).toBe(1);

    editor.undo();
    editor.undo();
    editor.undo();

    expect(order('g1')).toBe('abc');
    expect(order('g2')).toBe('');
    expect(file.isModified()).toBeFalse();
  });

  it('should only offer other elements in the dialog for experts', async () => {
    spyOn(editor, '_onCreate');
    select('a');
    editor.getChildControl('template-chooser').fireDataEvent('select', { value: '#other', template: {} });

    expect(editor._onCreate).toHaveBeenCalledOnceWith(element('a'), 'after');
  });

  it('should add dropped templates', async () => {
    const canvas = editor.getChildControl('canvas');
    const drop = async (id, target, position) => {
      const newNode = editor._createNode(await template(id));
      const allowed = editor.canDrop(newNode, node(target), position);
      canvas.fireDataEvent('insertElement', { node: newNode, target: node(target), position });
      return [allowed, newNode.parentNode && newNode.parentNode.id];
    };

    expect(await drop('switch', 'a', 'before')).toEqual([true, 'g1']);
    expect(node('a').previousElementSibling.nodeName).toBe('cv-switch');
    expect(await drop('switch', 'g2', 'inside')).toEqual([true, 'g2']);
    // no pages in groups
    expect(await drop('page', 'a', 'after')).toEqual([false, null]);

    file.setWriteable(false);

    expect(await drop('switch', 'a', 'before')).toEqual([false, null]);
  });

  it('should not mix up its own events with those of the widgets', () => {
    // fired by qooxdoo when the position of the widget changes
    expect(() => editor.getChildControl('canvas').fireDataEvent('move', { left: 0, top: 0 })).not.toThrow();
  });

  it('should add pages next to the current one', async () => {
    spyOn(editor, '_reloadPreview').and.callFake(() => editor._fillPages());
    select('a');
    await choose('page');

    expect(pages()).toBe('start(sub) page');
    expect(editor._getCurrentPage()).toBe(node('page'));
    expect(properties().getElement().getNode()).toBe(node('page'));

    await editor.createPage(true);

    expect(pages()).toBe('start(sub) page(page-2)');

    editor.undo();
    editor.undo();

    expect(pages()).toBe('start(sub)');
    expect(file.isModified()).toBeFalse();
  });

  it('should move pages', async () => {
    spyOn(editor, '_reloadPreview').and.callFake(() => editor._fillPages());
    await editor.createPage();
    for (const [action, expected] of [
      ['page-down', 'start(sub) page'],
      ['page-up', 'page start(sub)'],
      ['page-indent', 'page start(sub)'],
      ['page-down', 'start(sub) page'],
      ['page-indent', 'start(sub page)'],
      ['page-up', 'start(page sub)'],
      ['page-outdent', 'start(sub) page'],
      ['page-outdent', 'start(sub) page'],
      ['page-duplicate', 'start(sub) page page-2']
    ]) {
      editor.handleAction(action);

      expect(pages()).withContext(action).toBe(expected);
    }

    expect(editor._getCurrentPage()).toBe(node('page-2'));
  });

  it('should only delete pages with content after a confirmation', async () => {
    spyOn(editor, '_reloadPreview').and.callFake(() => editor._fillPages());
    let answerDialog;
    const confirm = spyOn(qxl.dialog.Dialog, 'confirm').and.callFake((message, callback) => {
      answerDialog = callback;
    });

    // at least one page is needed
    select('start');

    expect(editor._isActionEnabled('delete')).toBeFalse();
    expect(editor._isActionEnabled('cut')).toBeFalse();
    expect(editor._isActionEnabled('page-delete')).toBeFalse();
    editor.handleAction('delete');

    expect(confirm).not.toHaveBeenCalled();

    // empty pages do not have to be confirmed
    await editor.createPage();
    editor.handleAction('delete');

    expect(pages()).toBe('start(sub)');
    expect(editor._getCurrentPage()).toBe(node('start'));
    expect(confirm).not.toHaveBeenCalled();

    await editor.createPage();
    select('start');
    editor.handleAction('page-delete');
    answerDialog(false);

    expect(pages()).toBe('start(sub) page');

    editor.handleAction('page-delete');
    answerDialog(true);

    expect(pages()).toBe('page');
    expect(editor._getCurrentPage()).toBe(node('page'));

    editor.undo();

    expect(pages()).toBe('start(sub) page');
  });

  it('should not write several previews at the same time', async () => {
    const finish = [];
    editor._writePreview.calls.reset();
    editor._writePreview.and.callFake(content => {
      previewContent = content;
      return new Promise(resolve => {
        finish.push(resolve);
      });
    });
    for (const name of ['1', '2', '3']) {
      node('sub').setAttribute('name', name);
      editor._reloadPreview();
      await wait();
    }

    expect(editor._writePreview).toHaveBeenCalledTimes(1);

    finish[0]();
    await wait();

    // only the latest one is still needed
    expect(editor._writePreview).toHaveBeenCalledTimes(2);
    expect(previewContent).toContain('name="3"');
    editor.getChildControl('canvas').load.calls.reset();
    finish[1]();
    await wait();

    expect(editor.getChildControl('canvas').load).toHaveBeenCalledTimes(1);
  });

  it('should change the size of widgets', () => {
    expect(editor.getSizes(node('a'))).toContain('2x1');
    expect(editor.getSizes(node('a'))).not.toContain('button');
    expect(editor.getSizes(node('g1'))).toEqual([]);

    editor.resize(node('a'), 'huge');

    expect(file.isModified()).toBeFalse();

    editor.getChildControl('canvas').fireDataEvent('resizeElement', { node: node('a'), size: '2x1' });

    expect(node('a').getAttribute('size')).toBe('2x1');
    expect(updates).toEqual(['refresh a']);
    editor.resize(node('a'), null);

    expect(node('a').hasAttribute('size')).toBeFalse();

    editor.undo();

    expect(node('a').getAttribute('size')).toBe('2x1');

    editor.undo();

    expect(file.isModified()).toBeFalse();
    file.setWriteable(false);

    expect(editor.getSizes(node('a'))).toEqual([]);
  });

  it('should show the preview like on other devices', () => {
    const canvas = editor.getChildControl('canvas');
    const devices = editor.getChildControl('devices').getChildren();
    const choose = name => devices.find(button => button.getModel() === name).execute();

    expect(canvas.getMaxWidth()).toBeNull();
    choose('mobile');

    expect(canvas.getMaxWidth()).toBeGreaterThanOrEqual(412);
    expect(canvas.getMaxWidth()).toBeLessThan(420);
    choose('full');

    expect(canvas.getMaxWidth()).toBeNull();
    expect(file.isModified()).toBeFalse();
  });

  it('should only send values to the backend when the user wants it', () => {
    const canvas = editor.getChildControl('canvas');
    const [test, live] = editor.getChildControl('operation-modes').getChildren();

    expect(canvas.getOperationMode()).toBe('test');
    live.execute();

    expect(canvas.getOperationMode()).toBe('live');
    // not for the next file
    editor._reset();

    expect(canvas.getOperationMode()).toBe('test');
    expect(test.getValue()).toBeTrue();
    expect(live.getValue()).toBeFalse();
  });

  it('should show the page that is requested by a widget', () => {
    spyOn(editor.getChildControl('canvas'), 'showPage');
    editor.getChildControl('canvas').fireDataEvent('pageRequest', 'sub');

    expect(editor._getCurrentPage()).toBe(node('sub'));
  });

  it('should describe the changes with understandable names', () => {
    const title = () => editor.getUnDos().getItem(editor.getUnDos().length - 1).getTitle().toString();
    select('a');
    enter('span:primaryLabel', 'Lamp');

    expect(title()).toBe('Change Switch');
    editor.handleAction('duplicate');

    expect(title()).toBe('Add Switch "Lamp"');
    editor.move(node('g2'), node('g1'), 'before');

    expect(title()).toBe('Move Group "Two"');
  });

  it('should reject configs of the pure structure', () => {
    editor.setContent('<pages><page name="Start"/></pages>');

    expect(editor._root).toBeNull();
    expect(editor.getChildControl('message').isVisible()).toBeTrue();
    expect(editor.getCurrentContent()).toBeNull();
    // nothing can be done with it
    for (const name of cv.ui.manager.editor.Visual.TOOLBAR) {
      expect(editor.getChildControl(name + '-button').isEnabled()).withContext(name).toBeFalse();
    }
    // it can be the default editor, so the user needs a way to get to the right one
    const button = editor.getChildControl('open-with');
    spyOn(qx.event.message.Bus, 'dispatchByName');

    expect(button.isVisible()).toBeTrue();
    expect(String(button.getLabel())).toBe('Open with Xml-editor');
    button.execute();

    expect(qx.event.message.Bus.dispatchByName).toHaveBeenCalledWith('cv.manager.openWith', {
      file: editor.getFile(),
      handler: 'cv.ui.manager.editor.Tree'
    });
  });

  describe('configs that cannot be read', () => {
    const BROKEN = CONFIG.replace('<cv-group id="g2" name="Two" open="true"/>', '<cv-group id="g2" name="Two">');
    const source = () => properties().getChildControl('source');
    const type = text => {
      source().setValue(text);
      source().fireDataEvent('input', text);
    };
    const wait = () => new Promise(resolve => setTimeout(resolve, 20));

    beforeEach(async () => {
      editor.setContent(BROKEN);
      await wait();
    });

    it('should show the source with the error, or open the text editor', () => {
      const button = editor.getChildControl('open-with');

      expect(button.isVisible()).toBeTrue();
      expect(button.getUserData('handlerId')).toBe('cv.ui.manager.editor.Source');
      expect(properties().isVisible()).toBeTrue();
      expect(editor.getChildControl('body').isVisible()).toBeTrue();
      expect(properties().getMode()).toBe('source');
      expect(properties().getTab('form').isEnabled()).toBeFalse();
      expect(source().getValue()).toBe(BROKEN);
      expect(source().getReadOnly()).toBeFalse();
      expect(properties().getChildControl('source-message').getValue()).toMatch(/cannot be read.*Line \d+/);
      // nothing has been changed yet
      expect(properties().isSourceApplied()).toBeTrue();
      expect(file.isModified()).toBeFalse();
      expect(editor.hasPendingInput(file)).toBeFalse();
    });

    it('should show the visu as soon as the error is fixed', async () => {
      type(BROKEN + ' ');

      expect(await properties().applySource()).toBeFalse();
      expect(file.isModified()).toBeTrue();
      expect(editor.hasPendingInput(file)).toBeTrue();
      type(BROKEN);

      expect(await properties().applySource()).toBeTrue();
      expect(file.isModified()).toBeFalse();
      previewContent = null;
      type(CONFIG);

      expect(await properties().applySource()).toBeTrue();
      await wait();

      expect(order('g1')).toBe('abc');
      expect(previewContent).toContain('id="g2"');
      expect(editor.getChildControl('message').isVisible()).toBeFalse();
      expect(editor.getChildControl('open-with').isVisible()).toBeFalse();
      expect(properties().getTab('form').isEnabled()).toBeTrue();
      // the user can continue there
      expect(properties().getMode()).toBe('source');
      expect(source().getValue()).toBe(CONFIG);
      expect(file.isModified()).toBeTrue();
      expect(editor.getFileContent(file)).toBe(editor.getCurrentContent());
      select('b');
      editor.delete();

      expect(order('g1')).toBe('ac');
    });

    it('should also show the source if the schema is missing or not known', async () => {
      cv.ui.manager.model.Schema.getInstance.calls.reset();
      const validations = editor._workerWrapper.validateXmlConfig.calls;
      for (const [text, line] of [
        [CONFIG.replace(/ xsi:noNamespaceSchemaLocation="[^"]*"/, ''), 2],
        [CONFIG.replace('version="1"', '').replace(' xsi:noN', '\n xsi:noN').replace('tile.xsd', 'tle.xsd'), 3]
      ]) {
        validations.reset();
        editor.setContent(text);
        await wait();

        expect(source().getValue()).toBe(text);
        const message = properties().getChildControl('source-message').getValue();

        expect(message).toContain(`Line ${line}: The attribute xsi:noNamespaceSchemaLocation has to be`);
        expect(properties().isSourceApplied()).toBeTrue();
        // that would only take time
        expect(cv.ui.manager.model.Schema.getInstance).not.toHaveBeenCalled();
        expect(validations.count()).toBe(0);
        type(CONFIG);

        expect(await properties().applySource()).toBeTrue();
        expect(order('g1')).toBe('abc');
        cv.ui.manager.model.Schema.getInstance.calls.reset();
        // it is only loaded once
        editor._schemas = {};
      }
    });

    it('should use the schema with another path if it exists', async () => {
      const text = CONFIG.replace('../visu', '/other/visu');
      editor.setContent(text);
      await wait();

      expect(order('g1')).toBe('abc');
      editor._schemas = {};
      cv.ui.manager.model.Schema.getInstance.and.rejectWith(new Error('timeout'));
      editor.setContent(text + ' ');
      await wait();

      expect(editor._root).toBeNull();
      expect(source().getValue()).toBe(text + ' ');
      expect(properties().getChildControl('source-message').getValue()).toContain('Line 2: The attribute');
    });

    it('should not show the errors of the preview before', async () => {
      const bar = editor.getChildControl('error-bar');
      editor.setContent(CONFIG);
      await wait();
      bar.addError('old', 'Error of another file');
      editor.setContent(BROKEN);
      await wait();

      expect(editor.getChildControl('body').isVisible()).toBeTrue();
      expect(bar.getVisibility()).toBe('excluded');
    });

    it('should not accept something this editor cannot show', async () => {
      for (const text of [
        '<pages/>',
        '<config/>',
        CONFIG.replace('visu_config_tile.xsd', 'visu_config.xsd')
      ]) {
        type(text);

        expect(await properties().applySource()).withContext(text).toBeFalse();
        expect(editor._root).toBeNull();
      }
    });

    it('should keep the fix that is not finished while another file is shown', async () => {
      const other = new cv.ui.manager.model.FileItem('visu_config_other.xml', '/', null);
      other.set({ type: 'file', readable: true, writeable: true, content: CONFIG });
      file.setContent(BROKEN);
      type(BROKEN + '<');
      await properties().applySource();
      editor.setFile(other);
      await wait();

      expect(properties().getMode()).toBe('form');
      expect(properties().getTab('form').isEnabled()).toBeTrue();
      expect(order('g1')).toBe('abc');
      expect(editor.hasPendingInput(file)).toBeTrue();
      expect(other.isModified()).toBeFalse();
      editor.setFile(file);
      await wait();

      expect(source().getValue()).toBe(BROKEN + '<');
      expect(properties().getTab('form').isEnabled()).toBeFalse();
      type(CONFIG);

      expect(await properties().applySource()).toBeTrue();
      expect(order('g1')).toBe('abc');
      other.dispose();
    });
  });

  describe('editing the source of the whole config', () => {
    const source = () => properties().getChildControl('source');
    const message = () => properties().getChildControl('source-message');
    const type = text => {
      source().setValue(text);
      source().fireDataEvent('input', text);
    };
    const wait = () => new Promise(resolve => setTimeout(resolve, 0));
    // every "bad" in the config is an error
    const findErrors = content => {
      const errors = [];
      content.split('\n').forEach((text, i) => {
        const match = /bad\d/.exec(text);
        if (match) {
          errors.push({ line: i + 1, startColumn: match.index + 1, endColumn: match.index + 5, message: match[0] });
        }
      });
      return Promise.resolve(errors.length > 0 ? errors : true);
    };

    beforeEach(() => {
      editor.resetSelected();
      properties().setMode('source');
    });

    it('should be shown if nothing is selected', () => {
      expect(source().getValue()).toBe(editor.getCurrentContent());
      expect(source().getReadOnly()).toBeFalse();
      expect(String(properties().getChildControl('title').getValue())).toBe('Whole configuration');
      select('a');

      expect(source().getValue()).toBe(editor.getElementSource(element('a')));
      expect(String(properties().getChildControl('title').getValue())).not.toBe('Whole configuration');
      editor.resetSelected();

      expect(source().getValue()).toBe(editor.getCurrentContent());
      // the settings are a list, but this is also possible there
      editor.showSettings();

      expect(properties().getMode()).toBe('form');
      properties().setMode('source');

      expect(source().getValue()).toBe(editor.getCurrentContent());
      // back to the list
      editor.showSettings();

      expect(properties().getMode()).toBe('form');
      properties().setMode('source');
      editor._selectSetting(editor._root.getNode());

      expect(properties().getMode()).toBe('source');
      expect(source().getValue()).toBe(editor.getCurrentContent());
    });

    it('should be reached with the arrow from every element', () => {
      const back = properties().getChildControl('back');
      select('a');
      const names = [];
      while (back.isVisible()) {
        names.push(editor.getSelected().getName());
        back.execute();
      }

      expect(names).toEqual(['cv-switch', 'cv-group', 'cv-page']);
      expect(editor.getSelected()).toBeNull();
      expect(source().getValue()).toBe(editor.getCurrentContent());
      // there is nothing around a page in the form
      select('start');

      expect(back.isVisible()).toBeTrue();
      expect(String(back.getToolTipText())).toBe('Whole configuration');
      properties().setMode('form');

      expect(back.isVisible()).toBeFalse();
    });

    it('should apply it as one step that can be undone', async () => {
      editor.showPage('sub');
      const original = editor.getCurrentContent();
      previewContent = null;
      type(
        '<!-- mine -->\n' + original.replace('<?xml version="1.0" encoding="UTF-8"?>\n', '').replace('1/4/0', '2/0/0')
      );

      expect(file.isModified()).toBeTrue();
      expect(await properties().applySource()).toBeTrue();
      await wait();

      expect(node('a').textContent).toContain('2/0/0');
      expect(editor.getCurrentContent()).toContain('?>\n<!-- mine -->');
      expect(previewContent).toContain('2/0/0');
      expect(editor.getUnDos().length).toBe(1);
      expect(String(editor.getUnDos().getItem(0).getTitle())).toBe('Change the whole configuration');
      expect(editor.getCurrentPageId()).toBe('sub');
      select('b');
      editor.delete();
      select('c');
      editor.undo();
      editor.undo();

      expect(editor.getCurrentContent()).toBe(original);
      // the one that was selected does not exist anymore
      expect(editor.getSelected()).toBeNull();
      expect(source().getValue()).toBe(original);
      expect(editor.getCurrentPageId()).toBe('start');
      expect(file.isModified()).toBeFalse();
      editor.redo();
      editor.redo();

      expect(order('g1')).toBe('ac');
      expect(editor.getCurrentContent()).toContain('<!-- mine -->');
    });

    it('should not be a change if only the format is different', async () => {
      select('b');
      editor.delete();
      editor.undo();
      editor.resetSelected();
      previewContent = null;
      type(editor.getCurrentContent().replace('<main>', '<main>\n\n'));

      expect(await properties().applySource()).toBeTrue();
      expect(file.isModified()).toBeFalse();
      select('a');
      type(editor.getElementSource(element('a')).replace('>\n', '>\n\n'));

      expect(await properties().applySource()).toBeTrue();
      await wait();

      expect(editor.getUnDos().length).toBe(0);
      expect(editor.getReDos().length).toBe(1);
      expect(previewContent).toBeNull();
      expect(file.isModified()).toBeFalse();
    });

    it('should show the errors of the config, and not accept more of them', async () => {
      editor._workerWrapper.validateXmlConfig.and.callFake(findErrors);
      const original = editor.getCurrentContent();
      spyOn(source(), 'showError');
      type(original.replace('1/4/0', 'bad1'));

      expect(await properties().applySource()).toBeFalse();
      expect(message().getValue()).toContain('not applied');
      expect(node('a').textContent).toContain('1/4/0');
      // like a file that already contains errors
      const broken = original.replace('1/4/0', 'bad1').replace('1/4/1', 'bad2');
      editor.setContent(broken);
      await wait();
      await wait();

      expect(message().getValue()).toMatch(/has errors.*Error 1 of 2, Line \d+: bad1/);
      expect(source().showError).toHaveBeenCalledTimes(1);
      expect(source().showError.calls.mostRecent().args[0].message).toBe('bad1');
      expect(properties().isSourceApplied()).toBeTrue();
      const button = properties().getChildControl('next-error');

      expect(button.isVisible()).toBeTrue();
      button.execute();

      expect(message().getValue()).toContain('Error 2 of 2');
      expect(source().showError.calls.mostRecent().args[0].message).toBe('bad2');
      // the new one is the interesting one
      type(broken.replace('1/4/2', 'bad3'));

      expect(await properties().applySource()).toBeFalse();
      expect(message().getValue()).toContain('bad3');
      // they can be fixed one after another
      type(broken.replace('bad1', '1/4/5'));

      expect(await properties().applySource()).toBeTrue();
      expect(node('a').textContent).toContain('1/4/5');
      expect(message().getValue()).toContain('bad2');
      type(original);

      expect(await properties().applySource()).toBeTrue();
      expect(message().isVisible()).toBeFalse();
      expect(button.isVisible()).toBeFalse();
    });

    it('should show the source of the file that is opened', async () => {
      const other = new cv.ui.manager.model.FileItem('visu_config_other.xml', '/', null);
      other.set({ type: 'file', readable: true, writeable: true, content: CONFIG.replace('1/4/0', '7/7/7') });
      editor.showPage('sub');
      type('<config');
      await properties().applySource();
      editor.setFile(other);
      await new Promise(resolve => setTimeout(resolve, 20));

      // not the page with the same ID
      expect(editor.getCurrentPageId()).toBe('start');
      expect(source().getValue()).toContain('7/7/7');
      expect(properties().isSourceApplied()).toBeTrue();
      expect(other.isModified()).toBeFalse();
      editor.setFile(file);
      await new Promise(resolve => setTimeout(resolve, 20));

      expect(source().getValue()).toBe('<config');
      expect(editor.hasPendingInput(file)).toBeTrue();
      other.dispose();
    });

    it('should select what has been clicked, although its node is replaced', async () => {
      const old = node('b');
      type(editor.getCurrentContent().replace('1/4/0', '2/0/0'));
      editor.getChildControl('canvas').fireDataEvent('select', old);
      await properties().applySource();
      await wait();

      expect(node('b')).not.toBe(old);
      expect(editor.getSelected()).toBe(element('b'));
      expect(node('a').textContent).toContain('2/0/0');
      type(editor.getElementSource(element('b')).replace('1/4/1', '2/0/1'));
      editor
        .getChildControl('canvas')
        .fireDataEvent('moveElement', { node: node('b'), target: node('a'), position: 'before' });
      await properties().applySource();
      await wait();

      expect(order('g1')).toBe('bac');
      expect(node('b').textContent).toContain('2/0/1');
    });
  });

  it('can be the default editor for configs', () => {
    const prefs = cv.ui.manager.model.Preferences.getInstance();
    const registry = cv.ui.manager.control.FileHandlerRegistry.getInstance();
    const before = prefs.getDefaultConfigEditor();
    const config = new cv.ui.manager.model.FileItem('visu_config_default.xml', '/', null);
    config.set({ writeable: true, type: 'file' });
    try {
      prefs.setDefaultConfigEditor('visual');

      expect(registry.getFileHandler(config, 'edit').Clazz).toBe(cv.ui.manager.editor.Visual);
      prefs.setDefaultConfigEditor('xml');

      expect(registry.getFileHandler(config, 'edit').Clazz).toBe(cv.ui.manager.editor.Tree);
    } finally {
      prefs.setDefaultConfigEditor(before);
      config.dispose();
    }
  });

  it('should be possible to edit elements without attributes', () => {
    const dynamic = node('g2').ownerDocument.createElement('cv-dynamic');
    dynamic.setAttribute('id', 'd');
    node('a').replaceWith(dynamic);
    const element = new cv.ui.manager.model.XmlElement(
      dynamic,
      editor._getXmlElement(node('g1')).getSchemaElement().getSchemaElementForElementName('cv-dynamic')
    );
    spyOn(editor, 'getSelected').and.returnValue(element);

    expect(element.isShowEditButton()).toBeFalse();
    expect(editor._isActionEnabled('edit')).toBeTrue();
    file.setWriteable(false);

    expect(editor._isActionEnabled('edit')).toBeFalse();
    element.dispose();
  });

  it('should lead from the copy in a cv-dynamic to the original', () => {
    const doc = node('g2').ownerDocument;
    const dynamic = doc.createElement('cv-dynamic');
    dynamic.innerHTML = '<cv-ref id="r" when="1" selector="#g1"/><cv-ref id="r2" when="2" selector="#g1 > *"/>';
    node('g2').appendChild(dynamic);
    editor._getXmlElement(node('g2')).load(true);
    const ref = new cv.ui.manager.model.XmlElement(
      node('r'),
      schema.getElementNode('config').getSchemaElementForElementName('main')
    );

    expect(editor._getHint({ getName: () => 'cv-ref', getNode: () => node('r2') })).toBeNull();
    expect(editor._getHint(ref).action).toBe('original');
    editor._onHintAction('original', ref);

    expect(editor.getSelected().getNode()).toBe(node('g1'));
    ref.dispose();
  });

  describe('switching between the visu and the editor', () => {
    it('should show the requested page', () => {
      editor.showPage('sub');

      expect(editor.getCurrentPageId()).toBe('sub');
      editor.showPage('unknown');

      expect(editor.getCurrentPageId()).toBe('sub');
    });

    it('should show the requested page after the config has been loaded', async () => {
      const canvas = editor.getChildControl('canvas');
      const loaded = new Promise(resolve => canvas.load.and.callFake(resolve));
      editor.resetFile();
      editor.setFile(file);
      editor.showPage('sub');
      await loaded;

      expect(editor.getCurrentPageId()).toBe('sub');
    });

    it('should let the manager handle the shortcut that has been used in the preview', () => {
      const dispatch = spyOn(qx.event.message.Bus, 'dispatchByName');
      editor.getChildControl('canvas').fireDataEvent('action', 'show-visu');

      expect(dispatch).toHaveBeenCalledOnceWith('cv.manager.action.show-visu');
    });

    it('should apply what is still being typed', async () => {
      editor.setSelected(editor._getXmlElement(node('a')));
      const { textField } = editor.getChildControl('properties').getInput('span:primaryLabel');
      textField.setValue('Light');

      expect(await editor.applyPendingInput()).toBeTrue();
      expect(node('a').textContent).toContain('Light');
    });

    it('should not be left with invalid XML', async () => {
      editor.setSelected(editor._getXmlElement(node('a')));
      const properties = editor.getChildControl('properties');
      properties.setMode('source');
      spyOn(properties, 'isSourceApplied').and.returnValue(false);
      spyOn(properties, 'applySource').and.resolveTo(false);
      const error = spyOn(cv.ui.manager.snackbar.Controller, 'error');

      expect(await editor.applyPendingInput()).toBeFalse();
      expect(error).toHaveBeenCalledTimes(1);
    });
  });

  describe('the width of the properties', () => {
    const prefs = () => cv.ui.manager.model.Preferences.getInstance();
    const panel = () => editor.getChildControl('properties');
    const body = () => editor.getChildControl('body');
    const splitter = 6;
    let before;

    const setBodyWidth = width => {
      spyOn(body(), 'getBounds').and.returnValue({ left: 0, top: 0, width, height: 500 });
      spyOn(body().getChildControl('splitter'), 'getSizeHint').and.returnValue({ width: splitter });
      body().fireDataEvent('resize', { width, height: 500 });
    };

    beforeEach(() => {
      before = prefs().getVisualEditorPropertiesWidth();
    });

    afterEach(() => {
      prefs().setVisualEditorPropertiesWidth(before);
    });

    it('should be the same for the form and the source code', () => {
      editor.setSelected(editor._getXmlElement(node('a')));

      expect(panel().getWidth()).toBe(before);
      panel().setMode('source');

      expect(panel().getWidth()).toBe(before);
      panel().setMode('form');

      expect(panel().getWidth()).toBe(before);
    });

    it('should be saved when the user changes it', () => {
      body().fireDataEvent('resizeByUser', 555);

      expect(prefs().getVisualEditorPropertiesWidth()).toBe(555);
      expect(panel().getWidth()).toBe(555);
    });

    it('should leave enough space for the preview without changing the preference', () => {
      prefs().setVisualEditorPropertiesWidth(900);
      setBodyWidth(1000);

      expect(panel().getWidth()).toBe(1000 - splitter - cv.ui.manager.editor.Visual.MIN_PREVIEW_WIDTH);
      expect(prefs().getVisualEditorPropertiesWidth()).toBe(900);
    });

    it('should never be too narrow for the form', () => {
      setBodyWidth(500);

      expect(panel().getWidth()).toBe(cv.ui.manager.editor.visual.PropertyPanel.MIN_WIDTH);
    });
  });

  describe('with a widget pair', () => {
    let other;

    beforeEach(async () => {
      other = new cv.ui.manager.model.FileItem('visu_config_pair.xml', '/', null);
      other.set({
        type: 'file',
        readable: true,
        writeable: true,
        content: CONFIG.replace(
          '<cv-group id="g2" name="Two" open="true"/>',
          `<cv-group id="g2" name="Two" open="true"><cv-widget-pair id="pair">
            <cv-switch id="top"><cv-address slot="address">1/4/3</cv-address><span slot="primaryLabel">Top</span></cv-switch>
            <cv-info id="bottom"><cv-address slot="address">1/4/4</cv-address></cv-info>
          </cv-widget-pair></cv-group>`
        )
      });
      const loaded = new Promise(resolve => {
        editor.getChildControl('canvas').load.and.callFake(resolve);
      });
      editor.setFile(other);
      await loaded;
      editor._onCanvasReady();
    });

    afterEach(() => {
      other.dispose();
    });

    it('should edit the widgets of a widget pair on their own', async () => {
      expect(previewContent).toContain('data-cv-src');
      expect(
        new DOMParser().parseFromString(previewContent, 'text/xml').querySelector('#top').hasAttribute('data-cv-src')
      ).toBeTrue();

      // the pair lists its widgets
      select('pair');
      const field = properties().getInput('element:0').field;

      expect(field.section).toBe('general');
      expect(field.value).toBe('Top');
      spyOn(editor.getChildControl('canvas'), 'reveal');
      properties().fireDataEvent('edit', field);

      expect(editor.getSelected().getNode()).toBe(node('top'));
      expect(editor.getChildControl('canvas').reveal).toHaveBeenCalledWith(node('top'));

      // they are shown below each other, so they cannot be higher
      expect(editor.getSizes(node('top'))).toEqual(['0.5x0.5', '1x0.5', '1x1', '2x1']);
      expect(editor.getSizes(node('a'))).toContain('1x2');
      select('top');
      // the size is a setting for experts
      properties().setAdvanced(true);
      const options = () =>
        properties()
          .getInput('@size')
          // the label and the select box
          .widget.getChildren()[2]
          .getModel()
          .toArray()
          .map(option => option.getValue());

      expect(options()).not.toContain('1x2');
      expect(options()).toContain('2x1');
      editor.resize(node('top'), '2x2');

      expect(node('top').hasAttribute('size')).toBeFalse();

      // the schema needs exactly two widgets
      for (const name of ['delete', 'cut', 'duplicate', 'paste']) {
        expect(editor._isActionEnabled(name)).withContext(name).toBeFalse();
      }

      expect(editor.canDrop(node('top'), node('bottom'), 'after')).toBeTrue();
      expect(editor.canDrop(node('top'), node('a'), 'after')).toBeFalse();
      expect(editor.canDrop(node('a'), node('top'), 'after')).toBeFalse();
      expect(editor.canDrop(node('a'), node('pair'), 'after')).toBeTrue();
      expect(editor._canInsert('cv-switch', { target: element('top'), position: 'after' })).toBeFalse();

      // changes inside the pair render the widget
      updates.length = 0;
      enter('span:primaryLabel', 'Changed');

      expect(node('top').textContent).toContain('Changed');
      expect(updates).toEqual(['refresh top']);
    });

    const names = () => Array.from(node('pair').children).map(child => child.nodeName).join();

    it('should replace the widgets of a widget pair', async () => {
      const button = editor.getChildControl('replace-button');

      expect(editor._isActionEnabled('replace')).toBeFalse();
      expect(button.isVisible()).toBeFalse();
      select('a');

      expect(editor._isActionEnabled('replace')).toBeFalse();
      select('pair');

      expect(editor._isActionEnabled('replace')).toBeFalse();
      select('top');

      expect(editor._isActionEnabled('replace')).toBeTrue();
      expect(button.isVisible()).toBeTrue();

      // only the widgets that are allowed in a pair can be chosen
      const chooser = editor.getChildControl('replace-chooser');
      const ids = (await chooser._loadItems()).map(item => item.value);

      expect(ids).toContain('status');
      expect(ids).toContain('switch');
      expect(ids).not.toContain('group');
      expect(ids).not.toContain('pair');
      expect(ids).not.toContain(cv.ui.manager.editor.visual.TemplateChooser.OTHER);

      updates.length = 0;
      chooser.fireDataEvent('select', { value: 'status', template: await template('status') });
      const replaced = node('pair').firstElementChild;

      expect(names()).toBe('cv-status,cv-info');
      // the title is kept
      expect(replaced.querySelector('[slot="label"]').textContent).toBe('Top');
      expect(editor.getSelected().getNode()).toBe(replaced);
      expect(updates).toEqual(['refresh pair']);
      expect(editor.getUnDos().length).toBe(1);
      expect(editor.getUnDos().getItem(0).getTitle().toString()).toBe('Replace Switch "Top"');

      editor.undo();

      expect(names()).toBe('cv-switch,cv-info');
      expect(node('top').textContent).toContain('Top');
      expect(other.isModified()).toBeFalse();

      editor.redo();

      expect(names()).toBe('cv-status,cv-info');
    });

    it('should keep the complete title when a widget is replaced', async () => {
      const status = await template('status');
      for (const title of ['tr(\'kitchen\')', 'A very long title that does not fit into the toolbar for $& and $1']) {
        const label = node('pair').firstElementChild.querySelector('span[slot]');
        label.textContent = title;
        const replaced = editor.replace(editor._getXmlElement(node('pair').firstElementChild), status);

        expect(replaced.getNode().querySelector('[slot="label"]').textContent).toBe(title);
      }
    });

    it('should replace the widgets from the properties of the pair', async () => {
      select('pair');
      const field = properties().getInput('element:1').field;

      expect(field.replaceable).toBeTrue();
      const chooser = editor.getChildControl('replace-chooser');
      spyOn(chooser, 'open');
      properties().fireDataEvent('replace', field);

      expect(editor.getSelected().getNode()).toBe(node('bottom'));
      expect(chooser.open).toHaveBeenCalledWith(editor.getChildControl('replace-button'));

      // the widget without title gets the name of the template
      editor.replace(editor.getSelected(), await template('switch'));

      expect(names()).toBe('cv-switch,cv-switch');
      expect(node('pair').lastElementChild.textContent).toContain((await template('switch')).name);
    });

    it('should not replace widgets that are not part of another one', async () => {
      expect(editor.replace(element('a'), await template('status'))).toBeNull();
      expect(editor.replace(element('top'), await template('group'))).toBeNull();
      file.setWriteable(false);
      other.setWriteable(false);

      expect(editor.replace(element('top'), await template('status'))).toBeNull();
      expect(names()).toBe('cv-switch,cv-info');
      expect(editor.getUnDos().length).toBe(0);
    });
  });

  it('should not add something twice when it is saved while the user is typing', () => {
    select('a');
    properties().show();
    spyOn(editor, 'save');
    const count = selector => node('a').querySelectorAll(selector).length;
    type('span:primaryLabel', 'Light');
    editor.handleAction('save');

    expect(count('span')).toBe(1);
    // the user leaves the field afterwards, or goes on
    enter('span:primaryLabel', 'Light');
    properties().getInput('span:primaryLabel').commitText();
    properties().flush();

    expect(count('span')).toBe(1);
    type('span:primaryLabel', 'Lights');
    properties().flush();

    expect(count('span')).toBe(1);
    expect(node('a').querySelector('span').textContent).toBe('Lights');
    expect(editor.getUnDos().length).toBe(2);
  });

  it('should not change anything by selecting an element', () => {
    node('g1').setAttribute('name', 'Living room ');
    select('g1');
    select('b');

    expect(node('g1').getAttribute('name')).toBe('Living room ');
    expect(editor.getUnDos().length).toBe(0);
    select('g1');
    type('@name', 'Kitchen');
    select('b');

    expect(node('g1').getAttribute('name')).toBe('Kitchen');
  });

  it('should tell an open wizard that the visu has been loaded again', () => {
    editor._onCanvasReady();

    expect(editor.getChildControl('feature-wizard', true)).toBeFalsy();
    const wizard = editor.getChildControl('feature-wizard');
    spyOn(wizard, 'refreshState');
    editor._onCanvasReady();

    expect(wizard.refreshState).toHaveBeenCalledTimes(1);
  });

  describe('editing the source of an element', () => {
    const source = () => properties().getChildControl('source');
    const type = text => {
      source().setValue(text);
      source().fireDataEvent('input', text);
    };

    beforeEach(() => {
      select('a');
      properties().setMode('source');
    });

    it('should show the XML of the selected element', () => {
      expect(source().getValue()).toBe(
        '<cv-switch id="a">\n  <cv-address slot="address">1/4/0</cv-address>\n</cv-switch>'
      );

      expect(properties().isSourceApplied()).toBeTrue();
      select('b');

      expect(source().getValue()).toContain('1/4/1');
    });

    it('should apply valid XML as one step that can be undone', async () => {
      // a change from the form before, it must still be possible to undo it later
      properties().setMode('form');
      enter('span:primaryLabel', 'Light');
      properties().setMode('source');
      const original = editor.getElementSource(element('a'));
      updates.length = 0;
      type(original.replace('1/4/0', '2/0/0'));

      expect(properties().isSourceApplied()).toBeFalse();
      expect(await properties().applySource()).toBeTrue();
      expect(node('a').querySelector('cv-address').textContent).toBe('2/0/0');
      expect(updates).toEqual(['refresh a']);
      expect(editor.getUnDos().length).toBe(2);
      // the element is the same, so it stays selected
      expect(editor.getSelected()).toBe(element('a'));

      editor.undo();

      expect(editor.getElementSource(element('a'))).toBe(original);
      expect(source().getValue()).toBe(original);
      editor.undo();

      expect(node('a').textContent).not.toContain('Light');
      expect(file.isModified()).toBeFalse();
      editor.redo();
      editor.redo();

      expect(node('a').querySelector('cv-address').textContent).toBe('2/0/0');
      expect(node('a').textContent).toContain('Light');
    });

    it('should still be able to undo and redo older changes of the children', async () => {
      const state = () => [
        node('a').children.length,
        element('a').getChildren().toArray().map(child => child.getNode().textContent).join()
      ];
      properties().setMode('form');
      enter('span:primaryLabel', 'Light');
      properties().setMode('source');
      type(editor.getElementSource(element('a')).replace('1/4/0', '2/0/0'));
      await properties().applySource();
      properties().setMode('form');
      enter('span:primaryLabel', 'Lamp');
      const states = [
        [1, '1/4/0'],
        [2, '1/4/0,Light'],
        [2, '2/0/0,Light'],
        [2, '2/0/0,Lamp']
      ];
      for (let i = 0; i < 2; i++) {
        expect(state()).toEqual(states[3]);
        for (const expected of [states[2], states[1], states[0]]) {
          editor.undo();

          expect(state()).toEqual(expected);
        }

        expect(file.isModified()).toBeFalse();
        for (const expected of states.slice(1)) {
          editor.redo();

          expect(state()).toEqual(expected);
        }
      }
    });

    it('should not apply XML that cannot be read, and keep the user in the source', async () => {
      type('<cv-switch id="a">\n  <cv-address slot="address">1/4/0</cv-address\n</cv-switch>');

      expect(await properties().applySource()).toBeFalse();
      const message = properties().getChildControl('source-message');

      expect(message.isVisible()).toBeTrue();
      expect(message.getValue()).toContain('Line 3');
      expect(await properties().showForm()).toBeFalse();
      expect(properties().getMode()).toBe('source');
      properties().getTab('form').getChildControl('button').setValue(true);
      await properties().applySource();

      expect(properties().getMode()).toBe('source');
      expect(properties().getChildControl('tabs').getSelection()[0]).toBe(properties().getTab('source'));

      // nothing else can be selected
      spyOn(cv.ui.manager.snackbar.Controller, 'error');
      editor.getChildControl('canvas').fireDataEvent('select', node('b'));
      await properties().applySource();
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(editor.getSelected()).toBe(element('a'));
      expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalled();
      expect(order('g1')).toBe('abc');
      expect(editor.getUnDos().length).toBe(0);

      type(editor.getElementSource(element('a')).replace('1/4/0', '1/4/9'));

      expect(await properties().showForm()).toBeTrue();
      expect(properties().getMode()).toBe('form');
      expect(node('a').querySelector('cv-address').textContent).toBe('1/4/9');
    });

    it('should give the suggestions the XML in front of the element', () => {
      expect(editor.getElementContext(element('a'))).toBe(
        '<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ' +
          'xsi:noNamespaceSchemaLocation="../visu_config_tile.xsd">\n<cv-meta>\n</cv-meta>\n' +
          '<main>\n<cv-page>\n<cv-group>\n'
      );

      expect(source().getCompletionContext()()).toBe(editor.getElementContext(element('a')));

      const { Config } = cv.ui.manager.editor.completion;
      const model = {
        uri: { toString: () => 'cv://test/1.xml' },
        getValue: () => '<cv-switch>',
        getValueInRange: () => '<cv-sw'
      };

      expect(Config._getContextModel(model)).toBe(model);
      Config.setContext('cv://test/1.xml', () => '<config>');
      const withContext = Config._getContextModel(model);

      expect(withContext.getValue()).toBe('<config><cv-switch>');
      expect(withContext.getValueInRange({})).toBe('<config><cv-sw');
      Config.setContext('cv://test/1.xml', null);

      expect(Config._getContextModel(model)).toBe(model);
    });

    it('should mark the errors the element already has', async () => {
      editor._workerWrapper.validateXmlConfig.and.callFake(content => {
        const line = content.split('\n').findIndex(text => text.includes('1/4/1')) + 1;
        return Promise.resolve([{ line, startColumn: 1, endColumn: 5, message: 'old error' }]);
      });
      spyOn(source(), 'setErrors').and.callThrough();
      select('b');
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(source().setErrors).toHaveBeenCalledWith([
        { line: 2, startColumn: 1, endColumn: 1, message: 'old error' }
      ]);
      const message = properties().getChildControl('source-message');

      expect(message.isVisible()).toBeTrue();
      expect(message.getValue()).toContain('already has errors');
      // the user has not changed anything, so it is possible to leave
      expect(properties().isSourceApplied()).toBeTrue();
      expect(await properties().showForm()).toBeTrue();
    });

    it('should not change the name of the element', async () => {
      type('<cv-info id="a"/>');

      expect(await properties().applySource()).toBeFalse();
      expect(node('a').nodeName).toBe('cv-switch');
    });

    it('should show the errors of the schema in the source', async () => {
      editor._workerWrapper.validateXmlConfig.and.callFake(content => {
        const lines = content.split('\n');
        const line = lines.findIndex(text => text.includes('bad="1"')) + 1;
        if (line === 0) {
          return Promise.resolve(true);
        }
        const column = lines[line - 1].indexOf('bad') + 1;
        return Promise.resolve(
          line > 0 ? [{ line, startColumn: column, endColumn: column + 7, message: 'not allowed' }] : true
        );
      });
      spyOn(source(), 'setErrors').and.callThrough();
      type('<cv-switch id="a">\n  <cv-address slot="address" bad="1">1/4/0</cv-address>\n</cv-switch>');

      expect(await properties().applySource()).toBeFalse();
      expect(source().setErrors).toHaveBeenCalledWith([
        { line: 2, startColumn: 30, endColumn: 37, message: 'not allowed' }
      ]);

      expect(node('a').querySelector('cv-address').hasAttribute('bad')).toBeFalse();
    });

    it('should reject changes that make other elements invalid', async () => {
      // the error is not inside of the changed element
      editor._workerWrapper.validateXmlConfig.and.callFake(content =>
        Promise.resolve(content.includes('1/4/8') ? [{ line: 1, message: 'other' }] : true)
      );
      type(editor.getElementSource(element('a')).replace('1/4/0', '1/4/8'));

      expect(await properties().applySource()).toBeFalse();
      expect(properties().getChildControl('source-message').getValue()).toContain('other');
    });

    it('should check elements that are part of a text', async () => {
      const paragraph = node('g1').ownerDocument.createElement('p');
      paragraph.innerHTML = 'Some <b>bold</b> text';
      node('g2').appendChild(paragraph);
      const bold = {
        getNode: () => paragraph.children[0],
        getName: () => 'b'
      };
      const checked = [];
      editor._workerWrapper.validateXmlConfig.and.callFake(content => {
        const lines = content.split('\n');
        const line = lines.findIndex(text => text.includes('Some ')) + 1;
        const end = lines.findIndex(text => text.includes(' text')) + 1;
        checked.push(lines.slice(line - 1, end).join('\n').trim());
        const error = (name, line, text) => {
          const startColumn = lines[line - 1].indexOf(text) + 1;
          return { line, startColumn, endColumn: startColumn + 1, message: name };
        };
        return Promise.resolve([
          error('in front', line, 'Some'),
          error('first', line, '<b>'),
          error('last', end, '</b>'),
          error('behind', end, ' text')
        ]);
      });

      expect(await editor.checkElementSource(bold, '<b>x</b>')).toEqual([
        { line: 1, startColumn: 1, endColumn: 2, message: 'first' },
        { line: 1, startColumn: 5, endColumn: 6, message: 'last' }
      ]);

      expect(checked[0]).toBe('<p>Some <b>x</b> text</p>');
      checked.length = 0;

      expect(await editor.checkElementSource(bold, '<b>\n  x\n</b>')).toEqual([
        { line: 1, startColumn: 1, endColumn: 2, message: 'first' },
        { line: 3, startColumn: 1, endColumn: 2, message: 'last' }
      ]);

      expect(checked[0]).toBe('<p>Some <b>\n  x\n</b> text</p>');
    });

    it('should save what has just been typed', async () => {
      spyOn(editor, 'save');
      type(editor.getElementSource(element('a')).replace('1/4/0', '1/4/7'));
      const saved = new Promise(resolve => editor.save.and.callFake(resolve));
      editor.handleAction('save');
      await saved;

      expect(node('a').querySelector('cv-address').textContent).toBe('1/4/7');
    });
  });

  describe('the areas around the pages', () => {
    const root = () => editor._root.getNode();
    const find = selector => root().querySelector(selector);
    const pick = selector => editor.setSelected(editor._getXmlElement(find(selector)));
    const templates = {};

    beforeEach(async () => {
      for (const template of await cv.ui.manager.editor.visual.Templates.getTemplates()) {
        templates[template.id] = template;
      }
    });

    const add = id => {
      editor._onTemplateSelected({ getData: () => ({ value: id, template: templates[id] }) });
    };

    it('should add them and mark their content', () => {
      expect(editor._findPlace('nav')).toBeNull();
      add('header');
      add('footer-menu');

      expect(Array.from(root().children).map(child => child.nodeName)).toEqual(['header', 'main', 'footer']);
      // there can only be one of them
      expect(editor._findPlace('header')).toBeNull();
      expect(editor._findPlace('footer')).toBeNull();
      const marked = new DOMParser().parseFromString(
        editor._sourceMap.getMarkedContent(root().ownerDocument),
        'text/xml'
      );
      for (const name of ['header', 'header > cv-group', 'cv-small-status', 'footer', 'nav', 'cv-menu']) {
        expect(marked.querySelector(name).hasAttribute('data-cv-src')).withContext(name).toBeTrue();
      }

      expect(marked.querySelector('cv-small-status > cv-icon').hasAttribute('data-cv-src')).toBeFalse();
      expect(editor.canMove(find('header'))).toBeFalse();
      expect(editor.canMove(find('cv-small-status'))).toBeTrue();
    });

    it('should add a menu, no matter what is selected', () => {
      add('header');
      select('a');
      add('menu');

      expect(find('header').lastElementChild.nodeName).toBe('nav');
      expect(editor.getSelected().getNode()).toBe(find('nav'));
    });

    it('should add widgets to the group in the header', () => {
      add('header');
      pick('header');
      add('switch');

      expect(find('header > cv-group').lastElementChild.nodeName).toBe('cv-switch');
    });

    it('should update the preview', () => {
      spyOn(editor, '_loadPreview').and.resolveTo();
      add('header');
      add('menu');
      // the visu fills the menu only once
      expect(editor._loadPreview).toHaveBeenCalledTimes(2);
      updates = [];
      editor.move(find('cv-small-status'), node('a'), 'before');

      expect(editor._loadPreview).toHaveBeenCalledTimes(2);
      expect(updates).toEqual(['sync cv-small-status']);
    });

    it('should delete them and undo that', () => {
      add('header');
      pick('header');
      editor.delete();

      expect(find('header')).toBeNull();
      expect(editor.getSelected()).toBeNull();
      editor.undo();

      expect(root().firstElementChild.nodeName).toBe('header');
      expect(editor.getSelected().getName()).toBe('header');
    });

    it('should keep the selection when another page is shown', () => {
      add('header');
      pick('cv-small-status');
      editor._showPage(node('sub'));

      expect(editor.getSelected().getName()).toBe('cv-small-status');
      select('a');
      editor._showPage(node('sub'));

      expect(editor.getSelected()).toBeNull();
    });

    it('should edit the entries of a menu', () => {
      add('header-menu');
      pick('cv-menu');

      // it shows the pages
      expect(editor._findPlace('cv-menu-item')).toBeNull();
      editor.getSelected().setAttributes({ model: 'menuItems' });
      add('menu-item');

      expect(editor.getSelected().getName()).toBe('cv-menu-item');
      pick('cv-menu');
      const { ElementFields } = cv.ui.manager.editor.visual;
      const fields = ElementFields.getFields(editor.getSelected());
      const field = fields.find(({ child }) => child && child.getName() === 'cv-menu-item');

      expect(field.section).toBe('general');
      expect(fields.find(({ name }) => name === 'appearance').section).toBe('general');
      const { model } = editor.getSelected().getSchemaElement().getAllowedAttributes();
      const { options } = editor._getAttributeFormDefinition(editor.getSelected(), model);

      expect(options.slice(1)).toEqual([
        { label: 'Pages of the visu', value: 'pages' },
        { label: 'Entries of its own', value: 'menuItems' }
      ]);
      properties().fireDataEvent('edit', field);

      expect(editor.getSelected().getNode()).toBe(find('cv-menu-item'));
    });
  });

  describe('the content of widgets', () => {
    const find = selector => editor._root.getNode().querySelector(selector);
    const pick = selector => editor.setSelected(editor._getXmlElement(find(selector)));
    const templates = {};

    beforeEach(async () => {
      for (const template of await cv.ui.manager.editor.visual.Templates.getTemplates()) {
        templates[template.id] = template;
      }
    });

    const add = id => {
      const { element: name } = templates[id];
      if (!editor._findPlace(name)) {
        return false;
      }
      editor._onTemplateSelected({ getData: () => ({ value: id, template: templates[id] }) });
      return true;
    };
    const isMarked = selector => {
      const xml = editor._sourceMap.getMarkedContent(editor._root.getNode().ownerDocument);
      return new DOMParser().parseFromString(xml, 'text/xml').querySelector(selector).hasAttribute('data-cv-src');
    };

    it('should add elements to the title bar of a group', () => {
      select('g1');

      // needs a title bar
      expect(editor._findPlace('cv-button')).toBeNull();
      expect(add('summary')).toBeTrue();
      expect(node('g1').firstElementChild.nodeName).toBe('summary');
      expect(updates.pop()).toBe('refresh g1');
      select('g1');

      expect(add('summary')).toBeFalse();
      expect(add('component-button')).toBeTrue();
      expect(find('summary').lastElementChild.nodeName).toBe('cv-button');
      expect(isMarked('summary > cv-button')).toBeTrue();
      expect(editor.canDrop(find('summary > cv-value'), node('b'), 'before')).toBeFalse();
      expect(editor.canDrop(find('summary > cv-value'), find('summary > cv-button'), 'after')).toBeTrue();
    });

    it('should add a popup to a widget and fill it', () => {
      select('a');

      // a switch cannot open a popup, and the user would not find it on the page
      expect(add('popup')).toBeFalse();
      select('g2');
      add('status');

      expect(add('popup')).toBeTrue();
      expect(editor.getSelected().getNode()).toBe(find('cv-status > cv-popup'));
      expect(find('cv-popup').getAttribute('slot')).toBe('popup');
      expect(editor.getChildControl('canvas')._selected).toBe(find('cv-popup'));
      expect(updates.pop()).toBe('refresh cv-status');
      pick('cv-popup');
      add('switch');

      expect(find('cv-popup').lastElementChild.nodeName).toBe('cv-switch');
      expect(isMarked('cv-popup > cv-switch')).toBeTrue();
      expect(updates.pop()).toBe('sync cv-switch');
      // listed in the properties of its widget
      pick('cv-status');

      expect(properties().getInput('element:0').field.child.getName()).toBe('cv-popup');
      expect(add('popup')).toBeFalse();
    });

    it('should edit everything in a tile', () => {
      select('g2');
      editor._addNode(
        new DOMParser().parseFromString(
          '<cv-widget><cv-tile><cv-list><model/></cv-list></cv-tile></cv-widget>',
          'text/xml'
        ).documentElement,
        editor._findPlace('cv-widget')
      );

      expect(isMarked('cv-list')).toBeTrue();
      expect(isMarked('model')).toBeFalse();
      const open = name => {
        const field = Array.from({ length: 5 }, (_, i) => properties().getInput('element:' + i))
          .map(input => input && input.field)
          .find(value => value && value.child.getName() === name);
        properties().fireDataEvent('edit', field);
      };
      ['cv-tile', 'cv-list', 'model'].forEach(open);

      expect(editor.getSelected().getNode()).toBe(find('model'));
      expect(editor.getChildControl('canvas')._selected).toBe(find('cv-list'));
      const { ElementFields } = cv.ui.manager.editor.visual;

      expect(ElementFields.getAddableElements(editor.getSelected())).toContain('cv-data');
      properties().fireDataEvent('addChild', 'cv-data');

      return wait().then(() => {
        expect(editor.getSelected().getNode()).toBe(find('cv-data'));
        expect(updates.pop()).toBe('refresh cv-list');
        editor.delete();

        expect(find('cv-data')).toBeNull();
        expect(editor.getSelected().getNode()).toBe(find('model'));
      });
    });

    describe('moving parts to another tile', () => {
      beforeEach(() => {
        select('g2');
        for (const xml of [
          `<cv-widget id="w1"><cv-tile id="t1"><cv-row id="r1" row="1"><cv-button id="b1"/><label id="l1">One</label></cv-row>
            <cv-button id="b2" row="2" column="3" colspan="2"/></cv-tile></cv-widget>`,
          `<cv-widget id="w2"><cv-tile id="t2"><cv-row id="r2" row="1"><cv-value id="v1"/><label id="l2">Two</label></cv-row>
            <cv-button id="b3" row="2" column="3"/></cv-tile></cv-widget>`
        ]) {
          select('g2');
          editor._addNode(
            new DOMParser().parseFromString(xml, 'text/xml').documentElement,
            editor._findPlace('cv-widget')
          );
        }
        updates.length = 0;
      });

      it('should move them and undo it', () => {
        expect(editor.canMove(node('b1'))).toBeTrue();
        expect(editor.move(node('b1'), node('v1'), 'after')).toBeTrue();
        expect(order('r1')).toBe('l1');
        expect(order('r2')).toBe('v1b1l2');
        // the element is moved, and its new widget is rendered again
        expect(updates).toEqual(['sync b1', 'refresh w2']);
        updates.length = 0;
        editor.undo();

        expect(order('r1')).toBe('b1l1');
        expect(order('r2')).toBe('v1l2');
        expect(updates).toEqual(['sync b1', 'refresh w1']);
        editor.redo();

        expect(order('r2')).toBe('v1b1l2');
      });

      it('should not use the cell of the former tile', () => {
        const steps = editor.getUnDos().length;

        expect(editor.move(node('b2'), node('b3'), 'after')).toBeTrue();
        expect(order('t2')).toBe('r2b3b2');
        expect(node('b2').hasAttribute('row')).toBeFalse();
        expect(node('b2').hasAttribute('column')).toBeFalse();
        expect(node('b2').getAttribute('colspan')).toBe('2');
        expect(editor.getUnDos().length).toBe(steps + 1);
        updates.length = 0;
        editor.undo();

        expect(order('t1')).toBe('r1b2');
        expect(node('b2').getAttribute('row')).toBe('2');
        expect(node('b2').getAttribute('column')).toBe('3');
        // it would still be shown in the other tile without the first one
        expect(updates).toEqual(['sync b2', 'refresh w1']);
        editor.redo();

        expect(order('t2')).toBe('r2b3b2');
        expect(node('b2').hasAttribute('row')).toBeFalse();
      });

      it('should keep the cell inside of the same tile', () => {
        expect(editor.move(node('b2'), node('r1'), 'before')).toBeTrue();
        expect(node('b2').getAttribute('row')).toBe('2');
      });

      it('should not put more elements in a row than allowed', () => {
        expect(editor.move(node('b1'), node('v1'), 'after')).toBeTrue();
        // three different elements
        expect(editor.canDrop(node('b2'), node('v1'), 'before')).toBeFalse();
        expect(editor.canDrop(node('b2'), node('r2'), 'inside')).toBeFalse();
        expect(editor.canDrop(node('b2'), node('r2'), 'after')).toBeTrue();
        const button = node('b2').ownerDocument.createElement('cv-button');

        expect(editor.canDrop(button, node('v1'), 'before')).toBeFalse();
        expect(editor.canDrop(button, node('l1'), 'before')).toBeTrue();
        // the order in the row can still be changed
        expect(editor.canDrop(node('b1'), node('v1'), 'before')).toBeTrue();
      });

      it('should not allow parts outside of tiles', () => {
        expect(editor.canDrop(node('b1'), node('a'), 'before')).toBeFalse();
        expect(editor.canDrop(node('b1'), node('w2'), 'after')).toBeFalse();
        expect(editor.canDrop(node('a'), node('v1'), 'after')).toBeFalse();
        expect(editor.canDrop(node('t1'), node('t2'), 'after')).toBeFalse();
      });
    });

    it('should edit the values of the entries of a list', () => {
      select('g2');
      editor._addNode(
        new DOMParser().parseFromString(
          `<cv-widget><cv-tile><cv-list><model><cv-data label="One" extra="1"/><cv-data/></model>
          <template><cv-listitem when="\${mode}=1"><cv-address transform="DPT:1.001">\${read-address}</cv-address>
          <label>\${label||title}\${date|HH:mm}\${list[0]}\${index}</label></cv-listitem></template>
          <template when="empty"><p>\${nothing}</p></template></cv-list></cv-tile></cv-widget>`,
          'text/xml'
        ).documentElement,
        editor._findPlace('cv-widget')
      );
      pick('cv-data + cv-data');
      const { ElementFields } = cv.ui.manager.editor.visual;
      const names = () => ElementFields.getFields(editor.getSelected()).map(({ name }) => name);

      expect(names()).toEqual(['mode', 'read-address', 'label', 'title', 'date', 'list', 'extra']);
      expect(editor.getSelected().isValid()).toBeTrue();
      const second = find('cv-data + cv-data');
      properties()._commit('@label', 'Two');

      expect(second.getAttribute('label')).toBe('Two');
      expect(updates.pop()).toBe('refresh cv-list');
      const address = properties().getInput('@read-address');

      expect(address.field.type).toBe('address-value');
      expect(address.field.help).toContain('<code>DPT:1.001</code>');
      expect(properties().getInput('@label').field.type).toBe('text');
      spyOn(properties().getChildControl('address-chooser'), 'open');
      properties()._openChooser('address-chooser', '@read-address', address.textField);
      properties()
        .getChildControl('address-chooser')
        .fireDataEvent('select', { value: '1/2/3', hints: { transform: 'DPT:5.001' } });

      expect(second.getAttribute('read-address')).toBe('1/2/3');
      expect(second.hasAttribute('transform')).toBeFalse();
      editor.handleAction('undo');

      expect(second.hasAttribute('read-address')).toBeFalse();
      properties().fireDataEvent('addValue', 'own');

      expect(second.getAttribute('own')).toBe('-');
      expect(properties().getInput('@own')).toBeDefined();
      properties()._commit('@own', '');

      expect(second.hasAttribute('own')).toBeFalse();
      expect(names()).not.toContain('own');
      editor.handleAction('undo');
      editor.handleAction('undo');
      editor.handleAction('undo');

      expect(second.attributes.length).toBe(0);
      ['1a', 'a b', 'a.b', 'index', 'xmlns', ''].forEach(name => expect(ElementFields.isValidName(name)).toBeFalse());
      pick('model');

      expect(properties().getInput('element:0').field.value).toBe('One');
    });

    it('should change the order of the entries of a list', () => {
      select('g2');
      editor._addNode(
        new DOMParser().parseFromString(
          `<cv-widget><cv-tile><cv-list><model sort-by="label"><cv-data label="A"/><cv-data label="B"/><cv-data label="C"/></model>
          <template><cv-listitem>\${label}</cv-listitem></template></cv-list></cv-tile></cv-widget>`,
          'text/xml'
        ).documentElement,
        editor._findPlace('cv-widget')
      );
      pick('cv-list');
      const order = () => Array.from(find('model').children, node => node.getAttribute('label')).join('');
      const entry = i => properties().getInput('entry:' + i).field;
      const move = (i, key, position) =>
        properties().fireDataEvent('moveChild', { field: entry(i), target: entry(i)[key], position });

      // it would have no effect
      expect([entry(1).previous, entry(1).next]).toEqual([null, null]);
      expect(editor.canMove(find('cv-data'))).toBeFalse();
      pick('cv-data');

      expect(properties().getInput('sorting')).toBeDefined();
      expect(editor.getChildControl('canvas')._selected).toBe(find('cv-data'));
      pick('cv-list');
      properties()._commit('sorting', '');

      expect(find('model').hasAttribute('sort-by')).toBeFalse();
      expect(properties().getInput('sorting')).toBeUndefined();
      expect(updates.pop()).toBe('refresh cv-list');
      expect(entry(0).previous).toBeNull();
      expect(entry(2).next).toBeNull();
      move(0, 'next', 'after');

      expect(order()).toBe('BAC');
      expect(updates.pop()).toBe('refresh cv-list');
      expect(editor.getSelected().getNode()).toBe(find('cv-list'));
      expect(entry(1).value).toBe('A');
      move(2, 'previous', 'before');

      expect(order()).toBe('BCA');
      // by dragging it in the preview
      expect(editor.canMove(find('cv-data'))).toBeTrue();
      pick('cv-data');

      expect(editor.move(find('cv-data'), find('cv-data:last-child'), 'after')).toBeTrue();
      expect(order()).toBe('CAB');
      expect(editor.getSelected().getNode().getAttribute('label')).toBe('B');
      editor.handleAction('undo');
      pick('cv-list');
      editor.handleAction('undo');
      editor.handleAction('undo');

      expect(order()).toBe('ABC');
      editor.handleAction('undo');

      expect(find('model').getAttribute('sort-by')).toBe('label');
      // the same in the properties of the model
      pick('model');

      expect(properties().getInput('sorting')).toBeDefined();
      expect(properties().getInput('element:0').field.next).toBeNull();
    });

    it('should not mark templates', () => {
      select('g2');
      editor._addNode(
        new DOMParser().parseFromString(
          '<cv-widget><cv-tile><cv-list><template><cv-popup/></template></cv-list></cv-tile></cv-widget>',
          'text/xml'
        ).documentElement,
        editor._findPlace('cv-widget')
      );

      expect(editor._getVisibleNode(find('cv-popup'))).toBe(find('cv-list'));
      const xml = editor._sourceMap.getMarkedContent(editor._root.getNode().ownerDocument);

      expect(xml).not.toMatch(/<cv-popup[^>]*data-cv-src/);
    });
  });

  describe('help for beginners', () => {
    const select = id => editor.setSelected(editor._getXmlElement(typeof id === 'string' ? node(id) : id));
    const find = selector => editor._root.getNode().querySelector(selector);
    const properties = () => editor.getChildControl('properties');
    const create = xml => new DOMParser().parseFromString(xml, 'text/xml').documentElement;
    const add = xml => {
      const newNode = create(xml);
      return editor._addNode(newNode, editor._findPlace(newNode.nodeName));
    };
    const button = name => editor.getChildControl(name + '-button');

    it('should add new groups next to the outermost one', () => {
      for (const id of ['a', 'g1']) {
        select(id);

        expect(editor._findPlace('cv-group')).toEqual({ target: editor._getXmlElement(node('g1')), position: 'after' });
      }
      // a widget still is added to the selected group
      expect(editor._findPlace('cv-switch').position).toBe('inside');
      add('<cv-group id="new"/>');

      expect(node('new').parentNode.id).toBe('start');
      expect(node('new').previousElementSibling.id).toBe('g1');
      editor.move(node('g2'), node('g1'), 'inside');
      select('g2');

      expect(editor._findPlace('cv-group').target.getNode().id).toBe('g1');
      select('sub');

      expect(editor._findPlace('cv-group')).toEqual({ target: editor._getXmlElement(node('sub')), position: 'inside' });
    });

    it('should offer a menu if there are several pages without one', () => {
      const getHint = () => editor._getHint(editor._getXmlElement(node('start')));

      expect(getHint()).toEqual({ message: jasmine.any(String), label: 'Add menu', action: 'menu' });
      expect(editor._getHint(editor._getXmlElement(node('g1')))).toBeNull();
      select('start');
      editor.showProperties();
      const form = properties().getChildControl('form');
      const getBox = () => form.getChildren().find(child => child.getUserData('hint'));
      getBox().getChildren()[1].execute();

      expect(find('config > header > nav > cv-menu').getAttribute('model')).toBe('pages');
      expect(getHint()).toBeNull();
      select('start');

      expect(getBox()).toBeUndefined();
      editor.undo();

      expect(find('header')).toBeNull();
      select('start');

      expect(getBox()).toBeDefined();
      // there already is a header
      add('<header><nav><h1>Title</h1></nav></header>');
      editor.addMenu();

      expect(editor._root.getNode().querySelectorAll('header').length).toBe(1);
      expect(find('header cv-menu')).not.toBeNull();
    });

    it('should not offer a menu if there is only one page', () => {
      select('sub');
      editor.delete();

      expect(editor._getHint(editor._getXmlElement(node('start')))).toBeNull();
      select('start');

      expect(button('delete').isEnabled()).toBeFalse();
      expect('' + button('delete').getToolTipText()).toBe('A config needs at least one page.');
      select('g1');

      expect('' + button('delete').getToolTipText()).toBe('Delete');
    });

    it('should have buttons to save, undo and redo', () => {
      const enabled = () => ['save', 'undo', 'redo'].map(name => button(name).isEnabled());

      expect(enabled()).toEqual([false, false, false]);
      editor.move(node('c'), node('a'), 'before');

      expect(enabled()).toEqual([true, true, false]);
      expect(button('undo').getToolTipText()).toMatch(/^Undo: ./);
      button('undo').execute();

      expect(order('g1')).toBe('abc');
      expect(enabled()).toEqual([false, false, true]);
      button('redo').execute();

      expect(order('g1')).toBe('cab');
      file.setWriteable(false);
      editor._updateFileActions();

      expect(button('save').isEnabled()).toBeFalse();
    });

    it('should use the history of the editor in fields that have not been changed', () => {
      select('g1');
      editor.showProperties();
      const { textField } = properties().getInput('@name');
      const target = { value: 'One' };
      spyOn(properties(), '_getTextField').and.returnValue(textField);
      const press = (key, ctrl) => {
        const ev = {
          getOriginalTarget: () => target,
          getKeyIdentifier: () => key,
          getType: () => 'keydown',
          isCtrlOrCommandPressed: () => ctrl,
          preventDefault: jasmine.createSpy('preventDefault'),
          stopPropagation: jasmine.createSpy('stopPropagation')
        };
        return { command: properties()._onFieldKey(ev), prevented: ev.preventDefault.calls.any() };
      };
      const left = jasmine.createSpy('leave');
      properties().addListener('leave', left);

      expect(press('Z', true)).toEqual({ command: true, prevented: true });
      expect(press('C', true)).toEqual({ command: false, prevented: false });
      expect(press('Z', false)).toEqual({ command: false, prevented: false });
      target.value = 'Typing';

      expect(press('Z', true)).toEqual({ command: false, prevented: false });
      press('Escape', false);

      expect(target.value).toBe('One');
      expect(textField.getValue()).toBe('One');
      expect(left).not.toHaveBeenCalled();
      press('Escape', false);

      expect(left).toHaveBeenCalledTimes(1);
      expect(file.isModified()).toBeFalse();
    });

    it('should offer another address only if there already is one', () => {
      const getLabel = slots => '' + properties()._createAddButton(['x'], slots).getLabel();

      expect(getLabel(false)).toBe('Add address');
      expect(getLabel(true)).toBe('Add another address');
    });

    it('should create a mapping for a widget and lead back to it', () => {
      const attribute = () => node('a').getAttribute('mapping');
      const open = isNew =>
        properties().fireDataEvent('editReference', { field: properties().getInput('@mapping').field, isNew });
      properties().setAdvanced(true);
      select('a');
      open(true);

      expect(find('cv-meta > cv-mapping').getAttribute('name')).toBe('Mapping');
      expect(attribute()).toBe('Mapping');
      expect(editor.getUnDos().length).toBe(1);
      expect(editor.getSelected().getNode()).toBe(find('cv-mapping'));
      // renaming it changes the widget, too
      properties()._commit('@name', 'OnOff');

      expect(attribute()).toBe('OnOff');
      const back = properties().getChildControl('back');

      expect(back.getVisibility()).toBe('visible');
      back.execute();

      expect(editor.getSelected().getNode()).toBe(node('a'));
      expect(properties().getInput('@mapping').field.value).toBe('OnOff');
      open(false);

      expect(editor.getSelected().getNode()).toBe(find('cv-mapping'));
      // the list is still reachable, it leads to the list again
      editor.showSettings();
      properties().fireDataEvent('openSetting', find('cv-mapping'));

      expect(properties().getOrigin()).toBeNull();
      back.execute();

      expect(editor.getSelected()).toBeNull();
      editor.undo();
      editor.undo();

      expect(attribute()).toBeNull();
      expect(find('cv-mapping')).toBeNull();
      expect(editor.getSelected().getNode()).toBe(node('a'));
      expect(file.isModified()).toBeFalse();
      editor.redo();

      expect(attribute()).toBe('Mapping');
      expect(find('cv-mapping')).not.toBeNull();
      expect(editor.getSelected().getNode()).toBe(node('a'));
    });

    it('should offer the mappings for all attributes that refer to one', () => {
      const { NEW_REFERENCE } = cv.ui.manager.editor.visual.PropertyPanel;
      properties().setAdvanced(true);
      select('a');
      properties().fireDataEvent('editReference', { field: properties().getInput('@mapping').field, isNew: true });
      select('a');
      const values = name => {
        const [list] = properties().getInput(name).widget.getChildren().slice(-1);
        return list.getChildren()[0].getModel().toArray().map(option => option.getValue());
      };

      expect(values('@mapping')).toEqual(['', 'Mapping', NEW_REFERENCE]);
      expect(values('@progress-mapping')).toEqual(['', 'Mapping', NEW_REFERENCE]);
      expect(values('@styling')).toEqual(['', NEW_REFERENCE]);
      const edit = name => properties().getInput(name).widget.getChildren().slice(-1)[0].getChildren()[1];

      expect(edit('@mapping').getVisibility()).toBe('visible');
      expect(edit('@styling').getVisibility()).toBe('excluded');
    });

    it('should only show the edit button if the form is closed', () => {
      select('a');
      properties().show();

      expect(button('edit').getVisibility()).toBe('excluded');
      properties().fireEvent('close');

      expect(button('edit').getVisibility()).toBe('visible');
      button('edit').execute();

      expect(properties().getVisibility()).toBe('visible');
      expect(button('edit').getVisibility()).toBe('excluded');
    });

    it('should tell what can be added to the areas around the pages', () => {
      editor.addMenu();
      spyOn(editor, 'create');
      for (const name of ['header', 'nav']) {
        select(find(name));
        const hint = properties().getChildControl('form').getChildren().find(child => child.getUserData('hint'));
        hint.getChildren()[1].execute();

        expect(editor.create).withContext(name).toHaveBeenCalledTimes(1);
        editor.create.calls.reset();
      }
      file.setWriteable(false);

      expect(editor._getHint(editor._getXmlElement(find('header')))).toBeNull();
    });

    it('should add a group for the first widget in the header', () => {
      editor.addMenu();
      select(find('header'));
      const content = '<cv-small-status><cv-address slot="address">-</cv-address></cv-small-status>';
      spyOn(editor, '_createNode').and.callFake(({ element }) =>
        element === 'cv-small-status' ? create(content) : create('<h1>Title</h1>')
      );
      const undos = editor.getUnDos().length;
      const validator = editor.getChildControl('template-chooser').getValidator();

      expect(validator({ element: 'cv-small-status' })).toBeTrue();
      const added = editor.addTemplate({ element: 'cv-small-status' });

      expect(added.getNode()).toBe(find('header > cv-group[open] > cv-small-status'));
      expect(editor.getSelected()).toBe(added);
      expect(editor.getUnDos().length).toBe(undos + 1);
      // the next one belongs to the same group
      editor.addTemplate({ element: 'cv-small-status' });

      expect(find('header').querySelectorAll('cv-group').length).toBe(1);
      expect(find('header').querySelectorAll('cv-small-status').length).toBe(2);
      editor.undo();
      editor.undo();

      expect(find('header > cv-group')).toBeNull();
      // it is not needed in a page
      select('start');

      expect(editor._findPlaceForNewGroup('cv-small-status')).toBeNull();
    });

    it('should start with the text of a new widget', () => {
      select('g1');
      add('<cv-info><cv-address slot="address">-</cv-address><span slot="label">Value</span></cv-info>');
      const input = properties().getInput('span:label');
      spyOn(input, 'focus');
      properties().focusFirst();

      expect(properties().getInputs()[0].field.label).toBe('Title');
      expect(input.focus).toHaveBeenCalled();
    });

    it('should only show icons in the toolbar if there is not enough space', () => {
      const shown = () => ['create', 'delete', 'settings'].map(name => button(name).getShow());
      editor._updateToolbar(1100);

      expect(shown()).toEqual(['icon', 'icon', 'icon']);
      expect(['create', 'delete', 'settings'].every(name => button(name).getToolTipText())).toBeTrue();
      editor._updateToolbar(1600);

      expect(shown()).toEqual(['both', 'both', 'both']);
    });

    it('should create new configs with a menu', async () => {
      const response = await fetch('/source/resource/demo/templates/visu_config_tile.xml');
      file.setContent(await response.text());
      editor._loadFile(file);
      await new Promise(resolve => {
        setTimeout(resolve, 100);
      });

      expect(find('header cv-menu')).not.toBeNull();
      expect(find('main > cv-page').getAttribute('id')).toBe('start');
      expect(editor._root.isValid()).toBeTrue();
      expect(editor._isActionEnabled('create')).toBeTrue();
    });
  });

  it('should change a feature with all its mappings in one step', async () => {
    const { Wizards, Features } = cv.ui.manager.editor.visual;
    const [, wizard] = await Wizards.getWizards();
    const xml = () => editor.getCurrentContent().replace(/>\s+</g, '><');
    const before = xml();
    const value = Object.assign(Features.getDefaults(wizard, editor._getXmlElement(node('a'))), {
      address: '1/2/3',
      condition: { type: 'not', value: '5' }
    });
    const widget = editor._getXmlElement(node('a'));
    editor.changeFeature(wizard, widget, value);

    expect(Features.read(wizard, widget)).toEqual(value);
    expect(xml()).toContain('<cv-mapping name="not-5" type="boolean">');
    expect(editor.getUnDos().length).toBe(1);
    const changed = xml();
    editor.undo();

    expect(xml()).toBe(before);
    editor.redo();

    expect(xml()).toBe(changed);
    editor.changeFeature(wizard, editor._getXmlElement(node('a')), null);

    expect(xml()).not.toContain('not-5');
    expect(Features.read(wizard, editor._getXmlElement(node('a')))).toBeNull();
    expect(editor.getUnDos().length).toBe(2);
    editor.undo();

    expect(xml()).toBe(changed);
  });

  it('should change the mapping and the styling of a widget in one step', async () => {
    const { Wizards, Features } = cv.ui.manager.editor.visual;
    const [wizard] = await Wizards.getWizards();
    const xml = () => editor.getCurrentContent().replace(/>\s+</g, '><');
    const create = source => new DOMParser().parseFromString(source, 'text/xml').documentElement;
    const change = references => {
      const widget = editor._getXmlElement(node('a'));
      const value = Object.assign(Features.read(wizard, widget), { address: '1/2/3' });
      Object.assign(value.references, references);
      editor.changeFeature(wizard, widget, value);
    };
    const before = xml();
    change({
      mapping: {
        name: 'Mine',
        node: create('<cv-mapping name="x"><entry value="0">Off</entry></cv-mapping>'),
        scope: 'new'
      },
      styling: {
        name: 'Mine',
        node: create('<cv-styling name="x"><entry value="0">red</entry></cv-styling>'),
        scope: 'new'
      }
    });

    expect(editor.getUnDos().length).toBe(1);
    expect(node('a').getAttribute('mapping')).toBe('Mine');
    expect(node('a').getAttribute('styling')).toBe('Mine');
    const added = xml();
    change({
      mapping: {
        name: 'Mine',
        node: create('<cv-mapping name="Mine"><entry value="0">Dark</entry></cv-mapping>'),
        scope: 'all'
      }
    });

    expect(editor.getUnDos().length).toBe(2);
    expect(xml()).toContain('<cv-mapping name="Mine"><entry value="0">Dark</entry></cv-mapping>');
    editor.undo();

    expect(xml()).toBe(added);
    editor.undo();

    expect(xml()).toBe(before);
  });

  it('should show the errors of the preview without blocking the editor', () => {
    const canvas = editor.getChildControl('canvas');
    const bar = editor.getChildControl('error-bar');
    const send = (topic, title, text, isActive = true) =>
      canvas.fireDataEvent('message', { topic, title, text, isActive });

    expect(bar.isVisible()).toBeFalse();
    send('cv.error.1', 'Broken', 'TypeError: x\nat y');
    // now with the mapped stack
    send('cv.error.1', 'Broken', 'TypeError: x\nat z');
    const message = () => '' + bar.getChildControl('message').getValue();

    expect(bar.isVisible()).toBeTrue();
    expect(message()).toBe('Broken: TypeError: x');
    expect(bar.getChildControl('text').isVisible()).toBeFalse();
    bar.getChildControl('details').execute();

    expect(bar.getChildControl('text').isVisible()).toBeTrue();
    expect(bar.getChildControl('text').getValue()).toBe('Broken\nTypeError: x\nat z');
    send('cv.client.connection', 'Connection', '');

    expect(message()).toContain('Connection');
    expect(message()).toContain('2');
    send('cv.client.connection', '', '', false);

    expect(message()).toBe('Broken: TypeError: x');
    bar.getChildControl('close').execute();

    expect(bar.isVisible()).toBeFalse();
    for (let i = 0; i < 30; i++) {
      send('cv.error.' + i, 'Error ' + i, '');
    }

    expect(message()).toContain('20');
    spyOn(editor, '_loadPreview').and.resolveTo();
    bar.getChildControl('reload').execute();

    expect(editor._loadPreview).toHaveBeenCalledTimes(1);
  });

  it('should still be usable when the preview cannot be written', async () => {
    spyOn(editor, 'error');
    spyOn(cv.ui.manager.snackbar.Controller, 'info');
    editor._writePreview.and.rejectWith(new Error('not writeable'));
    editor._workerWrapper.validateXmlConfig.and.resolveTo([{ line: 1, message: 'broken' }]);
    editor._loadFile(file);
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(editor.getChildControl('message').isVisible()).toBeFalse();
    expect(editor.getChildControl('body').isVisible()).toBeTrue();
    expect(editor.getChildControl('error-bar').isVisible()).toBeTrue();
    // loading the preview does not hide the errors of the config
    expect(cv.ui.manager.snackbar.Controller.info).toHaveBeenCalledTimes(1);
    select('b');
    editor.delete();

    expect(file.isModified()).toBeTrue();
  });

  describe('several files and unsaved changes', () => {
    let other;
    let requests;

    beforeEach(() => {
      other = new cv.ui.manager.model.FileItem('visu_config_other.xml', '/', null);
      other.set({ type: 'file', readable: true, writeable: true, content: CONFIG });
      requests = [];
      for (const method of ['updateSync', 'createSync']) {
        spyOn(editor._client, method).and.callFake((params, content, callback) =>
          requests.push({ method, params, content, finish: err => callback(err) })
        );
      }
      spyOn(cv.ui.manager.snackbar.Controller, 'info');
      spyOn(cv.ui.manager.snackbar.Controller, 'error');
    });

    afterEach(() => {
      other.dispose();
    });

    const open = async item => {
      editor.setFile(item);
      await new Promise(resolve => setTimeout(resolve, 20));
    };
    const typeSource = text => {
      const source = properties().getChildControl('source');
      source.setValue(text);
      source.fireDataEvent('input', text);
    };

    it('should keep the unsaved changes and the history while another file is shown', async () => {
      select('b');
      editor.delete();
      editor.move(node('c'), node('a'), 'before');
      editor.undo();
      await open(other);

      expect(order('g1')).toBe('abc');
      expect(editor.getUnDos().length).toBe(0);
      expect(other.isModified()).toBeFalse();
      expect(file.isModified()).toBeTrue();
      await open(file);

      expect(order('g1')).toBe('ac');
      expect(file.isModified()).toBeTrue();
      expect(previewContent).not.toContain('id="b"');
      editor.redo();

      expect(order('g1')).toBe('ca');
      editor.undo();
      editor.undo();

      expect(order('g1')).toBe('abc');
      expect(file.isModified()).toBeFalse();
    });

    it('should forget changes that have been discarded', async () => {
      select('b');
      editor.delete();
      file.resetModified();
      await open(other);
      await open(file);

      expect(order('g1')).toBe('abc');
      editor.delete();
      select('b');
      editor.delete();
      await open(other);
      file.resetModified();
      await open(file);

      expect(order('g1')).toBe('abc');
    });

    it('should save a file while another one is shown', async () => {
      select('b');
      editor.delete();
      const content = editor.getCurrentContent();
      await open(other);
      select('c');
      editor.delete();
      const saved = editor.saveFile(file);

      expect(requests[0].params.path).toBe(file.getFullPath());
      expect(requests[0].params.hash).toBe(cv.ui.manager.editor.AbstractXmlEditor.getHash(content));
      expect(requests[0].content).toBe(content);
      requests[0].finish();

      expect(await saved).toBeTrue();
      expect(file.isModified()).toBeFalse();
      expect(other.isModified()).toBeTrue();
      editor.undo();

      expect(other.isModified()).toBeFalse();
    });

    it('should not lose changes that are made while the file is saved', async () => {
      select('b');
      editor.delete();
      const content = editor.getCurrentContent();
      const messages = [];
      const listener = ev => messages.push(ev.getData().data);
      qx.event.message.Bus.subscribe(file.getBusTopic(), listener);
      const saved = editor.save();
      select('c');
      editor.delete();
      requests[0].finish();
      await saved;
      qx.event.message.Bus.unsubscribe(file.getBusTopic(), listener);

      expect(messages).toEqual([content]);
      expect(file.isModified()).toBeTrue();
      editor.undo();

      expect(file.isModified()).toBeFalse();
      editor.undo();

      expect(file.isModified()).toBeTrue();
      // the same when another file is shown before the response arrives
      editor.save();
      const last = editor.getCurrentContent();
      select('a');
      editor.delete();
      await open(other);
      requests[1].finish();

      expect(requests[1].content).toBe(last);
      expect(file.isModified()).toBeTrue();
      await open(file);

      expect(order('g1')).toBe('bc');
      editor.undo();

      expect(file.isModified()).toBeFalse();
    });

    it('should tell when a file could not be saved', async () => {
      select('b');
      editor.delete();
      const saved = editor.save();
      requests[0].finish('error');

      expect(await saved).toBeFalse();
      expect(file.isModified()).toBeTrue();
    });

    it('should have to save new files even without changes', async () => {
      file.set({ temporary: true, modified: true });
      select('b');
      editor.delete();
      editor.undo();

      expect(file.isModified()).toBeTrue();
      const saved = editor.save();

      expect(requests[0].method).toBe('createSync');
      requests[0].finish();
      await saved;

      expect(file.isTemporary()).toBeFalse();
      expect(file.isModified()).toBeFalse();
    });

    it('should treat XML that is not applied as unsaved change', async () => {
      select('a');
      properties().setMode('source');
      const original = editor.getElementSource(element('a'));
      typeSource('<cv-switch');

      expect(file.isModified()).toBeTrue();
      expect(editor.hasPendingInput(file)).toBeTrue();
      expect(await editor.applyPendingInput()).toBeFalse();
      expect(file.isModified()).toBeTrue();
      await open(other);

      expect(other.isModified()).toBeFalse();
      expect(editor.hasPendingInput(other)).toBeFalse();
      expect(editor.hasPendingInput(file)).toBeTrue();
      await open(file);

      expect(editor.getSelected()).toBe(element('a'));
      expect(properties().getChildControl('source').getValue()).toBe('<cv-switch');
      expect(await editor.applyPendingInput()).toBeFalse();
      typeSource(original);

      expect(await editor.applyPendingInput()).toBeTrue();
      expect(file.isModified()).toBeFalse();
      typeSource('<cv-switch');
      // discarded with the file
      file.resetModified();
      await open(other);

      expect(editor.hasPendingInput(file)).toBeFalse();
    });

    it('should apply the XML before something is undone', async () => {
      select('a');
      properties().setMode('source');
      const original = editor.getElementSource(element('a'));
      typeSource(original.replace('1/4/0', '1/4/7'));
      editor.handleAction('undo');
      await new Promise(resolve => setTimeout(resolve, 20));

      expect(node('a').textContent).toContain('1/4/0');
      expect(editor.getReDos().length).toBe(1);
      expect(file.isModified()).toBeFalse();
      typeSource('<cv-switch');
      editor.handleAction('redo');
      await new Promise(resolve => setTimeout(resolve, 20));

      expect(editor.getReDos().length).toBe(1);
      expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalledTimes(1);
      // the element with the invalid XML can still be deleted
      editor.handleAction('delete');

      expect(order('g1')).toBe('bc');
      expect(editor.hasPendingInput(file)).toBeFalse();
    });
  });

  it('should still be usable when the preview has failed', () => {
    const canvas = editor.getChildControl('canvas');
    spyOn(canvas, 'unload');
    canvas.fireEvent('failed');

    expect(canvas.unload).toHaveBeenCalledTimes(1);
    expect(editor.getChildControl('body').isVisible()).toBeTrue();
    expect(editor.getChildControl('message').isVisible()).toBeFalse();
    expect(editor.getChildControl('error-bar').isVisible()).toBeTrue();
    expect(editor.getChildControl('pages').isEnabled()).toBeTrue();
  });

  describe('features of a widget', () => {
    const properties = () => editor.getChildControl('properties');
    const features = () => properties().getChildControl('form').getChildren().filter(row => row.getUserData('feature'));

    beforeEach(async () => {
      properties().setWizards(await cv.ui.manager.editor.visual.Wizards.getWizards());
      editor.setSelected(editor._getXmlElement(node('a')));
    });

    it('should select a new popup, so that it can be filled', () => {
      const wizard = properties().getWizards().find(({ id }) => id === 'popup');
      const { Features } = cv.ui.manager.editor.visual;
      const content = new DOMParser().parseFromString(
        '<cv-info><cv-address slot="address" mode="read">1/4/0</cv-address></cv-info>',
        'text/xml'
      ).documentElement;
      const widget = editor.addTemplate({ element: 'cv-info', content, name: '' });
      const count = editor.getUnDos().length;
      const before = editor.getCurrentContent();
      const done = value =>
        editor.getChildControl('feature-wizard').fireDataEvent('done', { wizard, element: widget, value });
      done(Features.getDefaults(wizard, widget));

      expect(editor.getSelected().getNode()).toBe(widget.getNode().querySelector(':scope > cv-popup'));
      expect(editor.getUnDos().length).toBe(count + 1);
      editor.setSelected(widget);
      done(Object.assign(Features.read(wizard, widget), { options: { title: 'Other' } }));

      expect(editor.getSelected()).toBe(widget);
      expect(widget.getNode().querySelector(':scope > cv-popup').getAttribute('title')).toBe('Other');
      editor.undo();
      editor.undo();

      expect(editor.getCurrentContent()).toBe(before);
    });

    it('should replace the fields of the addresses for most users', () => {
      const has = id => !!properties().getInput(id);
      const titles = () =>
        properties().getChildControl('form').getChildren().filter(row => row instanceof qx.ui.basic.Label).length;

      expect(has('cv-address:address:0')).toBeFalse();
      expect(has('span:primaryLabel')).toBeTrue();
      const count = titles();
      properties().setAdvanced(true);

      expect(has('cv-address:address:0')).toBeTrue();
      expect(titles()).toBe(count + 1);
      properties().setAdvanced(false);
      // there is no wizard for these addresses
      const add = xml => {
        const content = new DOMParser().parseFromString(xml, 'text/xml').documentElement;
        editor.setSelected(editor.addTemplate({ element: content.nodeName, content, name: '' }));
      };
      add('<cv-shutter><cv-address slot="downAddress" mode="write">1/4/0</cv-address></cv-shutter>');

      expect(has('cv-address:downAddress:0')).toBeTrue();
      add('<cv-dimmer><cv-address slot="switchAddress">1/4/0</cv-address></cv-dimmer>');

      expect(has('cv-address:switchAddress:0')).toBeFalse();
      expect(has('cv-address:brightnessAddress:0')).toBeTrue();
      add('<cv-info/>');

      // the wizard is the only way to add it now
      expect(has('cv-address:address:0')).toBeFalse();
      expect(features().map(row => row.getUserData('feature'))).toEqual(['value']);
    });

    it('should be listed in the form', () => {
      const wizards = properties().getWizards();
      const opened = [];
      properties().addListener('openFeature', ev => opened.push(ev.getData().id));

      // that one is always there
      expect(features().map(row => row.getUserData('feature'))).toEqual(['value']);
      expect(features()[0].getChildren().length).toBe(1);
      const add = properties().getChildControl('form').getChildren().find(row => row.getUserData('add') === 'feature');
      add.getMenu().getChildren()[1].execute();

      expect(opened).toEqual(['lock']);
      editor.changeFeature(wizards[1], editor.getSelected(), {
        address: '1/2/3',
        transform: 'DPT:1.001',
        backend: '',
        condition: { type: 'inactive' },
        options: { target: 'show-hide' }
      });

      expect(features().map(row => row.getUserData('feature'))).toEqual(['value', 'visibility']);
      const [edit, remove] = features()[1].getChildren();

      expect(edit.getLabel()).toContain('1/2/3');
      edit.execute();

      expect(opened).toEqual(['lock', 'visibility']);
      remove.execute();

      expect(features().length).toBe(1);
      expect(editor.getUnDos().length).toBe(2);
    });

    it('should be configured in a wizard', () => {
      const [, wizard] = properties().getWizards();
      const dialog = editor.getChildControl('feature-wizard');
      spyOn(dialog, 'openWizard');
      editor.openFeature(wizard, editor.getSelected());

      expect(dialog.openWizard).toHaveBeenCalledOnceWith(wizard, editor.getSelected());
      const value = { address: '1/2/3', transform: '', backend: '', condition: { type: 'active' }, options: {} };
      dialog.fireDataEvent('done', { wizard, element: editor.getSelected(), value });

      expect(node('a').querySelector('[target="show-exclude"]').textContent).toBe('1/2/3');
      expect(editor.getUnDos().length).toBe(1);
    });

    it('should use a file of its own for the preview of the wizard', async () => {
      editor._writePreview.and.callThrough();
      const written = [];
      editor._client = { updateSync: ({ path }, content, callback) => {
        written.push([path, content]);
        callback(null);
      } };
      const url = await editor.getChildControl('feature-wizard').getConfigWriter()('<config/>');

      expect(written).toEqual([['visu_config_previewtemp_visual_widget.xml', '<config/>']]);
      expect(url).toContain('config=previewtemp_visual_widget&preview=1');
    });
  });
});
