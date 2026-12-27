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

describe('the editor of the hidden config', () => {
  let appRoot;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  const CONFIG = {
    influx: { uri: 'https://localhost/', user: 'visu' },
    slideshow: { directories: [{ path: '/media', subdirectory: true }] }
  };
  let client;
  let editor;
  let file;
  let listeners;

  beforeEach(function () {
    appRoot = this.createManagerRoot();
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    listeners = {};
    client = {
      addListener: (name, callback, context) => {
        const others = listeners[name] || (() => {});
        listeners[name] = data => {
          others(data);
          callback.call(context, { getData: () => data, getRequest: () => ({ getStatus: () => 403 }) });
        };
      },
      get: jasmine.createSpy('get'),
      saveSync: jasmine.createSpy('saveSync')
    };
    spyOn(cv.io.rest.Client, 'getConfigClient').and.returnValue(client);
    spyOn(cv.ui.manager.snackbar.Controller, 'error');
    spyOn(cv.ui.manager.snackbar.Controller, 'info');
    file = new cv.ui.manager.model.FileItem('hidden.php').set({ type: 'file', readable: true, writeable: true });
    editor = new cv.ui.manager.editor.Config();
    editor.setFile(file);
    listeners.getSuccess(CONFIG);
  });

  afterEach(function () {
    editor.destroy();
    file.dispose();
    this.flushDisposeQueue();
    appRoot.destroy();
  });

  const getItems = () => editor.getChildControl('list').getChildren();
  const getSection = index => getItems()[index].getModel();
  const getOption = (section, index) => getSection(section).getOptions().getItem(index);
  const addSection = () => editor.getChildControl('add-section').execute();
  // answers the request with an optional error
  const respond = err => {
    const [, , callback, context] = client.saveSync.calls.mostRecent().args;
    callback.call(context, err);
  };

  it('should save what it has loaded', () => {
    expect(client.get).toHaveBeenCalledTimes(1);
    expect(file.isModified()).toBeFalse();
    editor.save();

    expect(client.saveSync.calls.mostRecent().args[1]).toEqual(CONFIG);
  });

  it('should notice changes that are reverted', () => {
    getOption(0, 1).setValue('admin');

    expect(file.isModified()).toBeTrue();
    getOption(0, 1).setValue('visu');

    expect(file.isModified()).toBeFalse();
    getSection(0).setName('influx2');

    expect(file.isModified()).toBeTrue();
  });

  it('should compare with the saved values after saving', () => {
    getOption(0, 1).setValue('admin');
    editor.save();
    respond(null);

    expect(file.isModified()).toBeFalse();
    getOption(0, 1).setValue('visu');

    expect(file.isModified()).toBeTrue();
    getOption(0, 1).setValue('admin');

    expect(file.isModified()).toBeFalse();
  });

  it('should keep changes that are made while it is saved', () => {
    getOption(0, 1).setValue('admin');
    editor.save();
    getOption(0, 1).setValue('other');
    respond(null);

    expect(file.isModified()).toBeTrue();
  });

  it('should be modified until it could be saved', () => {
    getOption(0, 1).setValue('admin');
    editor.save();
    respond({ status: 403, statusText: 'Forbidden' });

    expect(file.isModified()).toBeTrue();
    expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalledTimes(1);
  });

  it('should notice the first option of a new section', () => {
    addSection();
    getSection(2).setName('fritzbox');
    editor.save();
    respond(null);

    expect(client.saveSync.calls.mostRecent().args[1]).toEqual({ ...CONFIG, fritzbox: {} });
    expect(file.isModified()).toBeFalse();
    getOption(2, 0).setKey('uri');

    expect(file.isModified()).toBeTrue();
    getOption(2, 0).setValue('fritz.box');
    editor.save();

    expect(client.saveSync.calls.mostRecent().args[1].fritzbox).toEqual({ uri: 'fritz.box' });
  });

  it('should add and remove options', () => {
    const [item] = getItems();
    const optionItems = () => item.getChildControl('list').getChildren().filter(child => child.getModel());
    optionItems()[0].fireEvent('add');
    getOption(0, 2).set({ key: 'pass', value: 'secret' });

    expect(file.isModified()).toBeTrue();
    optionItems()[0].fireDataEvent('delete', getOption(0, 0));
    editor.save();

    expect(client.saveSync.calls.mostRecent().args[1].influx).toEqual({ user: 'visu', pass: 'secret' });
  });

  it('should delete a section', () => {
    getItems()[0].getChildControl('delete').execute();

    expect(file.isModified()).toBeTrue();
    editor.save();

    expect(client.saveSync.calls.mostRecent().args[1]).toEqual({ slideshow: CONFIG.slideshow });
  });

  it('should not save invalid input', () => {
    const expectInvalid = (change, revert) => {
      change();
      editor.save();

      expect(client.saveSync).not.toHaveBeenCalled();
      revert();
    };
    expectInvalid(
      () => getSection(0).setName('slideshow'),
      () => getSection(0).setName('influx')
    );
    expectInvalid(
      () => getSection(0).setName(''),
      () => getSection(0).setName('influx')
    );
    expectInvalid(
      () => getOption(0, 1).setKey('uri'),
      () => getOption(0, 1).setKey('user')
    );
    expectInvalid(
      () => getOption(0, 1).setKey(''),
      () => getOption(0, 1).setKey('user')
    );
    expectInvalid(
      () => getOption(1, 0).setValue('[{'),
      () => getOption(1, 0).setValue('[]')
    );
    editor.save();

    expect(client.saveSync.calls.mostRecent().args[1].slideshow).toEqual({ directories: [] });
  });

  it('should not save a file that is not writeable', () => {
    file.setWriteable(false);
    editor.save();

    expect(client.saveSync).not.toHaveBeenCalled();
    expect(getItems()[0].isReadOnly()).toBeTrue();
  });

  it('should offer the text editor if the config has an error', () => {
    const events = [];
    const listener = ev => events.push(ev.getData());
    qx.event.message.Bus.subscribe('cv.manager.openWith', listener);
    spyOn(qxl.dialog.Dialog, 'confirm').and.callFake((message, callback, context) => callback.call(context, true));
    listeners.getSuccess({ error: 'Syntax error', data: '{' });
    qx.event.message.Bus.unsubscribe('cv.manager.openWith', listener);

    expect(events).toEqual([
      { file, handler: 'cv.ui.manager.editor.Source', handlerOptions: { jumpToError: true } }
    ]);
  });

  it('should show the error of the server', () => {
    const { error } = cv.ui.manager.snackbar.Controller;
    listeners.error('{"error": {"message": "Forbidden"}}');

    expect(error).toHaveBeenCalledOnceWith('Forbidden');
    listeners.error(null);

    expect(error).toHaveBeenCalledTimes(1);
  });
});
