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
    spyOn(editor.getChildControl('canvas'), 'syncPosition').and.returnValue(true);
    spyOn(editor, '_writePreview').and.callFake(content => {
      previewContent = content;
      return Promise.resolve();
    });
    editor.setFile(file);
    await loaded;
  });

  afterEach(() => {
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

  it('should reject configs of the pure structure', () => {
    editor.setContent('<pages><page name="Start"/></pages>');

    expect(editor._root).toBeNull();
    expect(editor.getChildControl('message').isVisible()).toBeTrue();
    expect(editor.getCurrentContent()).toBeNull();
  });
});
