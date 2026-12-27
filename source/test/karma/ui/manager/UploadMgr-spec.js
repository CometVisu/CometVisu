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

describe('cv.ui.manager.upload.UploadMgr multipart upload', () => {
  let manager;
  let handler;
  let folder;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    manager = new cv.ui.manager.upload.UploadMgr();
    manager.setAutoUpload(false);
    folder = new cv.ui.manager.model.FileItem('folder & files');
    manager.setFolder(folder);
    handler = manager.getUploadHandler();
  });

  afterEach(() => {
    if (handler) {
      handler.dispose();
    }
    if (manager) {
      manager.dispose();
    }
    if (folder) {
      folder.dispose();
    }
  });

  it('sends an encoded override filename with an explicit encoding marker', () => {
    manager.setFilename('a+b%20.txt');
    const file = new com.zenesis.qx.upload.File(new File(['hello'], 'original.txt'), 'original.txt', 'test');
    const send = spyOn(XMLHttpRequest.prototype, 'send');
    handler._addFile(file);
    handler.beginUploads();
    const data = send.calls.mostRecent().args[0];

    expect(manager.getUploadUrl()).toContain('path=folder%20%26%20files');
    expect(data instanceof FormData).toBe(true);
    expect(data.get('filename')).toBe('a%2Bb%2520.txt');
    expect(data.get('filenameEncoding')).toBe('uri');
    expect(data.get('file').name).toBe('original.txt');
  });

  it('retains the replacement filename when retrying a conflicting upload', () => {
    const file = new com.zenesis.qx.upload.File(new File(['hello'], 'original.txt'), 'original.txt', 'test');
    file.setParam('filename', 'a+b%20.txt');
    const addFile = spyOn(handler, '_addFile').and.callThrough();
    manager.forceUpload(file);
    const retry = addFile.calls.mostRecent().args[0];

    expect(retry.getParam('filename')).toBe('a+b%20.txt');
    expect(retry.getParam('filenameEncoding')).toBe('uri');
    expect(retry.getParam('force')).toBe('true');
    expect(manager.isForce()).toBe(false);

    const error = spyOn(cv.ui.manager.snackbar.Controller, 'error');
    retry.setStatus(406);
    retry.setState('uploading');
    retry.setState('uploaded');

    expect(error).toHaveBeenCalled();
  });

  describe('after the upload', () => {
    let confirm;
    let error;
    let events;

    const onFileEvent = ev => events.push(ev.getData());

    beforeEach(() => {
      events = [];
      qx.event.message.Bus.subscribe('cv.manager.file', onFileEvent);
      spyOn(cv.ui.manager.snackbar.Controller, 'info');
      error = spyOn(cv.ui.manager.snackbar.Controller, 'error');
      confirm = spyOn(qxl.dialog.Dialog, 'confirm');
      spyOn(manager, 'error');
    });

    afterEach(() => qx.event.message.Bus.unsubscribe('cv.manager.file', onFileEvent));

    const upload = (status, response) => {
      const addFile = spyOn(handler, '_addFile').and.callThrough();
      manager.uploadFile(new File(['hello'], 'style.css'));
      const file = addFile.calls.mostRecent().args[0];
      file.setStatus(status);
      file.setResponse(response || '');
      file.setState('uploading');
      file.setState('uploaded');
      return file;
    };

    it('shows the new file', () => {
      upload(200);

      expect(events).toEqual([{ action: 'uploaded', path: 'folder & files/style.css' }]);
      expect(error).not.toHaveBeenCalled();
    });

    it('uses the root folder if no other one is selected', () => {
      manager.resetFolder();
      upload(200);

      expect(events).toEqual([{ action: 'uploaded', path: './style.css' }]);
    });

    it('asks before an existing file is replaced', () => {
      const file = upload(406);

      expect(error).not.toHaveBeenCalled();
      const [, callback, context] = confirm.calls.mostRecent().args;
      const forceUpload = spyOn(manager, 'forceUpload');
      callback.call(context, false);

      expect(forceUpload).not.toHaveBeenCalled();
      callback.call(context, true);

      expect(forceUpload).toHaveBeenCalledOnceWith(file);
    });

    it('shows the error of the server', () => {
      upload(500, '{"message": "Disk is full"}');

      expect(error).toHaveBeenCalledTimes(1);
      expect(String(error.calls.mostRecent().args[0])).toContain('Disk is full');
      expect(events).toEqual([]);
    });

    it('replaces the content of a file with another name', () => {
      const target = new cv.ui.manager.model.FileItem('old.css', 'media', folder);
      const addFile = spyOn(handler, '_addFile').and.callThrough();
      manager.replaceFile(new File(['hello'], 'new.css'), target);
      const file = addFile.calls.mostRecent().args[0];

      expect(file.getParam('filename')).toBe('old.css');
      expect(file.getParam('force')).toBe('true');
      expect(manager.getFolder()).toBe(folder);
      target.dispose();
    });
  });
});
