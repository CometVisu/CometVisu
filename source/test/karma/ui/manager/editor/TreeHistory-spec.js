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

describe('testing the history and the modified state in the tree editor', () => {
  const CONFIG = `<?xml version="1.0" encoding="UTF-8"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="../visu_config_tile.xsd" version="1">
  <cv-meta>
    <cv-mapping name="OnOff"><entry value="0">O</entry></cv-mapping>
    <cv-mapping name="UpDown"><entry value="0">U</entry></cv-mapping>
  </cv-meta>
  <header><custom><i>old</i></custom></header>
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
    parent.load();
    if (parent.isElement() && parent.getNode().getAttribute('id') === id) {
      return parent;
    }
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

  it('should not be modified anymore when everything has been undone', async () => {
    const changes = {
      attribute: () => find('a').setAttributes({ mapping: 'UpDown' }),
      'group name': () => find('g1').setAttributes({ name: 'Changed' }),
      'text of the address': () => {
        const address = find('a').getChildren().getItem(0);
        address.load();
        address.getChildren().getItem(0).setAttributes({ '#text': '1/4/9' });
      },
      remove: () => find('a').remove(),
      swap: () => find('b').moveBefore(find('a')),
      'move to another group': () => find('a').moveInside(find('g2')),
      'move a group': () => find('g2').moveBefore(find('g1'))
    };
    for (const name of Object.keys(changes)) {
      const content = editor.getCurrentContent();
      changes[name]();

      expect(file.isModified()).withContext(name).toBeTrue();
      editor.undo();

      expect(editor.getCurrentContent()).withContext('undo ' + name).toBe(content);
      expect(file.isModified()).withContext('undo ' + name).toBeFalse();
      expect(find('g1').getDisplayName()).withContext('undo ' + name).toBe('cv-group "One"');
      editor.redo();

      expect(file.isModified()).withContext('redo ' + name).toBeTrue();
      editor.undo();
      editor.clearReDos();
    }
  });

  it('should not be modified when an element that has never been opened is restored', () => {
    // nothing below the page is loaded yet
    const page = root().getChildren().toArray().find(child => child.getName() === 'main');
    page.load();
    const element = page.getChildren().getItem(0);

    expect(element.isLoaded()).toBeFalse();
    element.remove();

    expect(file.isModified()).toBeTrue();
    editor.undo();

    expect(file.isModified()).toBeFalse();
  });

  it('should compare with the saved content', () => {
    find('b').moveBefore(find('a'));
    editor._onSaved();

    expect(file.isModified()).toBeFalse();
    find('a').moveBefore(find('b'));

    expect(file.isModified()).toBeTrue();
    editor.undo();

    expect(file.isModified()).toBeFalse();
  });

  it('should be modified when the content of an element is replaced', () => {
    const header = root().getNode().querySelector('header').$$widget;
    header.load();
    const html = header.getChildren().getItem(0);
    for (const value of ['<b>new</b>', '<i>old</i>']) {
      html.setAttributes({ '#innerHTML': value });

      expect(html.getNode().innerHTML).toBe(value);
      expect(file.isModified()).withContext(value).toBeTrue();
      editor._onSaved();

      expect(file.isModified()).withContext('saved ' + value).toBeFalse();
    }
  });

  it('should undo and redo after the selection of a new element has been cancelled', async () => {
    find('b').remove();
    editor._onCreate(find('g1'), 'inside');
    editor.handleAction('undo');

    // still open
    expect(order('g1')).toBe('a');
    await forms[0].answer(null);
    editor.handleAction('undo');

    expect(order('g1')).toBe('ab');
    editor.handleAction('redo');

    expect(order('g1')).toBe('a');
  });
});
