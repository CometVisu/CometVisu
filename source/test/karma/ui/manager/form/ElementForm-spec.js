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

describe('the form for the attributes of an element', () => {
  let appRoot;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  let form;
  let result;

  beforeEach(function () {
    appRoot = new qx.ui.root.Inline(document.body.appendChild(document.createElement('div')));
    appRoot.setLayout(new qx.ui.layout.Canvas());
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    form = null;
    result = undefined;
  });

  afterEach(function () {
    form && form.destroy();
    const node = appRoot.getContentElement().getDomElement();
    appRoot.destroy();
    this.flushDisposeQueue();
    qx.html.Element.flush();
    node.remove();
  });

  const createForm = formData => {
    form = new cv.ui.manager.form.ElementForm({
      message: '',
      allowCancel: true,
      formData,
      callback: data => {
        result = data;
      }
    });
    return Object.fromEntries(
      Object.values(form._form.getItems()).map(field => [field.getUserData('key'), field])
    );
  };
  const submit = () => {
    form._handleOk();
    return result;
  };
  const options = [
    { label: 'A', value: 'a' },
    { label: 'B', value: 'b' }
  ];

  it('should return the values with the names of the attributes', () => {
    const fields = createForm({
      on_value: { type: 'TextField', label: 'on_value', value: '1' },
      'on-value': { type: 'TextField', label: 'on-value', value: '2' },
      '#text': { type: 'TextArea', label: 'text', value: 'content', lines: 5 },
      empty: { type: 'TextField', label: 'empty' }
    });
    fields.on_value.setValue('changed');

    expect(submit()).toEqual({ on_value: 'changed', 'on-value': '2', '#text': 'content', empty: null });
  });

  it('should support different kinds of fields', () => {
    createForm({
      select: { type: 'SelectBox', label: 'select', value: 'b', options },
      virtual: { type: 'VirtualSelectBox', label: 'virtual', value: 'b', options },
      combo: { type: 'ComboBox', label: 'combo', value: 'c', options },
      check: { type: 'CheckBox', label: 'check', value: true }
    });

    expect(submit()).toEqual({ select: 'b', virtual: 'b', combo: 'c', check: true });
  });

  it('should wait for the options', async () => {
    const promise = Promise.resolve(options);
    const fields = createForm({
      virtual: { type: 'VirtualSelectBox', label: 'virtual', value: 'b', options: promise },
      combo: { type: 'VirtualComboBox', label: 'combo', value: 'c', placeholder: 'enter', options: promise }
    });

    expect(String(fields.combo.getPlaceholder())).not.toBe('enter');
    await promise;
    await new Promise(resolve => {
      setTimeout(resolve, 0);
    });

    expect(fields.combo.getPlaceholder()).toBe('enter');
    expect(fields.combo.getModel().length).toBe(2);
    expect(submit()).toEqual({ virtual: 'b', combo: 'c' });
  });

  it('should keep the values if the options cannot be loaded', async () => {
    spyOn(cv.ui.manager.form.ElementForm.prototype, 'error');
    const field = type => ({ type, label: type, value: 'b', placeholder: 'enter', options: Promise.reject(new Error('x')) });
    const fields = createForm({
      combo: field('ComboBox'),
      virtualCombo: field('VirtualComboBox'),
      virtual: { ...field('VirtualSelectBox'), placeholder: undefined }
    });
    await new Promise(resolve => {
      setTimeout(resolve, 0);
    });

    expect(form.error).toHaveBeenCalledTimes(3);
    ['combo', 'virtualCombo'].forEach(name => {
      expect('' + fields[name].getPlaceholder())
        .withContext(name)
        .not.toBe('enter');
    });

    expect(fields.virtual.getChildControl('atom').hasState('error')).toBeTrue();
    expect(fields.virtual.getChildControl('atom').hasState('loading')).toBeFalse();
    expect(submit()).toEqual({ combo: 'b', virtualCombo: 'b', virtual: 'b' });
  });

  it('should keep a value that is not one of the options', () => {
    const fields = createForm({
      virtual: { type: 'VirtualSelectBox', label: 'virtual', value: 'c', options }
    });

    expect(fields.virtual.getModel().length).toBe(3);
    expect(submit()).toEqual({ virtual: 'c' });
  });

  it('should add the hints of the selected option', () => {
    const fields = createForm({
      combo: {
        type: 'VirtualComboBox',
        label: 'combo',
        value: '',
        options: [
          { label: 'Light', value: '1/1/1', hints: { transform: 'DPT:1.001' } },
          { label: 'Other', value: '1/1/2' }
        ]
      }
    });
    const selection = fields.combo.getChildControl('dropdown').getSelection();
    selection.replace([fields.combo.getModel().getItem(0)]);
    fields.combo.setValue('1/1/1');

    expect(submit()).toEqual({ combo: '1/1/1', transform: 'DPT:1.001' });
  });

  it('should not have the hints of an option that is not selected anymore', () => {
    const fields = createForm({
      combo: {
        type: 'VirtualComboBox',
        label: 'combo',
        value: '',
        options: [{ label: 'Light', value: '1/1/1', hints: { transform: 'DPT:1.001' } }]
      }
    });
    const selection = fields.combo.getChildControl('dropdown').getSelection();
    selection.replace([fields.combo.getModel().getItem(0)]);
    selection.removeAll();
    fields.combo.setValue('1/1/2');

    expect(submit()).toEqual({ combo: '1/1/2' });
  });

  it('should ignore fields of an unknown type', () => {
    spyOn(cv.ui.manager.form.ElementForm.prototype, 'error');
    createForm({
      other: { type: 'Unknown', label: 'other' },
      name: { type: 'TextField', label: 'name', value: 'a', help: 'A <b>name</b>', enabled: false, width: 100 }
    });

    expect(form.error).toHaveBeenCalledTimes(1);
    expect(form._form.getItems()).toEqual({ name: jasmine.any(qx.ui.form.TextField) });
  });

  it('should show grouped options', () => {
    const fields = createForm({
      combo: { type: 'VirtualComboBox', label: 'combo', value: '', options: { Light: options, Other: [] } }
    });

    expect(
      fields.combo
        .getModel()
        .toArray()
        .map(option => option.getLabel())
    ).toEqual(['Light', 'A (a)', 'B (b)', 'Other']);
    form.destroy();
    const { combo } = createForm({
      combo: { type: 'ComboBox', label: 'combo', value: '', options: { Light: options, Other: [] } }
    });

    expect(combo.getChildren().map(item => item.getLabel())).toEqual(['Light', 'A', 'B', 'Other']);
  });

  it('should validate the values', () => {
    const fields = createForm({
      name: {
        type: 'TextField',
        label: 'name',
        value: 'a',
        validation: { required: true, validator: '/^[a-z]+$/' }
      }
    });
    const manager = form._form.getValidationManager();

    expect(manager.isValid()).toBeTrue();
    fields.name.setValue('1');

    expect(manager.isValid()).toBeFalse();
    fields.name.setValue('b');

    expect(manager.isValid()).toBeTrue();
    fields.name.setValue('');

    expect(manager.isValid()).toBeFalse();
  });
});
