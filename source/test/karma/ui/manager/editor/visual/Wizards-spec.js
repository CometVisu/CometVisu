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

describe('testing the wizards of the visual editor', () => {
  let schema;
  let wizards;
  let source;
  let icons = '';
  let Wizards;
  const URL = '/source/resource/manager/visual-wizards.xml';

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
    schema = new cv.ui.manager.model.Schema('/source/resource/visu_config_tile.xsd');
    // the test server has no /resource path, and there might be custom widgets of the developer
    const loadXml = schema.loadXml;
    schema.loadXml = path =>
      loadXml.call(schema, '/source/' + path.replace('config/custom_visu_config.xsd', 'custom_visu_config.xsd'));
    await new Promise(resolve => {
      schema.onLoaded(resolve);
    });
    Wizards = cv.ui.manager.editor.visual.Wizards;
    source = new DOMParser().parseFromString(await (await fetch(URL)).text(), 'text/xml');
    for (const font of cv.ui.manager.editor.visual.IconChooser.FONTS) {
      icons += await (await fetch('/source/resource/' + font)).text();
    }
  });

  beforeEach(async () => {
    spyOn(Wizards, 'getUrl').and.returnValue(URL);
    wizards = await Wizards.getWizards();
  });

  it('should have all texts in both languages', () => {
    const required = {
      wizard: ['name', 'description'],
      step: ['question'],
      option: ['name'],
      value: ['name']
    };
    for (const [parent, names] of Object.entries(required)) {
      for (const element of source.querySelectorAll(parent)) {
        for (const name of names) {
          for (const lang of ['en', 'de']) {
            const text = element.querySelector(`:scope > ${name}[lang="${lang}"]`);

            expect(text && text.textContent.trim())
              .withContext(`${element.closest('wizard').id} ${parent} ${name} ${lang}`)
              .toBeTruthy();
          }
        }
      }
    }
  });

  it('should only use what the schema knows', () => {
    const transforms = cv.ui.manager.editor.data.Provider.get('cv-address@transform').data.map(({ value }) => value);
    // the first element with this name that is allowed anywhere
    const find = name => {
      const queue = [schema.getElementNode('config')];
      const known = new Set();
      while (queue.length > 0) {
        const element = queue.shift();
        for (const childName of Object.keys(element.getAllowedElements())) {
          const child = element.getSchemaElementForElementName(childName);
          if (childName === name && child) {
            return child;
          }
          if (child && !known.has(childName)) {
            known.add(childName);
            queue.push(child);
          }
        }
      }
      return null;
    };

    expect(wizards.map(({ id }) => id)).toEqual([
      'value',
      'visibility',
      'lock',
      'up-to-date',
      'coloring',
      'progress',
      'background',
      'history',
      'popup'
    ]);
    for (const { id, icon, address, element, self, withoutSlot, otherSlots, steps } of wizards) {
      expect(icons).toMatch(new RegExp(`\\.${icon}::?before`));
      if (element) {
        const check = (node, schemaElement) => {
          const allowed = schemaElement.getAllowedAttributes();
          for (const { name, value } of node.attributes) {
            expect(allowed[name] && allowed[name].isValueValid(value)).withContext(`${id} ${name}`).toBe(true);
          }
          for (const child of node.children) {
            expect(schemaElement.isChildElementAllowed(child.nodeName)).withContext(child.nodeName).toBe(true);
            check(child, schemaElement.getSchemaElementForElementName(child.nodeName));
          }
        };
        check(element, find('cv-info').getSchemaElementForElementName(element.nodeName));

        expect(address).toBeNull();
        for (const name of withoutSlot) {
          expect(find(name).isChildElementAllowed(element.nodeName)).withContext(name).toBe(true);
        }
        for (const owner of [find(element.nodeName), ...self.map(find)]) {
          for (const { attribute, owner: child, values, isText } of steps.flatMap(({ options }) => options || [])) {
            const allowed = (child ? owner.getSchemaElementForElementName(child) : owner).getAllowedAttributes();

            expect(allowed[attribute]).withContext(attribute).toBeDefined();
            for (const value of isText ? [] : values) {
              expect(allowed[attribute].isValueValid(value.id)).withContext(value.id).toBe(true);
            }
          }
        }
        continue;
      }
      if (address.hasAttribute('transform')) {
        expect(transforms).toContain(address.getAttribute('transform'));
        expect(transforms).toContain('OH:' + address.getAttribute('openhab'));
      }
      for (const [name, slot] of Object.entries(otherSlots)) {
        const { slot: allowed } = find(name).getSchemaElementForElementName('cv-address').getAllowedAttributes();

        expect(allowed.isValueValid(slot)).withContext(name).toBe(true);
      }

      for (const { slot, withClass, values } of steps.filter(({ type }) => type === 'component')) {
        expect(values.filter(({ isDefault }) => isDefault).length).toBe(1);
        for (const name of ['cv-info', 'cv-status-chart', ...withClass]) {
          const widget = find(name);
          for (const { id: child, description, isDefault, defaults, options } of values) {
            expect(description).withContext(child).toBeTruthy();
            if (isDefault && !withClass.includes(name)) {
              // it is part of the template of the widget
              continue;
            }
            const allowed = widget.getSchemaElementForElementName(child).getAllowedAttributes();

            expect(withClass.includes(name) || allowed.slot.isValueValid(slot)).withContext(child).toBe(true);
            // otherwise the user could not change it
            expect(options.map(({ attribute }) => attribute)).toEqual(jasmine.arrayContaining(Object.keys(defaults)));
            const examples = options.flatMap(({ attribute, values: texts }) => texts.map(text => [attribute, text.id]));
            for (const [attribute, text] of [...Object.entries(defaults), ...examples]) {
              expect(allowed[attribute].isValueValid(text)).withContext(`${child} ${attribute} ${text}`).toBe(true);
            }
          }
        }
      }

      expect(steps[0].type).withContext(id).toBe('address');
      expect(withoutSlot.length).toBeGreaterThan(0);
      for (const name of withoutSlot) {
        const element = find(name);

        expect(element && element.isChildElementAllowed('cv-address')).withContext(name).toBe(true);
        const allowed = element.getSchemaElementForElementName('cv-address').getAllowedAttributes();

        expect(allowed.slot ? allowed.slot.isOptional() : true).withContext(name).toBe(true);
        for (const attribute of ['mode', 'target'].filter(attribute => address.hasAttribute(attribute))) {
          expect(allowed[attribute].isValueValid(address.getAttribute(attribute))).withContext(name).toBe(true);
        }
        for (const { attribute, values } of steps
          .flatMap(({ options }) => options || [])
          .filter(({ owner, isText }) => !owner && !isText)) {
          // the default has to be one of them
          expect(values.map(value => value.id)).toContain(address.getAttribute(attribute));
          for (const value of values) {
            expect(allowed[attribute].isValueValid(value.id)).withContext(value.id).toBe(true);
          }
        }
      }
    }
  });

  it('should describe the steps in the current language', async () => {
    const manager = qx.locale.Manager.getInstance();
    const locale = manager.getLocale();
    try {
      manager.setLocale('de');
      const [value, visibility] = await Wizards.getWizards();

      expect(visibility.name).toBe('Sichtbarkeit');
      expect(visibility.steps.map(({ type }) => type)).toEqual(['address', 'mapping', 'options']);
      expect(value.steps.map(({ type, attribute }) => [type, attribute])).toEqual([
        ['address', undefined],
        ['component', undefined],
        ['mapping', 'mapping'],
        ['styling', 'styling'],
        ['options', undefined]
      ]);

      expect(value.required).toBe(true);
      expect(visibility.required).toBe(false);
      expect(visibility.steps[1].attribute).toBeNull();
      expect(visibility.steps[1].values).toEqual([
        { id: 'true', name: 'sichtbar' },
        { id: 'false', name: 'ausgeblendet' }
      ]);
      manager.setLocale('en');

      expect((await Wizards.getWizards())[1].name).toBe('Visibility');
    } finally {
      manager.setLocale(locale);
    }
  });

  it('should not accept unknown steps', async () => {
    const broken = '<wizards><wizard><binding><cv-address/></binding><step type="color"/></wizard></wizards>';
    spyOn(cv.ui.manager.editor.visual.Definitions, 'load').and.resolveTo(
      new DOMParser().parseFromString(broken, 'text/xml')
    );

    await expectAsync(Wizards.getWizards()).toBeRejectedWithError(/color/);
  });
});
