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

describe('the dialog with the errors of a config', () => {
  let appRoot;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  let dialog;
  let file;

  beforeEach(function () {
    appRoot = new qx.ui.root.Inline(document.body.appendChild(document.createElement('div')));
    appRoot.setLayout(new qx.ui.layout.Canvas());
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    file = new cv.ui.manager.model.FileItem('visu_config_test.xml');
  });

  afterEach(function () {
    dialog.destroy();
    file.dispose();
    const node = appRoot.getContentElement().getDomElement();
    appRoot.destroy();
    this.flushDisposeQueue();
    qx.html.Element.flush();
    node.remove();
  });

  const CONTENT = ['<pages>', '  <page>', '    <swich a="1"/>', '    <text/>', '  </page>', '</pages>'].join('\n');
  const find = (Clazz, widget = dialog) =>
    widget
      ._getChildren()
      .flatMap(child => (child instanceof Clazz ? [child] : find(Clazz, child)));
  const getErrors = () =>
    find(qx.ui.basic.Label)
      .map(label => String(label.getValue()))
      .filter(text => text.includes('class="highlight"'));

  it('should show all errors of an element together with the lines around it', () => {
    dialog = new cv.ui.manager.dialog.ValidationError(file, CONTENT, [
      { line: 3, element: 'swich', attribute: null, message: 'not allowed' },
      { line: 3, element: 'swich', attribute: null, message: 'unknown' },
      { line: 1, element: 'pages', attribute: 'version', message: '[facet enumeration]' }
    ]);
    const errors = getErrors();

    expect(errors.length).toBe(2);
    expect(errors[0]).toContain('<p>not allowed</p><p>unknown</p>');
    expect(errors[0]).toContain('3:     &lt;swich a=&quot;1&quot;/&gt;');
    expect(errors[1]).not.toContain('facet');
  });

  it('should tell what the user has selected', () => {
    dialog = new cv.ui.manager.dialog.ValidationError(file, CONTENT, []);
    const actions = [];
    dialog.addListener('action', ev => actions.push(ev.getData()));
    find(qx.ui.form.Button).forEach(button => button.execute());

    expect(actions).toEqual(['cancel', 'proceed', 'open-source']);
  });
});
