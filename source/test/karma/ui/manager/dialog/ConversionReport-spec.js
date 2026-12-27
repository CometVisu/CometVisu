/* ConversionReport-spec.js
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

/**
 * Unit tests for the dialog that shows the problems of a conversion
 */
describe('testing cv.ui.manager.dialog.ConversionReport', () => {
  const REPORT = [
    { type: 'navbar', label: '', page: 'Start', message: null },
    { type: 'gauge', label: 'A < B', page: 'Start / Bath', message: null },
    ...[1, 2, 3, 4, 5, 6, 7].map(i => ({ type: 'gauge', label: '' + i, page: 'Start', message: null })),
    { type: 'image', label: 'Door', page: 'Start', message: 'Not cropped' },
    { type: 'image', label: 'Door', page: 'Start', message: 'Not cropped' },
    { type: '', label: '', page: '', message: 'Everything' }
  ];

  let appRoot;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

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

  it('should group the entries', () => {
    const sections = cv.ui.manager.dialog.ConversionReport.getSections(REPORT);

    expect(sections.length).toBe(2);
    // the most frequent ones first
    expect(sections[0].entries.map(({ title, count }) => [title, count])).toEqual([
      ['gauge', 8],
      ['navbar', 1]
    ]);
    expect(sections[0].entries[0].places.slice(0, 2)).toEqual(['Start / Bath: A < B', 'Start: 1']);
    expect(sections[1].entries).toEqual([
      { title: 'Not cropped', count: 2, places: ['Start: Door'] },
      { title: 'Everything', count: 1, places: [] }
    ]);
    expect(cv.ui.manager.dialog.ConversionReport.getSections(REPORT.slice(0, 1)).length).toBe(1);
  });

  it('should show the entries', () => {
    const dialog = new cv.ui.manager.dialog.ConversionReport(REPORT);
    const texts = dialog
      .getChildControl('content')
      .getChildren()
      .map(label => label.getValue().toString());

    expect(texts).toContain('gauge (8)');
    // the texts are HTML
    expect(texts).toContain('Start / Bath: A &lt; B');
    expect(texts).toContain('Start: 4');
    expect(texts).not.toContain('Start: 5');
    expect(texts).toContain(qx.locale.Manager.tr('and %1 more', 3).toString());

    expect(dialog.getChildControl('hint').getValue().toString()).toContain('starting point');

    dialog.open();

    expect(dialog.isVisible()).toBeTrue();

    dialog.getChildControl('close').execute();

    expect(dialog.isVisible()).toBeFalse();

    dialog.destroy();
  });

  it('should only show the general hint if there are no problems', () => {
    const dialog = new cv.ui.manager.dialog.ConversionReport([]);

    expect(dialog.getChildControl('hint').getValue().toString()).toContain('starting point');
    expect(dialog.getChildControl('scroll', true)).toBeFalsy();
    dialog.destroy();
  });
});
