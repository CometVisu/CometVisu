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

describe('opening and creating files in the manager', () => {
  const EDITOR = 'cv.ui.manager.editor.Source';
  let client;
  let files;
  let main;
  let oldRoot;
  let prompts;
  let root;
  let selection;
  let snackbar;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    files = [];
    snackbar = cv.ui.manager.snackbar.Controller;
    spyOn(snackbar, 'error');
    spyOn(snackbar, 'info');
    client = cv.io.rest.Client.getFsClient();
    spyOn(client, 'readSync');
    spyOn(client, 'createSync');
    prompts = [];
    spyOn(cv.ui.manager.dialog, 'Prompt').and.callFake(function (config) {
      this.answer = name => config.callback.call(config.context, name);
      this.config = config;
      this.setOptions = options => {
        this.options = options;
      };
      this.getSelectedOption = () => 1;
      this.show = () => {};
      prompts.push(this);
    });
    spyOn(cv.ui.manager.model.OpenFile.prototype, 'getEditor').and.returnValue(null);
    // the real editor needs monaco
    spyOn(cv.ui.manager.control.FileHandlerRegistry, 'getInstance').and.returnValue({
      getFileHandlerById: () => ({ instance: { isExternal: () => false } })
    });

    oldRoot = cv.ui.manager.model.FileItem.ROOT;
    root = createFile('').set({ type: 'dir', loaded: true });
    cv.ui.manager.model.FileItem.ROOT = root;

    // the real one needs a server
    main = Object.create(cv.ui.manager.Main.prototype);
    const openFiles = new qx.data.Array();
    selection = new qx.data.Array();
    main.getOpenFiles = () => openFiles;
    main._tree = jasmine.createSpyObj('tree', ['refresh', 'reload', 'setSelection']);
    main._stack = { getSelection: () => [], resetSelection: () => {} };
    main._openFilesController = {
      getSelection: () => selection,
      getTarget: () => ({ setModelSelection: selected => selection.replace(selected) })
    };
    // private members have another name after they have been compiled
    Object.keys(cv.ui.manager.Main.prototype)
      .filter(name => /actionDispatcher/.test(name))
      .forEach(name => {
        main[name] = { resetFocusedWidget: () => {} };
      });
    spyOn(main, 'getCurrentFolder').and.returnValue(root);
    spyOn(main, 'getCurrentSelection').and.returnValue(null);
  });

  afterEach(() => {
    cv.ui.manager.model.FileItem.ROOT = oldRoot;
    files.forEach(file => file.isDisposed() || file.dispose());
  });

  const createFile = (name, path = null) => {
    const file = new cv.ui.manager.model.FileItem(name, path).set({ type: 'file', readable: true, writeable: true });
    files.push(file);
    return file;
  };
  const addFile = (name, folder = root) => {
    const file = createFile(name, folder === root ? null : folder.getFullPath());
    file.setParent(folder);
    folder.getChildren().push(file);
    return file;
  };
  const getOpened = () =>
    main
      .getOpenFiles()
      .toArray()
      .map(openFile => openFile.getFile().getName());
  const send = (name, data) => main._onManagerEvent({ getName: () => name, getData: () => data });

  describe('previews', () => {
    it('should replace the last preview', () => {
      main.openFile(createFile('a.css'), true, EDITOR);
      main.openFile(createFile('b.css'), true, EDITOR);

      expect(getOpened()).toEqual(['b.css']);
      main.openFile(files[2], false, EDITOR);
      main.openFile(createFile('c.css'), true, EDITOR);

      expect(getOpened()).toEqual(['b.css', 'c.css']);
    });

    it('should not open a file twice', () => {
      const file = createFile('a.css');
      main.openFile(file, false, EDITOR);
      main.openFile(file, true, EDITOR);
      main.openFile(file, false, EDITOR);

      expect(getOpened()).toEqual(['a.css']);
      expect(selection.getItem(0).isPermanent()).toBeTrue();
    });

    it('should still be replaced after a file in front of it has been closed', () => {
      const [a, b, c] = ['a.css', 'b.css', 'c.css'].map(name => createFile(name));
      main.openFile(a, false, EDITOR);
      main.openFile(b, true, EDITOR);
      main.closeFile(a);

      expect(getOpened()).toEqual(['b.css']);
      main.openFile(c, true, EDITOR);

      expect(getOpened()).toEqual(['c.css']);
    });
  });

  describe('closing', () => {
    it('should select the file in front of the closed one', () => {
      ['a.css', 'b.css', 'c.css'].forEach(name => main.openFile(createFile(name), false, EDITOR));
      main.closeCurrentFile();

      expect(selection.getItem(0).getFile().getName()).toBe('b.css');
      main.closeFile(files[1]);

      expect(getOpened()).toEqual(['b.css']);
      expect(selection.getItem(0).getFile().getName()).toBe('b.css');
    });

    it('should close a file after it has been deleted', () => {
      main.openFile(createFile('a.css', 'media'), false, EDITOR);
      main.openFile(createFile('b.css', 'media'), false, EDITOR);
      main._handleFileEvent({ getData: () => ({ action: 'deleted', path: 'media/a.css' }) });

      expect(getOpened()).toEqual(['b.css']);
      expect(main._tree.reload).toHaveBeenCalledTimes(1);
    });

    it('should open a file again after its name has been changed', () => {
      const file = createFile('a.css');
      main.openFile(file, false, EDITOR);
      main.reopenFile(file, () => {
        expect(getOpened()).toEqual([]);
        file.setName('b.css');
      });

      expect(getOpened()).toEqual(['b.css']);
    });
  });

  describe('by an event', () => {
    beforeEach(() => spyOn(main, 'openFile'));

    it('should find a config by its name', () => {
      const config = addFile('visu_config_test.xml');
      send('cv.manager.open', 'visu_config_test.xml');

      expect(main.openFile.calls.mostRecent().args[0]).toBe(config);
      send('cv.manager.openWith', { file: 'visu_config_test.xml', handler: EDITOR, handlerOptions: { a: 1 } });

      expect(main.openFile.calls.mostRecent().args).toEqual([config, false, EDITOR, null, { a: 1 }]);
    });

    it('should also find the demo configs', () => {
      const demo = addFile('demo').set({ type: 'dir', loaded: true });
      const config = addFile('visu_config_demo.xml', demo);
      ['visu_config_demo.xml', 'demo/visu_config_demo.xml'].forEach(name => {
        send('cv.manager.open', name);

        expect(main.openFile.calls.mostRecent().args[0]).toBe(config);
      });
    });

    it('should not open another file if there is none with this name', () => {
      main.getCurrentSelection.and.returnValue(createFile('a.css'));
      send('cv.manager.open', 'visu_config_missing.xml');
      send('cv.manager.openWith', { file: 'visu_config_missing.xml' });

      expect(main.openFile).not.toHaveBeenCalled();
      expect(snackbar.error).toHaveBeenCalledTimes(2);
    });

    it('should open the selected file by default', () => {
      send('cv.manager.open', null);

      expect(main.openFile).not.toHaveBeenCalled();
      const file = createFile('a.css');
      main.getCurrentSelection.and.returnValue(file);
      send('cv.manager.open', null);

      expect(main.openFile.calls.mostRecent().args[0]).toBe(file);
    });
  });

  describe('creating', () => {
    beforeEach(() => spyOn(main, 'openFile'));

    it('should create a new file that is not saved yet', () => {
      main.handleAction('new-file', null);
      prompts[0].answer('style.css');
      const file = root.getChildren().getItem(0);

      expect(file.getFullPath()).toBe('style.css');
      expect(file.isTemporary()).toBeTrue();
      expect(file.isModified()).toBeTrue();
      expect(main.openFile.calls.mostRecent().args[0]).toBe(file);
      expect(client.createSync).not.toHaveBeenCalled();
    });

    it('should do nothing if it is canceled', () => {
      main.handleAction('new-file', null);
      prompts[0].answer(null);

      expect(root.getChildren().length).toBe(0);
    });

    it('should not replace existing files and configs', () => {
      addFile('style.css');
      addFile('visu_config_test.xml');
      main._onCreate('file', null);
      prompts[0].answer('style.css');
      main._onCreate('config', null);
      prompts[2].answer('visu_config_test.xml');

      expect(snackbar.error).toHaveBeenCalledTimes(2);
      // the user can enter another name
      expect(prompts.length).toBe(4);
      expect(prompts[3].config.value).toBe('test');
      expect(root.getChildren().length).toBe(2);
      prompts[3].answer('other');

      expect(root.getChildren().length).toBe(3);
    });

    it('should use the selected template for a new config', () => {
      main.handleAction('new-config-file');
      prompts[0].answer('test');
      const template = cv.ui.manager.Main.CONFIG_TEMPLATES[1];
      const [params, callback] = client.readSync.calls.mostRecent().args;

      expect(params).toEqual({ path: template.path });
      callback('Not found');

      expect(root.getChildren().length).toBe(0);
      callback(null, '<pages/>');
      const file = root.getChildren().getItem(0);

      expect(file.getName()).toBe('visu_config_test.xml');
      expect(file.getContent()).toBe('<pages/>');
    });

    it('should clone configs into the root folder', () => {
      const demo = createFile('visu_config_demo.xml', 'demo');
      main.handleAction('clone', { file: demo });
      const [params, callback, context] = client.readSync.calls.mostRecent().args;

      expect(params).toEqual({ path: 'demo/visu_config_demo.xml' });
      callback.call(context, null, '<pages/>');
      prompts[0].answer('copy');

      expect(root.getChildren().getItem(0).getFullPath()).toBe('visu_config_copy.xml');
      expect(root.getChildren().getItem(0).getContent()).toBe('<pages/>');
    });

    it('should create folders on the server', () => {
      const createFolder = err => {
        main.handleAction('new-folder', null);
        prompts[prompts.length - 1].answer('css');
        const [params, , callback, context] = client.createSync.calls.mostRecent().args;

        expect(params).toEqual({ path: 'css', type: 'dir' });
        callback.call(context, err);
      };
      createFolder('Forbidden');

      expect(snackbar.error).toHaveBeenCalledOnceWith('Forbidden');
      expect(root.getChildren().length).toBe(0);
      createFolder(null);

      expect(root.getChildren().getItem(0).isTemporary()).toBeFalse();
      expect(root.getChildren().getItem(0).isModified()).toBeFalse();
      expect(main.openFile).not.toHaveBeenCalled();
    });
  });

  describe('selecting', () => {
    let quickPreview;

    beforeEach(() => {
      quickPreview = true;
      spyOn(cv.ui.manager.model.Preferences, 'getInstance').and.returnValue({ isQuickPreview: () => quickPreview });
      spyOn(main, 'openFile');
      ['setCurrentFolder', 'setCurrentSelection', 'resetCurrentFolder', 'resetCurrentSelection'].forEach(name =>
        spyOn(main, name)
      );
    });

    const select = (node, mode) => main._onChangeTreeSelection({ getData: () => ({ node, mode }) });

    it('should open a file with one or two taps', () => {
      const folder = addFile('media').set({ type: 'dir' });
      const file = addFile('a.css', folder);
      select(file, 'tap');

      expect(main.openFile.calls.mostRecent().args).toEqual([file, true]);
      expect(main.setCurrentFolder).toHaveBeenCalledOnceWith(folder);
      expect(main.setCurrentSelection).toHaveBeenCalledOnceWith(file);
      select(file, 'dbltap');

      expect(main.openFile.calls.mostRecent().args).toEqual([file, false]);
      quickPreview = false;
      select(file, 'tap');
      select(file, 'contextmenu');

      expect(main.openFile).toHaveBeenCalledTimes(2);
    });

    it('should edit the name of a folder', () => {
      const folder = addFile('media').set({ type: 'dir' });
      select(folder, 'tap');

      expect(folder.isEditing()).toBeFalse();
      select(folder, 'dbltap');

      expect(folder.isEditing()).toBeTrue();
      expect(main.openFile).not.toHaveBeenCalled();
      select(null, 'tap');

      expect(main.resetCurrentFolder).toHaveBeenCalledTimes(1);
    });
  });

  it('should only offer actions that are possible', () => {
    expect(main.canHandleAction('new-file')).toBeTrue();
    expect(main.canHandleAction('new-config-file')).toBeTrue();
    root.setWriteable(false);

    expect(main.canHandleAction('new-file')).toBeFalse();
    expect(main.canHandleAction('new-config-file')).toBeFalse();
    // e.g. after it has been deleted
    main.getCurrentFolder.and.returnValue(null);

    expect(main.canHandleAction('new-file')).toBeFalse();
    expect(main.canHandleAction('close')).toBeTrue();
  });

  it('should warn about missing permissions on the server', () => {
    spyOn(client, 'checkEnvironmentSync').and.callFake((callback, context) =>
      callback.call(context, null, [
        { entity: '.', state: 7 },
        { entity: 'backup', state: 3 },
        { entity: 'media', state: 0 },
        { entity: 'hidden.php', state: 3 }
      ])
    );
    main._checkEnvironment();

    expect(snackbar.error).toHaveBeenCalledTimes(2);
  });
});
