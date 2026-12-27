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

describe('the registry of the file handlers', () => {
  let editorId;
  let files;
  let prefs;
  let registry;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(function () {
    prefs = cv.ui.manager.model.Preferences.getInstance();
    editorId = prefs.getDefaultConfigEditor();
    spyOn(prefs, '_savePreferences');
    prefs.setDefaultConfigEditor('source');
    registry = this.createSingleton(cv.ui.manager.control.FileHandlerRegistry);
    files = [];
  });

  afterEach(() => {
    registry.dispose();
    prefs.setDefaultConfigEditor(editorId);
    files.forEach(file => file.dispose());
  });

  const createFile = (name, path, type = 'file') => {
    const file = new cv.ui.manager.model.FileItem(name, path).set({ type, writeable: true });
    files.push(file);
    return file;
  };
  const getHandler = (file, type) => {
    const handler = registry.getFileHandler(file, type);
    return handler && handler.Clazz.basename;
  };

  it('should find a handler for every kind of file', () => {
    expect(getHandler(createFile('image.PNG', 'media'))).toBe('Image');
    expect(getHandler(createFile('style.css', 'media'))).toBe('Source');
    expect(getHandler(createFile('media', null, 'dir'))).toBe('Folder');
    expect(getHandler(createFile('hidden.php'))).toBe('Config');
    expect(getHandler(createFile('CometVisu-Icons').set({ fake: true }))).toBe('Icons');
    expect(getHandler(createFile('README'))).toBe('Source');
    expect(getHandler(createFile('archive.zip'))).toBeNull();
  });

  it('should show the differences of two files', () => {
    const compare = new cv.ui.manager.model.CompareFiles(
      createFile('visu_config.xml'),
      createFile('visu_config_a.xml')
    );

    expect(getHandler(compare)).toBe('Diff');
    compare.dispose();
  });

  it('should open configs in the editor the user prefers', () => {
    const config = createFile('visu_config.xml');

    expect(getHandler(config)).toBe('Source');
    prefs.setDefaultConfigEditor('xml');

    expect(getHandler(config)).toBe('Tree');
    prefs.setDefaultConfigEditor('visual');

    expect(getHandler(config)).toBe('Visual');
    prefs.setDefaultConfigEditor('source');

    expect(getHandler(config)).toBe('Source');
  });

  it('should offer all handlers of a certain type', () => {
    const config = createFile('visu_config.xml');
    const getNames = type => registry.getAllFileHandlers(config, type).map(({ Clazz }) => Clazz.basename);

    expect(getNames('edit').sort()).toEqual(['Source', 'Tree', 'Visual']);
    expect(getNames('view')).toEqual(['Config']);
    expect(registry.hasFileHandler(config, 'view')).toBeTrue();
    expect(registry.hasFileHandler(createFile('style.css'), 'view')).toBeFalse();
  });

  it('should not use a default editor that is not suitable for the file', () => {
    const { Tree } = cv.ui.manager.editor;
    const config = createFile('visu_config.xml');
    registry.setDefault(Tree.SUPPORTED_FILES, Tree, true, true);

    expect(getHandler(config, 'edit')).toBe('Tree');
    config.setTemporary(true);

    expect(getHandler(config, 'edit')).not.toBe('Tree');
    config.set({ temporary: false, writeable: false });

    expect(getHandler(config, 'edit')).not.toBe('Tree');
  });
});
