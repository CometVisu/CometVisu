/* XmlElementContent-spec.js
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
 * Contents, validation and paths of the config elements in the manager
 */
describe('testing the config elements of the manager', () => {
  const schemas = {};
  let undos;
  let editor;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    for (const [structure, name] of [['pure', 'visu_config'], ['tile', 'visu_config_tile']]) {
      const schema = new cv.ui.manager.model.Schema(`/source/resource/${name}.xsd`);
      // the test server has no /resource path
      const loadXml = schema.loadXml;
      schema.loadXml = path => loadXml.call(schema, '/source/' + path);
      await new Promise(resolve => {
        schema.onLoaded(resolve);
      });
      schemas[structure] = schema;
    }
  });

  beforeEach(() => {
    undos = [];
    editor = Object.create(cv.ui.manager.editor.AbstractEditor.prototype);
    editor.addUndo = change => undos.push(change);
    editor.updateModified = () => {};
  });

  const load = (source, structure = 'pure') => {
    const doc = new DOMParser().parseFromString(source, 'text/xml');
    const root = new cv.ui.manager.model.XmlElement(
      doc.documentElement,
      schemas[structure].getElementNode(doc.documentElement.nodeName),
      editor
    );
    const init = element => {
      element.load();
      element.getChildren().forEach(init);
    };
    init(root);
    return root;
  };
  const pure = content =>
    load(`<pages design="metal" lib_version="10"><meta/><page name="Start">${content}</page></pages>`);
  const get = (root, selector) => root.getNode().querySelector(selector).$$widget;
  const undo = () => undos.pop().undo();

  describe('content', () => {
    it('should change the content of elements that can contain everything', () => {
      const root = pure('<custom><b class="x">old</b></custom>');
      const custom = get(root, 'custom');
      custom.setAttributes({ '#innerHTML': '<i>new</i>' });

      expect(custom.getNode().innerHTML).toBe('<i>new</i>');
      expect(custom.isModified()).toBeTrue();
      const change = undos[0];
      undo();

      expect(custom.getNode().innerHTML).toBe('<b class="x">old</b>');
      expect(custom.isModified()).toBeFalse();
      change.redo();

      expect(custom.getNode().innerHTML).toBe('<i>new</i>');
      // invalid content is ignored
      custom.setAttributes({ '#innerHTML': '<i>new' });

      expect(custom.getNode().innerHTML).toBe('<i>new</i>');
      expect(undos.length).toBe(0);
    });

    it('should not be a change if the content is the same', () => {
      const custom = get(pure('<custom><b>old</b></custom>'), 'custom');
      custom.setAttributes({ '#innerHTML': '<b>old</b>' });

      expect(undos.length).toBe(0);
      expect(custom.isModified()).toBeFalse();
    });

    it('should change a whole element', () => {
      const root = pure('<template name="t"><value name="v"><div a="1"/></value></template>');
      const value = get(root, 'value');
      const source = '<value name="v2"><span/></value>';
      value.setAttributes({ '#outerHTML': source });

      expect(root.getNode().querySelector('template').innerHTML).toBe(source);
      expect(root.getNode().querySelector('value').$$widget).toBe(value);
      undo();

      expect(root.getNode().querySelector('template').innerHTML).toBe('<value name="v"><div a="1"/></value>');
      expect(value.isModified()).toBeFalse();
    });

    it('should be possible to rename elements inside of custom contents', () => {
      const root = pure('<custom><b>a</b></custom>');
      const child = get(root, 'custom').getChildren().getItem(0);
      child.setAttributes({ '#outerHTML': '<i>b</i>' });

      expect(root.getNode().querySelector('custom').innerHTML).toBe('<i>b</i>');
      expect(child.getName()).toBe('i');
      expect(get(root, 'i')).toBe(child);
      undo();

      expect(root.getNode().querySelector('custom').innerHTML).toBe('<b>a</b>');
      expect(child.getName()).toBe('b');
    });

    it('should apply the hints of an address to its parent', () => {
      const root = pure('<switch><address transform="DPT:1.001" mode="read">1/1/1</address></switch>');
      const address = get(root, 'address');
      const text = address.getChildren().getItem(0);
      text.setAttributes({ '#text': '1/1/2', transform: 'DPT:5.001' });

      expect(address.getNode().outerHTML).toBe('<address transform="DPT:5.001" mode="read">1/1/2</address>');
      expect(undos.length).toBe(1);
      undo();

      expect(address.getNode().outerHTML).toBe('<address transform="DPT:1.001" mode="read">1/1/1</address>');
    });

    it('should change comments', () => {
      const root = pure('<!-- a comment that is too long to be shown completely --><text/>');
      const comment = root.getChildren().getItem(1).getChildren().getItem(0);

      expect(comment.getDisplayName()).toBe('a comment that is too long...');
      comment.setAttributes({ '#comment': 'new' });

      expect(comment.getNode().nodeValue).toBe('new');
      expect(comment.getDisplayName()).toContain('new');
      expect(comment.getWidgetPath()).toBe('');
      undo();

      expect(comment.isModified()).toBeFalse();
    });

    it('should not accept invalid values', () => {
      const root = pure('<slide min="1"/><text/>');
      const slide = get(root, 'slide');
      const error = spyOn(slide, 'error');

      expect(slide.setAttribute('min', 'abc').changed).toBeFalse();
      expect(slide.setAttribute('unknown', '1').changed).toBeFalse();
      expect(error).toHaveBeenCalledTimes(2);
      expect(slide.setAttribute('min', '').changed).toBeTrue();
      expect(slide.getNode().outerHTML).toBe('<slide/>');
      slide.setAttributes({ '#innerHTML': '<b/>' });

      expect(slide.getNode().outerHTML).toBe('<slide/>');
    });
  });

  describe('validation', () => {
    const getError = (content, selector) => {
      const element = get(pure(content), selector);
      element.validate();
      return element.isValid() ? '' : '' + element.getInvalidMessage();
    };

    it('should find invalid attributes', () => {
      expect(getError('<slide min="1"/>', 'slide')).toBe('');
      expect(getError('<slide min="abc"/>', 'slide')).not.toBe('');
      expect(getError('<slide unknown="1"/>', 'slide')).toContain('unknown');
      expect(getError('<switch><address/></switch>', 'address')).toContain('<br/>');
    });

    it('should find invalid texts', () => {
      const address = '<address transform="DPT:1.001">1/1/1</address>';

      expect(getError(`<switch>${address}</switch>`, 'address')).toBe('');
      const root = pure(`<switch>${address}</switch>`);
      const text = get(root, 'address').getChildren().getItem(0);
      text.getNode().nodeValue = '';
      text.load(true);
      text.validate();

      expect(get(root, 'address').isValid()).toBeFalse();
    });

    it('should accept the attributes of the root element', () => {
      const root = load(
        '<pages xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" design="metal" lib_version="10" xsi:noNamespaceSchemaLocation="../visu_config.xsd"><page/></pages>'
      );
      root.validate();

      expect('' + root.getInvalidMessage()).toBe('');
      expect(root.isValid()).toBeTrue();
    });
  });

  describe('children', () => {
    it('should know what can be added', () => {
      const names = element => element.getAddableChildren();
      const root = pure('<text><label>a</label></text><text><label><icon name="a"/></label></text><switch/>');
      const [filled, withIcon] = Array.from(root.getNode().querySelectorAll('label')).map(node => node.$$widget);

      // no text next to another one
      expect(names(filled)).toContain('icon');
      expect(names(filled)).not.toContain('#text');
      expect(names(withIcon)).toContain('#text');
      expect(names(filled.getChildren().getItem(0))).toEqual([]);
      const text = get(root, 'text');

      expect(names(text)).not.toContain('label');
      text.getChildren().getItem(0).remove();

      expect(names(text)).toContain('label');
    });

    it('should not be possible to delete required elements', () => {
      const root = pure(
        '<switch><address transform="DPT:1.001">1/1/1</address><address transform="DPT:1.001">1/1/2</address></switch>'
      );
      const [first, second] = get(root, 'switch').getChildren().toArray();

      expect([first, second].map(child => child.isDeletable())).toEqual([true, true]);
      expect(first.isRequired()).toBe(get(root, 'switch').getSchemaElement().getRequiredElements().includes('address'));
      expect(get(root, 'meta').isRequired()).toBeFalse();
      expect(root.isRequired()).toBeTrue();
      // the text of an address
      expect(first.getChildren().getItem(0).isDeletable()).toBeFalse();
      first.setEditable(false);

      expect(first.isDeletable()).toBeFalse();
    });

    it('should be added at the right position', () => {
      const root = load('<config version="1"><main/></config>', 'tile');
      const add = name => {
        const node = root.getNode().ownerDocument.createElement(name);
        const schemaElement = root.getSchemaElement().getSchemaElementForElementName(name);
        const child = new cv.ui.manager.model.XmlElement(node, schemaElement, null);
        return root.insertChild(child, -1, false, 'added');
      };
      const order = () => Array.from(root.getNode().children).map(node => node.nodeName);

      expect(add('footer')).toBeTrue();
      expect(add('cv-meta')).toBeTrue();
      expect(add('header')).toBeTrue();
      expect(order()).toEqual(['cv-meta', 'header', 'main', 'footer']);
      undos.reverse().forEach(change => change.undo());

      expect(order()).toEqual(['main']);
      const other = new cv.ui.manager.model.XmlElement(
        root.getNode().ownerDocument.createElement('cv-switch'),
        schemas.tile.getElementNode('config'),
        null
      );

      expect(root.findPositionForChild(other)).toBe(-1);
      expect(root.insertChild(other, -1)).toBeFalse();
      expect(root.insertChild(other, 0)).toBeFalse();
    });
  });

  describe('path of the widget', () => {
    it('should find the widgets of the Pure structure', () => {
      const root = pure(
        '<layout/><navbar position="top"><text/></navbar><!-- comment --><text id="a"><label>a</label></text>' +
          '<group><layout/><switch/><switch id="b"/></group><page name="Sub"><text id="c"/></page>'
      );
      const path = selector => get(root, selector).getWidgetPath();

      expect(path('pages > page')).toBe('#id_');
      expect(path('navbar')).toBe('navbarTop');
      expect(path('text[id=a]')).toBe('#id_1');
      expect(path('text[id=a] > label')).toBe('#id_1');
      expect(path('switch[id=b]')).toBe('#id_2_1');
      expect(path('page > page')).toBe('#id_3_');
      expect(path('text[id=c]')).toBe('#id_3_0');
      expect(get(root, 'meta').getWidgetPath()).toBe('');
    });

    it('should find the widgets of the Tile structure', () => {
      const root = load(
        '<config version="1"><cv-meta/><main><cv-page id="start"><cv-group><cv-switch><cv-address slot="address"/></cv-switch></cv-group></cv-page><cv-page><cv-switch class="b"/></cv-page></main></config>',
        'tile'
      );
      const path = selector => get(root, selector).getWidgetPath();

      expect(path('cv-page')).toBe('#start');
      expect(path('cv-switch')).toBe('#start > *:nth-child(1) > *:nth-child(1)');
      expect(path('cv-address')).toBe('#start > *:nth-child(1) > *:nth-child(1)');
      expect(path('.b')).toBe('config > *:nth-child(2) > *:nth-child(2) > *:nth-child(1)');
      expect(path('cv-meta')).toBe('');
    });
  });
});
