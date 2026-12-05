/* SemanticStructure-spec.js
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
 * Unit tests for the semantic navigation, footer and transition hooks of the
 * pure structure (#1538)
 */
describe('testing the semantic pure structure markup', function () {
  /**
   * Parse the pure structure HTML shell into an element for querying.
   * @return {HTMLElement}
   */
  function shell() {
    const holder = document.createElement('div');
    holder.innerHTML = cv.ui.structure.pure.Controller.getInstance().getHtmlStructure();
    return holder;
  }

  it('should render the navbars as <nav> elements with data-position', function () {
    const holder = shell();
    [
      { id: '#navbarTop', position: 'top' },
      { id: '#navbarLeft', position: 'left' },
      { id: '#navbarRight', position: 'right' },
      { id: '#navbarBottom', position: 'bottom' }
    ].forEach(entry => {
      const element = holder.querySelector(entry.id);

      expect(element).not.toBeNull();
      expect(element.tagName).toBe('NAV');
      expect(element.getAttribute('data-position')).toBe(entry.position);
    });
  });

  it('should render the footer as a <footer> element and keep the .footer slot', function () {
    const holder = shell();
    const footer = holder.querySelector('#bottom');

    expect(footer).not.toBeNull();
    expect(footer.tagName).toBe('FOOTER');
    expect(footer.getAttribute('data-position')).toBe('bottom');
    expect(footer.querySelector('.footer')).not.toBeNull();
  });

  it('should add stable header/body classes to groups', function () {
    const [group, element] = this.createTestWidgetString('group', { name: 'Test' }, '<text/>');

    expect(element.querySelector('h2')).toHaveClass('group-header');
    expect(element.querySelector('.clearfix')).toHaveClass('group-body');
  });

  it('should add and remove page transition hook classes', function () {
    const handler = new cv.ui.structure.pure.navigation.PageHandler();
    const element = document.createElement('div');
    const page = { getDomElement: () => element };

    handler.addTransitionClass(page, 'page-enter');

    expect(element.classList.contains('page-enter')).toBeTruthy();

    handler.removeTransitionClass(page, 'page-enter');

    expect(element.classList.contains('page-enter')).toBeFalsy();

    handler.dispose();
  });
});
