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

describe('testing the choosers of the visual editor', () => {
  let appRoot;
  let chooser;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  beforeEach(() => {
    // only exists when the manager is shown
    appRoot = new qx.ui.container.Composite(new qx.ui.layout.Canvas());
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    spyOn(cv.ui.manager.editor.visual.AbstractChooser.prototype, 'placeToWidget');
    spyOn(cv.ui.manager.editor.visual.AbstractChooser.prototype, 'show');
  });

  afterEach(() => {
    chooser.destroy();
    appRoot.destroy();
  });

  const open = async type => {
    chooser = new cv.ui.manager.editor.visual[type]();
    await chooser.open(null);
  };
  const search = text => {
    chooser.getChildControl('search').setValue(text);
    return chooser._found.map(item => item.value);
  };

  it('should find addresses by name, address and group', async () => {
    const data = Promise.resolve({
      Light: [
        { value: '1/4/0', label: 'Kitchen', hints: { transform: 'DPT:1.001' } },
        { value: '1/4/1', label: 'Bathroom' }
      ],
      Heating: [{ value: '4/3/1', label: 'Kitchen' }]
    });
    spyOn(cv.ui.manager.editor.data.Provider, 'get').and.returnValue({ data });
    await open('AddressChooser');

    expect(search('kitchen')).toEqual(['1/4/0', '4/3/1']);
    expect(search('kitchen heat')).toEqual(['4/3/1']);
    expect(search('1/4')).toEqual(['1/4/0', '1/4/1']);
    // groups are shown as headings
    expect(chooser.getChildControl('list').getModel().map(row => row.getLabel()).toArray()).toEqual([
      'Light',
      'Kitchen (1/4/0)',
      'Bathroom (1/4/1)'
    ]);

    const selected = [];
    chooser.addListener('select', ev => selected.push(ev.getData()));
    const list = chooser.getChildControl('list');
    list.getSelection().push(list.getModel().getItem(1));

    expect(selected.length).toBe(1);
    expect(selected[0].value).toBe('1/4/0');
    expect(selected[0].hints).toEqual({ transform: 'DPT:1.001' });
  });

  it('should also offer the things of openHAB', async () => {
    const { Provider } = cv.ui.manager.editor.data;
    const things = { Thing: [{ value: 'hue:lamp:1', label: 'Lamp', hints: { transform: 'OH:thing-status' } }] };
    spyOn(Provider, 'get').and.returnValue({ data: Promise.resolve({ Switch: [{ value: 'Light', label: 'Light' }] }) });
    spyOn(Provider.getInstance(), 'getThings').and.resolveTo(things);
    await open('AddressChooser');

    expect(chooser._items.map(({ value, group }) => [value, group])).toEqual([
      ['Light', 'Switch'],
      ['hue:lamp:1', 'Thing']
    ]);

    expect(chooser._items[1].hints.transform).toBe('OH:thing-status');
  });

  it('should explain what to do without a list of addresses', async () => {
    spyOn(cv.ui.manager.editor.data.Provider, 'get').and.returnValue({ data: [] });
    await open('AddressChooser');

    expect(chooser.getChildControl('message').isVisible()).toBeTrue();
    expect(chooser.getChildControl('list').isVisible()).toBeFalse();
  });

  it('should tell that the addresses could not be loaded', async () => {
    const data = Promise.reject(new Error('404'));
    spyOn(cv.ui.manager.editor.data.Provider, 'get').and.returnValue({ data });
    chooser = new cv.ui.manager.editor.visual.AddressChooser();
    spyOn(chooser, 'error');
    const client = { hasProvider: () => false };
    chooser.setClientProvider(() => Promise.resolve(client));
    await chooser.open(null);

    expect(cv.ui.manager.editor.data.Provider.get).toHaveBeenCalledWith('address@#text', client);
    expect(chooser.error).toHaveBeenCalled();
    expect(chooser.getChildControl('message').getValue().toString()).toBe(
      chooser._getErrorMessage().toString()
    );
  });

  it('should show used icons first', async () => {
    spyOn(cv.ui.manager.editor.visual.IconChooser, 'getIcons').and.resolveTo([
      'ri-home-line',
      'ri-home-fill',
      'knxuf-light_light'
    ]);
    chooser = new cv.ui.manager.editor.visual.IconChooser();
    chooser.setPreferred(['knxuf-light_light', 'unknown']);
    await chooser.open(null);

    expect(search('')).toEqual(['knxuf-light_light', 'ri-home-line', 'ri-home-fill']);
    expect(search('home fill')).toEqual(['ri-home-fill']);
    expect(chooser.getChildControl('list').getHtml()).toContain('data-icon="ri-home-fill"');
    expect(cv.ui.manager.editor.visual.IconChooser.getHtml('"><b>', 10)).toBe('');
  });
});
