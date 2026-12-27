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
  // state of the current drag session
  let dragged;
  let cursor;
  let UiEvent;

  beforeAll(async () => {
    // the events of the framework cannot be used without real user interactions
    UiEvent =
      qx.Class.getByName('cv.test.UiEvent') ||
      qx.Class.define('cv.test.UiEvent', {
        extend: qx.event.type.Drag,
        members: {
          init(data) {
            qx.event.type.Event.prototype.init.call(this, false, true);
            this._native = { pointerType: data.pointerType || 'mouse' };
            this.data = data;
            return this;
          },
          stopPropagation() {},
          getDragTarget() {
            return this.data.target;
          },
          getTarget() {
            return this.data.target;
          },
          getDocumentLeft: () => 100,
          getDocumentTop() {
            return this.data.y;
          },
          getManager() {
            return this.data.session.manager;
          },
          getCurrentAction() {
            return this.data.session.action;
          },
          addAction(action) {
            this.data.session.actions.push(action);
          },
          addType(type) {
            this.data.session.types.push(type);
          },
          supportsType(type) {
            return this.data.session.types.includes(type);
          },
          addData(type, value) {
            this.data.session.data[type] = value;
          },
          getData(type) {
            return this.data.session.data[type];
          }
        }
      });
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
    spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    // only exists when the manager is shown
    appRoot = this.createManagerRoot();
    appRoot.setGlobalCursor = () => {};
    appRoot.resetGlobalCursor = () => {};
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

  it('should not lose a mapping that does not exist', () => {
    find('b').getNode().setAttribute('mapping', 'Unknown');
    editor._onEdit(null, find('b'));
    const { mapping } = forms[0].config.formData;

    expect(mapping.value).toBe('Unknown');
    expect(values(mapping.options)).toEqual(['', 'OnOff', 'UpDown', 'Unknown']);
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

  it('should only offer elements that are allowed at the position', async () => {
    const offered = async (target, position) => {
      forms = [];
      editor._onCreate(target, position);
      if (forms.length === 0) {
        return [];
      }
      const { type } = forms[0].config.formData;
      await forms[0].answer(null);
      return type ? values(type.options).filter(name => !name.startsWith('#')) : [];
    };
    const [meta, main] = root().getChildren().toArray();

    expect(await offered(main, 'inside')).toContain('cv-page');
    editor._onDelete(null, meta);

    // everything that is before the first element
    expect(await offered(main, 'before')).toEqual(['cv-meta', 'header']);
    expect(await offered(root(), 'first-child')).toEqual(['cv-meta', 'header']);
    editor.undo();
    forms = [];
    // only one is possible, it does not need to be chosen
    editor._onCreate(main, 'before', 'header');
    await new Promise(resolve => {
      setTimeout(resolve, 0);
    });

    expect('' + forms[0].config.caption).toContain('header');
    await forms[0].answer({});

    expect(Array.from(root().getNode().children).map(node => node.nodeName)).toEqual(['cv-meta', 'header', 'main']);
    forms = [];
    editor._onCreate(main, 'before', 'cv-meta');

    expect(forms.length).toBe(0);
  });

  it('should handle special contents', async () => {
    const special = new cv.ui.manager.model.FileItem('visu_config_special.xml', '/', null);
    special.set({
      type: 'file',
      readable: true,
      writeable: true,
      content: CONFIG.replace(
        '<cv-mapping name="UpDown"><entry value="0">U</entry></cv-mapping>',
        '<cv-mapping name="UpDown"><formula>y = x &lt; 1</formula></cv-mapping>'
      ).replace('open="true"', 'open="1"')
    });
    const loaded = new Promise(resolve => {
      editor.getChildControl('tree').addListenerOnce('changeModel', () => {
        if (root()) {
          resolve();
        } else {
          editor.getChildControl('tree').addListenerOnce('changeModel', resolve);
        }
      });
    });
    editor.setFile(special);
    await loaded;
    // the other way to write a boolean
    editor._onEdit(null, find('g1'));

    expect(forms[0].config.formData.open.value).toBeTrue();
    await forms[0].answer(null);
    const formulaNode = root().getNode().querySelector('formula');
    find('g1');
    const text = formulaNode.$$widget.getChildren().getItem(0);
    editor._onEdit(null, text);

    expect(forms[1].config.formData['#cdata-section'].type).toBe('SourceEditor');
    expect(forms[1].config.formData['#cdata-section'].language).toBe('javascript');
    expect(forms[1].config.formData['#cdata-section'].value).toBe('y = x < 1');
    await forms[1].answer(null);

    // looking at it is no change
    expect(formulaNode.innerHTML).toBe('y = x &lt; 1');
    editor._onEdit(null, text);
    await forms[2].answer({ '#cdata-section': 'y = x < 2' });

    expect(formulaNode.innerHTML).toBe('<![CDATA[y = x < 2]]>');
    expect(special.isModified()).toBeTrue();
    editor.undo();

    expect(formulaNode.textContent).toBe('y = x < 1');
    editor.setFile(file);
    special.dispose();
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

  describe('drag and drop', () => {
    let items;
    let pointed;
    let messages;

    const tree = () => editor.getChildControl('tree');
    const HEIGHT = 20;

    // the row of an element, they are 20px high
    const item = element => {
      let row = items.find(other => other.getModel() === element);
      if (!row) {
        row = new cv.ui.manager.tree.VirtualElementItem();
        row.setModel(element);
        const top = items.length * HEIGHT;
        row.getContentLocation = () => ({ left: 0, right: 200, top, bottom: top + HEIGHT });
        row.getBounds = () => ({ left: 0, top, width: 200, height: HEIGHT });
        items.push(row);
      }
      return row;
    };

    /**
     * Fire a drag event
     * @param type {String}
     * @param data {Map?} target and position (y) of the pointer
     * @param source {qx.ui.core.Widget?}
     * @return {Boolean} false if the default has been prevented
     */
    const fire = (type, data = {}, source = tree()) => source.fireNonBubblingEvent(type, UiEvent, [{ session: dragged, ...data }]);

    beforeEach(() => {
      items = [];
      pointed = null;
      messages = [];
      dragged = { action: 'move', actions: [], types: [], data: {}, manager: { getCursor: () => cursor } };
      // nothing is rendered
      spyOn(editor.getChildControl('drag-indicator'), 'setDomPosition');
      spyOn(tree().getPane(), 'getContentLocation').and.returnValue({ left: 0, right: 200, top: 0, bottom: 500 });
      const states = new Set();
      let action = 'move';
      cursor = {
        hasState: state => states.has(state),
        addState: state => states.add(state),
        removeState: state => states.delete(state),
        getAction: () => action,
        setAction: value => (action = value),
        resetAction: () => (action = null),
        moveTo: () => {},
        placeToPointer: () => {}
      };
      spyOn(qx.ui.core.DragDropCursor, 'getInstance').and.returnValue(cursor);
      spyOn(cv.ui.manager.snackbar.Controller, 'info').and.callFake(message => messages.push('' + message));
      spyOn(document, 'elementFromPoint').and.returnValue(document.body);
      const { getWidgetByElement } = qx.ui.core.Widget;
      spyOn(qx.ui.core.Widget, 'getWidgetByElement').and.callFake(element =>
        element === document.body ? pointed : getWidgetByElement.call(qx.ui.core.Widget, element)
      );
    });

    afterEach(() => items.forEach(row => row.destroy()));

    /**
     * Drag something over an element
     * @param target {cv.ui.manager.model.XmlElement}
     * @param offset {Number} position of the pointer inside of the row
     * @return {Boolean} true if it is accepted
     */
    const over = (target, offset, source) => {
      const row = item(target);
      const accepted = fire('dragover', { target: row });
      pointed = row;
      fire('drag', { y: row.getBounds().top + offset }, source);
      return accepted;
    };
    const start = element => fire('dragstart', { target: item(element) });
    const TOP = 2;
    const MIDDLE = 10;
    const BOTTOM = 18;

    /**
     * @param element {String} ID of the element
     * @param target {String} ID of the element where it is dropped
     * @param offset {Number}
     * @param action {String?}
     */
    const drop = (element, target, offset, action = 'move') => {
      start(find(element));
      dragged.action = action;
      const accepted = over(find(target), offset);
      if (accepted) {
        fire('drop');
      }
      fire('dragend');
      return accepted;
    };

    it('should move an element', () => {
      expect(drop('a', 'b', BOTTOM)).toBeTrue();
      expect(order('g1')).toBe('ba');
      expect(drop('a', 'b', TOP)).toBeTrue();
      expect(order('g1')).toBe('ab');
      expect(drop('a', 'g2', MIDDLE)).toBeTrue();
      expect([order('g1'), order('g2')]).toEqual(['b', 'a']);
      expect(messages.length).toBe(3);
      expect(messages[0]).toContain(find('b').getDisplayName());
      editor.undo();
      editor.undo();
      editor.undo();

      expect([order('g1'), order('g2')]).toEqual(['ab', '']);
    });

    it('should copy an element', () => {
      drop('b', 'a', TOP, 'copy');

      expect(order('g1')).toBe('bab');
      drop('b', 'a', BOTTOM, 'copy');

      expect(order('g1')).toBe('babb');
      drop('b', 'g2', MIDDLE, 'copy');

      expect(order('g2')).toBe('b');
      expect(messages.length).toBe(3);
    });

    it('should use the first position in an opened element', () => {
      find('g1').setOpen(true);
      drop('b', 'g1', BOTTOM);

      expect(order('g1')).toBe('ba');
      drop('a', 'g1', MIDDLE);

      expect(order('g1')).toBe('ab');
      drop('b', 'g1', MIDDLE, 'copy');

      expect(order('g1')).toBe('bab');
    });

    it('should also move an element into an opened one without children', () => {
      find('g2').setOpen(true);
      drop('b', 'g2', MIDDLE);

      expect([order('g1'), order('g2')]).toEqual(['a', 'b']);
      find('g1').setOpen(true);
      drop('a', 'g2', MIDDLE);
      drop('a', 'g1', MIDDLE, 'copy');

      expect([order('g1'), order('g2')]).toEqual(['a', 'ab']);
    });

    it('should not accept invalid positions', () => {
      expect(drop('g1', 'a', TOP)).toBeFalse();
      expect(drop('g1', 'g1', MIDDLE)).toBeFalse();
      // the position in an opened element does not fit
      expect(order('g1')).toBe('ab');
      expect(order('start')).toBe('g1g2');
      start(find('b'));

      expect(fire('dragover', { target: item(find('a')) })).toBeTrue();
      dragged.types = [];

      expect(fire('dragover', { target: item(find('a')) })).toBeFalse();
    });

    it('should not drag elements that cannot be moved', () => {
      const element = find('a');
      element.setEditable(false);

      expect(start(element)).toBeFalse();
      expect(element.isDragging()).toBeFalse();
      expect(editor.isDragging()).toBeFalse();
      element.setEditable(true);
      start(element);

      expect(element.isDragging()).toBeTrue();
      expect(editor.isDragging()).toBeTrue();
      expect(dragged.actions).toEqual(['copy', 'move']);
      fire('dragend');

      expect(element.isDragging()).toBeFalse();
      expect(editor.isDragging()).toBeFalse();
    });

    it('should open an element after a while', () => {
      const once = spyOn(qx.event.Timer, 'once').and.returnValue({ stop: () => {} });
      const openNode = spyOn(tree(), 'openNode');
      start(find('a'));
      over(find('g2'), MIDDLE);
      over(find('g2'), MIDDLE);

      expect(once).toHaveBeenCalledTimes(1);
      const [callback, context, time] = once.calls.mostRecent().args;

      expect(time).toBe(1000);
      callback.call(context);

      expect(openNode).toHaveBeenCalledOnceWith(find('g2'));
      fire('dragleave');
      over(find('g2'), MIDDLE);

      expect(once).toHaveBeenCalledTimes(2);
      fire('dragend');
    });

    it('should show that nothing can be dropped', () => {
      const element = find('a');
      element.getParent();
      start(find('g1'));
      over(find('a'), TOP);

      expect(cursor.getAction()).toBeNull();
      over(find('g2'), BOTTOM);

      expect(cursor.getAction()).toBe('move');
      fire('drag', { y: 10, pointerType: 'touch' });

      expect(cursor.hasState('touch')).toBeTrue();
      fire('dragend');

      expect(cursor.hasState('touch')).toBeFalse();
    });

    describe('of a new element', () => {
      const button = () => editor.getChildControl('add-button');
      const dropNew = (target, offset) => {
        fire('dragstart', { target: button() }, button());
        dragged.action = 'copy';
        const accepted = over(target, offset, button());
        if (accepted) {
          fire('drop');
        }
        fire('dragend', {}, button());
        return accepted;
      };

      beforeEach(() => spyOn(editor, '_onCreate'));

      it('should create it at the position', () => {
        [[TOP, 'before'], [BOTTOM, 'after'], [MIDDLE, 'inside']].forEach(([offset, position]) => {
          dropNew(find('g2'), offset);

          expect(editor._onCreate.calls.mostRecent().args).toEqual([find('g2'), position]);
        });
        find('g1').setOpen(true);
        dropNew(find('g1'), MIDDLE);

        expect(editor._onCreate.calls.mostRecent().args).toEqual([find('g1'), 'first-child']);
      });

      it('should not use the last position when nothing can be added', () => {
        dropNew(find('g2'), TOP);
        editor._onCreate.calls.reset();
        const target = find('a');
        spyOn(target.getParent(), 'getAddableChildren').and.returnValue([]);
        spyOn(target.getSchemaElement(), 'getAllowedElements').and.returnValue({});
        fire('dragstart', { target: button() }, button());
        over(find('g2'), TOP, button());

        expect(over(target, TOP, button())).toBeFalse();
        fire('dragend', {}, button());
      });

      it('should create it behind the last element', () => {
        const last = item(find('g2'));
        const { bottom } = last.getContentLocation();
        const [layer] = tree().getPane().getLayers();
        spyOn(layer, 'getContentLocation').and.returnValue({ left: 0, right: 200, top: 0, bottom });
        fire('dragstart', { target: button() }, button());
        dragged.action = 'copy';
        pointed = last;
        // the button is below the tree
        expect(fire('dragover', { target: tree(), y: bottom + 30 })).toBeFalse();
        expect(fire('dragover', { target: tree(), y: bottom + 10 })).toBeTrue();
        pointed = tree().getPane();
        fire('drag', { y: bottom + 10 }, button());
        fire('drop');

        expect(editor._onCreate).toHaveBeenCalledOnceWith(find('g2'), 'after');
        fire('dragend', {}, button());
      });

      it('should create it inside of the selected element without dragging', () => {
        const alert = spyOn(qxl.dialog.Dialog, 'alert');
        editor.resetSelected();
        button().fireEvent('tap');

        expect(alert).toHaveBeenCalledTimes(1);
        editor.setSelected(find('g2'));
        button().fireEvent('tap');

        expect(editor._onCreate).toHaveBeenCalledOnceWith(find('g2'), 'inside');
      });
    });
  });

  describe('an invalid config', () => {
    let dialog;
    let invalid;

    beforeEach(async () => {
      spyOn(cv.ui.manager.dialog, 'ValidationError').and.callFake(function (shownFile, content, errors) {
        this.errors = errors;
        this.addListener = (type, callback) => (this.answer = action => callback({ getData: () => action }));
        ['show', 'hide', 'destroy'].forEach(name => (this[name] = jasmine.createSpy(name)));
        dialog = this;
      });
      spyOn(cv.ui.manager.Main, 'getInstance').and.returnValue({ closeFile: jasmine.createSpy('closeFile') });
      invalid = new cv.ui.manager.model.FileItem('visu_config_invalid.xml', '/', null);
      invalid.set({
        type: 'file',
        readable: true,
        writeable: true,
        content: CONFIG.replace('<cv-switch id="b"', '<!-- comment --><cv-switch id="b"')
      });
      editor._workerWrapper.validateXmlConfig.and.resolveTo([
        // the paths ignore comments
        { path: '/config[1]/main[0]/cv-page[0]/cv-group[1]' },
        { path: '/config[7]/main[0]' },
        { path: '/config/main' },
        { path: '' }
      ]);
      editor.setFile(invalid);
      await new Promise(resolve => {
        setTimeout(resolve, 0);
      });
    });

    afterEach(() => {
      editor.setFile(file);
      invalid.dispose();
    });

    it('should show the errors', async () => {
      spyOn(editor, 'error');

      expect(dialog.show).toHaveBeenCalledTimes(1);
      expect(root()).toBeNull();
      dialog.answer('proceed');
      await new Promise(resolve => {
        setTimeout(resolve, 20);
      });

      expect(dialog.destroy).toHaveBeenCalledTimes(1);
      expect(find('b').isValid()).toBeFalse();
      expect(find('a').isValid()).toBeTrue();
      expect(editor.getChildControl('tree').isNodeOpen(find('g1'))).toBeTrue();
    });

    it('should not be opened when it is canceled', () => {
      dialog.answer('cancel');

      expect(cv.ui.manager.Main.getInstance().closeFile).toHaveBeenCalledOnceWith(invalid);
      expect(root()).toBeNull();
    });

    it('should be opened in the text editor', () => {
      const opened = [];
      qx.event.message.Bus.subscribe('cv.manager.openWith', ev => opened.push(ev.getData()));
      dialog.answer('open-source');

      expect(cv.ui.manager.Main.getInstance().closeFile).toHaveBeenCalledOnceWith(invalid);
      expect(opened.length).toBe(1);
      expect(opened[0].file).toBe(invalid.getFullPath());
      expect(opened[0].handler).toBe('cv.ui.manager.editor.Source');
    });
  });

  describe('preview', () => {
    let preview;
    let previewFile;
    let oldRoot;
    let error;

    beforeEach(() => {
      oldRoot = cv.ui.manager.model.FileItem.ROOT;
      const folder = new cv.ui.manager.model.FileItem('.', null, null).set({ type: 'dir', loaded: true, writeable: true });
      previewFile = new cv.ui.manager.model.FileItem('visu_config_previewtemp.xml', '/', folder);
      previewFile.set({ type: 'file', writeable: true });
      folder.getChildren().push(previewFile);
      cv.ui.manager.model.FileItem.ROOT = folder;
      preview = editor.getChildControl('preview');
      let shown = null;
      spyOn(preview, 'getFile').and.callFake(() => shown);
      spyOn(preview, 'setFile').and.callFake(value => (shown = value));
      spyOn(preview, 'openPage');
      spyOn(preview, 'setHighlightWidget');
      error = null;
      ['createSync', 'updateSync'].forEach(name =>
        spyOn(editor._client, name).and.callFake((params, content, callback, context) => callback.call(context, error))
      );
      spyOn(cv.ui.manager.snackbar.Controller, 'error');
      spyOn(qx.bom.Viewport, 'getWidth').and.returnValue(1000);
    });

    afterEach(() => {
      editor.setShowPreview(false);
      cv.ui.manager.model.FileItem.ROOT = oldRoot;
      previewFile.dispose();
    });

    it('should show the current content', () => {
      const { updateSync, createSync } = editor._client;
      const changes = [];
      qx.event.message.Bus.subscribe(previewFile.getBusTopic(), ev => changes.push(ev.getData()));
      editor.setShowPreview(true);

      expect(preview.setFile).toHaveBeenCalledOnceWith(previewFile);
      expect(updateSync).toHaveBeenCalledTimes(1);
      expect(updateSync.calls.mostRecent().args[0]).toEqual({ path: previewFile.getFullPath(), hash: 'ignore' });
      expect(updateSync.calls.mostRecent().args[1]).toContain('<cv-switch id="a"');
      expect(changes[0].type).toBe('contentChanged');
      expect(createSync).not.toHaveBeenCalled();
    });

    it('should show if it is outdated', () => {
      const hint = editor.getChildControl('preview-sync-hint');
      const button = editor.getChildControl('refresh-preview');
      editor.setShowPreview(true);

      expect(editor.isPreviewSynced()).toBeTrue();
      const synced = '' + hint.getLabel();
      hint.fireEvent('tap');

      expect(editor._client.updateSync).toHaveBeenCalledTimes(1);
      editor.setSelected(find('b'));
      editor._onDelete();

      expect(editor.getPreviewState()).toBe('structureChanged');
      expect('' + hint.getLabel()).not.toBe(synced);
      // the elements are not the same anymore
      expect(preview.setHighlightWidget.calls.mostRecent().args).toEqual([null]);
      expect(button.isEnabled()).toBeTrue();
      hint.fireEvent('tap');

      expect(editor.isPreviewSynced()).toBeTrue();
      expect('' + hint.getLabel()).toBe(synced);
      expect(button.isEnabled()).toBeFalse();
      expect(editor._client.updateSync.calls.mostRecent().args[1]).not.toContain('<cv-switch id="b"');
      find('g2').setAttributes({ name: 'Changed' });

      expect(editor.getPreviewState()).toBe('changed');
      editor.setAutoRefreshPreview(true);
      find('g2').setAttributes({ name: 'Again' });

      expect(editor._client.updateSync.calls.mostRecent().args[1]).toContain('Again');
      expect(editor.isPreviewSynced()).toBeTrue();
    });

    it('should recognize that the preview shows more changes than the editor', () => {
      editor.setShowPreview(true);
      find('g2').setAttributes({ name: 'Changed' });
      editor.setSelected(find('b'));
      editor._onDelete();
      editor._updatePreview();

      expect(editor.getPreviewState()).toBe('synced');
      find('g2').setAttributes({ name: 'Two' });

      expect(editor.getPreviewState()).toBe('changed');
      editor.undo();
      editor.undo();

      expect(order('g1')).toBe('ab');
      expect(editor.getPreviewState()).toBe('structureChanged');
      editor._updatePreview();

      expect(editor.getPreviewState()).toBe('synced');
    });

    it('should recognize a changed structure of an element that has already been changed', () => {
      editor.setShowPreview(true);
      find('g1').setAttributes({ name: 'Changed' });

      expect(editor.getPreviewState()).toBe('changed');
      editor.setSelected(find('a'));
      editor._onDelete();

      expect(editor.getPreviewState()).toBe('structureChanged');
      editor.undo();

      expect(editor.getPreviewState()).toBe('changed');
    });

    it('should show the selected element', () => {
      editor.setShowPreview(true);
      const element = find('a');
      editor.setSelected(element);

      expect(preview.openPage).toHaveBeenCalledOnceWith('start');
      expect(preview.setHighlightWidget).toHaveBeenCalledWith(element.getWidgetPath());
      editor.resetSelected();

      expect(preview.setHighlightWidget.calls.mostRecent().args).toEqual([null]);
    });

    it('should not be used if its file cannot be written', () => {
      previewFile.set({ temporary: true });
      editor.setShowPreview(true);

      expect(editor._client.createSync).toHaveBeenCalledTimes(1);
      expect(previewFile.isTemporary()).toBeFalse();
      error = 'test';
      editor._updatePreview();

      expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalledTimes(1);
      spyOn(editor, 'error');
      previewFile.set({ temporary: true });
      editor._updatePreview();

      expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalledTimes(2);
      expect(editor.isShowPreview()).toBeFalse();
    });

    it('should only be shown when it is possible', () => {
      const isShown = () => {
        editor._maintainPreviewVisibility();
        return editor.isShowPreview();
      };

      expect(isShown()).toBeTrue();
      previewFile.setWriteable(false);

      expect(isShown()).toBeFalse();
      cv.ui.manager.model.FileItem.ROOT.getChildren().removeAll();

      expect(isShown()).toBeTrue();
      cv.ui.manager.model.FileItem.ROOT.setWriteable(false);

      expect(isShown()).toBeFalse();
      cv.ui.manager.model.FileItem.ROOT.setWriteable(true);
      qx.bom.Viewport.getWidth.and.returnValue(500);

      expect(isShown()).toBeFalse();
      qx.bom.Viewport.getWidth.and.returnValue(1000);
      editor.setHandlerOptions({ noPreview: true });

      expect(isShown()).toBeFalse();
      editor.resetHandlerOptions();
    });
  });

  it('should jump between the search results with the keyboard', () => {
    const search = editor.getChildControl('searchbar');
    const KeyEvent =
      qx.Class.getByName('cv.test.KeyEvent') ||
      qx.Class.define('cv.test.KeyEvent', {
        extend: qx.event.type.KeySequence,
        members: {
          init(key) {
            qx.event.type.Event.prototype.init.call(this, false, true);
            this._identifier = key;
            return this;
          },
          stopPropagation() {}
        }
      });
    const press = key => search.fireNonBubblingEvent('keyup', KeyEvent, [key]);
    editor._onSearch({ getData: () => 'cv-sw' });

    expect(editor.getSelected()).toBe(find('a'));
    press('Enter');

    expect(editor.getSelected()).toBe(find('b'));
    press('Down');

    expect(editor.getSelected()).toBe(find('b'));
    press('Up');

    expect(editor.getSelected()).toBe(find('a'));
    // two characters are enough
    editor._onSearch({ getData: () => 'Tw' });

    expect(editor.getSelected()).toBe(find('g2'));
  });

  it('should not search without a config', async () => {
    editor.getChildControl('tree').resetModel();
    editor._onSearch({ getData: () => 'cv-switch' });

    expect(await editor.openByQuerySelector('cv-switch')).toBeFalse();
  });

  it('should edit the selected element with the enter key', () => {
    spyOn(editor, 'isVisible').and.returnValue(true);
    const edit = spyOn(editor, '_onEdit');
    const press = key => editor._onElementKeyUp({ getKeyIdentifier: () => key });
    press('Enter');

    expect(edit).not.toHaveBeenCalled();
    editor.setSelected(find('a'));
    press('Down');
    press('Enter');

    expect(edit).toHaveBeenCalledTimes(1);
  });

  it('should show help', () => {
    const show = spyOn(cv.ui.manager.dialog.BigAlert.prototype, 'show');
    const getFocusedWidget = spyOn(qx.ui.core.FocusHandler.getInstance(), 'getFocusedWidget').and.returnValue(null);
    editor.handleAction('help');
    getFocusedWidget.and.returnValue(editor.getChildControl('searchbar'));
    editor.handleAction('help');
    const [general, search] = show.calls.all().map(({ object }) => '' + object.getMessage());

    expect(general).toContain('<h4>');
    expect(search).not.toBe(general);
    show.calls.all().forEach(({ object }) => object.destroy());
  });
});
