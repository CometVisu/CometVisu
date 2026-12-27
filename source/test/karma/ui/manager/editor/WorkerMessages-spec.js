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

describe('the messages of the config worker', () => {
  let editor;
  let file;
  let worker;
  let wrapper;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(function () {
    worker = jasmine.createSpyObj('worker', [
      'addListener',
      'postMessage',
      'terminate',
      'validateConfig',
      'validateXmlConfig'
    ]);
    spyOn(cv.data.FileWorker, 'getInstance').and.returnValue(worker);
    wrapper = this.createSingleton(cv.ui.manager.editor.Worker);
    editor = jasmine.createSpyObj('editor', ['showErrors', 'showDecorations']);
    wrapper.getEditor = () => editor;
    file = new cv.ui.manager.model.FileItem('visu_config_test.xml').set({ type: 'file' });
    wrapper.open(file, '<pages/>');
  });

  afterEach(() => {
    wrapper.dispose();
    file.dispose();
  });

  const send = (topic, data, path = 'visu_config_test.xml') =>
    wrapper._onMessage({ getData: () => ({ topic, data, path }) });

  it('should send the content of the file', () => {
    wrapper.open(file, qx.xml.Document.fromString('<pages a="1"/>'));

    expect(worker.postMessage.calls.allArgs().map(([[, { code }]]) => code)).toEqual(['<pages/>', '<pages a="1"/>']);
    wrapper.contentChanged(file, '<config/>');

    expect(worker.postMessage.calls.mostRecent().args[0]).toEqual([
      'contentChange',
      { path: 'visu_config_test.xml', code: '<config/>' }
    ]);
  });

  it('should maintain the state of the file', () => {
    send('modified', { modified: true, currentHash: 42 });

    expect(file.isModified()).toBeTrue();
    expect(file.getHash()).toBe(42);
    send('hash', 43);

    expect(file.getHash()).toBe(43);
    send('errors', [{ line: 1 }]);

    expect(file.isValid()).toBeFalse();
    expect(editor.showErrors).toHaveBeenCalledOnceWith('visu_config_test.xml', [{ line: 1 }]);
    send('errors', null);

    expect(file.isValid()).toBeTrue();
    send('decorations', [{}]);

    expect(editor.showDecorations).toHaveBeenCalledOnceWith('visu_config_test.xml', [{}]);
  });

  it('should not mark a new file as saved', () => {
    file.set({ temporary: true, modified: true });
    send('modified', { modified: false, currentHash: 1 });

    expect(file.isModified()).toBeTrue();
  });

  it('should ignore files that have been closed', () => {
    spyOn(qx.log.Logger, 'error');
    wrapper.close(file);
    send('errors', [{ line: 1 }]);

    expect(file.isValid()).toBeTrue();
    expect(editor.showErrors).not.toHaveBeenCalled();
  });
});
