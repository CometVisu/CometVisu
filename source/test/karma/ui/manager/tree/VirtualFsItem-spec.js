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

describe('an entry of the file tree', () => {
  let appRoot;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  let file;
  let item;
  let rename;

  beforeEach(function () {
    appRoot = this.createManagerRoot();
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    rename = jasmine.createSpy('rename');
    spyOn(cv.ui.manager.control.FileController, 'getInstance').and.returnValue({ rename });
    file = new cv.ui.manager.model.FileItem('media').set({ type: 'dir', loaded: true });
    item = new cv.ui.manager.tree.VirtualFsItem();
    item.setModel(file);
    file.bind('editing', item, 'editing');
  });

  afterEach(function () {
    item.destroy();
    file.dispose();
    this.flushDisposeQueue();
    appRoot.destroy();
  });

  const press = key => item._onKeypress({ getKeyIdentifier: () => key });
  const field = () => item.getChildControl('edit');

  it('should rename the file', () => {
    file.setEditing(true);

    expect(field().getValue()).toBe('media');
    expect(field().isVisible()).toBeTrue();
    field().setValue('images');
    press('Enter');

    expect(rename).toHaveBeenCalledOnceWith(file, 'images');
    expect(field().isVisible()).toBeFalse();
  });

  it('should not rename the file if it is canceled', () => {
    file.setEditing(true);
    field().setValue('images');
    press('Escape');

    expect(rename).not.toHaveBeenCalled();
    // can be edited again
    expect(file.isEditing()).toBeFalse();
    file.setEditing(true);

    expect(field().getValue()).toBe('media');
    expect(field().isVisible()).toBeTrue();
    press('Enter');

    expect(rename).not.toHaveBeenCalled();
    expect(file.isEditing()).toBeFalse();
  });

  it('should not rename the trash to its label', () => {
    const trash = new cv.ui.manager.model.FileItem('.trash').set({ type: 'dir', trash: true, loaded: true });
    item.setModel(trash);
    item.setEditing(true);
    press('Enter');

    expect(rename).not.toHaveBeenCalled();
    trash.dispose();
  });

  it('should show the state of the file', () => {
    file.set({ temporary: true, valid: false });

    expect(item.hasState('temporary')).toBeTrue();
    expect(item.getChildControl('icon').hasState('error')).toBeTrue();
    file.set({ temporary: false, valid: true });

    expect(item.hasState('temporary')).toBeFalse();
    expect(item.getChildControl('icon').hasState('error')).toBeFalse();
  });
});
