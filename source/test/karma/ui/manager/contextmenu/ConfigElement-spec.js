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

describe('the context menu of the xml editor', () => {
  let appRoot;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  let clipboard;
  let editor;
  let element;
  let menu;

  beforeEach(function () {
    appRoot = this.createManagerRoot();
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    clipboard = null;
    editor = { getClipboard: () => clipboard };
    menu = new cv.ui.manager.contextmenu.ConfigElement();
    menu.getEditor = () => editor;
    element = createElement('page', { children: ['switch'] });
  });

  afterEach(function () {
    menu.destroy();
    this.flushDisposeQueue();
    appRoot.destroy();
  });

  const createElement = (name, { children = [], editable = true, deletable = true } = {}) => {
    const item = Object.create(cv.ui.manager.model.XmlElement.prototype);
    return Object.assign(item, {
      getName: () => name,
      isEditable: () => editable,
      getShowEditButton: () => true,
      getAddableChildren: () => children,
      isChildAllowedAtPosition: () => true,
      bind: (property, target, targetProperty) => target.set(targetProperty, deletable),
      removeRelatedBindings: () => {}
    });
  };
  const show = item => {
    menu._applyElement(item, null);
    menu.getElement = () => item;
    menu._maintainClipboardButtons();
  };
  const getEnabled = () =>
    ['view', 'edit', 'delete', 'cut', 'copy', 'paste', 'create'].filter(name => {
      const button = menu.getChildControl(name + '-button');
      return button.isEnabled() && button.getVisibility() === 'visible';
    });

  it('should offer everything that is possible with an element', () => {
    show(element);

    expect(getEnabled()).toEqual(['edit', 'delete', 'cut', 'copy', 'create']);
    show(createElement('switch', { deletable: false }));

    expect(getEnabled()).toEqual(['edit', 'copy']);
  });

  it('should not change a config that is not writeable', () => {
    clipboard = createElement('switch');
    show(createElement('page', { children: ['switch'], editable: false }));

    expect(getEnabled()).toEqual(['view', 'copy']);
  });

  it('should only paste elements that are allowed', () => {
    clipboard = createElement('switch');
    show(element);

    expect(getEnabled()).toContain('paste');
    clipboard = createElement('meta');
    show(element);

    expect(getEnabled()).not.toContain('paste');
    clipboard = createElement('switch');
    element.isChildAllowedAtPosition = () => false;
    show(element);

    expect(getEnabled()).not.toContain('paste');
  });

  it('should tell the editor what to do', () => {
    const actions = [];
    menu.addListener('action', ev => actions.push(ev.getData()));
    show(element);
    menu.getChildControl('cut-button').execute();

    expect(actions).toEqual([{ action: 'cut', element }]);
  });
});
