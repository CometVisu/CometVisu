/* FileListItem-spec.js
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
 * List item of a file, that also accepts files that are dropped on it
 */
describe('testing the list item of a file', () => {
  let appRoot;
  let item;
  let file;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  beforeEach(function () {
    const container = document.body.appendChild(document.createElement('div'));
    container.style.cssText = 'width: 600px; height: 400px';
    appRoot = new qx.ui.root.Inline(container, true, true);
    appRoot.setLayout(new qx.ui.layout.Canvas());
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    const registry = this.createSingleton(cv.ui.manager.control.FileHandlerRegistry);
    spyOn(cv.ui.manager.control.FileHandlerRegistry, 'getInstance').and.returnValue(registry);
    registry.getFileHandler = (handledFile, type) =>
      handledFile.getName().endsWith('.xml')
        ? { Clazz: type === 'edit' ? cv.ui.manager.editor.Tree : cv.ui.manager.viewer.Config }
        : null;
    item = null;
    file = null;
  });

  afterEach(function () {
    item && item.destroy();
    file && file.dispose();
    const node = appRoot.getContentElement().getDomElement();
    appRoot.destroy();
    this.flushDisposeQueue();
    qx.html.Element.flush();
    node.remove();
  });

  const show = (name, settings = {}, special = null) => {
    file = new cv.ui.manager.model.FileItem(name, '/', null);
    file.set({ type: 'file', readable: true, writeable: true });
    if (special) {
      file.set({ special, fake: true });
    }
    item = new cv.ui.manager.form.FileListItem();
    item.set({ width: 100, height: 100, ...settings, label: name, icon: '@MaterialIcons/home', model: file });
    appRoot.add(item);
    qx.ui.core.queue.Manager.flush();
    return item;
  };
  const isShown = id => item.getChildControl(id).isVisible();

  it('should show the type of the file', () => {
    const getType = (...args) => {
      show(...args);
      const type = isShown('file-type') ? item.getChildControl('file-type').getValue() : null;
      item.destroy();
      file.dispose();
      return type;
    };

    expect(getType('visu_config.xml')).toBe('</>');
    expect(getType('a.js')).toBe('Js');
    expect(getType('a.css')).toBe('css');
    expect(getType('a.png')).toBeNull();
    expect(getType('a.markdown')).toBeNull();
    expect(getType('a.css', { viewMode: 'list' })).toBeNull();
    item = file = null;
  });

  it('should have buttons for the actions that are possible', () => {
    show('visu_config.xml', { showFileActions: true });
    const buttons = ['download-button', 'open-button', 'edit-button', 'action-button'];
    const getShown = () => buttons.filter(isShown).map(id => id.split('-')[0]);

    expect(getShown()).toEqual(['download', 'open', 'edit', 'action']);
    const opened = [];
    qx.event.message.Bus.subscribe('cv.manager.openWith', ev => opened.push(ev.getData()));
    item.getChildControl('open-button').execute();
    item.getChildControl('edit-button').execute();

    expect(opened).toEqual([
      { file, handler: 'cv.ui.manager.viewer.Config' },
      { file, handler: 'cv.ui.manager.editor.Tree' }
    ]);
    const download = jasmine.createSpy('download');
    spyOn(cv.ui.manager.control.FileController, 'getInstance').and.returnValue({ download });
    item.getChildControl('download-button').execute();

    expect(download).toHaveBeenCalledOnceWith(file);
    file.setWriteable(false);
    item._maintainFileActions();

    expect(getShown()).toEqual(['download', 'open', 'action']);
    item.setShowFileActions(false);

    expect(isShown('bottom-bar')).toBeFalse();
  });

  it('should keep the ratio of the icon', () => {
    qx.$$resources['cvtest/wide.png'] = [200, 100, 'png', 'cv'];
    show('a.png');
    const icon = item.getChildControl('atom').getChildControl('icon');
    item.setIcon('cvtest/wide.png');

    expect([icon.getPaddingTop(), icon.getPaddingLeft()]).toEqual([18, 0]);
    qx.$$resources['cvtest/high.png'] = [50, 100, 'png', 'cv'];
    item.setIcon('cvtest/high.png');

    expect([icon.getPaddingTop(), icon.getPaddingLeft()]).toEqual([0, 18]);
    item.setIcon('@MaterialIcons/home');

    expect([icon.getPaddingTop(), icon.getPaddingLeft()]).toEqual([0, 0]);
    delete qx.$$resources['cvtest/high.png'];
    delete qx.$$resources['cvtest/wide.png'];
  });

  describe('with dropped files', () => {
    let upload;
    let transfer;
    const png = new File(['a'], 'new.png', { type: 'image/png' });

    beforeEach(() => {
      upload = spyOn(cv.ui.manager.upload.MDragUpload, 'uploadFile');
      spyOn(qxl.dialog.Dialog, 'confirm');
    });

    // the browser only gives access to the files as long as the event is handled
    const fire = (type, target, newFile = png) => {
      transfer = { items: [{ kind: 'file', type: newFile.type, getAsFile: () => newFile }] };
      const event = new Event(type, { cancelable: true, bubbles: true });
      event.dataTransfer = transfer;
      target.getContentElement().getDomElement().dispatchEvent(event);
      transfer.items = [];
      qx.ui.core.queue.Manager.flush();
      return event;
    };
    const enter = newFile => {
      fire('dragenter', item, newFile);
      return item.isUploadMode();
    };

    it('should replace the content after asking the user', () => {
      show('old.png');

      expect(enter()).toBeTrue();
      const overlay = item.getChildControl('upload-overlay');

      expect(overlay.isVisible()).toBeTrue();
      expect(fire('dragover', overlay).defaultPrevented).toBeTrue();
      expect(fire('drop', overlay).defaultPrevented).toBeTrue();
      expect(item.isUploadMode()).toBeFalse();
      expect(overlay.isVisible()).toBeFalse();
      const [message, callback, context] = qxl.dialog.Dialog.confirm.calls.mostRecent().args;

      expect('' + message).toContain('old.png');
      callback.call(context, false);

      expect(upload).not.toHaveBeenCalled();
      callback.call(context, true);

      expect(upload).toHaveBeenCalledOnceWith(png, file);
    });

    it('should only accept files of the same type', () => {
      show('visu_config.xml');

      expect(enter()).toBeFalse();
      expect(enter(new File(['a'], 'a.xml', { type: 'text/xml' }))).toBeTrue();
      fire('dragleave', item.getChildControl('upload-overlay'));

      expect(item.isUploadMode()).toBeFalse();
    });

    it('should upload new files', () => {
      show('new', {}, 'add-file');

      expect(enter()).toBeTrue();
      fire('drop', item.getChildControl('upload-overlay'));

      expect(upload).toHaveBeenCalledOnceWith(png);
      expect(qxl.dialog.Dialog.confirm).not.toHaveBeenCalled();
      upload.calls.reset();
      enter();
      fire('drop', item.getChildControl('upload-overlay'), new File(['a'], 'a.exe', { type: 'application/x-test' }));

      expect(upload).not.toHaveBeenCalled();
    });

    it('should not fail when the pointer is captured', () => {
      show('old.png');
      const capture = spyOn(qx.ui.core.Widget.prototype, 'capture');
      item.capture();

      expect(capture).toHaveBeenCalledTimes(1);
      item.releaseCapture();
    });
  });
});
