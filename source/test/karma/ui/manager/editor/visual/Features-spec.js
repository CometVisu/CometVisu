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
  let upToDate;
  let coloring;
  let progress;
  let background;
  let history;
  let popup;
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
    [value, visibility, lock, upToDate, coloring, progress, background, history, popup] = await Wizards.getWizards();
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
        component: { name: 'label', options: {} },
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

      expect(steps(get('info'))).toEqual(['address', 'component', 'mapping', 'styling', 'format']);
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
      Features.write(
        value,
        get('missing'),
        Object.assign(Features.getDefaults(value, get('missing')), { address: 'x' }),
        settings
      );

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

    describe('in different ways', () => {
      const GAUGES = `<config>
  <cv-meta/>
  <main>
    <cv-page id="start" name="Start">
      <cv-info id="gauge" format="%.1f kWh"><cv-address slot="address" mode="read">1/4/28</cv-address><cv-round-progress slot="value-component" foreground-color="#FF9900" type="semiCircle" min="0" max="25" stroke="4"/><span slot="label">PV</span></cv-info>
      <cv-info id="text"><cv-address slot="address" mode="read">1/4/28</cv-address><span slot="label">PV</span></cv-info>
      <cv-status-chart id="chart"><cv-address slot="address" mode="read">1/4/28</cv-address><span slot="title">PV</span><dataset src="x"/></cv-status-chart>
      <cv-switch id="switch"><cv-address slot="address">1/4/0</cv-address></cv-switch>
      <cv-group id="group"><summary>
        <cv-value id="label"><cv-address mode="read">1/4/1</cv-address><label class="value"/><label class="secondary">Now</label></cv-value>
        <cv-value id="static"><cv-address mode="read">1/4/1</cv-address><cv-icon class="ri-key-2-line"/></cv-value>
        <cv-value id="several"><cv-address mode="read">1/4/1</cv-address><label class="value"/><meter class="value"/></cv-value>
      </summary></cv-group>
    </cv-page>
  </main>
</config>`;
      const component = id => Features.read(value, get(id)).component;
      const names = id =>
        Array.from(node('#' + id).children)
          .map(({ nodeName }) => nodeName)
          .join();

      beforeEach(() => load(GAUGES));

      it('should recognize what shows the value', () => {
        const options = { type: 'semiCircle', min: '0', max: '25', 'foreground-color': '#FF9900' };

        expect(component('gauge')).toEqual({ name: 'cv-round-progress', options });
        expect(component('text')).toEqual({ name: 'label', options: {} });
        expect(component('chart').name).toBe('label');
        expect(component('label').name).toBe('label');
        // there is no choice
        expect(component('switch')).toBeUndefined();
        expect(component('static')).toBeUndefined();
        expect(component('several')).toBeUndefined();
        const { name } = value.steps[1].values.find(({ id }) => id === 'cv-round-progress');

        expect(Features.describe(Features.read(value, get('gauge')), value)).toBe('1/4/28, ' + name);
        expect(Features.describe(Features.read(value, get('text')), value)).toBe('1/4/28');
      });

      it('should change its settings', () => {
        const before = node('#gauge').outerHTML;
        change('gauge', {});

        expect(node('#gauge').outerHTML).toBe(before);
        const { options } = component('gauge');
        change('gauge', {
          component: { name: 'cv-round-progress', options: Object.assign(options, { type: '', max: '30' }) }
        });

        // everything else is still there
        expect(node('#gauge').outerHTML).toBe(before.replace(' type="semiCircle"', '').replace('"25"', '"30"'));
      });

      it('should be replaced by another one', () => {
        change('gauge', { component: { name: 'meter', options: { min: '', max: '25' } } });

        expect(node('#gauge > meter').outerHTML).toBe('<meter slot="value-component" max="25"/>');
        expect(names('gauge')).toBe('cv-address,meter,span');
        change('gauge', { component: { name: 'label', options: {} } });

        expect(names('gauge')).toBe('cv-address,span');
        for (const id of ['text', 'chart']) {
          change(id, { component: { name: 'cv-icon', options: { size: 'large' } } });

          expect(node(`#${id} > cv-icon`).outerHTML).toBe('<cv-icon slot="value-component" size="large"/>');
          expect(node(`#${id}`).children[1].nodeName).toBe('cv-icon');
        }
      });

      it('should be marked with a class if there is no slot', () => {
        change('label', { component: { name: 'cv-icon', options: { size: 'large' } } });

        expect(names('label')).toBe('cv-address,cv-icon,label');
        expect(node('#label > cv-icon').outerHTML).toBe('<cv-icon class="value" size="large"/>');
        change('label', { component: { name: 'label', options: {} } });

        expect(node('#label > label').outerHTML).toBe('<label class="value"/>');
      });

      it('should only have settings the schema allows', () => {
        const isValid = options =>
          Features.isComponentValid(get('gauge'), { name: 'cv-round-progress', options });

        expect(isValid({ 'foreground-color': 'green', min: '-20', max: '' })).toBe(true);
        expect(isValid({ 'foreground-color': '#FF99X' })).toBe(false);
      });
    });

    it('should also create the mapping of a condition', () => {
      const warm = parse('<cv-mapping name="Warm" type="boolean"><entry range-min="20">true</entry></cv-mapping>');
      const condition = { type: 'mapping', mapping: 'Warm', node: warm, scope: 'new' };
      Features.write(
        visibility,
        get('info'),
        Object.assign(Features.read(visibility, get('info')), { condition }),
        settings
      );

      expect(mappings()).toEqual(['Light', 'Warm']);
      expect(address('info').getAttribute('mapping')).toBe('Warm');
      expect(Features.read(visibility, get('info')).condition).toEqual({ type: 'mapping', mapping: 'Warm' });
    });
  });

  describe('other addresses of a widget', () => {
    const OTHERS = `<config>
  <cv-meta>
    <cv-styling name="Red"><entry value="1">red</entry></cv-styling>
  </cv-meta>
  <main>
    <cv-page id="start" name="Start">
      <cv-info id="info"><cv-address slot="address" mode="read">1/4/0</cv-address><cv-address slot="address" mode="read" target="styling:Red">1/4/1</cv-address><cv-address slot="tileAddress" transform="DPT:19.001" mode="read" target="last-update:120">1/4/2</cv-address></cv-info>
      <cv-info id="styled" styling="Red"><cv-address slot="address" mode="read">1/4/0</cv-address></cv-info>
      <cv-switch id="switch"><cv-address slot="address">1/4/3</cv-address></cv-switch>
      <cv-small-status id="small"><cv-address slot="address" mode="read">1/4/4</cv-address></cv-small-status>
      <cv-widget-pair id="pair"><cv-switch><cv-address slot="address">1/4/3</cv-address></cv-switch></cv-widget-pair>
      <cv-widget id="own"><cv-tile><cv-row><cv-value><cv-address mode="read">1/4/5</cv-address></cv-value></cv-row></cv-tile></cv-widget>
    </cv-page>
  </main>
</config>`;
    const node = selector => root.getNode().querySelector(selector);
    const add = (wizard, id, changes) =>
      Features.write(wizard, get(id), Object.assign(Features.getDefaults(wizard, get(id)), changes), settings);

    beforeEach(() => load(OTHERS));

    it('should only be offered for the widgets that use them', () => {
      const ids = ['info', 'styled', 'switch', 'small', 'pair', 'own'];
      const available = wizard => ids.filter(id => Features.isAvailable(wizard, get(id)));

      expect(available(upToDate)).toEqual(['info', 'styled', 'switch', 'small', 'own']);
      expect(available(background)).toEqual(['info', 'styled', 'switch', 'small', 'own']);
      expect(available(progress)).toEqual(['switch']);
      // the value would change the color again if it has a styling
      expect(available(coloring)).toEqual(['info']);
      expect(Features.isAvailable(coloring, all().find(element => element.getName() === 'cv-value'))).toBe(true);
    });

    it('should know the highest age', () => {
      const current = Features.read(upToDate, get('info'));

      expect(current).toEqual({
        address: '1/4/2',
        transform: 'DPT:19.001',
        backend: '',
        options: { 'target-config': '120' }
      });
      current.options['target-config'] = '600';
      Features.write(upToDate, get('info'), current, settings);

      expect(node('#info > [target^="last-update"]').getAttribute('target')).toBe('last-update:600');
      expect(node('#info').hasAttribute('target-config')).toBe(false);
      add(upToDate, 'own', { address: 'x' });

      expect(node('#own > cv-tile > cv-address').outerHTML).toBe(
        '<cv-address transform="DPT:10.001" mode="read" target="last-update:3600">x</cv-address>'
      );

      expect(add(upToDate, 'switch', { address: 'x', options: { 'target-config': '' } })).toBe(false);
    });

    it('should have a styling for another address', () => {
      const current = Features.read(coloring, get('info'));

      expect(current.address).toBe('1/4/1');
      expect(current.references).toEqual({ 'target-config': { name: 'Red' } });
      expect(Features.describe(current)).toMatch(/^1\/4\/1, .+: Red$/);
      // it is not the value of the widget
      expect(Features.read(value, get('info')).address).toBe('1/4/0');
      const green = new DOMParser().parseFromString(
        '<cv-styling name="x"><entry value="1">green</entry></cv-styling>',
        'text/xml'
      );
      current.references = { 'target-config': { name: 'Green', node: green.documentElement, scope: 'new' } };
      Features.write(coloring, get('info'), current, settings);

      expect(node('#info > [target^="styling"]').getAttribute('target')).toBe('styling:Green');
      expect(node('cv-styling[name="Green"]').textContent).toBe('green');
      Features.remove(coloring, get('info'), settings);

      expect(add(coloring, 'info', { address: 'x' })).toBe(false);
      expect(node('#info').children.length).toBe(2);
    });

    it('should find the stylings of an address', () => {
      const { MetaFields } = cv.ui.manager.editor.visual;
      const styling = all().find(element => element.getName() === 'cv-styling');

      expect(MetaFields.getUsageCount(styling.getNode())).toBe(2);
      const find = target => all().find(element => element.getNode() === target);
      MetaFields.change(styling, () => styling.setAttributes({ name: 'Blue' }), find);

      expect(node('#info > [target^="styling"]').getAttribute('target')).toBe('styling:Blue');
      expect(node('#styled').getAttribute('styling')).toBe('Blue');
    });

    it('should show the progress and an image', () => {
      add(progress, 'switch', { address: 'p', references: { 'progress-mapping': { name: 'tile-play-progress' } } });
      add(background, 'switch', { address: 'i' });

      expect(node('#switch').getAttribute('progress-mapping')).toBe('tile-play-progress');
      expect(node('#switch > [target="progress"]').getAttribute('slot')).toBe('address');
      expect(node('#switch > [target="background-image"]').outerHTML).toBe(
        '<cv-address slot="tileAddress" transform="DPT:24.001" mode="read" target="background-image">i</cv-address>'
      );

      expect(Features.read(value, get('switch')).address).toBe('1/4/3');
      Features.remove(progress, get('switch'), settings);

      expect(node('#switch').children.length).toBe(2);
    });
  });

  describe('that are an element of the widget', () => {
    const CHARTS = `<config><cv-meta><cv-backend type="openhab"/></cv-meta><main><cv-page id="p"><cv-group>
      <cv-info id="info"><cv-address slot="address" mode="write">Set</cv-address><cv-address slot="address" mode="read">Temp</cv-address><span slot="title">Room</span></cv-info>
      <cv-status id="group"><cv-address slot="address" mode="read">number:Lights</cv-address></cv-status>
      <cv-small-status id="small"><cv-address slot="address" mode="read">Temp</cv-address><cv-popup slot="popup" title="Old" class="big"><cv-value/></cv-popup></cv-small-status>
      <cv-switch id="switch"><cv-address slot="address">Light</cv-address></cv-switch>
      <cv-widget id="own"><cv-tile><cv-chart id="chart" series="week" selection="week,month"><dataset src="flux://a@b/c/d" chart-type="stacked-bar"/><dataset src="rrd://x"/></cv-chart></cv-tile></cv-widget>
      <cv-status-chart id="status"><cv-address slot="address" mode="read">Temp</cv-address><span slot="title">Chart</span></cv-status-chart>
    </cv-group></cv-page></main></config>`;
    const node = selector => root.getNode().querySelector(selector);

    beforeEach(() => load(CHARTS));

    it('should only be available where the visu supports it', () => {
      const ids = ['info', 'group', 'small', 'switch', 'own', 'chart', 'status'];
      const available = wizard => ids.filter(id => Features.isAvailable(wizard, get(id)));

      expect(available(history)).toEqual(['info', 'group', 'chart', 'status']);
      expect(available(popup)).toEqual(['info', 'group', 'small', 'own']);
      expect(Features.isRemovable(history, get('info'))).toBeTrue();
      expect(Features.isRemovable(history, get('chart'))).toBeFalse();
      expect(Features.isRemovable(value, get('info'))).toBeFalse();
      expect(Features.isRemovable(popup, get('own'))).toBeTrue();
    });

    it('should add, change and remove a chart', () => {
      const before = xml();
      const defaults = Features.getDefaults(history, get('info'));

      expect(Features.read(history, get('info'))).toBeNull();
      expect(defaults).toEqual({
        source: 'openhab://Temp',
        options: { series: 'day', 'chart-type': '', 'show-area': 'true' }
      });
      // that is no item
      expect(Features.getDefaults(history, get('group')).source).toBe('');
      expect(Features.write(history, get('group'), Features.getDefaults(history, get('group')), settings)).toBeFalse();
      expect(xml()).toBe(before);
      defaults.options.series = 'week';

      expect(Features.write(history, get('info'), defaults, settings)).toBeTrue();
      expect(node('#info > cv-chart').outerHTML.replace(/>\s+</g, '><')).toBe(
        '<cv-chart slot="chart" series="week" background="true" show-grid="false" refresh="300">' +
          '<x-axis hide="true"/><y-axis hide="true"/><dataset show-area="true" src="openhab://Temp"/></cv-chart>'
      );
      expect(Features.read(history, get('info'))).toEqual(defaults);
      expect(Features.describe(defaults, history)).toContain('openhab://Temp, ');
      Features.write(history, get('info'), { source: 'rrd://a', options: { 'chart-type': 'bar' } }, settings);

      expect(node('#info > cv-chart').getAttribute('series')).toBe('week');
      expect(node('#info dataset').getAttribute('src')).toBe('rrd://a');
      expect(node('#info dataset').getAttribute('chart-type')).toBe('bar');
      Features.remove(history, get('info'), settings);

      expect(xml()).toBe(before);
    });

    it('should change a widget that is a chart itself', () => {
      const current = Features.read(history, get('chart'));

      expect(current).toEqual({
        source: 'flux://a@b/c/d',
        options: { series: 'week', 'chart-type': 'stacked-bar', 'show-area': '' }
      });
      const before = xml();

      expect(Features.write(history, get('chart'), current, settings)).toBeTrue();
      expect(xml()).toBe(before);
      Features.write(history, get('chart'), { source: 'rrd://y', options: { series: 'year' } }, settings);

      expect(node('#chart').outerHTML).toBe(
        '<cv-chart id="chart" series="year" selection="week,month"><dataset src="rrd://y" chart-type="stacked-bar"/>' +
          '<dataset src="rrd://x"/></cv-chart>'
      );
      Features.remove(history, get('chart'), settings);

      expect(node('#chart')).not.toBeNull();
      // without any data yet
      expect(Features.read(history, get('status')).source).toBe('');
      Features.write(history, get('status'), { source: 'rrd://z', options: {} }, settings);

      expect(node('#status > dataset').outerHTML).toBe('<dataset slot="dataset" src="rrd://z"/>');
    });

    it('should use the complete title of the widget for its popup', () => {
      const label = node('#info > span');
      for (const title of ['tr(\'kitchen\')', 'A very long title that does not fit into the toolbar for $& and $1']) {
        label.textContent = title;

        expect(Features.getDefaults(popup, get('info')).options.title).toBe(title);
      }
    });

    it('should add, change and remove a popup', () => {
      const before = xml();

      expect(Features.describe(Features.read(popup, get('small')), popup)).toBe('Old');
      Features.write(popup, get('small'), { options: { title: 'New', fullscreen: 'true' } }, settings);

      expect(node('#small > cv-popup').outerHTML).toBe(
        '<cv-popup slot="popup" title="New" class="big" fullscreen="true"><cv-value/></cv-popup>'
      );
      Features.write(popup, get('small'), { options: { title: 'Old', fullscreen: '' } }, settings);

      expect(xml()).toBe(before);
      const defaults = Features.getDefaults(popup, get('info'));

      expect(defaults.options).toEqual({ title: 'Room', fullscreen: '', modal: 'true', 'auto-close-timeout': '' });
      Features.write(popup, get('info'), defaults, settings);

      expect(node('#info > cv-popup').outerHTML).toBe('<cv-popup slot="popup" modal="true" title="Room"/>');
      Features.write(popup, get('own'), Features.getDefaults(popup, get('own')), settings);

      expect(node('#own > cv-tile > cv-popup').outerHTML).toBe('<cv-popup modal="true"/>');
      expect(Features.describe(Features.read(popup, get('own')), popup)).toBe('' + qx.locale.Manager.tr('No title'));
      Features.remove(popup, get('info'), settings);
      Features.remove(popup, get('own'), settings);

      expect(xml()).toBe(before);
    });
  });

  it('should not change anything when the features of the demo are written again, or added and removed', async () => {
    load(await (await fetch('/source/resource/demo/visu_config_demo-tile.xml')).text());
    const before = xml();
    const used = {};
    let added = 0;
    for (const element of all()) {
      for (const wizard of [value, visibility, lock, history, popup]) {
        const current = Features.read(wizard, element);
        if (current) {
          used[wizard.id] = (used[wizard.id] || 0) + 1;

          expect(Features.write(wizard, element, current, settings)).toBe(
            (wizard.element ? current.source : current.address) !== '' && Features.isAvailable(wizard, element)
          );
        } else if (Features.isSupported(wizard, element)) {
          const isAddress = !wizard.element;
          const newValue = Object.assign(
            Features.getDefaults(wizard, element),
            isAddress ? { address: '1/2/3' } : wizard === history ? { source: 'rrd://a' } : {}
          );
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
    expect(used.history).toBeGreaterThan(3);
    expect(used.popup).toBeGreaterThan(3);
    expect(used.value).toBeGreaterThan(30);
    expect(added).toBeGreaterThan(50);
    expect(xml()).toBe(before);
  });
});
