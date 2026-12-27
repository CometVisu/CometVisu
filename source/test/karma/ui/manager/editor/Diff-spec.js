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


describe('testing the compare editor', () => {
  let editor;
  let file;
  let requests;
  let oldMonaco;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    file = new cv.ui.manager.model.FileItem('visu_config_difftest.xml', '/', null);
    file.set({ type: 'file', writeable: true, modified: true });
    requests = [];
    // the real one needs the monaco editor
    editor = Object.create(cv.ui.manager.editor.Diff.prototype);
    Object.assign(editor, {
      _client: {
        updateSync: (params, content, callback) => {
          requests.push({ params, content });
          callback(null);
        }
      },
      _editor: { getModifiedEditor: () => ({ getValue: () => '<upgraded/>' }) },
      getFile: () => file,
      getHandlerOptions: () => ({ upgradeVersion: true })
    });
    // the same file is also opened in the text editor
    oldMonaco = window.monaco;
    window.monaco = {
      Uri: { parse: uri => uri },
      editor: { getModel: () => ({ getValue: () => '<old/>' }) }
    };
    spyOn(cv.ui.manager.snackbar.Controller, 'info');
  });

  afterEach(() => {
    window.monaco = oldMonaco;
    file.dispose();
  });

  it('should save the upgraded config', async () => {
    const callback = jasmine.createSpy('callback');

    expect(await editor.save(callback)).toBeTrue();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(requests.length).toBe(1);
    expect(requests[0].content).toBe('<upgraded/>');
    expect(requests[0].params.hash).toBe('ignore');
  });

  it('should not be modified anymore after saving', async () => {
    expect(await editor.save()).toBeTrue();
    expect(requests[0].content).toBe('<upgraded/>');
    expect(file.isModified()).toBeFalse();
  });

  it('should start the visu after the upgrade without a warning about lost changes', async () => {
    let wasModified = null;
    editor._startVisu = jasmine.createSpy('startVisu').and.callFake(() => {
      wasModified = file.isModified();
    });

    expect(await editor._applyUpgrade()).toBeTrue();
    expect(requests.length).toBe(1);
    expect(editor._startVisu).toHaveBeenCalledTimes(1);
    expect(wasModified).toBeFalse();
  });

  it('should stay open if the upgraded config could not be saved', async () => {
    editor._startVisu = jasmine.createSpy('startVisu');
    editor._client.updateSync = (params, content, callback) => callback('not writeable');
    spyOn(cv.ui.manager.snackbar.Controller, 'error');

    expect(await editor._applyUpgrade()).toBeFalse();
    expect(editor._startVisu).not.toHaveBeenCalled();
    expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalledWith('not writeable');
    expect(file.isModified()).toBeTrue();
  });

  it('should not know the content of other files', () => {
    const other = new cv.ui.manager.model.FileItem('visu_config_other.xml', '/', null);

    expect(editor.getFileContent(other)).toBeNull();
    other.dispose();
  });

  it('should not fail when it is closed before the files are loaded', () => {
    const model = { original: { dispose: jasmine.createSpy('a') }, modified: { dispose: jasmine.createSpy('b') } };
    const diff = Object.create(cv.ui.manager.editor.Diff.prototype);
    diff.clear();
    diff._editor = { getModel: () => null };
    diff.clear();
    diff._editor = { getModel: () => model };
    diff.clear();

    expect(model.original.dispose).toHaveBeenCalledTimes(1);
    expect(model.modified.dispose).toHaveBeenCalledTimes(1);
  });
});
