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

describe('testing the context menu of a file in the manager', () => {
  let appRoot;
  let locale;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  beforeEach(function () {
    appRoot = this.createManagerRoot();
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    locale = qx.locale.Manager.getInstance().getLocale();
  });

  afterEach(function () {
    qx.locale.Manager.getInstance().setLocale(locale);
    this.flushDisposeQueue();
    appRoot.destroy();
  });

  it('should use the current language for the names of the editors', () => {
    const file = new cv.ui.manager.model.FileItem('visu_config.xml');
    file.set({ type: 'file', readable: true, writeable: true });
    const getTitles = language => {
      qx.locale.Manager.getInstance().setLocale(language);
      const menu = new cv.ui.manager.contextmenu.FileItem(file);
      // the width of the menu depends on this text, and not on the one that is shown
      const titles = menu.getChildControl('open-with-menu').getChildren().map(button => button.getLabel().toString());
      menu.destroy();
      return titles;
    };

    expect(getTitles('en')).toContain('Visual editor');
    expect(getTitles('de')).toContain('Visueller Editor');
    file.dispose();
  });
});
