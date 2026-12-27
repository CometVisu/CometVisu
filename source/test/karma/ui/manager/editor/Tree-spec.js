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

describe('testing the tree editor', () => {
  const CONFIG = `<?xml version="1.0" encoding="UTF-8"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="../visu_config_tile.xsd" version="1">
  <cv-meta>
    <cv-mapping name="OnOff"><entry value="0">O</entry></cv-mapping>
    <cv-mapping name="UpDown"><entry value="0">U</entry></cv-mapping>
  </cv-meta>
  <main>
    <cv-page id="start" name="Start">
      <cv-group id="g1" name="One" open="true">
        <cv-switch id="a"><cv-address slot="address">1/4/0</cv-address></cv-switch>
        <cv-switch id="b" mapping="OnOff" on-value="5"><cv-address slot="address">1/4/1</cv-address></cv-switch>
      </cv-group>
      <cv-group id="g2" name="Two"/>
    </cv-page>
  </main>
</config>`;

  let editor;
  let file;
  let schema;
  let forms;
  let elementForm;
  let appRoot;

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

  beforeEach(async () => {
    spyOn(cv.ui.manager.model.Schema, 'getInstance').and.resolveTo(schema);
    spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    // only exists when the manager is shown
    appRoot = new qx.ui.container.Composite(new qx.ui.layout.Canvas());
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    forms = [];
    elementForm = cv.ui.manager.form.ElementForm;
    // a form that is answered by the test
    cv.ui.manager.form.ElementForm = function (config) {
      const promise = new Promise(resolve => {
        this.answer = async data => {
          resolve(data);
          // the editor needs some promise callbacks to handle the answer
          await new Promise(done => {
            setTimeout(done, 0);
          });
        };
      });
      this.config = config;
      this.show = () => this;
      this.promise = () => promise;
      this.destroy = () => {};
      forms.push(this);
    };

    file = new cv.ui.manager.model.FileItem('visu_config_treetest.xml', '/', null);
    file.set({ type: 'file', readable: true, writeable: true, content: CONFIG });
    editor = new cv.ui.manager.editor.Tree();
    editor.setShowPreview(false);
    spyOn(editor._workerWrapper, 'open');
    spyOn(editor._workerWrapper, 'close');
    spyOn(editor._workerWrapper, 'contentChanged');
    spyOn(editor._workerWrapper, 'validateXmlConfig').and.resolveTo(true);
    const tree = editor.getChildControl('tree');
    const loaded = new Promise(resolve => {
      tree.addListenerOnce('changeModel', resolve);
    });
    editor.setFile(file);
    await loaded;
  });

  afterEach(function () {
    cv.ui.manager.form.ElementForm = elementForm;
    editor.destroy();
    file.dispose();
    this.flushDisposeQueue();
    appRoot.destroy();
  });

  const root = () => editor.getChildControl('tree').getModel();
  const find = (id, parent = root()) => {
    if (parent.isElement() && parent.getNode().getAttribute('id') === id) {
      return parent;
    }
    parent.load();
    for (const child of parent.getChildren().toArray()) {
      const found = find(id, child);
      if (found) {
        return found;
      }
    }
    return null;
  };
  const order = id =>
    Array.from(find(id).getNode().children)
      .map(child => child.getAttribute('id') || '?')
      .join('');
  const values = options => options.map(option => option.value);

  it('should only allow to drop an element at positions with the right order', () => {
    const { NONE, BEFORE, AFTER } = cv.ui.manager.editor.Tree.Allowed;
    const sorting = { layout: '0', label: '1', address: 2, icon: '1.1' };
    const getPositions = (element, target, depth) => editor._getAllowedPositions(sorting, element, target, depth);

    expect(getPositions('label', 'label')).toBe(BEFORE | AFTER);
    expect(getPositions('label', 'layout')).toBe(AFTER);
    expect(getPositions('label', 'address')).toBe(BEFORE);
    expect(getPositions('layout', 'address')).toBe(NONE);
    expect(getPositions('icon', 'label', 2)).toBe(BEFORE | AFTER);
    expect(editor._getAllowedPositions(null, 'label', 'layout')).toBe(NONE);
  });

  it('should find elements by their tag and their name', () => {
    const getSelected = () => editor.getSelected() && editor.getSelected().getNode().getAttribute('id');
    const search = text => editor._onSearch({ getData: () => text });
    // too short
    search('cv');

    expect(getSelected()).toBeNull();
    search('cv-switch');

    expect(getSelected()).toBe('a');
    editor._showNextResult();

    expect(getSelected()).toBe('b');
    // there is no other one
    editor._showNextResult();

    expect(getSelected()).toBe('b');
    editor._showPreviousResult();

    expect(getSelected()).toBe('a');
    search('Two');

    expect(getSelected()).toBe('g2');
  });

  it('should open the form of an element that is found by a selector', async () => {
    expect(await editor.openByQuerySelector('#missing', true)).toBeFalse();
    expect(await editor.openByQuerySelector('#b')).toBeTrue();
    expect(forms.length).toBe(0);
    expect(await editor.openByQuerySelector('#b', true)).toBeTrue();
    expect(editor.getSelected()).toBe(find('b'));
    expect(forms[0].config.formData.mapping.value).toBe('OnOff');
  });

  it('should handle the actions of the context menu', () => {
    const run = (action, element) => editor._onContextMenuAction({ getData: () => ({ action, element }) });
    run('edit', find('a'));

    expect(forms.length).toBe(1);
    forms[0].answer(null);
    run('create', find('g2'));

    expect(values(forms[1].config.formData.type.options)).toContain('cv-switch');
    forms[1].answer(null);
    run('delete', find('b'));

    expect(order('g1')).toBe('a');
  });

  it('should create the form for the attributes of an element', () => {
    editor.setSelected(find('b'));
    editor._onEdit();

    expect(forms.length).toBe(1);
    const { formData } = forms[0].config;

    // text
    expect(formData['on-value'].type).toBe('TextField');
    expect(formData['on-value'].value).toBe('5');
    expect(formData['on-value'].enabled).toBeTrue();
    // values from the config itself, with an entry to remove the value
    expect(formData.mapping.type).toBe('SelectBox');
    expect(formData.mapping.value).toBe('OnOff');
    expect(values(formData.mapping.options)).toEqual(['', 'OnOff', 'UpDown']);
    expect(formData.mapping.placeholder).toBeUndefined();

    // boolean
    editor._onEdit(null, find('g1'));

    expect(forms[1].config.formData.open.type).toBe('CheckBox');
    expect(forms[1].config.formData.open.value).toBeTrue();
  });

  it('should only show expert attributes in expert mode', () => {
    const element = find('a');
    const allowed = element.getSchemaElement().getAllowedAttributes();
    const expert = Object.keys(allowed).filter(name => allowed[name].getAppinfo().includes('level:expert'));
    const other = Object.keys(allowed).filter(name => !expert.includes(name));

    expect(expert.length).toBeGreaterThan(0);

    editor._onEdit(null, element);
    editor.setExpert(true);
    editor._onEdit(null, element);

    expect(Object.keys(forms[0].config.formData).sort()).toEqual(other.sort());
    expect(Object.keys(forms[1].config.formData).sort()).toEqual(Object.keys(allowed).sort());
  });

  it('should change attributes and undo that', async () => {
    editor._onEdit(null, find('b'));
    await forms[0].answer({ mapping: 'UpDown' });

    expect(find('b').getAttribute('mapping')).toBe('UpDown');
    expect(file.isModified()).toBeTrue();
    expect(editor.getUnDos().length).toBe(1);

    editor.handleAction('undo');

    expect(find('b').getAttribute('mapping')).toBe('OnOff');
    expect(editor.getUnDos().length).toBe(0);
    expect(editor.getReDos().length).toBe(1);

    editor.handleAction('redo');

    expect(find('b').getAttribute('mapping')).toBe('UpDown');

    editor.handleAction('undo');
    editor._onEdit(null, find('a'));
    await forms[1].answer({ mapping: 'UpDown' });

    // a new change makes the old ones obsolete
    expect(editor.getReDos().length).toBe(0);
  });

  it('should not undo anything while a form is open', async () => {
    editor.setSelected(find('b'));
    editor._onDelete();
    editor._onEdit(null, find('a'));
    editor.handleAction('undo');

    expect(order('g1')).toBe('a');

    await forms[0].answer(null);
    editor.handleAction('undo');

    expect(order('g1')).toBe('ab');
  });

  it('should not edit read-only files', () => {
    file.setWriteable(false);

    expect(editor._onEdit(null, find('a'))).toBeNull();
    expect(forms.length).toBe(0);
  });

  it('should create elements at the chosen position', async () => {
    for (const [target, position, expected] of [
      ['a', 'before', '?ab'],
      ['a', 'after', 'a?b'],
      ['g1', 'inside', 'ab?'],
      ['g1', 'first-child', '?ab']
    ]) {
      forms = [];
      editor._onCreate(find(target), position);

      expect(values(forms[0].config.formData.type.options)).toContain('cv-switch');
      await forms[0].answer({ type: 'cv-switch' });

      // nothing is added before the attributes are confirmed
      expect(order('g1')).toBe('ab');
      expect(forms[1].config.formData.mapping).toBeDefined();
      await forms[1].answer({ mapping: 'UpDown' });

      expect(order('g1')).withContext(position).toBe(expected);
      expect(editor.getSelected().getNode()).toBe(find('g1').getNode().querySelector('[mapping=UpDown]'));
      while (editor.getUnDos().length > 0) {
        editor.undo();
      }

      expect(order('g1')).toBe('ab');
    }
  });

  it('should not create an element when a form is cancelled', async () => {
    editor._onCreate(find('g1'), 'inside');
    await forms[0].answer(null);

    expect(forms.length).toBe(1);

    editor._onCreate(find('g1'), 'inside');
    await forms[1].answer({ type: 'cv-switch' });
    await forms[2].answer(null);

    expect(order('g1')).toBe('ab');
    expect(file.isModified()).toBeFalse();
  });

  it('should cut, copy and paste', () => {
    editor.setSelected(find('a'));
    editor.handleAction('copy');

    expect(navigator.clipboard.writeText.calls.mostRecent().args[0]).toContain('<cv-switch');

    editor.setSelected(find('g2'));
    editor.handleAction('paste');

    expect(order('g1')).toBe('ab');
    expect(find('g2').getNode().children.length).toBe(1);
    expect(editor.getClipboard()).toBeNull();

    editor.setSelected(find('b'));
    editor.handleAction('cut');

    expect(order('g1')).toBe('a');

    editor.setSelected(find('g2'));
    editor.handleAction('paste');

    expect(find('g2').getNode().children.length).toBe(2);
    expect(find('g2').getNode().children[1].getAttribute('id')).toBe('b');
  });

  it('should maintain the state of the toolbar buttons', () => {
    const undo = new qx.ui.form.Button();
    const redo = new qx.ui.form.Button();
    const copy = new qx.ui.form.Button();
    const paste = new qx.ui.form.Button();
    const buttons = { undo, redo, copy, paste };
    const states = () =>
      Object.keys(buttons)
        .filter(name => buttons[name].isEnabled())
        .join();
    Object.keys(buttons).forEach(name => editor.configureButton(name, buttons[name]));

    expect(states()).toBe('');

    editor.setSelected(find('b'));

    expect(states()).toBe('copy');

    editor._onDelete();

    expect(undo.isEnabled()).toBeTrue();
    expect(redo.isEnabled()).toBeFalse();
    expect(String(undo.getToolTipText())).toContain(editor.getUnDos().getItem(0).getTitle());

    editor.undo();

    expect(undo.isEnabled()).toBeFalse();
    expect(redo.isEnabled()).toBeTrue();

    editor.setClipboard(find('a').clone());

    expect(paste.isEnabled()).toBeTrue();

    Object.keys(buttons).forEach(name => editor.unConfigureButton(name, buttons[name]));

    expect(undo.isEnabled()).toBeFalse();
    editor.redo();

    // not connected anymore
    expect(undo.isEnabled()).toBeFalse();
    Object.values(buttons).forEach(button => button.destroy());
  });

  it('should clear the history when the file has been saved', () => {
    editor.setSelected(find('b'));
    editor._onDelete();
    editor._onSaved();

    expect(editor.getUnDos().length).toBe(0);
    expect(editor.getReDos().length).toBe(0);
  });

  describe('with several files', () => {
    let other;
    let requests;

    beforeEach(() => {
      other = new cv.ui.manager.model.FileItem('visu_config_treeother.xml', '/', null);
      // the same content must not be a problem
      other.set({ type: 'file', readable: true, writeable: true, content: CONFIG });
      requests = [];
      spyOn(editor._client, 'updateSync').and.callFake((params, content, callback) =>
        requests.push({ params, content, finish: err => callback.call(editor, err) })
      );
      spyOn(cv.ui.manager.snackbar.Controller, 'info');
    });

    afterEach(() => {
      other.dispose();
    });

    const open = async item => {
      editor.setFile(item);
      await new Promise(resolve => setTimeout(resolve, 20));
    };
    const remove = id => {
      editor.setSelected(find(id));
      editor._onDelete();
    };

    it('should keep the unsaved changes and the history while another file is shown', async () => {
      remove('b');
      remove('a');
      editor.undo();
      const group = find('g1');
      editor.getChildControl('tree').openNodeAndParents(find('a'));
      editor.getChildControl('tree').setSelection([group]);

      expect(order('g1')).toBe('a');
      await open(other);

      expect(order('g1')).toBe('ab');
      expect(other.isModified()).toBeFalse();
      // the history belongs to the other file
      expect(editor.getUnDos().length).toBe(0);
      expect(editor.getReDos().length).toBe(0);
      await open(file);

      expect(order('g1')).toBe('a');
      expect(file.isModified()).toBeTrue();
      expect(find('g1')).toBe(group);
      expect(editor.getSelected()).toBe(group);
      expect(editor.getChildControl('tree').isNodeOpen(group)).toBeTrue();
      editor.redo();

      expect(order('g1')).toBe('');
      editor.undo();
      editor.undo();

      expect(order('g1')).toBe('ab');
      expect(file.isModified()).toBeFalse();
      expect(other.isModified()).toBeFalse();
    });

    it('should not mix the changes of the files', async () => {
      remove('b');
      // removed elements cannot be highlighted in the preview
      spyOn(editor, '_updateHighlightWidget').and.callFake(() => {
        expect(editor.getSelected()).toBeNull();
      });
      await open(other);
      await open(file);
      await open(other);
      editor._updateHighlightWidget.and.stub();
      remove('a');
      editor.undo();

      expect(other.isModified()).toBeFalse();
      expect(file.isModified()).toBeTrue();
    });

    it('should keep a pasted element when cutting it is undone in the other file', async () => {
      editor.setSelected(find('b'));
      editor._onCut();
      await open(other);
      editor.setSelected(find('g2'));
      editor._onPaste();

      expect(order('g2')).toBe('b');
      await open(file);
      editor.undo();

      expect(order('g1')).toBe('ab');
      expect(file.isModified()).toBeFalse();
      await open(other);

      expect(order('g2')).toBe('b');
      expect(find('g2').getChildren().length).toBe(1);
      editor.undo();

      expect(order('g2')).toBe('');
      expect(other.isModified()).toBeFalse();
    });

    it('should forget changes that have been discarded', async () => {
      remove('b');
      file.resetModified();
      await open(other);
      await open(file);

      expect(order('g1')).toBe('ab');
      expect(editor.getUnDos().length).toBe(0);
      remove('b');
      await open(other);
      file.resetModified();
      await open(file);

      expect(order('g1')).toBe('ab');
      expect(file.isModified()).toBeFalse();
    });

    it('should save a file while another one is shown', async () => {
      remove('b');
      const content = editor.getCurrentContent();
      await open(other);
      remove('a');
      const saved = editor.saveFile(file);

      expect(requests.length).toBe(1);
      expect(requests[0].params.path).toBe(file.getFullPath());
      expect(requests[0].params.hash).toBe(cv.ui.manager.editor.AbstractXmlEditor.getHash(content));
      expect(requests[0].content).toBe(content);
      requests[0].finish();

      expect(await saved).toBeTrue();
      expect(file.isModified()).toBeFalse();
      expect(other.isModified()).toBeTrue();
      expect(order('g1')).toBe('b');
      expect(editor.getUnDos().length).toBe(1);
    });

    it('should not show the content of a file that is not selected anymore', async () => {
      const { validateXmlConfig } = editor._workerWrapper;
      let validated;
      other.setContent(CONFIG.replace('id="g1"', 'id="g3"'));
      validateXmlConfig.and.returnValue(new Promise(resolve => (validated = resolve)));
      editor.setFile(other);
      validateXmlConfig.and.resolveTo(true);
      await open(file);
      validated(true);
      await new Promise(resolve => setTimeout(resolve, 20));

      expect(find('g1')).not.toBeNull();
      expect(find('g3')).toBeNull();
      // the same with the response of the server
      let respond;
      other.setContent(null);
      spyOn(editor._client, 'readSync').and.callFake((params, callback) => (respond = callback.bind(editor)));
      editor.setFile(other);
      await open(file);
      respond(null, CONFIG.replace('id="g1"', 'id="g3"'));
      await new Promise(resolve => setTimeout(resolve, 20));

      expect(find('g1')).not.toBeNull();
      expect(find('g3')).toBeNull();
    });

    it('should have to save new files even if all changes are undone', () => {
      file.set({ temporary: true, modified: true });
      remove('b');
      editor.undo();

      expect(file.isModified()).toBeTrue();
    });

    it('should be possible to add elements after another file has been shown', async () => {
      await open(other);

      expect(editor.getChildControl('add-button').isEnabled()).toBeTrue();
      remove('b');
      await open(file);
      await open(other);

      expect(editor.getChildControl('add-button').isEnabled()).toBeTrue();
    });
  });
});
