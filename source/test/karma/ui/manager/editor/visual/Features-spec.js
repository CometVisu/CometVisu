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

describe('testing the features of the visual editor', () => {
  const CONFIG = `<config>
  <cv-meta>
    <cv-mapping name="RtcOn" type="integer"><entry value="standby">0</entry><entry value="*">1</entry></cv-mapping>
    <cv-mapping name="Warm" type="boolean"><entry range-min="20">true</entry><entry value="*">false</entry></cv-mapping>
  </cv-meta>
  <main>
    <cv-page id="start" name="Start">
      <cv-switch id="plain"><cv-address slot="address" transform="DPT:1.001">1/4/0</cv-address></cv-switch>
      <cv-switch id="online">
        <cv-address slot="address" transform="DPT:1.001">1/4/0</cv-address>
        <!-- comment -->
        <cv-address slot="tileAddress" transform="OH:thing-status" mode="read" target="show-hide" backend="oh" format="%s">a:b</cv-address>
      </cv-switch>
      <cv-info id="equals"><cv-address slot="address" mode="read">1/4/0</cv-address><cv-address slot="tileAddress" mode="read" target="enabled" value="2">1/4/3</cv-address></cv-info>
      <cv-info id="not"><cv-address slot="address" mode="read">1/4/0</cv-address><cv-address slot="tileAddress" mode="read" target="show-exclude" mapping="RtcOn">1/4/3</cv-address></cv-info>
      <cv-info id="range"><cv-address slot="address" mode="read">1/4/0</cv-address><cv-address slot="tileAddress" mode="read" target="show-exclude" mapping="Warm">1/4/3</cv-address></cv-info>
      <cv-dynamic id="dynamic"><cv-address mode="read" target="show-exclude" value="">1/4/3</cv-address><cv-ref when="1" selector="#plain"/></cv-dynamic>
      <cv-widget id="own"><cv-tile><cv-address mode="read" target="enabled">1/4/5</cv-address><cv-row><cv-button><cv-address>1/4/6</cv-address></cv-button></cv-row></cv-tile></cv-widget>
      <cv-status-chart id="chart"><cv-address slot="address" mode="read">1/4/7</cv-address><cv-address slot="liveUpdateAddress" mode="read">1/4/7</cv-address><cv-address slot="tileAddress" mode="read" target="last-update:60">1/4/7</cv-address><span slot="title">Chart</span><dataset src="x"/></cv-status-chart>
      <cv-widget><cv-tile><cv-row><cv-list><model src="x"/><template><cv-listitem><cv-button id="template"><cv-address>1/4/8</cv-address></cv-button></cv-listitem></template></cv-list></cv-row></cv-tile></cv-widget>
      <cv-link id="link" href="#"><span slot="label">Link</span></cv-link>
      <h1 id="heading">Heading</h1>
    </cv-page>
  </main>
</config>`;
  let schema;
  let root;
  let Features;
  let value;
  let visibility;
  let lock;
  let settings;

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
    Features = cv.ui.manager.editor.visual.Features;
    const { Wizards } = cv.ui.manager.editor.visual;
    spyOn(Wizards, 'getUrl').and.returnValue('/source/resource/manager/visual-wizards.xml');
    [value, visibility, lock] = await Wizards.getWizards();
  });

  const load = config => {
    const node = qx.xml.Document.fromString(config).documentElement;
    root = new cv.ui.manager.model.XmlElement(node, schema.getElementNode('config'));
    const meta = node.querySelector('cv-meta');
    settings = {
      add: mapping => !!meta.appendChild(mapping),
      remove: mapping => mapping.remove(),
      replace: (mapping, newMapping) => mapping.replaceWith(newMapping)
    };
  };
  const all = () => {
    const elements = [];
    const collect = element => {
      element.load();
      for (const child of element.getChildren().toArray()) {
        if (child.getNode().nodeType === Node.ELEMENT_NODE) {
          elements.push(child);
          collect(child);
        }
      }
    };
    collect(root);
    return elements;
  };
  const get = id => all().find(element => element.getAttribute('id') === id);
  const xml = () => root.getNode().outerHTML.replace(/>\s+</g, '><');
  const address = id => root.getNode().querySelector(`#${id} > cv-address[target]`);
  const mappings = () =>
    Array.from(root.getNode().querySelectorAll('cv-mapping')).map(node => node.getAttribute('name'));
  const write = (id, change) => {
    const element = get(id);
    const current = Features.read(visibility, element) || Features.getDefaults(visibility, element);
    return Features.write(visibility, element, Object.assign(current, change), settings);
  };

  beforeEach(() => load(CONFIG));

  afterEach(() => root.dispose());

  it('should know which widgets can have a feature', () => {
    const supported = wizard =>
      ['plain', 'equals', 'dynamic', 'own', 'link', 'heading'].filter(id => Features.isSupported(wizard, get(id)));

    expect(supported(visibility)).toEqual(['plain', 'equals', 'dynamic', 'own']);
    expect(supported(lock)).toEqual(['plain', 'equals', 'own']);
  });

  it('should know when a feature cannot be added', () => {
    // there already is another address for the tile
    expect(Features.isAvailable(visibility, get('chart'))).toBe(true);
    expect(write('chart', { address: '1/2/3' })).toBe(true);
    expect(root.getNode().querySelectorAll('#chart > cv-address').length).toBe(4);
    expect(Features.isAvailable(visibility, get('link'))).toBe(false);
    // any content is allowed there
    expect(Features.isAvailable(visibility, get('template'))).toBe(false);
    const before = xml();

    expect(write('template', { address: '1/2/3' })).toBe(false);
    expect(xml()).toBe(before);
  });

  it('should recognize the features of a widget', () => {
    expect(Features.read(visibility, get('plain'))).toBeNull();
    expect(Features.read(visibility, get('heading'))).toBeNull();
    expect(Features.read(lock, get('online'))).toBeNull();
    expect(Features.read(visibility, get('online'))).toEqual({
      address: 'a:b',
      transform: 'OH:thing-status',
      backend: 'oh',
      condition: { type: 'active' },
      options: { target: 'show-hide' }
    });

    expect(Features.read(lock, get('equals'))).toEqual({
      address: '1/4/3',
      transform: '',
      backend: '',
      condition: { type: 'equals', value: '2' },
      options: {}
    });

    // the address belongs to the tile
    expect(Features.read(lock, get('own')).address).toBe('1/4/5');
  });

  it('should recognize the conditions', () => {
    const condition = id => Features.read(visibility, get(id)).condition;

    expect(condition('not')).toEqual({ type: 'not', value: 'standby' });
    expect(condition('range')).toEqual({ type: 'mapping', mapping: 'Warm' });
    expect(condition('dynamic')).toEqual({ type: 'equals', value: '' });
    address('not').setAttribute('mapping', 'missing');

    expect(condition('not')).toEqual({ type: 'mapping', mapping: 'missing' });
  });

  it('should have a condition for switches that are off', () => {
    write('plain', { address: '1/2/3', condition: { type: 'inactive' } });

    expect(address('plain').getAttribute('value')).toBe('0');
    expect(Features.read(visibility, get('plain')).condition).toEqual({ type: 'inactive' });
    write('plain', { condition: { type: 'active' } });

    expect(address('plain').hasAttribute('value')).toBe(false);
  });

  it('should only offer conditions that fit to the data type', () => {
    expect(Features.getConditionTypes('OH:number')).toEqual(['active', 'inactive', 'equals', 'not', 'mapping']);
    for (const transform of ['DPT:1.001', 'DPT:1', 'OH:switch', 'OH:thing-status']) {
      expect(Features.getConditionTypes(transform)).toEqual(['active', 'inactive']);
    }

    expect(Features.getConditionTypes('DPT:14.001').length).toBe(5);
    // it is already used
    expect(Features.getConditionTypes('DPT:1.001', 'mapping')).toEqual(['active', 'inactive', 'mapping']);
    const doc = root.getNode().ownerDocument;
    doc.querySelector('cv-meta').insertAdjacentHTML('beforeend', '<cv-mapping name="Text"/>');

    expect(Features.getConditionMappings(doc)).toEqual(['RtcOn', 'Warm']);
    expect(Features.getConditionMappings(doc, 'Text')).toEqual(['RtcOn', 'Warm', 'Text']);
  });

  it('should describe a feature', () => {
    const describe = condition => Features.describe({ address: '1/2/3', transform: 'DPT:9.001', condition });
    const label = type => Features.getConditionLabel('DPT:9.001', type);

    expect(describe({ type: 'equals', value: '5' })).toBe(`1/2/3 ${label('equals')} 5`);
    expect(describe({ type: 'mapping', mapping: 'Warm' })).toBe(`1/2/3 ${label('mapping')} (Warm)`);
    expect(Features.getConditionLabel('OH:thing-status', 'active')).not.toBe(label('active'));
  });

  it('should only treat simple mappings as an exception for one value', () => {
    const excluded = (type, content) => {
      const mapping = `<cv-mapping name="x" type="${type}">${content}</cv-mapping>`;
      return Features.getExcludedValue(new DOMParser().parseFromString(mapping, 'text/xml').documentElement);
    };
    const entries = (first, second) => `<entry value="a">${first}</entry><entry value="*">${second}</entry>`;

    expect(excluded('boolean', entries('false', 'true'))).toBe('a');
    expect(excluded('float', entries('0', '0.5'))).toBe('a');
    expect(excluded('string', entries('', 'x'))).toBe('a');
    // these texts are true
    expect(excluded('string', entries('0', '1'))).toBeNull();
    expect(excluded('boolean', entries('true', 'false'))).toBeNull();
    expect(excluded('boolean', '<formula>y = x;</formula>' + entries('false', 'true'))).toBeNull();
    expect(excluded('boolean', entries('false', 'true') + '<entry value="b">false</entry>')).toBeNull();
    expect(excluded('boolean', '<entry value="*">false</entry><entry value="*">true</entry>')).toBeNull();
    expect(excluded('boolean', '<entry range-min="1">false</entry><entry value="*">true</entry>')).toBeNull();
  });

  it('should add a feature to a widget', () => {
    expect(write('plain', { address: '1/2/3' })).toBe(true);
    expect(address('plain').outerHTML).toBe(
      '<cv-address slot="tileAddress" transform="DPT:1.001" mode="read" target="show-exclude">1/2/3</cv-address>'
    );

    // these do not have a slot
    Features.write(lock, get('own'), { address: '1/2/3', condition: { type: 'active' }, options: {} }, settings);

    expect(root.getNode().querySelectorAll('#own cv-tile > cv-address').length).toBe(1);
    expect(root.getNode().querySelector('#own cv-tile > cv-address').outerHTML).toBe(
      '<cv-address mode="read" target="enabled">1/2/3</cv-address>'
    );
  });

  it('should not write incomplete or impossible features', () => {
    const before = xml();

    expect(write('plain', {})).toBe(false);
    for (const type of ['equals', 'not', 'mapping']) {
      expect(write('plain', { address: '1/2/3', condition: { type } })).toBe(false);
    }

    expect(write('heading', { address: '1/2/3' })).toBe(false);
    expect(xml()).toBe(before);
  });

  it('should only change what belongs to the feature', () => {
    write('online', { condition: { type: 'equals', value: 'x' }, options: { target: 'show-exclude' } });

    expect(address('online').outerHTML).toBe(
      '<cv-address slot="tileAddress" transform="OH:thing-status" mode="read" target="show-exclude" backend="oh" format="%s" value="x">a:b</cv-address>'
    );
    write('online', { backend: '', address: 'c:d', condition: { type: 'mapping', mapping: 'Warm' } });

    expect(address('online').outerHTML).toBe(
      '<cv-address slot="tileAddress" transform="OH:thing-status" mode="read" target="show-exclude" format="%s" mapping="Warm">c:d</cv-address>'
    );
  });

  it('should keep a condition that has not been changed', () => {
    write('not', { address: '1/2/3' });

    expect(address('not').getAttribute('mapping')).toBe('RtcOn');
    write('dynamic', { address: '1/2/3' });

    expect(address('dynamic').getAttribute('value')).toBe('');
    expect(address('dynamic').textContent).toBe('1/2/3');
  });

  it('should share the mappings that exclude a value and remove them when they are not used anymore', () => {
    write('plain', { address: '1/2/3', condition: { type: 'not', value: 'standby' } });

    // there already is one
    expect(address('plain').getAttribute('mapping')).toBe('RtcOn');
    const condition = { type: 'not', value: 'a (b)' };
    write('plain', { condition });
    write('online', { condition });

    expect(mappings()).toEqual(['RtcOn', 'Warm', 'not-a-b-']);
    expect(address('plain').getAttribute('mapping')).toBe('not-a-b-');
    expect(Features.read(visibility, get('plain')).condition).toEqual(condition);
    write('plain', { condition: { type: 'active' } });

    expect(address('plain').hasAttribute('mapping')).toBe(false);
    expect(mappings()).toContain('not-a-b-');
    Features.remove(visibility, get('online'), settings);

    expect(mappings()).toEqual(['RtcOn', 'Warm']);
    Features.remove(visibility, get('not'), settings);

    // it has been created by the user
    expect(mappings()).toEqual(['RtcOn', 'Warm']);
  });

  it('should create mappings the visu understands', () => {
    write('plain', { address: '1/2/3', condition: { type: 'not', value: '0' } });
    const node = root.getNode().querySelector('cv-mapping[name="not-0"]');
    const element = document.createElement('cv-mapping');
    element.setAttribute('type', node.getAttribute('type'));
    element.innerHTML = node.innerHTML;
    const mapping = new cv.ui.structure.tile.elements.Mapping(element);

    expect(mapping.mapValue(0)).toBe(false);
    expect(mapping.mapValue('0')).toBe(false);
    expect(mapping.mapValue(1)).toBe(true);
    expect(mapping.mapValue('x')).toBe(true);
    mapping.dispose();
  });

  describe('value of a widget', () => {
    const VALUES = `<config>
  <cv-meta>
    <cv-mapping name="Light"><entry value="0">Off</entry><entry value="1">On</entry></cv-mapping>
    <cv-styling name="Red"><entry value="1">red</entry></cv-styling>
  </cv-meta>
  <main>
    <cv-page id="start" name="Start">
      <cv-info id="info" mapping="Light" styling="Red" format="%s"><cv-address slot="address" transform="DPT:1.001" mode="read">1/4/0</cv-address><cv-address slot="tileAddress" mode="read" target="show-exclude">1/4/1</cv-address></cv-info>
      <cv-info id="other" mapping="Light"><cv-address slot="address" mode="read">1/4/2</cv-address></cv-info>
      <cv-switch id="two" mapping=""><cv-address slot="address" mode="write">1/4/3</cv-address><cv-address slot="address" mode="read">1/4/4</cv-address></cv-switch>
      <cv-dimmer id="dimmer"><cv-address slot="switchAddress">1/4/5</cv-address><cv-address slot="brightnessAddress">1/4/6</cv-address></cv-dimmer>
      <cv-info id="group"><cv-address-group slot="address" operator="+"><cv-address mode="read">1/4/7</cv-address></cv-address-group></cv-info>
      <cv-info id="empty"><cv-address slot="address" mode="read">-</cv-address></cv-info>
      <cv-info id="missing"><span slot="label">Missing</span></cv-info>
      <cv-shutter id="shutter"><cv-address slot="upAddress" mode="write">1/4/8</cv-address></cv-shutter>
      <cv-widget id="slider"><cv-tile><cv-row><cv-slider><cv-address>1/4/9</cv-address></cv-slider></cv-row></cv-tile></cv-widget>
    </cv-page>
  </main>
</config>`;
    const node = selector => root.getNode().querySelector(selector);
    const parse = xml => new DOMParser().parseFromString(xml, 'text/xml').documentElement;
    const change = (id, changes) =>
      Features.write(value, get(id), Object.assign(Features.read(value, get(id)), changes), settings);
    const changed = '<cv-mapping name="Light"><entry value="0">Dark</entry></cv-mapping>';

    beforeEach(() => load(VALUES));

    it('should be recognized', () => {
      expect(Features.read(value, get('info'))).toEqual({
        address: '1/4/0',
        transform: 'DPT:1.001',
        backend: '',
        references: { mapping: { name: 'Light' }, styling: { name: 'Red' } },
        options: { format: '%s' }
      });

      // the one that shows the state
      expect(Features.read(value, get('two')).address).toBe('1/4/4');
      expect(Features.read(value, get('dimmer')).address).toBe('1/4/5');
      expect(Features.read(value, get('empty')).address).toBe('');
      expect(Features.isSupported(value, get('shutter'))).toBe(false);
      expect(Features.isAvailable(value, get('missing'))).toBe(true);
      // the value is calculated
      expect(Features.isAvailable(value, get('group'))).toBe(false);
      expect(Features.isAvailable(visibility, get('group'))).toBe(true);
    });

    it('should only have the steps that are possible for the widget', () => {
      const steps = element =>
        Features.getSteps(value, element).map(({ type, options }) =>
          options ? options.map(({ attribute }) => attribute).join() : type
        );

      expect(steps(get('info'))).toEqual(['address', 'mapping', 'styling', 'format']);
      expect(steps(get('two'))).toEqual(['address', 'mapping', 'styling', 'on-value,off-value']);
      const slider = all().find(element => element.getName() === 'cv-slider');

      expect(steps(slider)).toEqual(['address', 'format']);
      expect(Features.read(value, slider).references).toBeUndefined();
    });

    it('should be described with its mapping and styling', () => {
      const text = Features.describe(Features.read(value, get('info')));

      expect(text).toMatch(/^1\/4\/0, .+: Light, .+: Red$/);
      expect(Features.describe(Features.read(value, get('empty')))).not.toBe('-');
    });

    it('should be written to the widget', () => {
      expect(
        change('info', { references: { mapping: { name: '' }, styling: { name: 'Red' } }, options: { format: '%d' } })
      ).toBe(true);

      expect(node('#info').cloneNode(false).outerHTML).toBe('<cv-info id="info" styling="Red" format="%d"/>');
      const other = node('#two').outerHTML;
      change('two', { address: '1/2/3' });

      // nothing else has been changed
      expect(node('#two').outerHTML).toBe(other.replace('1/4/4', '1/2/3'));
    });

    it('should add a missing address', () => {
      Features.write(value, get('missing'), Object.assign(Features.getDefaults(value, get('missing')), { address: 'x' }), settings);

      expect(node('#missing > cv-address').outerHTML).toBe('<cv-address slot="address" mode="read">x</cv-address>');
    });

    it('should change a mapping for all widgets', () => {
      change('info', { references: { mapping: { name: 'Light', node: parse(changed), scope: 'all' } } });

      expect(mappings()).toEqual(['Light']);
      expect(node('cv-mapping').children.length).toBe(1);
      expect(node('#info').getAttribute('mapping')).toBe('Light');
      expect(node('#info').getAttribute('styling')).toBe('Red');
    });

    it('should add a mapping and a styling', () => {
      const styling = parse('<cv-styling name="x"><entry value="0">green</entry></cv-styling>');
      change('info', {
        references: {
          mapping: { name: 'Light', node: parse(changed), scope: 'new' },
          styling: { name: 'Green', node: styling, scope: 'new' }
        }
      });

      // the names have to be unique
      expect(mappings()).toEqual(['Light', 'Light-2']);
      expect(node('#info').getAttribute('mapping')).toBe('Light-2');
      expect(node('#other').getAttribute('mapping')).toBe('Light');
      expect(node('cv-mapping').children.length).toBe(2);
      expect(node('#info').getAttribute('styling')).toBe('Green');
      expect(node('cv-styling[name="Green"]').textContent).toBe('green');
    });

    it('should know how many others use a mapping', () => {
      const doc = root.getNode().ownerDocument;
      const own = { node: node('#info'), attribute: 'mapping' };

      expect(Features.getOtherUsers(doc, 'cv-mapping', 'Light', own)).toBe(1);
      expect(Features.getOtherUsers(doc, 'cv-mapping', 'Light')).toBe(2);
      expect(Features.getOtherUsers(doc, 'cv-styling', 'Red', { node: node('#info'), attribute: 'styling' })).toBe(0);
    });

    it('should also create the mapping of a condition', () => {
      const warm = parse('<cv-mapping name="Warm" type="boolean"><entry range-min="20">true</entry></cv-mapping>');
      const condition = { type: 'mapping', mapping: 'Warm', node: warm, scope: 'new' };
      Features.write(visibility, get('info'), Object.assign(Features.read(visibility, get('info')), { condition }), settings);

      expect(mappings()).toEqual(['Light', 'Warm']);
      expect(address('info').getAttribute('mapping')).toBe('Warm');
      expect(Features.read(visibility, get('info')).condition).toEqual({ type: 'mapping', mapping: 'Warm' });
    });
  });

  it('should not change anything when the features of the demo are written again, or added and removed', async () => {
    load(await (await fetch('/source/resource/demo/visu_config_demo-tile.xml')).text());
    const before = xml();
    const used = {};
    let added = 0;
    for (const element of all()) {
      for (const wizard of [value, visibility, lock]) {
        const current = Features.read(wizard, element);
        if (current) {
          used[wizard.id] = (used[wizard.id] || 0) + 1;

          expect(Features.write(wizard, element, current, settings)).toBe(
            !!current.address && Features.isAvailable(wizard, element)
          );
        } else if (Features.isSupported(wizard, element)) {
          const newValue = Object.assign(Features.getDefaults(wizard, element), { address: '1/2/3' });
          if (newValue.condition) {
            newValue.condition = { type: 'not', value: '5' };
          }
          const available = Features.isAvailable(wizard, element);

          expect(Features.write(wizard, element, newValue, settings)).toBe(available);
          if (available) {
            added++;

            expect(Features.read(wizard, element)).toEqual(newValue);
            Features.remove(wizard, element, settings);
          }
        }
      }
    }

    expect(used.visibility).toBe(1);
    expect(used.lock).toBeUndefined();
    expect(used.value).toBeGreaterThan(30);
    expect(added).toBeGreaterThan(50);
    expect(xml()).toBe(before);
  });
});
