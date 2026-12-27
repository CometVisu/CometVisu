/* VirtualElementItem-spec.js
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
 * Unit tests for the items in the tree of the config editor
 */
describe('testing the items of the element tree', () => {
  let appRoot;
  let item;
  let touch;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  beforeEach(function () {
    appRoot = this.createManagerRoot();
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    touch = false;
    const get = qx.core.Environment.get;
    spyOn(qx.core.Environment, 'get').and.callFake(key => (key === 'device.touch' ? touch : get.call(qx.core.Environment, key)));
  });

  afterEach(function () {
    item.destroy();
    this.flushDisposeQueue();
    appRoot.destroy();
  });

  const create = () => {
    item = new cv.ui.manager.tree.VirtualElementItem();
    item.addLabel('text');
    appRoot.add(item);
    return item;
  };

  it('should show the state of the element', () => {
    create().set({ name: 'switch', status: 'error', temporary: true, sortable: true, dragging: true });
    const label = item.getChildControl('label');

    expect(item.getContentElement().getAttribute('data-nodename')).toBe('switch');
    expect([label, item.getChildControl('icon')].every(child => child.hasState('error'))).toBeTrue();
    expect([item.hasState('temporary'), item.hasState('drag')]).toEqual([true, true]);
    expect(item.getChildControl('move-button').isVisible()).toBeTrue();
    item.set({ status: 'valid', temporary: false, sortable: false, dragging: false });

    expect([label.hasState('error'), label.hasState('valid')]).toEqual([false, true]);
    expect([item.hasState('temporary'), item.hasState('drag')]).toEqual([false, false]);
    expect(item.getChildControl('move-button').isVisible()).toBeFalse();
    item.resetStatus();

    expect(label.hasState('valid')).toBeFalse();
  });

  it('should show the menu only on touch devices', () => {
    const model = new qx.core.Object();
    model.getEditor = () => null;
    create().setModel(model);

    expect(item.hasChildControl('menu-button')).toBeFalse();
    item.destroy();
    touch = true;
    const menu = new qx.ui.menu.Menu();
    menu.setEditor = jasmine.createSpy('setEditor');
    menu.setElement = jasmine.createSpy('setElement');
    qx.Class.define('cvtest.Menu', { extend: qx.ui.menu.Menu, events: { action: 'qx.event.type.Data' } });
    spyOn(cv.ui.manager.contextmenu, 'ConfigElement').and.callFake(function () {
      const result = new window.cvtest.Menu();
      result.setEditor = menu.setEditor;
      result.setElement = menu.setElement;
      return result;
    });
    create().setModel(model);
    const button = item.getChildControl('menu-button');

    expect(item.hasState('touch')).toBeTrue();
    expect(button.isVisible()).toBeTrue();
    expect(menu.setElement).toHaveBeenCalledOnceWith(model);
    const actions = [];
    item.addListener('action', ev => actions.push(ev.getData()));
    button.getMenu().fireDataEvent('action', 'delete');

    expect(actions).toEqual(['delete']);
    item.resetModel();

    expect(button.isVisible()).toBeFalse();
    menu.dispose();
    model.dispose();
    qx.Class.undefine('cvtest.Menu');
  });
});
