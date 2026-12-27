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

describe('testing undo and redo of moved elements in the manager', () => {
  let schema;
  let changes;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    schema = new cv.ui.manager.model.Schema('/source/resource/visu_config_tile.xsd');
    // the test server has no /resource path
    const loadXml = schema.loadXml;
    schema.loadXml = path => loadXml.call(schema, '/source/' + path);
    await new Promise(resolve => {
      schema.onLoaded(resolve);
    });
  });

  beforeEach(() => {
    changes = [];
  });

  /**
   * Loads a config, all changes of its elements are stored in the changes array.
   * @param content {String} content of the page
   * @return {Function} returns the element with the given ID
   */
  function load(content) {
    const doc = new DOMParser().parseFromString(
      `<config version="1"><main><cv-page id="page">${content}</cv-page></main></config>`,
      'text/xml'
    );
    const elements = {};
    const editor = {
      addUndo: change => changes.push(change),
      updateModified() {}
    };
    const init = element => {
      element.load();
      if (element.isElement()) {
        elements[element.getNode().getAttribute('id')] = element;
      }
      element.getChildren().forEach(init);
      element.getEditor = () => editor;
    };
    init(new cv.ui.manager.model.XmlElement(doc.documentElement, schema.getElementNode('config'), null));
    return id => elements[id];
  }

  /**
   * Makes also sure that the order is the same in the model and in the document
   * @param element {cv.ui.manager.model.XmlElement}
   * @return {String} IDs of the children
   */
  function order(element) {
    const ids = element
      .getChildren()
      .toArray()
      .map(child => child.getNode().getAttribute('id'))
      .join('');

    expect(Array.from(element.getNode().children).map(child => child.id).join('')).toBe(ids);
    return ids;
  }

  const WIDGETS = ['a', 'b', 'c', 'd'].map(id => `<cv-switch id="${id}"/>`).join('\n');

  it('should restore the order after all possible moves inside the same parent', () => {
    for (const moved of 'abcd') {
      for (const target of 'abcd'.replace(moved, '')) {
        for (const method of ['moveBefore', 'moveAfter']) {
          const get = load(WIDGETS);
          const page = get('page');

          expect(get(moved)[method](get(target))).toBeTrue();
          const expected = 'abcd'
            .replace(moved, '')
            .replace(target, method === 'moveBefore' ? moved + target : target + moved);
          const change = changes.pop();
          const name = `${moved} ${method} ${target}`;

          expect(order(page)).withContext(name).toBe(expected);
          for (let i = 0; i < 2; i++) {
            expect(change.undo()).toBeTrue();
            expect(order(page)).withContext('undo ' + name).toBe('abcd');
            expect(change.redo()).toBeTrue();
            expect(order(page)).withContext('redo ' + name).toBe(expected);
          }
        }
      }
    }
  });

  it('should restore the order after moving to another parent', () => {
    for (const [method, target, expected] of [
      ['moveBefore', 'y', 'xby'],
      ['moveAfter', 'y', 'xyb'],
      ['moveInside', 'group', 'xyb']
    ]) {
      const get = load(`<cv-group id="source">${WIDGETS}</cv-group>
        <cv-group id="group"><cv-switch id="x"/><cv-switch id="y"/></cv-group>`);

      expect(get('b')[method](get(target))).toBeTrue();
      const change = changes.pop();
      for (let i = 0; i < 2; i++) {
        expect(order(get('source'))).toBe('acd');
        expect(order(get('group'))).toBe(expected);
        change.undo();

        expect(order(get('source'))).toBe('abcd');
        expect(order(get('group'))).toBe('xy');
        change.redo();
      }
    }
  });

  it('should restore the order when the children have a fixed sequence', () => {
    const get = load(`
      <cv-switch id="s1"><cv-address id="a" slot="address"/><cv-address id="b" slot="address"/><cv-address id="c" slot="address"/><span id="x"/></cv-switch>
      <cv-switch id="s2"><cv-address id="d" slot="address"/><span id="y"/></cv-switch>`);

    expect(get('c').moveBefore(get('a'))).toBeTrue();
    const change = changes.pop();

    expect(order(get('s1'))).toBe('cabx');
    change.undo();

    expect(order(get('s1'))).toBe('abcx');
    change.redo();

    expect(order(get('s1'))).toBe('cabx');
    change.undo();

    expect(get('b').moveInside(get('s2'))).toBeTrue();
    const inside = changes.pop();

    expect(order(get('s2'))).toBe('dby');
    inside.undo();

    expect(order(get('s1'))).toBe('abcx');
    expect(order(get('s2'))).toBe('dy');
    inside.redo();

    expect(order(get('s2'))).toBe('dby');
  });

  it('should restore the order when several moves are undone', () => {
    const get = load(WIDGETS);
    const page = get('page');
    const orders = [order(page)];
    for (const [moved, method, target] of [
      ['d', 'moveBefore', 'a'],
      ['b', 'moveAfter', 'c'],
      ['c', 'moveBefore', 'd'],
      ['a', 'moveAfter', 'b']
    ]) {
      get(moved)[method](get(target));
      orders.push(order(page));
    }
    for (let i = changes.length - 1; i >= 0; i--) {
      changes[i].undo();

      expect(order(page)).toBe(orders[i]);
    }
    changes.forEach((change, i) => {
      change.redo();

      expect(order(page)).toBe(orders[i + 1]);
    });
  });
});
