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

describe('cv.ui.Popup closing', function () {
  let popup;
  let closed;

  beforeEach(() => {
    popup = new cv.ui.Popup('test');
    closed = 0;
    popup.addListener('close', () => closed++);
  });

  afterEach(() => {
    popup.close();
    popup.dispose();
  });

  const tap = selector => {
    const element = popup.getCurrentDomElement();
    qx.event.Registration.fireEvent(selector ? element.querySelector(selector) : element, 'tap');
  };

  it('can be opened again', () => {
    const unblock = spyOn(cv.ui.BodyBlocker.getInstance(), 'unblock').and.callThrough();
    [1, 2, 3].forEach(count => {
      popup.create({ title: 'Test', content: 'content' });
      tap('.popup_close');

      expect(popup.isClosed()).toBeTrue();
      expect(closed).toBe(count);
      expect(unblock).toHaveBeenCalledTimes(count);
    });
  });

  it('closes when it is tapped', done => {
    popup.create({ title: 'Test', content: 'content' });
    tap();
    setTimeout(() => {
      expect(popup.isClosed()).toBeTrue();
      done();
    }, 50);
  });

  it('can become closable while it is open', done => {
    const element = popup.create({ title: 'Test', content: 'content', closable: false });

    expect(element.querySelector('.popup_close')).toBeNull();
    tap();
    setTimeout(() => {
      expect(popup.isClosed()).toBeFalse();
      popup.create({ title: 'Test', content: 'content', closable: true });

      expect(element.querySelectorAll('.popup_close').length).toBe(1);
      popup.create({ title: 'Test', content: 'content', closable: false });

      expect(element.querySelector('.popup_close')).toBeNull();
      popup.create({ title: 'Test', content: 'content' });
      tap('.popup_close');

      expect(popup.isClosed()).toBeTrue();
      done();
    }, 50);
  });
});

describe('cv.ui.Popup contents', () => {
  let popup;

  beforeEach(() => {
    popup = new cv.ui.Popup('test');
  });

  afterEach(() => {
    popup.close();
    popup.dispose();
  });

  it('are updated while it is open', () => {
    const element = popup.create({ title: 'First', content: 'one', icon: 'message_attention', progress: 10 });
    const find = selector => element.querySelector(selector);

    expect(find('.main > .message').textContent).toBe('one');
    expect(find('.main .icon')).not.toBeNull();
    const bar = popup.getElement('progress').$$widget;

    expect(bar.getValue()).toBe(10);
    const content = document.createElement('b');
    popup.create({ title: document.createElement('i'), content, icon: 'message_mail', progress: 50 });

    expect(find('.head > i')).not.toBeNull();
    expect(content.isConnected).toBeTrue();
    expect(find('.main .icon.knxuf-message_mail, .main .knxuf-message_mail')).not.toBeNull();
    expect(bar.getValue()).toBe(50);
    popup.create({ content: 'three' });

    expect([popup.getElement('icon'), popup.getElement('progress')]).toEqual([null, null]);
    expect(element.isConnected).toBeTrue();
  });

  it('can be a page with a size and a position', () => {
    const anchor = { x: 100, y: 50, w: 20, h: 10 };
    const place = spyOn(cv.ui.PopupHandler, 'placementStrategy').and.callThrough();
    const element = popup.create({ iframe: 'about:blank', width: '300px', height: '200px', position: anchor, align: 2 });

    expect(element.querySelector('iframe').getAttribute('src')).toBe('about:blank');
    expect([element.style.width, element.style.height]).toEqual(['300px', '200px']);
    const [area, , , align] = place.calls.mostRecent().args;

    expect([area, align]).toEqual([anchor, 2]);
    popup.create({ iframe: 'about:blank', position: { x: 5, y: 6 } });

    expect(place.calls.mostRecent().args[0]).toEqual({ x: 5, y: 6, w: 0, h: 0 });
  });

  it('can have actions', () => {
    const action = jasmine.createSpy('action');
    const attributes = { content: 'Sure?', actions: { confirm: [{ action }], decline: [{ action: () => {} }] } };
    popup.create(attributes);
    const element = popup.create(attributes);

    expect(element.querySelectorAll('.actions button').length).toBe(2);
    const { $$handler: handler } = element.querySelector('.actions button');
    handler.handleAction({ stopPropagation: () => {}, preventDefault: () => {} });

    expect(popup.isClosed()).toBeTrue();
    expect(action).toHaveBeenCalledTimes(1);
    const next = popup.create(attributes);
    popup.create({ content: 'Done' });

    expect(next.querySelector('.actions')).toBeNull();
  });
});
