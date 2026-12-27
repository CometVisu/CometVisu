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

describe('the viewers of the manager', () => {
  let appRoot;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  let files;
  let viewer;

  beforeEach(function () {
    appRoot = this.createManagerRoot();
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    files = [];
    spyOn(cv.io.rest.Client.getFsClient(), 'readSync');
  });

  afterEach(function () {
    viewer.isDisposed() || viewer.destroy();
    this.flushDisposeQueue();
    files.forEach(file => file.isDisposed() || file.dispose());
    appRoot.destroy();
  });

  const createFile = (name, path, type = 'file') => {
    const file = new cv.ui.manager.model.FileItem(name, path).set({ type, loaded: true });
    files.push(file);
    return file;
  };
  const createFolder = (name, ...children) => {
    const folder = createFile(name, null, 'dir');
    children.forEach(child => folder.getChildren().push(createFile(child, name)));
    return folder;
  };
  const getLabels = () =>
    viewer
      .getChildrenContainer()
      .getChildren()
      .map(item => String(item.getLabel()));

  describe('for folders', () => {
    beforeEach(() => {
      viewer = new cv.ui.manager.viewer.Folder(true);
      viewer.setViewMode('list');
    });

    it('should show the files of the folder', () => {
      const folder = createFolder('media', 'a.css', 'b.png');
      viewer.setFile(folder);

      expect(getLabels()).toEqual(['a.css', 'b.png']);
      folder.getChildren().push(createFile('c.css', 'media'));

      expect(getLabels()).toEqual(['a.css', 'b.png', 'c.css']);
      viewer.resetFile();

      expect(getLabels()).toEqual([]);
    });

    it('should ignore changes in the folder that was shown before', () => {
      const media = createFolder('media', 'a.css');
      viewer.setFile(media);
      viewer.setFile(createFolder('backup', 'b.xml'));
      media.getChildren().push(createFile('c.css', 'media'));

      expect(getLabels()).toEqual(['b.xml']);
    });

    it('should apply the filter to every folder', () => {
      viewer.setFile(createFolder('media', 'a.css', 'b.png'));
      viewer.getChildControl('filter').setValue('.png');
      viewer._onFilter();

      expect(getLabels()).toEqual(['b.png']);
      viewer.setFile(createFolder('other', 'c.png', 'd.css'));

      expect(getLabels()).toEqual(['c.png']);
      viewer.getChildControl('filter').resetValue();
      viewer.setPermanentFilter(file => file.getName().endsWith('.css'));

      expect(getLabels()).toEqual(['d.css']);
    });

    it('should react when files are changed', () => {
      const send = (action, path) => qx.event.message.Bus.dispatchByName('cv.manager.file', { action, path });
      // nothing is shown
      ['moved', 'added', 'deleted'].forEach(action => send(action, 'media/a.css'));
      const folder = createFolder('media', 'a.css', 'b.png');
      viewer.setFile(folder);
      send('deleted', 'media/a.css');

      expect(getLabels()).toEqual(['b.png']);
      const reload = spyOn(folder, 'reload');
      send('uploaded', 'other/c.css');

      expect(reload).not.toHaveBeenCalled();
      send('uploaded', 'media/c.css');

      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('should only show the names in the preview', () => {
      viewer.setViewMode('preview');
      viewer.setFile(createFolder('media', 'a.min.css', 'README'));

      expect(getLabels()).toEqual(['a.min', 'README']);
    });
  });

  it('should show every icon only once', () => {
    viewer = new cv.ui.manager.viewer.Icons();
    // creating the widgets for all of them takes too long
    const { DB } = cv.IconConfig;
    cv.IconHandler.getInstance(); // must not be created with the reduced data
    cv.IconConfig.DB = { light_on: DB.light_on, light_off: DB.light_off, sani_heating: DB.sani_heating };
    try {
      const file = createFile('CometVisu-Icons');
      const count = () => viewer.getChildrenContainer().getChildren().length;
      viewer.setFile(file);

      expect(count()).toBe(3);
      viewer.resetFile();
      viewer.setFile(file);

      expect(count()).toBe(3);
      viewer.getChildControl('filter').setValue('light');
      viewer._onFilter();

      expect(count()).toBe(2);
    } finally {
      cv.IconConfig.DB = DB;
    }
  });

  it('should fit the image into the available space', () => {
    viewer = new cv.ui.manager.viewer.Image();
    const { Image } = cv.ui.manager.viewer;
    const getImageData = spyOn(Image, 'getImageData').and.returnValue(null);
    spyOn(viewer, 'getBounds').and.returnValue({ width: 420, height: 240 });
    const icon = viewer.getChildControl('image').getChildControl('icon');
    viewer.setFile(createFile('missing.png', 'media'));
    // resized before the image is loaded
    viewer._scaleImage();

    expect(icon.getWidth()).toBeNull();
    getImageData.and.returnValue({ width: 100, height: 100, aspectRatio: 1 });
    viewer._scaleImage();

    expect([icon.getWidth(), icon.getHeight()]).toEqual([200, 200]);
    getImageData.and.returnValue({ width: 400, height: 100, aspectRatio: 4 });
    viewer._scaleImage();

    expect([icon.getWidth(), icon.getHeight()]).toEqual([400, 100]);
  });

  describe('for configs', () => {
    beforeEach(() => {
      viewer = new cv.ui.manager.viewer.Config();
    });

    it('should open the config in another window', () => {
      const open = spyOn(window, 'open').and.returnValue({});
      viewer.setFile(createFile('visu_config_test.xml'));
      viewer.setFile(createFile('visu_config.xml'));

      expect(open.calls.allArgs().map(([url]) => url.split('?')[1])).toEqual(['config=test', 'config=']);
      // the same file can be opened again
      expect(viewer.getFile()).toBeNull();
    });

    it('should load the preview again after the config has been saved', () => {
      viewer.setTarget('iframe');
      const file = createFile('visu_config_test.xml');
      viewer.setFile(file);
      const iframe = viewer.getChildControl('iframe');
      const url = iframe.getSource();

      expect(url).toContain('?config=test&preview=1');
      const current = { location: { href: url + '#id_1' } };
      spyOn(iframe, 'getDocument').and.returnValue(current);
      const save = () => qx.event.message.Bus.dispatchByName(file.getBusTopic(), { type: 'contentChanged' });
      save();

      expect(iframe.getSource()).toBe('about:blank');
      iframe.fireEvent('load');

      // still the same page
      expect(iframe.getSource()).toBe(url + '#id_1');
      viewer.resetFile();
      save();

      expect(iframe.getSource()).not.toContain('config=test');
    });

    it('should only show configs', () => {
      const error = spyOn(cv.ui.manager.snackbar.Controller, 'error');
      viewer.setFile(createFile('style.css'));

      expect(error).toHaveBeenCalledTimes(1);
    });
  });
});
