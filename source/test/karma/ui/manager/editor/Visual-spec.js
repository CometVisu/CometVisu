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

  beforeEach(async () => {
    spyOn(cv.ui.manager.model.Schema, 'getInstance').and.resolveTo(schema);
    file = new cv.ui.manager.model.FileItem('visu_config_visualtest.xml', '/', null);
    file.set({ type: 'file', readable: true, writeable: true, content: CONFIG });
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

  afterEach(() => {
    cv.ui.manager.form.ElementForm = elementForm;
    editor.destroy();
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
    expect(node('sub-2').parentNode).toBe(node('start'));
    expect(editor._reloadPreview).toHaveBeenCalledTimes(1);
    expect(updates).toEqual([]);
  });

  it('should add new elements', async () => {
    const forms = answer([{ type: 'cv-switch' }, { mapping: '' }]);
    select('a');
    editor.handleAction('create');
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

    editor.undo();

    expect(order('g1')).toBe('abc');
  });

  it('should suggest an ID for new pages', async () => {
    const forms = answer([{ type: 'cv-page' }, { name: 'New' }]);
    spyOn(editor, '_reloadPreview');
    editor.handleAction('create');
    await wait();
    await wait();

    expect(forms[1].formData.id.value).toBe('page');
    expect(node('page').parentNode).toBe(node('start'));
    expect(editor._reloadPreview).toHaveBeenCalledTimes(1);
    expect(editor._getUniqueId('page')).toBe('page-2');
  });

  it('should update the preview after a form has been closed', async () => {
    answer([{ mapping: 'OnOff', 'on-value': '5' }, null, { name: 'New name' }]);
    select('a');
    editor.handleAction('edit');
    await wait();

    expect(node('a').getAttribute('on-value')).toBe('5');
    expect(updates).toEqual(['refresh a']);

    editor.handleAction('undo');

    expect(node('a').hasAttribute('on-value')).toBeFalse();
    expect(updates).toEqual(['refresh a', 'refresh a']);

    // cancelled
    editor.handleAction('edit');
    await wait();

    expect(updates.length).toBe(2);

    select('g1');
    editor.handleAction('edit');
    await wait();

    expect(updates[2]).toBe('refresh g1');
    expect(editor.getChildControl('selection').getValue()).toBe('cv-group "New name"');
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

    expect(states()).toBe('create,edit,duplicate,delete');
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

  it('should reject configs of the pure structure', () => {
    editor.setContent('<pages><page name="Start"/></pages>');

    expect(editor._root).toBeNull();
    expect(editor.getChildControl('message').isVisible()).toBeTrue();
    expect(editor.getCurrentContent()).toBeNull();
  });
});
