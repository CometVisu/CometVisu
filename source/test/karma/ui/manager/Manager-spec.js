/* Manager-spec.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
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
 * 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA
 */

/**
 * Unit tests for the complete manager with a mocked file system
 */
describe('testing the manager', () => {
  const folders = {
    '.': [
      { name: 'visu_config.xml', type: 'file', parentFolder: '' },
      { name: 'visu_config_test.xml', type: 'file', parentFolder: '' },
      { name: 'visu_config_previewtemp.xml', type: 'file', parentFolder: '' },
      { name: 'hidden.php', type: 'file', parentFolder: '' },
      { name: 'media', type: 'dir', parentFolder: '', hasChildren: true },
      { name: 'demo', type: 'dir', parentFolder: '', hasChildren: true }
    ],
    media: [
      { name: 'image.png', type: 'file', parentFolder: 'media' },
      { name: 'style.css', type: 'file', parentFolder: 'media' }
    ],
    demo: [{ name: 'visu_config_demo.xml', type: 'file', parentFolder: 'demo' }],
    backup: []
  };
  let main;
  let client;
  let messages;
  let singletons;
  let preferences;
  let application;

  const settled = (time = 0) =>
    new Promise(resolve => {
      setTimeout(resolve, time);
    });
  const start = () => main.getOpenFiles().getItem(0).getEditor();
  const menuBar = () => cv.ui.manager.MenuBar.getInstance();
  const find = path =>
    cv.ui.manager.model.FileItem.ROOT.getChildren()
      .toArray()
      .find(file => file.getFullPath() === path);
  const getItems = folder =>
    folder
      .getChildControl('list')
      .getChildren()
      .filter(item => item.isVisible());
  const getNames = folder =>
    getItems(folder)
      .map(item => '' + item.getLabel())
      .sort();
  const openImage = () => {
    const file = find('media').getChildren().getItem(0);
    main.openFile(file, false, 'cv.ui.manager.viewer.Image');
    return file;
  };

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(async () => {
    application = qx.core.Init.getApplication();
    const { ActionDispatcher, FileHandlerRegistry } = cv.ui.manager.control;
    singletons = [cv.ui.manager.MenuBar, ActionDispatcher, FileHandlerRegistry, cv.ui.manager.Main].map(Clazz => {
      const instance = Clazz.$$instance;
      delete Clazz.$$instance;
      return [Clazz, instance];
    });
    const prefs = cv.ui.manager.model.Preferences.getInstance();
    preferences = qx.util.Serializer.toNativeObject(prefs);
    prefs.setPreferences({ startViewMode: 'list', quickPreview: false, expertMode: true }, true);
    spyOn(prefs, '_savePreferences');
    messages = [];
    ['error', 'info'].forEach(type =>
      spyOn(cv.ui.manager.snackbar.Controller, type).and.callFake(message => messages.push(`${type}: ${message}`))
    );
    // it would remove its elements from the DOM after the test
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    client = cv.io.rest.Client.getFsClient();
    spyOn(client, 'checkEnvironmentSync');
    spyOn(client, 'createSync');
    spyOn(client, 'deleteSync');
    spyOn(client, 'readSync').and.callFake(({ path }, callback, context) => {
      const children = folders[path];
      callback.call(
        context,
        null,
        children
          ? children.map(child => Object.assign({ readable: true, writeable: true, trash: false, inTrash: false }, child))
          : 'content of ' + path
      );
    });
    main = cv.ui.manager.Main.getInstance();
    await settled();
  });

  afterEach(async function () {
    main.dispose();
    await settled();
    this.flushDisposeQueue();
    cv.ui.manager.model.Preferences.getInstance().setPreferences(preferences, true);
    singletons.forEach(([Clazz, instance]) => {
      if (instance) {
        Clazz.$$instance = instance;
      } else {
        delete Clazz.$$instance;
      }
    });
  });

  it('should be shown and hidden', () => {
    const root = document.querySelector('#manager');
    main.setVisible(false);
    main.setVisible(true);
    const commands = application.getCommandManager();
    const managerCommands = commands.getActive();

    expect(root.style.display).toBe('block');
    main.setVisible(false);

    expect(root.style.display).toBe('none');
    expect(commands.getActive()).not.toBe(managerCommands);
    main.setVisible(true);

    expect(commands.getActive()).toBe(managerCommands);
  });

  describe('start page', () => {
    it('should show the files', () => {
      const page = start();

      expect(page).toBeInstanceOf(cv.ui.manager.Start);
      expect(getNames(page.getChildControl('configs'))).toEqual(['<Default>', 'test']);
      expect(getNames(page.getChildControl('demo-configs'))).toEqual(['demo']);
      expect(getNames(page.getChildControl('media'))).toEqual(['image.png', 'style.css']);
      expect(getNames(page.getChildControl('misc')).length).toBe(2);
    });

    it('should only have one selected file', () => {
      const lists = ['configs', 'media', 'misc'].map(name => start().getChildControl(name));
      const getSelected = () => lists.map(list => list.getSelection().length);
      const select = list => list.setSelection([getItems(list)[0]]);
      lists.forEach((list, i) => {
        select(list);

        expect(getSelected()).toEqual(lists.map((other, index) => (index === i ? 1 : 0)));
      });

      expect(start().getSelectedItem().getFullPath()).toBe('hidden.php');
      select(lists[0]);

      expect(getSelected()).toEqual([1, 0, 0]);
    });

    it('should show and hide its parts', () => {
      const title = start().getChildControl('demo-configs-title');
      const configs = start().getChildControl('demo-configs');

      expect(configs.getVisibility()).toBe('excluded');
      title.fireEvent('tap', qx.event.type.Event);

      expect(configs.getVisibility()).toBe('visible');
      title.fireEvent('tap', qx.event.type.Event);

      expect(configs.getVisibility()).toBe('excluded');
    });

    it('should remember how the files are shown', () => {
      const prefs = cv.ui.manager.model.Preferences.getInstance();
      const group = start()._radioGroup;
      const [list, preview] = group.getItems();

      expect(group.getSelection()).toEqual([list]);
      group.setSelection([preview]);

      expect(prefs.getStartViewMode()).toBe('preview');
      prefs.setStartViewMode('list');

      expect(group.getSelection()).toEqual([list]);
    });

    it('should have a toolbar for the configs', () => {
      const events = [];
      qx.event.message.Bus.subscribe('cv.manager.action.*', ev => events.push([ev.getName(), ev.getData()]));
      const { ROOT } = cv.ui.manager.model.FileItem;
      const reload = spyOn(ROOT, 'reload');
      const toolbar = start().getChildControl('configs-toolbar');
      const [newConfig] = toolbar.getChildren()[0].getChildren();

      expect(newConfig.getVisibility()).toBe('visible');
      newConfig.execute();

      expect(events).toEqual([['cv.manager.action.new-config-file', ROOT]]);
      toolbar.fireEvent('reload');

      expect(reload).toHaveBeenCalledTimes(1);
      toolbar.setFolder(find('media'));

      expect(newConfig.getVisibility()).toBe('excluded');
    });
  });

  describe('menu', () => {
    it('should only offer what is possible', () => {
      const isEnabled = id => menuBar().getButton(id).isEnabled();

      expect(['new-file', 'new-config-file', 'quit', 'about', 'expert-mode'].map(isEnabled)).not.toContain(false);
      expect(['save', 'undo', 'paste', 'help'].map(isEnabled)).not.toContain(true);
    });

    it('should change the preferences', () => {
      const prefs = cv.ui.manager.model.Preferences.getInstance();
      menuBar().getButton('quick-preview').setValue(true);
      menuBar().getButton('visual-editor').execute();

      expect(prefs.isQuickPreview()).toBeTrue();
      expect(prefs.getDefaultConfigEditor()).toBe('visual');
      prefs.setDefaultConfigEditor('xml');

      expect(menuBar().getButton('xml-editor').getValue()).toBeTrue();
      expect(menuBar().getButton('visual-editor').getValue()).toBeFalse();
      prefs.setQuickPreview(false);

      expect(menuBar().getButton('quick-preview').getValue()).toBeFalse();
    });

    it('should run the actions', function () {
      const quit = spyOn(main, 'quit');
      const showVisu = spyOn(main, 'showVisu');
      menuBar().getButton('quit').execute();
      menuBar().getButton('show-visu').execute();

      expect(quit).toHaveBeenCalledTimes(1);
      expect(showVisu).toHaveBeenCalledTimes(1);
      const show = spyOn(cv.ui.manager.dialog.BigAlert.prototype, 'show');
      menuBar().getButton('about').execute();

      expect(show).toHaveBeenCalledTimes(1);
      expect(show.calls.mostRecent().object.getMessage()).toContain(cv.Version.VERSION);
      show.calls.mostRecent().object.destroy();
      this.flushDisposeQueue();
    });
  });

  describe('toolbar', () => {
    let toolbar;
    let controller;

    const createToolbar = showOnly => {
      if (toolbar) {
        toolbar.destroy();
      }
      toolbar = new cv.ui.manager.ToolBar(null, showOnly);
      toolbar.setFolder(cv.ui.manager.model.FileItem.ROOT);
      const buttons = [];
      const collect = widget => {
        if (widget instanceof qx.ui.toolbar.Button) {
          buttons.push(widget);
        } else if (widget.getChildren) {
          widget.getChildren().forEach(collect);
        }
      };
      collect(toolbar);
      return buttons;
    };

    beforeEach(() => {
      controller = cv.ui.manager.control.FileController.getInstance();
      ['delete', 'download', 'validate'].forEach(name => spyOn(controller, name));
    });

    afterEach(() => {
      toolbar.destroy();
      toolbar = null;
    });

    it('should enable the buttons that can be used for a file', () => {
      const [remove, download, validate] = ['delete', 'download', 'validate'].map(name => createToolbar([name])[0]);
      // only the last toolbar still exists
      expect([remove.isDisposed(), download.isDisposed(), validate.isDisposed()]).toBeDefined();
      const getEnabled = file =>
        ['delete', 'download', 'validate'].map(name => {
          const [button] = createToolbar([name]);
          toolbar.setFile(file);
          return button.isEnabled();
        });

      expect(getEnabled(null)).toEqual([false, false, false]);
      expect(getEnabled(find('visu_config.xml'))).toEqual([true, true, true]);
      expect(getEnabled(find('media'))).toEqual([true, false, false]);
      find('visu_config_test.xml').setWriteable(false);

      expect(getEnabled(find('visu_config_test.xml'))).toEqual([false, true, true]);
    });

    it('should run the actions with the selected file', () => {
      const file = find('visu_config.xml');
      ['delete', 'download', 'validate'].forEach(name => {
        const [button] = createToolbar([name]);
        toolbar.setFile(file);
        button.execute();

        expect(controller[name]).toHaveBeenCalledOnceWith(file);
      });
    });

    it('should create files in its folder', () => {
      const events = [];
      qx.event.message.Bus.subscribe('cv.manager.action.*', ev => events.push([ev.getName(), ev.getData()]));
      const buttons = createToolbar(['new-file', 'new-folder', 'reload']);
      const reload = jasmine.createSpy('reload');
      toolbar.addListener('reload', reload);
      toolbar.setFolder(find('media'));
      buttons.forEach(button => button.execute());

      expect(events).toEqual([
        ['cv.manager.action.new-file', find('media')],
        ['cv.manager.action.new-folder', find('media')]
      ]);

      expect(reload).toHaveBeenCalledTimes(1);
      find('media').setWriteable(false);

      expect(buttons.map(button => button.isEnabled())).toEqual([false, false, true]);
    });
  });

  describe('files', () => {
    it('should be opened and closed', async () => {
      const file = openImage();

      expect(main.getOpenFiles().length).toBe(2);
      const openFile = main.getOpenFiles().getItem(1);

      expect(main._stack.getSelection()).toEqual([openFile.getEditor()]);
      expect(openFile.getEditor().getFile()).toBe(file);
      expect(cv.ui.manager.core.GlobalState.getInstance().getOpenedFocusedFile()).toBe(file);
      main.handleAction('close');

      expect(main.getOpenFiles().length).toBe(1);
      expect(openFile.getEditor().getFile()).toBeNull();
      expect(main._stack.getSelection()).toEqual([start()]);
      // the start page cannot be closed
      main.handleAction('close');

      expect(main.getOpenFiles().length).toBe(1);
    });

    it('should be selected in the tree', () => {
      const file = find('visu_config_test.xml');
      main._tree.fireDataEvent('changeSelection', { node: find('media'), mode: 'tap' });

      expect(main.getCurrentFolder()).toBe(find('media'));
      expect([main.isWriteableFolder(), main.isDeleteableSelection(), main.isRenameableSelection()]).toEqual([
        true,
        true,
        true
      ]);
      main._tree.fireDataEvent('changeSelection', { node: file, mode: 'contextmenu' });

      expect(main.getCurrentFolder()).toBe(cv.ui.manager.model.FileItem.ROOT);
      expect(main.getCurrentSelection()).toBe(file);
      main._tree.fireDataEvent('changeSelection', { node: null });

      expect(main.getCurrentFolder()).toBeNull();
      expect([main.isWriteableFolder(), main.isDeleteableSelection(), main.isRenameableSelection()]).toEqual([
        false,
        false,
        false
      ]);
    });

    it('should prevent the browser from being closed with unsaved changes', () => {
      const file = openImage();
      const leave = () => {
        const event = new Event('beforeunload', { cancelable: true });
        main._onBeforeUnload(event);
        return !event.defaultPrevented;
      };

      expect(leave()).toBeTrue();
      file.setModified(true);

      expect(leave()).toBeFalse();
      file.resetModified();
    });

    it('should be reloaded when they have been restored', () => {
      const reload = spyOn(main._tree, 'reload');
      const refresh = spyOn(main._tree, 'refresh');
      qx.event.message.Bus.dispatchByName('cv.manager.file', { action: 'restored', path: 'a.xml' });

      expect(reload).toHaveBeenCalledTimes(1);
      spyOn(main, 'warn');
      qx.event.message.Bus.dispatchByName('cv.manager.file', { action: 'unknown', path: 'a.xml' });

      expect(refresh).toHaveBeenCalledTimes(1);
    });

    it('should only be dropped where they are accepted', async () => {
      const element = document.querySelector('#manager > *') || document.querySelector('#manager');
      const drop = target => {
        const event = new Event('drop', { bubbles: true, cancelable: true });
        target.dispatchEvent(event);
        return event.defaultPrevented;
      };
      qx.ui.core.queue.Manager.flush();
      await settled(50);

      expect(drop(element)).toBeTrue();
      const droppable = document.createElement('div');
      droppable.setAttribute('qxDroppable', 'on');
      element.appendChild(droppable);

      expect(drop(droppable)).toBeFalse();
    });
  });

  describe('converting a config', () => {
    it('should create a new one and show a report', () => {
      const convert = spyOn(cv.util.PureToTileConverter.prototype, 'convert').and.returnValue([null, '<config/>']);
      const report = [{}];
      spyOn(cv.util.PureToTileConverter.prototype, 'getReport').and.returnValue(report);
      const create = spyOn(main, '_onCreate');
      const showReport = spyOn(main, '_showConversionReport');
      main.handleAction('convertToTile', { file: find('visu_config_test.xml') });

      expect(convert).toHaveBeenCalledOnceWith('content of visu_config_test.xml');
      const [type, content, folder, handlerId, name, templates, onCreated] = create.calls.mostRecent().args;

      expect([type, content, handlerId, name, templates]).toEqual([
        'config',
        '<config/>',
        'cv.ui.manager.editor.Visual',
        'tile-test',
        null
      ]);

      expect(folder).toBe(cv.ui.manager.model.FileItem.ROOT);
      onCreated();

      expect(showReport).toHaveBeenCalledOnceWith(report);
      main.handleAction('convertToTile', { file: find('visu_config.xml') });

      expect(create.calls.mostRecent().args[4]).toBe('tile');
    });

    it('should show errors', () => {
      const create = spyOn(main, '_onCreate');
      spyOn(cv.util.PureToTileConverter.prototype, 'convert').and.returnValue(['invalid', null]);
      main.handleAction('convertToTile', { file: find('visu_config_test.xml') });

      expect(messages).toEqual(['error: invalid']);
      client.readSync.and.callFake((data, callback, context) => callback.call(context, 'error'));
      main.handleAction('convertToTile', { file: find('visu_config_test.xml') });
      main.handleAction('clone', { file: find('visu_config_test.xml') });

      expect(messages.length).toBe(3);
      expect(create).not.toHaveBeenCalled();
    });
  });

  describe('for openHAB', () => {
    let backend;
    let token;
    let prompts;
    let authRequired;

    beforeEach(() => {
      const { Client } = cv.io.rest;
      authRequired = Client.AUTH_REQUIRED;
      Client.AUTH_REQUIRED = true;
      token = sessionStorage.getItem('openhab.cv:token');
      sessionStorage.removeItem('openhab.cv:token');
      backend = { canAuthorize: () => false, login: jasmine.createSpy('login') };
      spyOn(application, 'isServedByOpenhab').and.returnValue(true);
      spyOn(cv.io.BackendConnections, 'getClientByType').and.callFake(() => backend);
      spyOn(cv.io.BackendConnections, 'addBackendClient').and.callFake(() => {
        backend = { login: jasmine.createSpy('login') };
        return backend;
      });
      prompts = [];
      spyOn(qxl.dialog.Dialog, 'prompt').and.callFake(() => {
        const prompt = { set: () => prompt, show: () => {} };
        prompt.promise = () =>
          new Promise(resolve => {
            prompt.answer = resolve;
          });
        prompts.push(prompt);
        return prompt;
      });
    });

    afterEach(() => {
      cv.io.rest.Client.AUTH_REQUIRED = authRequired;
      if (token === null) {
        sessionStorage.removeItem('openhab.cv:token');
      } else {
        sessionStorage.setItem('openhab.cv:token', token);
      }
    });

    it('should ask for a token', async () => {
      main._initAuth();
      prompts[0].answer('cvtest');
      await settled();

      expect(backend.login).toHaveBeenCalledOnceWith(true, { username: 'cvtest' });
      expect(sessionStorage.getItem('openhab.cv:token')).toBe('cvtest');
      // use it the next time
      backend = null;
      main._initAuth();

      expect(prompts.length).toBe(1);
      expect(backend.login).toHaveBeenCalledOnceWith(true, { username: 'cvtest' });
      // it is not valid anymore
      main._handleUnauthorized();

      expect(prompts.length).toBe(2);
      expect(sessionStorage.getItem('openhab.cv:token')).toBeNull();
      prompts[1].answer(null);
      await settled();

      expect(sessionStorage.getItem('openhab.cv:token')).toBeNull();
    });

    it('should not ask if the user is already logged in', () => {
      backend.canAuthorize = () => true;
      main._initAuth();

      expect(prompts).toEqual([]);
    });
  });
});
