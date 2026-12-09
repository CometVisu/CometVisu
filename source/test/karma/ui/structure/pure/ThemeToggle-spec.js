/* ThemeToggle-spec.js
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
 * Unit tests for the theme toggle widget
 */
describe('testing a themetoggle widget', function() {
  it('should show the active theme and the target theme', function() {
    const [widget, element] = this.createTestWidgetString('themetoggle', {id: 'test'}, '<label>Theme</label>');

    expect(widget.getPath()).toBe('id_0');
    expect(element).toHaveClass('toggle');
    expect(element).toHaveLabel('Theme');

    widget._updateTheme('light');

    expect(widget.getValueElement().textContent).toBe('Light → Dark');
    expect(widget.getActor()).toHaveClass('switchPressed');
    expect(widget.getActor().getAttribute('aria-label')).toBe('Switch to dark theme');

    widget._updateTheme('dark');

    expect(widget.getValueElement().textContent).toBe('Dark → Light');
    expect(widget.getActor()).toHaveClass('switchUnpressed');
    expect(widget.getActor().getAttribute('aria-label')).toBe('Switch to light theme');
  });

  it('should detect design support via --cv-default-theme', function() {
    const [widget] = this.createTestWidgetString('themetoggle', {id: 'test'}, '<label>Theme</label>');

    document.documentElement.style.removeProperty('--cv-default-theme');
    expect(widget._supportsThemeMode()).toBe(false);

    document.documentElement.style.setProperty('--cv-default-theme', 'dark');
    expect(widget._supportsThemeMode()).toBe(true);

    document.documentElement.style.removeProperty('--cv-default-theme');
  });

  it('should not switch the theme when the design does not support it', function() {
    document.documentElement.style.removeProperty('--cv-default-theme');
    const [widget] = this.createTestWidgetString('themetoggle', {id: 'test'}, '<label>Theme</label>');

    const writeSpy = jasmine.createSpy('write');
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: writeSpy });

    widget._action();

    expect(writeSpy).not.toHaveBeenCalled();
  });

  it('should switch the theme when the design supports it', function() {
    document.documentElement.style.setProperty('--cv-default-theme', 'dark');
    document.documentElement.setAttribute('data-theme', 'dark');
    const [widget] = this.createTestWidgetString('themetoggle', {id: 'test'}, '<label>Theme</label>');

    spyOn(cv.data.Model.getInstance(), 'getState').and.returnValue(undefined);
    const writeSpy = jasmine.createSpy('write');
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: writeSpy });

    widget._action();

    expect(writeSpy).toHaveBeenCalledWith('theme', 'light');

    document.documentElement.style.removeProperty('--cv-default-theme');
    document.documentElement.removeAttribute('data-theme');
  });
});
