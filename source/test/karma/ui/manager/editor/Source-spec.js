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

describe('testing the text editor', () => {
  let editor;
  let file;
  let monaco;
  let oldMonaco;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    oldMonaco = window.monaco;
    monaco = {
      MarkerSeverity: { Error: 8 },
      editor: { setModelMarkers: jasmine.createSpy('setModelMarkers') },
      languages: { getLanguages: () => [{ id: 'css', extensions: ['.css'] }, { id: 'yaml', extensions: ['.yml'] }] }
    };
    window.monaco = monaco;
    file = createFile('visu_config_test.xml');
    // the real one needs monaco
    editor = Object.create(cv.ui.manager.editor.Source.prototype);
    editor.getFile = () => file;
    editor.getHandlerOptions = () => ({ jumpToError: true });
    editor.setContent = jasmine.createSpy('setContent');
    editor._currentDecorations = {};
    let id = 0;
    editor._editor = {
      getModel: () => ({ getLanguageId: () => 'xml' }),
      getScrollTop: () => 0,
      revealLineInCenter: jasmine.createSpy('revealLineInCenter'),
      deltaDecorations: jasmine
        .createSpy('deltaDecorations')
        .and.callFake((old, decorations) => decorations.map(() => `id${++id}`))
    };
  });

  afterEach(() => {
    window.monaco = oldMonaco;
    cv.ui.manager.editor.Source.MONACO_EXTENSION_REGEX = null;
    file.dispose();
  });

  const createFile = name => new cv.ui.manager.model.FileItem(name).set({ type: 'file' });

  it('should replace the old decorations', () => {
    const { deltaDecorations } = editor._editor;
    editor.showDecorations('visu_config_test.xml', [{}, {}]);
    editor.showDecorations('visu_config_test.xml', [{}]);
    editor.showDecorations('visu_config_test.xml', null);
    editor.showDecorations('other.xml', [{}]);

    expect(deltaDecorations.calls.allArgs()).toEqual([
      [[], [{}, {}]],
      [['id1', 'id2'], [{}]],
      [['id3'], []]
    ]);
  });

  it('should jump to the first error', () => {
    const { revealLineInCenter } = editor._editor;
    editor.showErrors('visu_config_test.xml', [
      { line: 7, message: 'b' },
      { line: 3, message: 'a' }
    ]);

    expect(monaco.editor.setModelMarkers.calls.mostRecent().args[2].map(marker => marker.startLineNumber)).toEqual([
      7, 3
    ]);

    expect(revealLineInCenter).toHaveBeenCalledOnceWith(3);
    editor.showErrors('visu_config_test.xml', []);
    editor.showErrors('visu_config_test.xml', null);

    expect(revealLineInCenter).toHaveBeenCalledTimes(1);
    expect(monaco.editor.setModelMarkers.calls.mostRecent().args[2]).toEqual([]);
  });

  it('should not show the hidden config in another file', () => {
    let onSuccess;
    const client = {
      addListener: (name, callback) => {
        if (name === 'getSuccess') {
          onSuccess = data => callback({ getData: () => data });
        }
      },
      get: jasmine.createSpy('get')
    };
    spyOn(cv.io.rest.Client, 'getConfigClient').and.returnValue(client);
    file.dispose();
    const hidden = createFile('hidden.php');
    file = hidden;
    editor._loadFromFs();
    onSuccess({ influx: { user: 'visu' } });

    expect(JSON.parse(editor.setContent.calls.mostRecent().args[0])).toEqual({ influx: { user: 'visu' } });
    // cannot be parsed by the server
    onSuccess({ error: 'Syntax error', data: '{ influx' });

    expect(editor.setContent.calls.mostRecent().args[0]).toBe('{ influx');
    // it is also loaded by the other editor of the hidden config
    file = createFile('visu_config_test.xml');
    onSuccess({ influx: {} });

    expect(editor.setContent).toHaveBeenCalledTimes(2);
    file.dispose();
    file = null;
    onSuccess({ influx: {} });

    expect(editor.setContent).toHaveBeenCalledTimes(2);
    file = hidden;
  });

  it('should support the files monaco knows', () => {
    const { Source } = cv.ui.manager.editor;
    const isSupported = name => {
      const item = createFile(name);
      const result = [editor.isSupported(item), Source.SUPPORTED_FILES(item)]; // eslint-disable-line new-cap
      item.dispose();
      return result;
    };

    expect(isSupported('STYLE.CSS')).toEqual([true, true]);
    expect(isSupported('visu_config.xsd')).toEqual([true, true]);
    expect(isSupported('archive.zip')).toEqual([false, false]);
    // without monaco
    Source.MONACO_EXTENSION_REGEX = null;
    window.monaco = undefined;

    expect(isSupported('README.MD')).toEqual([true, true]);
    expect(isSupported('archive.zip')).toEqual([false, false]);
  });

  it('should find the language of a file', () => {
    const getLanguage = name => {
      const item = createFile(name);
      const language = editor._getLanguage(item);
      item.dispose();
      return language;
    };

    expect(['hidden.php', 'a.svg', 'a.js', 'a.md', 'a.css', 'a.yml', 'a.foo'].map(getLanguage)).toEqual([
      'json',
      'xml',
      'javascript',
      'markdown',
      'css',
      'yml',
      'txt'
    ]);
  });
});
