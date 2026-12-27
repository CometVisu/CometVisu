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

describe('the file operations of the manager', () => {
  let answer;
  let client;
  let controller;
  let events;
  let file;
  let snackbar;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(function () {
    // what the server responds: an error and the result
    answer = [null, null];
    client = cv.io.rest.Client.getFsClient();
    ['moveSync', 'readSync', 'updateSync', 'createSync', 'deleteSync'].forEach(name => {
      spyOn(client, name).and.callFake((...args) => {
        const index = args.findIndex(arg => typeof arg === 'function');
        args[index].call(args[index + 1], ...answer);
      });
    });
    snackbar = cv.ui.manager.snackbar.Controller;
    spyOn(snackbar, 'error');
    spyOn(snackbar, 'info');
    events = [];
    qx.event.message.Bus.subscribe('cv.manager.file', onFileEvent);
    controller = this.createSingleton(cv.ui.manager.control.FileController);
    file = createFile('style.css', 'media');
  });

  afterEach(() => {
    qx.event.message.Bus.unsubscribe('cv.manager.file', onFileEvent);
    controller.dispose();
    file.dispose();
  });

  const onFileEvent = ev => events.push(ev.getData());
  const createFile = (name, path, parent = null) =>
    new cv.ui.manager.model.FileItem(name, path, parent).set({ type: 'file', readable: true, writeable: true });

  describe('renaming', () => {
    let main;

    beforeEach(() => {
      main = { reopenFile: jasmine.createSpy('reopenFile').and.callFake((renamed, change) => change()) };
      spyOn(cv.ui.manager.Main, 'getInstance').and.returnValue(main);
      file.setEditing(true);
    });

    it('should move the file and keep it opened', () => {
      controller.rename(file, 'other.css');

      expect(client.moveSync.calls.mostRecent().args[0]).toEqual({ src: 'media/style.css', target: 'media/other.css' });
      expect(main.reopenFile).toHaveBeenCalledTimes(1);
      expect(file.getFullPath()).toBe('media/other.css');
      expect(file.isEditing()).toBeFalse();
    });

    it('should do nothing without a new name', () => {
      [null, '', 'style.css'].forEach(name => {
        file.setEditing(true);
        controller.rename(file, name);

        expect(file.isEditing()).toBeFalse();
      });

      expect(client.moveSync).not.toHaveBeenCalled();
    });

    it('should not lose unsaved changes', () => {
      file.setModified(true);
      controller.rename(file, 'other.css');

      expect(client.moveSync).not.toHaveBeenCalled();
      expect(snackbar.error).toHaveBeenCalledTimes(1);
      expect(file.isModified()).toBeTrue();
      expect(file.getName()).toBe('style.css');
      expect(file.isEditing()).toBeFalse();
    });

    it('should not create an empty file from a new one', () => {
      file.setTemporary(true);
      controller.rename(file, 'other.css');

      expect(client.createSync).not.toHaveBeenCalled();
      expect(file.isTemporary()).toBeTrue();
      expect(snackbar.error).toHaveBeenCalledTimes(1);
    });

    it('should keep the name if the server refuses it', () => {
      answer = ['Forbidden'];
      controller.rename(file, 'other.css');

      expect(snackbar.error).toHaveBeenCalledOnceWith('Forbidden');
      expect(file.getName()).toBe('style.css');
      expect(file.isEditing()).toBeFalse();
    });
  });

  it('should tell the others that a file has been moved', () => {
    controller.move(file, 'media/css/style.css');

    expect(client.moveSync.calls.mostRecent().args[0]).toEqual({
      src: 'media/style.css',
      target: 'media/css/style.css'
    });

    expect(events).toEqual([{ action: 'moved', path: 'media/style.css' }]);
    answer = ['Forbidden'];
    controller.move(file, 'media/css/style.css');

    expect(events.length).toBe(1);
    expect(snackbar.error).toHaveBeenCalledOnceWith('Forbidden');
  });

  describe('restoring', () => {
    let backup;
    let root;

    beforeEach(() => {
      root = new cv.ui.manager.model.FileItem('').set({ type: 'dir' });
      const folder = new cv.ui.manager.model.FileItem('backup', null, root).set({ type: 'dir' });
      backup = createFile('visu_config_test-20260102030405.xml', 'backup', folder);
    });

    afterEach(() => {
      backup.getParent().dispose();
      backup.dispose();
      root.dispose();
    });

    it('should move a file out of the trash', () => {
      const deleted = createFile('style.css', '.trash/media').set({ inTrash: true });
      controller.restore(deleted);

      expect(client.moveSync.calls.mostRecent().args[0]).toEqual({
        src: '.trash/media/style.css',
        target: 'media/style.css'
      });

      expect(events).toEqual([{ action: 'restored', path: '.trash/media/style.css' }]);
      deleted.dispose();
    });

    it('should replace the content of an existing config', () => {
      const target = createFile('visu_config_test.xml', null, root).set({ modified: true });
      root.getChildren().push(target);
      answer = [null, '<pages/>'];
      const changes = [];
      const listener = ev => changes.push(ev.getData());
      qx.event.message.Bus.subscribe(target.getBusTopic(), listener);
      controller.restore(backup);
      qx.event.message.Bus.unsubscribe(target.getBusTopic(), listener);

      expect(client.readSync.calls.mostRecent().args[0]).toEqual({
        path: 'backup/visu_config_test-20260102030405.xml'
      });

      expect(client.updateSync.calls.mostRecent().args.slice(0, 2)).toEqual([
        { path: 'visu_config_test.xml', hash: 'ignore' },
        '<pages/>'
      ]);

      expect(target.isModified()).toBeFalse();
      expect(changes).toEqual([jasmine.objectContaining({ type: 'fsContentChanged', data: '<pages/>' })]);
    });

    it('should show a config that did not exist anymore', () => {
      answer = [null, '<pages/>'];
      controller.restore(backup);

      expect(client.createSync.calls.mostRecent().args.slice(0, 2)).toEqual([
        { path: 'visu_config_test.xml', hash: 'ignore', type: 'file' },
        '<pages/>'
      ]);

      expect(events).toEqual([{ action: 'restored', path: 'visu_config_test.xml' }]);
    });

    it('should not write anything if the backup cannot be read', () => {
      answer = ['Not found'];
      controller.restore(backup);

      expect(snackbar.error).toHaveBeenCalledOnceWith('Not found');
      expect(client.createSync).not.toHaveBeenCalled();
      expect(client.updateSync).not.toHaveBeenCalled();
    });

    it('should ignore files that are no backup', () => {
      controller.restore(file);

      expect(client.readSync).not.toHaveBeenCalled();
    });
  });

  describe('deleting', () => {
    let callback;
    let confirmed;

    beforeEach(() => {
      callback = jasmine.createSpy('callback');
      confirmed = true;
      spyOn(qxl.dialog.Dialog, 'confirm').and.callFake((message, done, context) => done.call(context, confirmed));
    });

    it('should delete a file after it has been confirmed', () => {
      controller.delete(file, callback);

      expect(client.deleteSync.calls.mostRecent().args[0]).toEqual({ path: 'media/style.css', force: false });
      expect(callback).toHaveBeenCalledOnceWith(true);
      expect(events).toEqual([{ action: 'deleted', path: 'media/style.css' }]);
    });

    it('should not delete a file if it is not confirmed', () => {
      confirmed = false;
      controller.delete(file, callback);

      expect(client.deleteSync).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledOnceWith(false);
    });

    it('should tell that a file could not be deleted', () => {
      answer = ['Forbidden'];
      controller.delete(file, callback);

      expect(snackbar.error).toHaveBeenCalledOnceWith('Forbidden');
      expect(callback).toHaveBeenCalledOnceWith(false);
      expect(events).toEqual([]);
    });

    it('should clear the trash even if it is not empty', () => {
      const trash = new cv.ui.manager.model.FileItem('.trash').set({ type: 'dir', trash: true });
      controller.delete(trash);

      expect(client.deleteSync.calls.mostRecent().args[0]).toEqual({ path: '.trash', force: true });
      trash.dispose();
    });

    it('should not ask the server to delete a new file', () => {
      file.setTemporary(true);
      controller.delete(file, callback);

      expect(client.deleteSync).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledOnceWith(true);
    });
  });

  describe('validating', () => {
    let config;
    let opened;
    let worker;

    const onOpen = ev => opened.push(ev.getData());

    beforeEach(() => {
      config = createFile('visu_config_test.xml');
      opened = [];
      qx.event.message.Bus.subscribe('cv.manager.openWith', onOpen);
      worker = { validateConfig: jasmine.createSpy('validateConfig') };
      spyOn(cv.ui.manager.editor.Worker, 'getInstance').and.returnValue(worker);
      spyOn(qxl.dialog.Dialog, 'alert').and.returnValue({ close: () => {} });
    });

    afterEach(() => {
      qx.event.message.Bus.unsubscribe('cv.manager.openWith', onOpen);
      config.dispose();
    });

    it('should mark a config without errors as valid', async () => {
      config.setValid(false);
      worker.validateConfig.and.resolveTo(true);
      controller.validate(config);
      await Promise.resolve();

      expect(config.isValid()).toBeTrue();
      expect(opened).toEqual([]);
    });

    it('should show the errors of a config', async () => {
      worker.validateConfig.and.resolveTo([{ message: 'wrong' }]);
      controller.validate(config);
      await Promise.resolve();

      expect(config.isValid()).toBeFalse();
      expect(snackbar.error).toHaveBeenCalledTimes(1);
      expect(opened).toEqual([
        { file: config, handler: 'cv.ui.manager.editor.Source', handlerOptions: { jumpToError: true } }
      ]);
    });

    it('should only validate configs', () => {
      controller.validate(file);

      expect(worker.validateConfig).not.toHaveBeenCalled();
    });
  });
});
