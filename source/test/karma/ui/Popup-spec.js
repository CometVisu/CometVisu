/* Popup-spec.js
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

describe('cv.ui.Popup placement', function () {
  it('includes the reload action when measuring a non-closable popup', function () {
    const popup = new cv.ui.Popup('test');
    let reloadPresent;
    let measuredHeight;
    spyOn(cv.ui.PopupHandler, 'placementStrategy').and.callFake(function (anchor, size) {
      reloadPresent = !!popup.getCurrentDomElement().querySelector('.reload');
      measuredHeight = size.h;
      return {x: 0, y: 0};
    });

    try {
      const element = popup.create({title: 'Error', content: 'Details', closable: false, type: 'notification'});

      expect(reloadPresent).toBe(true);
      expect(measuredHeight).toBe(Math.round(element.getBoundingClientRect().height));
    } finally {
      popup.dispose();
    }
  });
});

describe('cv.ui.Popup DOM robustness', function () {
  it('re-attaches its element when it has been removed from the DOM', function () {
    const popup = new cv.ui.Popup('test');

    try {
      const element = popup.create({title: 'First', content: 'one'});

      expect(element.parentNode).toBe(document.body);

      // e.g. the page structure has been replaced while the popup was open
      element.remove();

      const recreated = popup.create({title: 'Second', content: 'two'});

      expect(recreated.parentNode).toBe(document.body);
      expect(recreated.querySelector('.head').textContent).toBe('Second');
    } finally {
      popup.dispose();
    }
  });

  it('closes without error when its element is no longer in the DOM', function () {
    const popup = new cv.ui.Popup('test');

    try {
      popup.create({title: 'Test', content: 'content'});
      popup.getCurrentDomElement().remove();

      expect(() => popup.close()).not.toThrow();
      expect(popup.isClosed()).toBe(true);
    } finally {
      popup.dispose();
    }
  });
});
