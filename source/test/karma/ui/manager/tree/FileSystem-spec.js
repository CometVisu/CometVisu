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

describe('the file tree', () => {
  let appRoot;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  let events;
  let folder;
  let menu;
  let root;
  let tree;

  beforeEach(function () {
    appRoot = this.createManagerRoot();
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    menu = new qx.ui.menu.Menu();
    menu.configure = jasmine.createSpy('configure');
    spyOn(cv.ui.manager.contextmenu.GlobalFileItem, 'getInstance').and.returnValue(menu);
    root = new cv.ui.manager.model.FileItem('.').set({ type: 'dir', loaded: true });
    folder = new cv.ui.manager.model.FileItem('media', null, root).set({ type: 'dir', loaded: true });
    root.getChildren().push(folder);
    root.getChildren().push(new cv.ui.manager.model.FileItem('visu_config.xml', null, root).set({ type: 'file' }));
    tree = new cv.ui.manager.tree.FileSystem(root);
    events = [];
    tree.addListener('changeSelection', ev => events.push([ev.getData().node.getName(), ev.getData().mode]));
    jasmine.clock().install();
  });

  afterEach(function () {
    jasmine.clock().uninstall();
    tree.destroy();
    root
      .getChildren()
      .toArray()
      .slice()
      .forEach(child => child.dispose());
    root.dispose();
    menu.destroy();
    this.flushDisposeQueue();
    appRoot.destroy();
  });

  const getFile = () => root.getChildren().getItem(1);

  it('should wait for a double tap before a file is shown', () => {
    tree.setSelection(getFile());

    expect(events).toEqual([]);
    jasmine.clock().tick(600);

    expect(events).toEqual([['visu_config.xml', 'tap']]);
    expect(menu.configure).toHaveBeenCalledWith(getFile());
  });

  it('should not show the preview after a double tap', () => {
    tree.setSelection(getFile());
    tree._onDblTapTreeSelection();
    jasmine.clock().tick(600);

    expect(events).toEqual([['visu_config.xml', 'dbltap']]);
  });

  it('should show folders immediately', () => {
    tree.setSelection(folder);

    expect(events).toEqual([['media', 'tap']]);
  });

  it('should open the same folders after reloading', () => {
    tree.getChildControl('tree').openNode(folder);
    spyOn(root, 'reload').and.callFake((callback, context) => callback.call(context));
    spyOn(root, 'openPath');
    tree.reload();

    expect(root.openPath).toHaveBeenCalledWith('media');
  });

  it('should be disabled while a name is edited', () => {
    qx.event.message.Bus.dispatchByName('cv.manager.tree.enable', false);

    expect(tree.getChildControl('tree').isEnabled()).toBeFalse();
    qx.event.message.Bus.dispatchByName('cv.manager.tree.enable', true);

    expect(tree.getChildControl('tree').isEnabled()).toBeTrue();
  });

  it('should only accept known types of files', () => {
    const { FileSystem } = cv.ui.manager.tree;

    expect(FileSystem.isAccepted('image/png')).toBeTrue();
    expect(FileSystem.isAccepted('application/zip')).toBeFalse();
    expect(FileSystem.getMimetypeFromSuffix('svg')).toBe('image/svg+xml');
  });
});
