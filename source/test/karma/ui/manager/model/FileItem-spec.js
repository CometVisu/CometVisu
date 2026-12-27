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

describe('the files of the manager', () => {
  let folder;
  let responses;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    responses = [];
    spyOn(cv.io.rest.Client.getFsClient(), 'readSync').and.callFake((params, callback, context) => {
      responses.push((err, res) => callback.call(context, err, res));
    });
    spyOn(cv.ui.manager.snackbar.Controller, 'error');
    folder = new cv.ui.manager.model.FileItem('media').set({ type: 'dir' });
  });

  afterEach(() => folder.isDisposed() || folder.dispose());

  const node = (name, type = 'file', props = {}) => ({ name, type, parentFolder: 'media', ...props });
  const getNames = item =>
    item
      .getChildren()
      .toArray()
      .map(child => child.getName());

  it('should load the content of a folder, folders are shown first', () => {
    folder.load();

    expect(folder.isLoading()).toBeTrue();
    responses[0](null, [
      node('b.css'),
      node('.trash', 'dir', { trash: true }),
      node('a.css'),
      node('img', 'dir', { hasChildren: true })
    ]);

    expect(getNames(folder)).toEqual(['img', '.trash', 'a.css', 'b.css']);
    expect(folder.isLoading()).toBeFalse();
    expect(folder.isLoaded()).toBeTrue();
    const image = folder.getChildren().getItem(0);

    expect(image.getFullPath()).toBe('media/img');
    // shows that the folder can be opened
    expect(image.getChildren().length).toBe(1);
  });

  it('should call every callback exactly once', () => {
    const first = jasmine.createSpy('first');
    const second = jasmine.createSpy('second');
    const third = jasmine.createSpy('third');
    folder.load(first);
    folder.load(second);
    responses[0](null, []);
    folder.load(third);

    expect(responses.length).toBe(1);
    folder.reload();
    responses[1](null, []);

    [first, second, third].forEach(callback => expect(callback).toHaveBeenCalledTimes(1));
  });

  it('should be usable after the folder could not be loaded', () => {
    const callback = jasmine.createSpy('callback');
    spyOn(folder, 'error');
    folder.load(callback);
    responses[0]('Not found');

    expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalledOnceWith('Not found');
    expect(callback).toHaveBeenCalledTimes(1);
    expect(folder.getChildren().length).toBe(0);
    expect(folder.isLoading()).toBeFalse();
  });

  it('should keep the items that only exist in the manager', () => {
    const fake = new cv.ui.manager.model.FileItem('Icons').set({ type: 'file', fake: true });
    folder.setFakeChildren([fake]);
    folder.load();
    responses[0](null, [node('a.css')]);

    expect(getNames(folder)).toEqual(['a.css', 'Icons']);
  });

  it('should load a folder when it is opened', () => {
    folder.setOpen(true);

    expect(responses.length).toBe(1);
  });

  it('should open all folders of a path', () => {
    folder.openPath('img/icons');
    folder.load();
    responses[0](null, [node('img', 'dir')]);
    folder.openPath('img/icons');
    responses[1](null, [{ name: 'icons', type: 'dir', parentFolder: 'media/img' }]);
    const image = folder.getChildren().getItem(0);

    expect(image.isOpen()).toBeTrue();
    responses[2](null, []);

    expect(image.getChildren().getItem(0).isOpen()).toBeTrue();
  });

  it('should move a file to another folder', () => {
    const other = new cv.ui.manager.model.FileItem('other').set({ type: 'dir', mounted: true });
    const file = new cv.ui.manager.model.FileItem('a.css', 'media', folder).set({ type: 'file' });
    folder.getChildren().push(file);
    other.addChild(file);

    expect(getNames(folder)).toEqual([]);
    expect(getNames(other)).toEqual(['a.css']);
    expect(file.getParent()).toBe(other);
    expect(file.isMounted()).toBeTrue();
    other.dispose();
  });

  it('should react when files are added, moved or deleted', () => {
    const send = (action, path) => qx.event.message.Bus.dispatchByName('cv.manager.file', { action, path });
    folder.load();
    responses[0](null, [node('a.css'), node('b.css')]);
    send('deleted', 'media/a.css');

    expect(getNames(folder)).toEqual(['b.css']);
    send('added', 'other/c.css');

    expect(responses.length).toBe(1);
    send('added', 'media/c.css');

    expect(responses.length).toBe(2);
    responses[1](null, [node('b.css'), node('c.css')]);
    send('deleted', 'media');

    expect(folder.isDisposed()).toBeTrue();
  });

  it('should know the different paths of a file', () => {
    const { FileItem } = cv.ui.manager.model;
    const file = new FileItem('visu_config_test.xml', 'demo');

    expect(file.getFullPath()).toBe('demo/visu_config_test.xml');
    expect(file.getBusTopic()).toBe('cv.manager.fs.demo.visu_config_test.xml');
    expect(file.getUri()).toBe('cv://demo/visu_config_test.xml');
    expect(file.getServerPath()).toMatch(/\/config\/demo\/visu_config_test\.xml$/);
    file.setMounted(true);

    expect(file.getServerPath()).not.toContain('/config/');
    expect(file.isConfigFile()).toBeTrue();
    expect(FileItem.getConfigName(file.getName())).toBe('test');
    expect(FileItem.getConfigName('style.css')).toBeNull();
    file.setName('visu_config_other.xml');

    expect(file.getFullPath()).toBe('demo/visu_config_other.xml');
    expect(file.getDisplayName()).toBe('visu_config_other.xml');
    file.dispose();
  });

  describe('comparing two of them', () => {
    it('should be handled like the modified file', () => {
      const original = new cv.ui.manager.model.FileItem('a.xml', 'backup');
      const modified = new cv.ui.manager.model.FileItem('visu_config.xml', null, folder).set({ writeable: true });
      const compare = new cv.ui.manager.model.CompareFiles(original, modified);

      expect(compare.isRelated('backup/a.xml')).toBeTrue();
      expect(compare.isRelated('visu_config.xml')).toBeTrue();
      expect(compare.isRelated('a.xml')).toBeFalse();
      expect(compare.isConfigFile()).toBeTrue();
      expect(compare.isWriteable()).toBeTrue();
      expect(compare.getParent()).toBe(folder);
      expect(compare.getName()).toContain('visu_config.xml');
      expect(compare.isTemporary()).toBeFalse();
      original.setTemporary(true);

      expect(compare.isTemporary()).toBeTrue();
      expect(compare.getUri()).toBe('cv://backup/a.xml+visu_config.xml');
      [compare, original, modified].forEach(item => item.dispose());
    });
  });

  describe('the backups of a config', () => {
    it('should only contain the ones of this config', function () {
      const backups = this.createSingleton(cv.ui.manager.model.BackupFolder);
      const config = new cv.ui.manager.model.FileItem('visu_config.xml').set({ type: 'file' });
      const names = [
        'visu_config-20260102030405.xml',
        'visu_config_test-20260102030406.xml',
        'visu_config-2026.xml',
        'visu_config-20261231235958.xml'
      ];
      responses[0](
        null,
        names.map(name => ({ name, type: 'file', parentFolder: 'backup' }))
      );
      const files = backups.getBackupFiles(config);

      expect(files.map(({ file }) => file.getName()).sort()).toEqual([names[0], names[3]]);
      expect(files.map(({ date }) => date)).toContain(new Date(2026, 0, 2, 3, 4, 5));
      expect(backups.getBackupFiles(folder)).toEqual([]);
      // there is a new backup after the config has been saved
      qx.event.message.Bus.dispatchByName(config.getBusTopic(), { type: 'contentChanged' });

      expect(responses.length).toBe(2);
      backups.dispose();
      config.dispose();
    });
  });
});
