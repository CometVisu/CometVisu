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
  const title = '<span slot="primaryLabel">Title</span>';
  const address = slot => `<cv-address slot="${slot}">1/4/0</cv-address>`;

  it('should accept widgets with all addresses they need', async () => {
    expect(
      await validate(
        config(`<cv-switch>${address('address')}${address('tileAddress')}</cv-switch>
<cv-shutter>${address('positionAddress')}${title}</cv-shutter>
<cv-dimmer>${address('switchAddress')}${title}</cv-dimmer>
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
<cv-shutter>${address('tileAddress')}${title}</cv-shutter>`)
    );

    expect(errors.map(({ line, element }) => [line, element])).toEqual([
      [5, 'cv-switch'],
      [9, 'cv-shutter']
    ]);

    expect(errors[0].message).toBe('Missing child element. Expected is cv-address with slot="address".');
    expect(errors[1].message).toContain('one of the slots "downAddress", "stopAddress", "upAddress", "positionAddress"');
  });

  it('should report them together with the errors of the schema', async () => {
    const errors = await validate(
      config(`<cv-switch foo="bar">${address('address')}</cv-switch>
<cv-switch>${address('tileAddress')}</cv-switch>
<cv-switch foo="bar">${address('address')}</cv-switch>`)
    );

    expect(errors.map(error => error.line)).toEqual([4, 5, 6]);
  });

  it('should not check the slots of XML that cannot be read', async () => {
    const errors = await validate(config(`<cv-switch>${address('tileAddress')}`));

    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some(error => error.message.includes('slot='))).toBeFalse();
  });
});
