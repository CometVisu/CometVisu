/* Tree-spec.js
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
 * Unit tests for the helper functions for trees of widgets and elements
 */
describe('testing cv.util.Tree', () => {
  const { Tree } = cv.util;

  const widget = (type, parent) => {
    const children = [];
    const instance = { get$$type: () => type, getParentWidget: () => parent, getChildren: () => children };
    if (parent) {
      parent.getChildren().push(instance);
    }
    return instance;
  };

  it('should find parents and children of a widget', () => {
    const page = widget('page', null);
    const group = widget('group', page);
    const inner = widget('group', group);
    const text = widget('text', inner);

    expect(Tree.getParentWidget(text)).toBe(inner);
    expect(Tree.getParentWidget(text, 'page')).toBe(page);
    expect(Tree.getParentWidget(text, 'navbar')).toBeNull();
    expect(Tree.getChildWidgets(group)).toEqual([inner]);
    expect(Tree.getChildWidgets(inner, 'group')).toEqual([]);
  });

  it('should find the data of the parent', () => {
    const model = cv.data.Model.getInstance();
    model.setWidgetData('id_', { $$type: 'page', children: ['id_0', 'id_1_'] });
    model.setWidgetData('id_0', { $$type: 'group', children: ['id_0_3'] });
    model.setWidgetData('id_0_3', { $$type: 'text' });
    model.setWidgetData('id_1_', { $$type: 'page', children: ['id_1_0'] });
    model.setWidgetData('id_1_0', { $$type: 'text' });

    expect(Tree.getParentData('id_0_3').$$type).toBe('group');
    expect(Tree.getParentData('id_1_0').children).toEqual(['id_1_0']);
    expect(Tree.getParentData('id_1_').children).toContain('id_1_');
    expect(Tree.getParentData('id_')).toBeNull();
  });

  describe('elements', () => {
    let root;
    const $ = selector => root.querySelector(selector);

    beforeEach(() => {
      root = document.createElement('div');
      root.innerHTML =
        '<div id="pages"><div class="page"><div class="group outer"><div class="group"><i></i></div></div></div></div><b></b>';
      document.body.appendChild(root);
    });

    afterEach(() => root.remove());

    it('should know the children', () => {
      expect(Tree.isChildOf($('i'), $('.page'))).toBeTrue();
      expect(Tree.isChildOf($('.page'), $('.page'))).toBeTrue();
      expect(Tree.isChildOf($('b'), $('.page'))).toBeFalse();
    });

    it('should find the closest element', () => {
      expect(Tree.getClosest($('i'), 'i')).toBe($('i'));
      expect(Tree.getClosest($('i'), '.page')).toBe($('.page'));
      expect(Tree.getClosest($('i'), '.unknown')).toBeNull();
    });

    it('should find the parents inside the pages', () => {
      expect(Tree.getParent($('i'), '#pages', '.group').length).toBe(2);
      expect(Tree.getParent($('i'), '#pages', '.group', 1)).toEqual([$('.outer > .group')]);
      expect(Tree.getParent($('i'), '.outer', null)).toEqual([$('.outer > .group'), $('.outer')]);
    });

    it('should also accept an element that is not part of a page', () => {
      expect(Tree.getParent($('b'), null, '.page')).toEqual([]);
      expect(Tree.getParent(document.createElement('i'), null, '.page')).toEqual([]);
    });
  });
});
