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

describe('testing the validation in the worker', () => {
  let worker;

  beforeAll(() => {
    worker = new Worker('/source/resource/manager/worker.js');
    // act like there is no schema for custom widgets in the config folder, it only exists if a user has created it
    worker.postMessage([
      'eval',
      `const { open } = XMLHttpRequest.prototype;
      XMLHttpRequest.prototype.open = function (method, url, ...args) {
        return open.call(this, method, url.replace('config/custom_visu_config.xsd', 'config/missing.xsd'), ...args);
      };`
    ]);
  });

  afterAll(() => worker.terminate());

  const validate = content =>
    new Promise((resolve, reject) => {
      worker.onerror = reject;
      worker.onmessage = ev => resolve(ev.data[1]);
      worker.postMessage(['validateXmlConfig', 1, content, true]);
    });

  const config = content => `<?xml version="1.0" encoding="UTF-8"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="../visu_config_tile.xsd" version="1">
<main><cv-page id="start" name="Start">
${content}
</cv-page></main></config>`;
  const address = slot => `<cv-address slot="${slot}">1/4/0</cv-address>`;

  it('should accept widgets with all addresses they need', async () => {
    expect(
      await validate(
        config(`<cv-switch>${address('address')}${address('tileAddress')}</cv-switch>
<cv-shutter>${address('positionAddress')}</cv-shutter>
<cv-dimmer>${address('switchAddress')}</cv-dimmer>
<cv-info><cv-address-group slot="address"><cv-address>1/4/0</cv-address></cv-address-group></cv-info>`)
      )
    ).toBeTrue();
  });

  it('should find missing addresses', async () => {
    const errors = await validate(
      config(`<!-- <cv-switch>
 --><cv-switch
  mapping="a > b">
  ${address('tileAddress')}
</cv-switch>
<cv-shutter>${address('tileAddress')}</cv-shutter>`)
    );

    expect(errors.map(({ line, element }) => [line, element])).toEqual([
      [5, 'cv-switch'],
      [9, 'cv-shutter']
    ]);

    expect(errors[0].message).toBe('Missing child element. Expected is cv-address with slot="address".');
    expect(errors[1].message).toContain(
      'one of the slots "downAddress", "stopAddress", "upAddress", "positionAddress"'
    );
  });

  it('should report them together with the errors of the schema', async () => {
    const errors = await validate(
      config(`<cv-switch foo="bar">${address('address')}</cv-switch>
<cv-switch>${address('tileAddress')}</cv-switch>
<cv-switch foo="bar">${address('address')}</cv-switch>`)
    );

    expect(errors.map(error => error.line)).toEqual([4, 5, 6]);
  });

  it('should accept everything the widgets support', async () => {
    const plain = '<cv-address>1/4/0</cv-address>';
    const menu = `<cv-menu-item slot="menu" name="Menu">${plain}</cv-menu-item>`;

    expect(
      await validate(
        config(`<cv-switch>${address('address')}${menu}${menu}</cv-switch>
<cv-shutter>${address('upAddress')}${menu}</cv-shutter>
<cv-status>${address('address')}</cv-status>
<cv-status size="1x1">${address('address')}</cv-status>
<cv-small-status>${address('address')}</cv-small-status>
<cv-rtc>${address('temperatureAddress')}${menu}</cv-rtc>
<cv-link href="#"/>
<cv-info>${address('tileAddress')}<cv-address-group slot="address">${plain}</cv-address-group>${menu}</cv-info>
<cv-status-chart>${address('address')}<cv-round-progress slot="value-component" no-background="true"/>
  <span slot="label">Label</span><dataset slot="dataset" src="rrd://test"/>${menu}</cv-status-chart>
<cv-energy pagination="none" view-box="0 0 3 3" mobile-view-box="0 0 2 3"><cv-power-entity type="pv">${plain}</cv-power-entity>${menu}</cv-energy>
<cv-widget><cv-tile><cv-flow><cv-power-entity type="pv">${plain}</cv-power-entity>
  <cv-svg-text-value>${plain}</cv-svg-text-value><cv-energy-entity type="grid">${plain}</cv-energy-entity></cv-flow>
  <cv-popup closeable="false"/></cv-tile></cv-widget>
<cv-switch><cv-address slot="address" backend="system">https://somewhere/delete?this</cv-address></cv-switch>
<cv-switch><cv-address slot="address" backend="mqtt" ignore-error="true">a/b</cv-address></cv-switch>`)
      )
    ).toBeTrue();
  });

  it('should not allow to change the size of cv-small-status', async () => {
    const errors = await validate(config(`<cv-small-status size="1x1">${address('address')}</cv-small-status>`));

    expect(errors.length).toBe(1);
    expect(errors[0].message).toContain('attribute \'size\'');
  });

  it('should validate colors', async () => {
    const lines = colors =>
      config(
        `<cv-widget><cv-tile><cv-chart>\n${colors.map(color => `<h-line color="${color}" value="1"/>`).join('\n')}
</cv-chart></cv-tile></cv-widget>`
      );

    expect(
      await validate(
        lines(['red', 'var(--red)', '#fff', '#FFF8', '#ffffff', '#ffffff80', 'rgb(207, 249,255)', 'rgba(1, 2, 3, 0.5)'])
      )
    ).toBeTrue();

    const wrong = ['#ff', '#fffff', 'rgb(256, 1, 1)', 'rgb(1, 2, 3', 'rgba(1, 2, 3, 2)'];
    const errors = await validate(lines(wrong));

    expect([...new Set(errors.map(error => error.line))]).toEqual(wrong.map((color, i) => i + 5));
  });

  it('should not check the slots of XML that cannot be read', async () => {
    const errors = await validate(config(`<cv-switch>${address('tileAddress')}`));

    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some(error => error.message.includes('slot='))).toBeFalse();
  });
});
