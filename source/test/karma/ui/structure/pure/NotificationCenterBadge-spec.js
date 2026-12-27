/* NotificationCenterBadge-spec.js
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
 * 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA
 */

/**
 * Unit tests for the badge of the notification center
 */
describe('testing the notificationcenterbadge widget', () => {
  let widget;
  let center;

  beforeEach(() => {
    center = cv.ui.NotificationCenter.getInstance();
    center.clear(true);
    widget = null;
  });

  afterEach(() => {
    widget && widget.dispose();
    center.clear(true);
  });

  const create = (test, attributes) => {
    widget = test.createTestElement('notificationcenterbadge', attributes);
    test.initWidget(widget);
    return widget.getDomElement().querySelector('.badge');
  };
  const notify = severity =>
    center.handleMessage({ topic: `cv.test.${severity}`, title: 'Title', message: severity, severity, deletable: true });

  it('should show the number of messages and their severity', function () {
    const badge = create(this);

    expect(badge.textContent).toBe('0');
    notify('normal');
    notify('urgent');

    expect(badge.textContent).toBe('2');
    expect(badge.classList.contains('urgent')).toBeTrue();
    center.clear(true);

    expect(badge.textContent).toBe('0');
    expect(badge.classList.contains('urgent')).toBeFalse();
    widget.dispose();
    notify('high');

    expect(badge.textContent).toBe('0');
  });

  it('should be hidden without messages', function () {
    const badge = create(this, { 'hide-when-empty': 'true' });

    expect(badge.style.display).toBe('none');
    notify('normal');

    expect(badge.style.display).toBe('block');
  });

  it('should open the notification center and replace its own badge', function () {
    create(this);
    const toggle = spyOn(center, 'toggleVisibility');
    const disable = spyOn(center, 'disableBadge');
    widget.action({ getType: () => 'tap' });
    widget.setVisible(!widget.isVisible());

    expect(toggle).toHaveBeenCalledTimes(1);
    expect(disable).toHaveBeenCalledOnceWith(widget.isVisible());
  });

  it('should float instead of being aligned', function () {
    create(this, { class: 'right' });
    const data = { classes: 'widget right badge' };
    widget._beforePropsApplied(data);

    expect(data.classes).toBe('widget badge');
    expect(widget.getContainerClass()).toBe('float-right');
  });
});
