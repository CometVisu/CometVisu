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

describe('testing the fields of the visual editor', () => {
  const CONFIG = `<config>
  <cv-meta>
    <cv-translations><language name="de"><tr key="Kitchen">Küche</tr><tr key="Light">Licht</tr></language></cv-translations>
  </cv-meta>
  <main>
    <cv-page id="start" name="tr('Kitchen')">
      <cv-group name="One" open="false"/>
      <cv-switch mapping="OnOff">
        <cv-address slot="address" transform="DPT:1.001">1/4/0</cv-address>
        <cv-address slot="address" mode="read">1/4/1</cv-address>
        <cv-icon slot="icon" class="ri-home-line big"/>
        <span slot="primaryLabel" tr="true">Light</span>
      </cv-switch>
      <cv-shutter><cv-address slot="upAddress">-</cv-address><span slot="primaryLabel">Shutter</span></cv-shutter>
      <cv-small-status><label slot="label">Text</label><cv-address slot="address">1/4/0</cv-address></cv-small-status>
      <cv-info><cv-address slot="address">1/4/0</cv-address><cv-round-progress slot="value-component"/></cv-info>
      <cv-link href="#"><cv-icon slot="icon">ri-link</cv-icon><span slot="label">Link</span></cv-link>
      <h1>Heading</h1>
    </cv-page>
  </main>
</config>`;
  let schema;
  let root;
  let Fields;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
    Fields = cv.ui.manager.editor.visual.ElementFields;
    schema = new cv.ui.manager.model.Schema('/source/resource/visu_config_tile.xsd');
    const loadXml = schema.loadXml;
    // there are no texts for the custom widgets of the developer, always use the default file
    schema.loadXml = path =>
      loadXml.call(schema, '/source/' + path.replace('config/custom_visu_config.xsd', 'custom_visu_config.xsd'));
    await new Promise(resolve => {
      schema.onLoaded(resolve);
    });
  });

  beforeEach(() => {
    const node = qx.xml.Document.fromString(CONFIG).documentElement;
    root = new cv.ui.manager.model.XmlElement(node, schema.getElementNode('config'));
  });

  const get = name => {
    const find = element => {
      element.load();
      for (const child of element.getChildren().toArray()) {
        const found = child.getName() === name ? child : find(child);
        if (found) {
          return found;
        }
      }
      return null;
    };
    return find(root);
  };
  const fields = element => {
    const map = {};
    Fields.getFields(element).forEach(field => {
      map[field.id] = field;
    });
    return map;
  };
  const xml = element => element.getNode().outerHTML.replace(/>\s+</g, '><');

  it('should only show the namespace of the data types if it is needed', () => {
    const labels = prefix => {
      const options = Fields.getTransformOptions(prefix);
      return Object.fromEntries(
        options.map(({ value, label, group }) => [value, group ? `${group}: ${label}` : label])
      );
    };
    const knx = labels('DPT');

    expect(knx['DPT:5.001']).toBe('Scaling [5.001]');
    expect(knx['DPT:1']).toBe('1 bit [1]');
    expect(knx['OH:switch']).toBeUndefined();
    expect(knx['']).not.toContain(':');
    expect(Fields.getTransformOptions('DPT').slice(0, 3).map(({ value }) => value)).toEqual(['', 'DPT:1', 'DPT:1.001']);
    const openhab = labels('OH');

    expect(openhab['OH:switch']).toBe('Switch');
    expect(openhab['OH:thing-status']).toBe('Thing [thing-status]');
    // the selected one is shown without its section
    const all = labels(null);

    expect(all['DPT:5.001']).toBe('KNX: Scaling [DPT:5.001]');
    expect(all['OH:switch']).toBe('openHAB: Switch [OH:switch]');
    expect(all['MQTT:number']).toBe('MQTT: Number [MQTT:number]');
    expect(all['']).toMatch(/^.+: /);
  });

  it('should show the options in sections', () => {
    const appRoot = new qx.ui.container.Composite();
    const Owner = qx.Class.define(null, { extend: qx.ui.core.Widget, include: cv.ui.manager.editor.visual.MInputs });
    const owner = new Owner();
    const commit = jasmine.createSpy('commit');
    const select = owner._createSelect(Fields.getTransformOptions(null), commit);
    appRoot.add(select.widget);
    const sections = () => {
      const list = select.widget.getChildControl('dropdown').getChildControl('list');
      return list.getGroups().toArray().slice();
    };

    expect(sections().slice(1)).toEqual(['KNX', 'openHAB', 'MQTT', 'ioBroker']);
    select.update('OH:switch');

    expect(select.widget.getValue().getValue()).toBe('OH:switch');
    expect(commit).not.toHaveBeenCalled();
    // the incremental search, it also selects what has been found
    select.widget.setDelegate({ filter: option => option.getLabel().startsWith('Switch') });

    expect(sections()).toContain('openHAB');
    expect(sections()).not.toContain('???');
    select.widget.setDelegate({});
    commit.calls.reset();
    select.update('custom');

    expect(sections().length).toBe(6);
    select.setOptions(Fields.getTransformOptions('DPT'));

    expect(sections()).toEqual([]);
    expect(commit).not.toHaveBeenCalled();
    appRoot.destroy();
    owner.destroy();
  });

  it('should list the content of a widget', () => {
    const list = Fields.getFields(get('cv-switch'));

    expect(list.filter(field => field.section !== 'advanced').map(field => field.id)).toEqual([
      'span:primaryLabel',
      'span:secondaryLabel',
      'cv-icon:icon',
      'cv-address:address:0',
      'cv-address:address:1'
    ]);
    const map = fields(get('cv-switch'));

    expect(map['span:primaryLabel'].value).toBe('Light');
    expect(map['span:secondaryLabel'].value).toBe('');
    expect(map['cv-icon:icon'].value).toBe('ri-home-line');
    expect(map['cv-address:address:0'].value).toEqual({
      address: '1/4/0',
      transform: 'DPT:1.001',
      mode: 'readwrite',
      backend: ''
    });

    expect(map['cv-address:address:1'].value.mode).toBe('read');
    expect(map['@mapping'].section).toBe('advanced');
    // most widgets have the right size from their template
    expect(map['@size'].section).toBe('advanced');
  });

  it('should explain the widgets and their fields', () => {
    const element = get('cv-switch');
    const map = fields(element);

    expect(Fields.getExplanation(element)).toContain('Switches something on and off');
    // also if the text is translated, that is only the case in the demo config
    expect(map['span:primaryLabel'].help).toBe('First line of text, e.g. the name of the device.');
    expect(fields(get('cv-page'))['@name'].help).not.toMatch(/translat/i);
    expect(fields(get('h1'))['@tr']).toBeUndefined();
    expect(fields(get('span'))['@tr']).toBeUndefined();
    expect(map['span:secondaryLabel'].help).toContain('Second line of text');
    expect(map['cv-icon:icon'].help).toContain('Icon that is always shown');
    expect(map['cv-address:address:0'].help).toContain('Address that is switched by a click');
    // the data type and the mode have no label of their own
    expect(map['cv-address:address:0'].help).toContain('<code>DPT:1.001</code>');
    // described by the type of the attribute
    expect(map['@size'].help).toContain('{columns}x{rows}');
    expect(map['@button-size'].help).toBe('Defines the button size.');
  });

  it('should not explain the data type of an address that does not exist yet', () => {
    const map = fields(get('cv-shutter'));

    expect(map['cv-address:downAddress:0'].help).toBe('Address for the button that moves the shutter down.');
  });

  it('should have a text for every field of the widgets, pages and groups', () => {
    const page = get('cv-page');
    const names = Object.keys(page.getSchemaElement().getAllowedElements()).filter(name => name.startsWith('cv-'));

    expect(names).toContain('cv-group');
    expect(names).toContain('cv-energy');
    for (const name of names) {
      const node = root.getNode().ownerDocument.createElement(name);
      const element = new cv.ui.manager.model.XmlElement(
        node,
        page.getSchemaElement().getSchemaElementForElementName(name),
        null,
        page
      );

      expect(Fields.getExplanation(element)).withContext(name).not.toBe('');
      if (name !== 'cv-widget') {
        expect(Fields.getManualUrl(element)).withContext(name).toContain('/config/structure-tile/');
      }

      expect(
        Fields.getFields(element)
          .filter(field => !field.help)
          .map(field => field.id)
      )
        .withContext(name)
        .toEqual([]);
    }
  });

  it('should explain everything that can be added to a popup', () => {
    const page = get('cv-page');
    const create = (parent, name) =>
      new cv.ui.manager.model.XmlElement(
        page.getNode().ownerDocument.createElement(name),
        parent.getSchemaElement().getSchemaElementForElementName(name),
        null,
        parent
      );
    const popup = create(page, 'cv-popup');
    const names = Object.keys(popup.getSchemaElement().getAllowedElements()).filter(name => !name.startsWith('#'));

    expect(names).toContain('cv-button');
    expect(names).toContain('cv-svg-round-value');
    for (const name of names) {
      const element = create(popup, name);

      expect(Fields.getExplanation(element)).withContext(name).not.toBe('');
      if (name.startsWith('cv-') && name !== 'cv-icon') {
        // the content of an icon is described by the explanation
        const missing = Fields.getFields(element).filter(field => !field.help);

        expect(missing.map(field => field.id)).withContext(name).toEqual([]);
      }
    }

    expect(Fields.getManualUrl(create(popup, 'cv-svg-round-value'))).toContain('svg-round-value.html');
  });

  it('should explain headings, texts and addresses', () => {
    expect(Fields.getExplanation(get('h1'))).toContain('A heading');
    // the address of a slot extends the common type
    expect(Fields.getExplanation(get('cv-address'))).toContain('Connects an element with a value of the backend');
    expect(fields(get('cv-address'))['cv-address::0'].help).not.toContain('Connects');
    expect(fields(get('cv-link'))['span:label'].help).toBe('Text below the icon.');
  });

  it('should name the title and the caption of a widget differently', () => {
    const page = get('cv-page');
    const create = name =>
      new cv.ui.manager.model.XmlElement(
        page.getNode().ownerDocument.createElement(name),
        page.getSchemaElement().getSchemaElementForElementName(name),
        null,
        page
      );
    const chart = fields(create('cv-status-chart'));

    expect(chart['span:title'].label).toBe('Title');
    expect(chart['span:label'].label).toBe('Caption');
    expect(fields(create('cv-link'))['span:label'].label).toBe('Title');
  });

  describe('the content of a cv-dynamic', () => {
    let refs;

    beforeEach(() => {
      const doc = new DOMParser().parseFromString(
        `<config><main><cv-page id="start" name="Start">
          <cv-group name="Around"><cv-dynamic>
            <cv-ref when="living" selector="#rooms > cv-group[name=Living]"/>
            <cv-ref when="kids" selector="#rooms > cv-group > *:not(summary)"/>
            <cv-ref when="broken" selector="#rooms > ["/>
            <cv-ref/>
          </cv-dynamic></cv-group>
          <cv-page id="rooms" name="Rooms">
            <cv-group name="Living"><cv-switch/></cv-group><cv-group name="Bath &quot;1&quot;"><cv-group/></cv-group>
            <cv-group name="tr('kitchen')"/><cv-group name="Same"/><cv-group name="Same"/><cv-group id="own" name="Own"/>
          </cv-page>
        </cv-page></main></config>`,
        'text/xml'
      );
      refs = Array.from(doc.querySelectorAll('cv-ref'));
    });

    const getOptions = node => Fields._getReferenceOptions(node);

    it('should describe what is shown', () => {
      const { ElementNames } = cv.ui.manager.editor.visual;

      expect(refs.map(ref => ElementNames.getOwnTitle(ref))).toEqual([
        'living → Rooms › Living',
        'kids → #rooms > cv-group > *:not(summary)',
        'broken → #rooms > [',
        ''
      ]);
    });

    it('should offer all other groups', () => {
      const options = getOptions(refs[0]);

      expect(options.map(({ label }) => label)).toEqual([
        'Rooms › Living',
        'Rooms › Bath "1"',
        'Rooms › Bath "1" › Group',
        'Rooms › kitchen',
        'Rooms › Same',
        'Rooms › Same',
        'Rooms › Own'
      ]);
      // the way the user has written it is kept
      expect(options[0].value).toBe('#rooms > cv-group[name=Living]');
      expect(getOptions(refs[3])[0].value).toBe('');
      expect(getOptions(refs[3])[1].value).toBe('#rooms > cv-group[name="Living"]');
    });

    it('should create selectors that only find this group', () => {
      const doc = refs[0].ownerDocument;
      const groups = Array.from(doc.querySelectorAll('#rooms cv-group'));

      expect(groups.map(group => Array.from(doc.querySelectorAll(Fields.getSelector(group))))).toEqual(
        groups.map(group => [group])
      );
      // the visu has another name for it
      expect(Fields.getSelector(groups[3])).toBe('#rooms > cv-group:nth-of-type(3)');
      expect(Fields.getSelector(groups[6])).toBe('#own');
    });
  });

  it('should have a name for all values that can be selected', () => {
    // names of formats, classes and sizes, the slots are set by the editor
    const technical = ['slot', 'class', 'variant', 'operator', 'theme', 'auth-type'];
    const settings = ['cv-backend', 'cv-loader', 'cv-state-notification'];
    const missing = new Set();
    const visited = new Set();
    const visit = element => {
      const type = element && element.getNode();
      // some elements can have any content
      if (!type || visited.has(type)) {
        return;
      }
      visited.add(type);
      if (!settings.includes(element.getName())) {
        for (const [name, attribute] of Object.entries(element.getAllowedAttributes())) {
          attribute
            .getEnumeration()
            .filter(value => !technical.includes(name) && !/^[\d.x]+$/.test(value))
            .filter(value => Fields.getValueLabel(name, value) === value)
            .forEach(value => missing.add(`${element.getName()}@${name}=${value}`));
        }
      }
      for (const child of Object.keys(element.getAllowedElements())) {
        if (!child.startsWith('#') && child !== '*') {
          visit(element.getSchemaElementForElementName(child));
        }
      }
    };
    visit(root.getSchemaElement());

    expect(visited.size).toBeGreaterThan(50);
    expect(Array.from(missing)).toEqual([]);
    expect(Fields.getValueLabel('size', '2x1')).toBe('2x1');
    expect(Fields.getValueLabel('toString', 'x')).toBe('x');
  });

  it('should use the names of the values in the explanations', () => {
    expect(fields(get('cv-page'))['@visible-on'].help).toContain('<i>Small screens</i>');
    const names = { a: 'First', b: 'b' };

    expect(
      Fields.nameValues('<code>a</code> = First, <code>b</code> = <code>c</code>.', value => names[value] || value)
    ).toBe('<i>First</i>, <code>b</code> = <code>c</code>.');
  });

  it('should link to the online manual', () => {
    const { DocumentationMapping } = cv.ui.manager.model.schema;

    expect(Fields.getManualUrl(get('cv-switch'))).toMatch(
      /^https:\/\/www\.cometvisu\.org\/docs\/en\/[^/]+\/manual\/config\/structure-tile\/widgets\/switch\.html#tile-switch$/
    );
    // also with another prefix in the manual
    expect(Fields.getManualUrl(get('cv-page'))).toContain('#tile-component-page');
    expect(Fields.getManualUrl(get('h1'))).toBeNull();
    expect(DocumentationMapping.getUrl('_base', 'en')).toBeNull();
    expect(DocumentationMapping.getUrl('toString', 'en')).toBeNull();
  });

  it('should convert the texts of the schema to HTML and to plain text', () => {
    const { mapping, mode } = get('cv-switch')
      .getSchemaElement()
      .getSchemaElementForElementName('cv-address')
      .getAllowedAttributes();

    expect(mapping.getDocumentation()[0]).toMatch(
      /See also <a class="doclink"[^>]* href="https:[^"]*#tile-element-mapping">Mapping<\/a>\./
    );
    expect(mapping.getPlainDocumentation()[0]).toMatch(/See also Mapping\.$/);
    expect(mode.getDocumentation()[0]).toContain('<code>read</code>');
    expect(mode.getPlainDocumentation()[0]).not.toMatch(/[<`]/);

    // everything else is not HTML
    const node = mode.getNode().cloneNode(true);
    node.removeAttribute('ref');
    node.setAttribute('name', 'test');
    node.innerHTML =
      '<xsd:annotation xmlns:xsd="http://www.w3.org/2001/XMLSchema"><xsd:documentation xml:lang="en">an &lt;ul&gt;</xsd:documentation></xsd:annotation>';
    const attribute = new cv.ui.manager.model.schema.Attribute(node, schema);

    expect(attribute.getDocumentation()).toEqual(['an &lt;ul&gt;']);
    expect(attribute.getPlainDocumentation()).toEqual(['an <ul>']);
    attribute.dispose();
  });

  it('should know the backends and their data types', () => {
    const doc = root.getNode().ownerDocument;
    const meta = doc.querySelector('cv-meta');

    // without backends in the config, the data types that are used decide
    expect(Fields.getBackends(doc)).toEqual([]);
    expect(Fields.getBackendType(doc, '')).toBe('knxd');
    expect(Fields.getBackendType(doc, 'other')).toBeNull();
    expect(fields(get('cv-switch'))['cv-address:address:0'].transformPrefix).toBe('DPT');

    meta.insertAdjacentHTML(
      'afterbegin',
      '<cv-backend type="openhab"/><cv-backend type="mqtt" name="broker"/><cv-backend type="knxd"/>'
    );

    expect(Fields.getBackends(doc)).toEqual([
      { name: 'main', type: 'openhab', isDefault: true },
      { name: 'broker', type: 'mqtt', isDefault: false }
    ]);

    expect(Fields.getBackendType(doc, '')).toBe('openhab');
    expect(Fields.getBackendType(doc, 'broker')).toBe('mqtt');

    meta.querySelector('[name="broker"]').setAttribute('default', 'true');

    expect(Fields.getBackendType(doc, '')).toBe('mqtt');

    const field = fields(get('cv-switch'))['cv-address:address:0'];

    expect(field.backends.length).toBe(2);
    expect(field.transformPrefix).toBe('MQTT');
    Fields.setValue(field, { backend: 'main' });

    expect(field.child.getAttribute('backend')).toBe('main');
    expect(fields(get('cv-switch'))['cv-address:address:0'].transformPrefix).toBe('OH');
  });

  it('should only offer what is allowed', () => {
    // either icons or labels
    expect(fields(get('cv-small-status'))['cv-icon:icon']).toBeUndefined();
    // the slot is already used by something else, that is still listed
    const info = fields(get('cv-info'));

    expect(info['cv-icon:value-component']).toBeUndefined();
    expect(info['element:0'].child.getName()).toBe('cv-round-progress');

    // there is only one slot, but the schema does not know its name
    expect(fields(get('cv-link'))['span:label'].value).toBe('Link');
    // elements inside of a page are not part of the page
    expect(Fields.getFields(get('cv-page')).every(field => field.id.startsWith('@'))).toBeTrue();
    expect(Fields.getAddableAddresses(get('cv-page'))).toEqual([]);
    expect(Fields.getAddableAddresses(get('cv-shutter'))).toContain('tileAddress');
  });

  it('should know the addresses a widget needs', () => {
    const rules = name => get(name).getSchemaElement().getSlotRules();

    expect(rules('cv-switch')).toEqual({ required: ['address'], atLeastOne: [] });
    expect(rules('cv-info')).toEqual({ required: ['address'], atLeastOne: [] });
    expect(rules('cv-shutter')).toEqual({
      required: [],
      atLeastOne: ['downAddress', 'stopAddress', 'upAddress', 'positionAddress']
    });

    expect(rules('cv-link')).toEqual({ required: [], atLeastOne: [] });
  });

  it('should allow to remove the label of links', () => {
    const element = get('cv-link');

    expect(fields(element)['span:label'].removable).toBeTrue();
    Fields.setValue(fields(element)['span:label'], '');

    expect(xml(element)).toBe('<cv-link href="#"><cv-icon slot="icon">ri-link</cv-icon></cv-link>');
    Fields.setValue(fields(element)['span:label'], 'Link');

    expect(element.isValid()).toBeTrue();
  });

  it('should know the real defaults, as they are not written to the config', () => {
    const getDefault = (name, attribute) => {
      const type = schema.getReferencedNode('complexType', name);
      return type.querySelector(`attribute[name="${attribute}"]`).getAttribute('default');
    };

    expect(getDefault('axis', 'show-line')).toBe('false');
    expect(getDefault('cv-energy', 'pagination')).toBe('horizontal');
    expect(getDefault('cv-flow', 'pagination')).toBe('none');
  });

  it('should not remove the last address of a required slot', () => {
    const element = get('cv-switch');
    const tile = Fields.addAddress(element, 'tileAddress');
    const field = name => fields(element)[name];

    expect(field('cv-address:address:0').required).toBeTrue();
    expect(field('cv-address:tileAddress:0').required).toBeFalse();
    // there is another one
    expect(field('cv-address:address:0').removable).toBeTrue();
    Fields.remove(field('cv-address:address:1'));

    expect(field('cv-address:address:0').removable).toBeFalse();
    expect(field('cv-address:tileAddress:0').removable).toBeTrue();
    // another element takes over the slot
    tile.setAttributes({ slot: 'address' });

    expect(field('cv-address:address:0').removable).toBeTrue();
  });

  it('should keep at least one of the addresses if none of them is required', () => {
    const element = get('cv-shutter');
    Fields.addAddress(element, 'tileAddress');

    expect(fields(element)['cv-address:upAddress:0'].required).toBeFalse();
    expect(fields(element)['cv-address:upAddress:0'].removable).toBeFalse();
    Fields.addAddress(element, 'positionAddress');

    expect(fields(element)['cv-address:upAddress:0'].removable).toBeTrue();
  });

  it('should use the required slot for new elements', () => {
    const node = qx.xml.Document.fromString('<cv-media-player><cv-address/></cv-media-player>').documentElement;
    const page = get('cv-page').getSchemaElement();
    Fields.initRequiredAttributes(node, page.getSchemaElementForElementName('cv-media-player'));

    expect(node.firstElementChild.getAttribute('slot')).toBe('playPauseAddress');
  });

  it('should add and remove child elements', () => {
    const element = get('cv-shutter');
    Fields.setValue(fields(element)['span:secondaryLabel'], 'Kitchen');
    Fields.setValue(fields(element)['cv-address:downAddress:0'], { address: '1/2/3', transform: 'DPT:1.008' });

    expect(xml(element)).toBe(
      '<cv-shutter><cv-address slot="upAddress">-</cv-address>' +
        '<cv-address slot="downAddress" mode="write" value="1" transform="DPT:1.008">1/2/3</cv-address>' +
        '<span slot="primaryLabel">Shutter</span><span slot="secondaryLabel">Kitchen</span></cv-shutter>'
    );
    // not configured yet
    expect(fields(element)['cv-address:upAddress:0'].value.address).toBe('');

    Fields.setValue(fields(element)['span:secondaryLabel'], '');
    Fields.remove(fields(element)['cv-address:downAddress:0']);

    expect(xml(element)).toBe(
      '<cv-shutter><cv-address slot="upAddress">-</cv-address><span slot="primaryLabel">Shutter</span></cv-shutter>'
    );
    // at least one is required
    expect(fields(element)['cv-address:upAddress:0'].removable).toBeFalse();
    Fields.setValue(fields(element)['cv-address:upAddress:0'], { address: '' });

    expect(element.getNode().querySelector('cv-address').textContent).toBe('-');
  });

  it('should change icons that are configured in different ways', () => {
    const element = get('cv-switch');
    Fields.setValue(fields(element)['cv-icon:icon'], 'ri-star-line');

    expect(element.getNode().querySelector('cv-icon').outerHTML).toBe(
      '<cv-icon slot="icon" class="big">ri-star-line</cv-icon>'
    );
    Fields.setValue(fields(element)['cv-icon:icon'], 'knxuf-light_light');

    expect(fields(element)['cv-icon:icon'].value).toBe('knxuf-light_light');
    Fields.setValue(fields(element)['cv-icon:icon'], '');

    expect(element.getNode().querySelector('cv-icon')).toBeNull();
  });

  it('should keep translations as long as there is one', () => {
    const element = get('cv-switch');
    const label = element.getNode().querySelector('span');
    Fields.setValue(fields(element)['span:primaryLabel'], 'Kitchen');

    expect(label.getAttribute('tr')).toBe('true');
    Fields.setValue(fields(element)['span:primaryLabel'], 'Something else');

    expect(label.hasAttribute('tr')).toBeFalse();

    const page = get('cv-page');

    expect(fields(page)['@name'].value).toBe('Kitchen');
    Fields.setValue(fields(page)['@name'], 'Light');

    expect(page.getAttribute('name')).toBe('tr(\'Light\')');
    Fields.setValue(fields(page)['@name'], 'Something else');

    expect(page.getAttribute('name')).toBe('Something else');
  });

  it('should close groups by removing the attribute', () => {
    const group = get('cv-group');

    // the value is not relevant for the visu
    expect(fields(group)['@open'].value).toBe('true');
    Fields.setValue(fields(group)['@open'], '');

    expect(group.getNode().hasAttribute('open')).toBeFalse();
  });

  it('should edit texts directly', () => {
    const heading = get('h1');
    Fields.setValue(fields(heading).text, 'New');

    expect(xml(heading)).toBe('<h1>New</h1>');
    Fields.setValue(fields(heading).text, '');
    Fields.setValue(fields(heading).text, 'Again');

    expect(xml(heading)).toBe('<h1>Again</h1>');
  });

  it('should validate addresses inside of widgets', () => {
    const field = fields(get('cv-switch'))['cv-address:address:0'];

    for (const address of ['1/2/3', 'Item_Name', 'topic/sub-topic/value', '{{ address }}', '']) {
      expect(Fields.isValid(field, { address })).withContext(address).toBeTrue();
    }

    expect(Fields.isValid(field, { address: '1/2/3 ?' })).toBeFalse();
    expect(Fields.isValid(fields(get('cv-switch'))['@size'], '1x1')).toBeTrue();
    expect(Fields.isValid(fields(get('cv-switch'))['@size'], '9x9')).toBeFalse();
  });

  it('should validate numbers', () => {
    const { delay } = fields(get('cv-switch'))['cv-address:address:0'].child.getSchemaElement().getAllowedAttributes();

    expect(['1', '20', '+5'].every(value => delay.isValueValid(value))).toBeTrue();
    expect(['0', '-1', '1.5', 'x'].some(value => delay.isValueValid(value))).toBeFalse();
  });

  it('should inherit everything from the type an element extends', () => {
    const address = fields(get('cv-switch'))['cv-address:address:0'].child;

    expect(Object.keys(address.getSchemaElement().getAllowedAttributes())).toEqual(
      jasmine.arrayContaining(['slot', 'transform', 'mode', 'value', 'on', 'target'])
    );
    address.load();
    address.validate();

    expect(address.getInvalidMessage()).toBe('');
    expect(address.isValid()).toBeTrue();
    const icon = get('cv-icon');
    icon.load();
    icon.validate();

    // this icon has no text, that is also allowed
    expect(icon.getInvalidMessage()).toBe('');
    const { child } = fields(get('cv-link'))['cv-icon:icon'];
    child.load();
    const text = child.getChildren().getItem(0);
    text.load();

    expect(text.getText()).toBe('ri-link');
  });

  it('should have a name for every attribute', () => {
    const found = new Set();
    const missing = new Set();
    const duplicates = new Set();
    const check = schemaElement => {
      const names = Object.keys(schemaElement.getAllowedAttributes()).filter(
        name => !Fields.HIDDEN_ATTRIBUTES.includes(name)
      );
      const key = schemaElement.getName() + '|' + names.join();
      if (found.has(key)) {
        return;
      }
      found.add(key);
      const labels = Object.assign(
        {},
        Fields.ATTRIBUTE_LABELS,
        Fields.ELEMENT_ATTRIBUTE_LABELS[schemaElement.getName()]
      );
      const used = new Map();
      for (const name of names) {
        if (!labels[name]) {
          missing.add(schemaElement.getName() + '@' + name);
          continue;
        }
        const label = Fields.translate(labels[name]);
        if (used.has(label)) {
          duplicates.add(`${schemaElement.getName()}: ${used.get(label)}, ${name}`);
        }
        used.set(label, name);
      }
      for (const child of Object.values(schemaElement.getAllowedElements())) {
        // the settings have names of their own
        if (child && child.getAllowedAttributes && child.getName() !== 'cv-meta') {
          check(child);
        }
      }
    };
    check(root.getSchemaElement());

    expect(found.size).toBeGreaterThan(50);
    expect(Array.from(missing)).toEqual([]);
    expect(Array.from(duplicates)).toEqual([]);
  });

  it('should start with the title and use names that fit to the widget', () => {
    const add = (name, content) => {
      const { documentElement } = qx.xml.Document.fromString(
        `<config><main><cv-page id="p" name="P">${content}</cv-page></main></config>`
      );
      root = new cv.ui.manager.model.XmlElement(documentElement, schema.getElementNode('config'));
      return get(name);
    };
    const labels = element =>
      Fields.getFields(element)
        .filter(({ section }) => section !== 'advanced')
        .map(({ label }) => label);

    expect(labels(add('cv-info', '<cv-info><cv-address slot="address">1/4/0</cv-address></cv-info>'))[0]).toBe('Title');
    expect(labels(add('cv-web', '<cv-web src="https://example.org"/>'))).toContain('Web address');
    const button = addresses =>
      labels(add('cv-button', `<cv-widget><cv-tile><cv-button>${addresses}</cv-button></cv-tile></cv-widget>`)).filter(
        label => /Address/.test(label)
      );

    expect(
      button(
        '<cv-address mode="write" on="down" value="1">1/4/0</cv-address>' +
          '<cv-address mode="write" on="up" value="0">1/4/0</cv-address>' +
          '<cv-address mode="read">1/4/1</cv-address>'
      )
    ).toEqual(['Address when pressing', 'Address when releasing', 'Address for the state']);
    // the purpose is not clear
    expect(button('<cv-address>1/4/0</cv-address><cv-address mode="read">1/4/1</cv-address>')).toEqual([
      'Address 1',
      'Address 2'
    ]);
  });
});
