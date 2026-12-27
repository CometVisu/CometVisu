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

describe('testing the templates of the visual editor', () => {
  let schema;
  let templates;
  let icons;
  let TemplatesClass;
  const doc = content => new DOMParser().parseFromString(`<config>${content || ''}</config>`, 'text/xml');

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    TemplatesClass = cv.ui.manager.editor.visual.Templates;
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
    schema = new cv.ui.manager.model.Schema('/source/resource/visu_config_tile.xsd');
    // the test server has no /resource path
    const loadXml = schema.loadXml;
    schema.loadXml = path => loadXml.call(schema, '/source/' + path);
    await new Promise(resolve => {
      schema.onLoaded(resolve);
    });
    icons = '';
    for (const font of cv.ui.manager.editor.visual.IconChooser.FONTS) {
      icons += await (await fetch('/source/resource/' + font)).text();
    }
  });

  beforeEach(async () => {
    spyOn(TemplatesClass, 'getUrl').and.returnValue('/source/resource/manager/visual-templates.xml');
    templates = await TemplatesClass.getTemplates();
  });

  const byId = id => templates.find(template => template.id === id);

  // problems that would make the config invalid
  const check = (node, schemaElement) => {
    const problems = [];
    const allowed = schemaElement.getAllowedAttributes();
    for (const { name, value } of node.attributes) {
      if (!allowed[name] || !allowed[name].isValueValid(value)) {
        problems.push(`${node.nodeName}@${name}="${value}"`);
      }
    }
    for (const [name, attribute] of Object.entries(allowed)) {
      // the ID of a page is created by the editor
      if (!attribute.isOptional() && !node.hasAttribute(name) && name !== 'id') {
        problems.push(`${node.nodeName}@${name} is missing`);
      }
    }
    for (const child of node.children) {
      const childSchema = schemaElement.getSchemaElementForElementName(child.nodeName);
      problems.push(...(childSchema ? check(child, childSchema) : [`${node.nodeName} > ${child.nodeName}`]));
    }
    return problems;
  };

  it('should only contain valid elements', () => {
    const find = path =>
      path
        .split(' ')
        .reduce((elem, name) => elem.getSchemaElementForElementName(name), schema.getElementNode('config'));
    const page = find('main cv-page');
    // everything else can be added to a page
    const parents = {
      header: schema.getElementNode('config'),
      footer: schema.getElementNode('config'),
      nav: find('header'),
      'cv-breadcrumbs': find('header'),
      'cv-menu-item': find('header nav cv-menu'),
      summary: find('main cv-page cv-group'),
      'cv-button': find('main cv-page cv-popup'),
      'cv-value': find('main cv-page cv-popup'),
      'cv-slider': find('main cv-page cv-popup'),
      'cv-image': find('main cv-page cv-popup')
    };
    const transforms = cv.ui.manager.editor.data.Provider.get('cv-address@transform').data.map(({ value }) => value);

    expect(templates.length).toBeGreaterThan(15);
    expect(new Set(templates.map(({ id }) => id)).size).toBe(templates.length);
    for (const template of templates) {
      for (const config of [doc(), doc('<main><cv-address transform="OH:switch"/></main>')]) {
        const node = TemplatesClass.createNode(template, config);

        expect(check(node, (parents[node.nodeName] || page).getSchemaElementForElementName(node.nodeName)))
          .withContext(template.id)
          .toEqual([]);
        expect(node.outerHTML).not.toContain('{name}');
        for (const address of node.querySelectorAll('cv-address')) {
          const transform = address.getAttribute('transform');

          expect(address.textContent).toBe('-');
          // stopping a shutter has no transform on its own
          expect(transforms.concat('DPT:1.010')).withContext(template.id).toContain(transform);
          expect(transform.startsWith('OH:')).toBe(config.querySelector('main') !== null);
        }
      }
    }
  });

  it('should use existing icons and have all texts in both languages', () => {
    const manager = qx.locale.Manager.getInstance();
    const locale = manager.getLocale();
    for (const template of templates) {
      const used = [template.icon].concat(
        Array.from(template.content.querySelectorAll('cv-icon')).map(icon => icon.textContent),
        template.content.hasAttribute('icon') ? template.content.getAttribute('icon') : []
      );
      for (const icon of used) {
        expect(icons).toMatch(new RegExp(`\\.${icon}::?before`));
      }
      for (const parent of [template.content.closest('template'), template.content.closest('category')]) {
        for (const name of parent.id ? ['name', 'description'] : ['name']) {
          for (const lang of ['en', 'de']) {
            expect(parent.querySelector(`:scope > ${name}[lang="${lang}"]`).textContent.trim())
              .withContext(`${template.id} ${name} ${lang}`)
              .not.toBe('');
          }
        }
      }
    }

    expect(manager.getLocale()).toBe(locale);
  });

  it('should be translated', async () => {
    spyOn(qx.locale.Manager.getInstance(), 'getLanguage').and.returnValue('de');
    const template = (await TemplatesClass.getTemplates()).find(({ id }) => id === 'switch');

    expect(template.name).toBe('Schalter');
    expect(TemplatesClass.createNode(template, doc()).querySelector('span').textContent).toBe('Schalter');

    qx.locale.Manager.getInstance().getLanguage.and.returnValue('fr');

    expect((await TemplatesClass.getTemplates()).find(({ id }) => id === 'switch').name).toBe('Switch');
  });

  it('should use the transforms of the backend', () => {
    const down = config => {
      const address = TemplatesClass.createNode(byId('shutter'), config).querySelector('[slot="stopAddress"]');

      expect(address.hasAttribute('openhab')).toBeFalse();
      expect(address.hasAttribute('openhab-value')).toBeFalse();
      return address.getAttribute('transform') + ' ' + address.getAttribute('value');
    };

    expect(down(doc())).toBe('DPT:1.010 1');
    expect(down(doc('<cv-meta><cv-backend type="openhab"/></cv-meta>'))).toBe('OH:rollershutter -1');
    expect(down(doc('<cv-meta><cv-backend type="knxd"/></cv-meta>'))).toBe('DPT:1.010 1');
    // what is used is more reliable
    expect(
      down(doc('<cv-meta><cv-backend type="openhab"/></cv-meta><main><cv-address transform="DPT:1.001"/></main>'))
    ).toBe('DPT:1.010 1');
  });

  it('should name elements like the user sees them', () => {
    const { ElementNames } = cv.ui.manager.editor.visual;
    const title = content => ElementNames.getTitle(doc(content).documentElement.firstElementChild);

    expect(title('<cv-switch><cv-address>1/4/0</cv-address></cv-switch>')).toBe('Switch');
    expect(
      title('<cv-switch><span slot="secondaryLabel">b</span><span slot="primaryLabel"> a\n c</span></cv-switch>')
    ).toBe('Switch "a c"');

    expect(title('<cv-page name="tr(\'kitchen\')"/>')).toBe('Page "kitchen"');
    expect(title('<h1>-</h1>')).toBe('Heading');
    expect(title('<h1>Welcome</h1>')).toBe('Heading "Welcome"');
    expect(title(`<p>${'x'.repeat(100)}</p>`)).toBe(`Text "${'x'.repeat(40)}…"`);
    // widgets that are defined in the config
    expect(title('<my-widget/>')).toBe('my-widget');
  });

  it('should offer the templates in a list', async () => {
    const appRoot = new qx.ui.container.Composite(new qx.ui.layout.Canvas());
    const { AbstractChooser, IconChooser, TemplateChooser } = cv.ui.manager.editor.visual;
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    spyOn(AbstractChooser.prototype, 'placeToWidget');
    spyOn(AbstractChooser.prototype, 'show');
    spyOn(IconChooser, 'getIcons').and.resolveTo([]);
    const chooser = new TemplateChooser();
    chooser.setValidator(({ element }) => element !== 'cv-page');
    await chooser.open(null);
    const found = text => {
      chooser.getChildControl('search').setValue(text);
      return chooser._found.map(item => item.value);
    };

    expect(found('')).not.toContain('page');
    expect(found('')[0]).toBe('switch');
    expect(found('').pop()).toBe('#other');
    // names are more important than descriptions, others are found by the name of their element
    expect(found('va')[0]).toBe('value');
    expect(found('cv-rtc')).toEqual(['thermostat']);
    expect(found('lamp')).toEqual(['switch', 'dimmer']);

    const events = [];
    chooser.addListener('select', ev => events.push(ev.getData().value));
    chooser._onKeyPress({ getKeyIdentifier: () => 'Enter', stop() {} });

    expect(events).toEqual(['switch']);
    expect(chooser.getChildControl('list').getHtml()).toContain('data-template="dimmer"');
    chooser.destroy();
    appRoot.destroy();
  });
});
