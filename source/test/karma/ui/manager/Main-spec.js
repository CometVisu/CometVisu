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

describe('leaving the manager', () => {
  let app;
  let editor;
  let file;
  let main;
  let oldSuffix;
  let openFile;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    oldSuffix = cv.Config.configSuffix;
    cv.Config.configSuffix = 'test';
    app = qx.core.Init.getApplication();
    spyOn(app, 'showVisu');
    spyOn(cv.ui.manager.snackbar.Controller, 'error');

    file = new cv.ui.manager.model.FileItem('visu_config_test.xml', '', null);
    openFile = { getFile: () => file, getEditor: () => editor, save: jasmine.createSpy('save') };
    editor = {
      applyPendingInput: jasmine.createSpy('applyPendingInput').and.resolveTo(true),
      getFile: () => file,
      getCurrentPageId: () => 'kitchen'
    };
    // the real one needs a server
    main = Object.create(cv.ui.manager.Main.prototype);
    main._savedFiles = new Set();
    main.getOpenFiles = () => new qx.data.Array([openFile]);
    spyOn(cv.ui.manager.control.ActionDispatcher, 'getInstance').and.returnValue({ getFocusedWidget: () => editor });
    spyOn(main, '_confirmUnsavedFiles');
  });

  afterEach(() => {
    cv.Config.configSuffix = oldSuffix;
    file.dispose();
  });

  const save = path => main._onFileChanged({ getData: () => ({ file: { getFullPath: () => path } }) });

  it('should not load the visu again if nothing has been saved', async () => {
    expect(await main.showVisu()).toBeTrue();

    expect(app.showVisu).toHaveBeenCalledOnceWith('kitchen', false);
    expect(main._confirmUnsavedFiles).not.toHaveBeenCalled();
  });

  it('should load the visu again after its config has been saved', async () => {
    save('visu_config_test.xml');
    await main.showVisu();

    expect(app.showVisu).toHaveBeenCalledOnceWith('kitchen', true);
  });

  it('should only consider files the visu might use', () => {
    save('visu_config_other.xml');
    save('visu_config_previewtemp.xml');

    expect(main._isVisuOutdated()).toBeFalse();
    save('includes/header.xml');

    expect(main._isVisuOutdated()).toBeTrue();
  });

  it('should not use the page of another config', async () => {
    cv.Config.configSuffix = 'other';
    await main.showVisu();

    expect(app.showVisu).toHaveBeenCalledOnceWith(null, false);
  });

  it('should stay in the manager when the dialog is canceled', async () => {
    file.setModified(true);
    main._confirmUnsavedFiles.and.callFake(callback => callback(null));

    expect(await main.showVisu()).toBeFalse();
    expect(openFile.save).not.toHaveBeenCalled();
    expect(app.showVisu).not.toHaveBeenCalled();
  });

  it('should wait until the changes are saved', async () => {
    file.setModified(true);
    main._confirmUnsavedFiles.and.callFake(callback => callback(true));
    // not every editor tells when it is done
    openFile.save.and.callFake(() => {
      setTimeout(() => {
        expect(app.showVisu).not.toHaveBeenCalled();
        file.resetModified();
        save('visu_config_test.xml');
      }, 20);
    });

    expect(await main.showVisu()).toBeTrue();
    expect(app.showVisu).toHaveBeenCalledOnceWith('kitchen', true);
  });

  it('should stay in the manager when the changes could not be saved', async () => {
    const { SAVE_TIMEOUT } = cv.ui.manager.Main;
    cv.ui.manager.Main.SAVE_TIMEOUT = 20;
    try {
      file.setModified(true);
      main._confirmUnsavedFiles.and.callFake(callback => callback(true));

      expect(await main.showVisu()).toBeFalse();
      expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalledTimes(1);
      expect(app.showVisu).not.toHaveBeenCalled();
    } finally {
      cv.ui.manager.Main.SAVE_TIMEOUT = SAVE_TIMEOUT;
    }
  });

  it('should keep the changes in the editor when they are not saved', async () => {
    file.setModified(true);
    main._confirmUnsavedFiles.and.callFake(callback => callback(false));
    await main.showVisu();

    expect(openFile.save).not.toHaveBeenCalled();
    expect(app.showVisu).toHaveBeenCalledOnceWith('kitchen', false);
    expect(file.isModified()).toBeTrue();
  });

  describe('closing files with unsaved changes', () => {
    let dialogs;

    beforeEach(() => {
      const shown = file;
      editor = Object.create(cv.ui.manager.editor.AbstractEditor.prototype);
      Object.assign(editor, {
        getFile: () => shown,
        commitInput: jasmine.createSpy('commitInput'),
        hasPendingInput: jasmine.createSpy('hasPendingInput').and.returnValue(false),
        applyPendingInput: jasmine.createSpy('applyPendingInput').and.resolveTo(true)
      });
      spyOn(main, '_doClose');
      spyOn(main, 'closeFile');
      dialogs = [];
      spyOn(qxl.dialog, 'Confirm').and.callFake(function (config) {
        dialogs.push(config);
        this.show = () => {};
        this.dispose = () => {};
      });
    });

    const saves = success => () => {
      if (success) {
        file.resetModified();
      }
      return Promise.resolve(success);
    };

    it('should only quit after everything has been saved', async () => {
      file.setModified(true);
      main._confirmUnsavedFiles.and.callFake(callback => callback(true));
      openFile.save.and.callFake(saves(false));

      expect(await main.quit()).toBeFalse();
      expect(main._doClose).not.toHaveBeenCalled();
      expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalledTimes(1);
      openFile.save.and.callFake(saves(true));

      expect(await main.quit()).toBeTrue();
      expect(main._doClose).toHaveBeenCalledTimes(1);
    });

    it('should quit without saving', async () => {
      file.setModified(true);
      main._confirmUnsavedFiles.and.callFake(callback => callback(false));

      expect(await main.quit()).toBeTrue();
      expect(openFile.save).not.toHaveBeenCalled();
      expect(file.isModified()).toBeTrue();
    });

    it('should ask before input is lost that is still being typed', async () => {
      editor.commitInput.and.callFake(() => file.setModified(true));
      main._confirmUnsavedFiles.and.callFake(callback => callback(false));
      await main.quit();

      expect(main._confirmUnsavedFiles).toHaveBeenCalledTimes(1);
      file.resetModified();

      expect(main.checkUnsavedChanged(openFile)).toBeTrue();
      expect(dialogs.length).toBe(1);
    });

    it('should keep a file open that could not be saved', async () => {
      file.setModified(true);
      main.checkUnsavedChanged(openFile);
      openFile.save.and.callFake(saves(false));
      dialogs[0].callback(true);
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(main.closeFile).not.toHaveBeenCalled();
      openFile.save.and.callFake(saves(true));
      dialogs[0].callback(true);
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(main.closeFile).toHaveBeenCalledOnceWith(openFile, true);
    });

    it('should not save as long as the input is not valid', async () => {
      const other = new cv.ui.manager.model.FileItem('visu_config_other.xml', '', null);
      other.setModified(true);
      const otherFile = { getFile: () => other, getEditor: () => editor, save: jasmine.createSpy('save') };
      spyOn(main, '_selectFile');
      editor.hasPendingInput.and.callFake(checked => checked === other);
      editor.applyPendingInput.and.resolveTo(false);
      file.setModified(true);
      openFile.save.and.callFake(saves(true));

      expect(await main._saveFiles([otherFile, openFile])).toBeFalse();
      // it is shown to the user, the others are saved nevertheless
      expect(main._selectFile).toHaveBeenCalledOnceWith(otherFile);
      expect(otherFile.save).not.toHaveBeenCalled();
      expect(file.isModified()).toBeFalse();
      other.dispose();
    });
  });

  it('should save files that are not shown in their editor', () => {
    const real = new cv.ui.manager.model.OpenFile(file);
    const other = {};
    editor = Object.create(cv.ui.manager.editor.AbstractEditor.prototype);
    Object.assign(editor, {
      getFile: () => other,
      save: jasmine.createSpy('save'),
      saveFile: jasmine.createSpy('saveFile').and.resolveTo(true)
    });
    spyOn(real, 'getEditor').and.returnValue(editor);
    real.save();

    expect(editor.saveFile).not.toHaveBeenCalled();
    file.setModified(true);
    real.save();

    expect(editor.saveFile.calls.mostRecent().args[0]).toBe(file);
    expect(editor.save).not.toHaveBeenCalled();
    editor.getFile = () => file;
    real.save();

    expect(editor.save).toHaveBeenCalledTimes(1);
    real.dispose();
  });
});
