/* Prompt-spec.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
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

describe('testing the prompt of the manager', () => {
  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  let appRoot;

  beforeEach(() => {
    // only exists when the manager is shown
    appRoot = new qx.ui.root.Inline(document.body.appendChild(document.createElement('div')));
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
  });

  afterEach(function () {
    const node = appRoot.getContentElement().getDomElement();
    appRoot.destroy();
    this.flushDisposeQueue();
    qx.html.Element.flush();
    node.remove();
  });

  it('should let the user select one of several options', () => {
    const prompt = new cv.ui.manager.dialog.Prompt({ message: '' });

    expect(prompt.getSelectedOption()).toBe(-1);
    prompt.setOptions([{ label: 'A' }, { label: 'B', selected: true }]);

    expect(prompt.getSelectedOption()).toBe(1);
    prompt.destroy();
  });

  it('should open new tile configs in the visual editor', () => {
    const [tile, pure] = cv.ui.manager.Main.CONFIG_TEMPLATES;

    expect(tile.handlerId).toBe(cv.ui.manager.editor.Visual.classname);
    expect(pure.handlerId).toBeUndefined();
  });
});
