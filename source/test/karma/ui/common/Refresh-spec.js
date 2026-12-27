/* Refresh-spec.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General
 * Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA
 */

/**
 * Unit tests for the error handling of the cv.ui.common.Refresh mixin,
 * especially for the `cachecontrol="force"` variant that uses `fetch`.
 */
describe('testing the refresh mixin error handling', function () {
  const SRC = '/source/resource/icons/comet_64_ff8000.png';

  const failedFetch = function () {
    return Promise.reject(new TypeError('Failed to fetch'));
  };

  let widget;
  let target;
  let dispatch;

  // Other parts of the application use the message router too, e.g. to report the state of a backend connection. Only the
  // messages of the refresh count here: a list with the arguments topic and message of every call.
  const getRefreshMessages = () => dispatch.calls.allArgs().filter(([topic]) => topic.startsWith('cv.refresh.'));

  beforeEach(function () {
    dispatch = spyOn(cv.core.notifications.Router, 'dispatchMessage');
    widget = this.createTestElement('image', {
      src: SRC,
      refresh: 1,
      cachecontrol: 'force'
    });
    target = widget.getDomElement().querySelector('img');
  });

  afterEach(function () {
    if (widget && !widget.isDisposed()) {
      widget.dispose();
    }
    widget = null;
  });

  it('should not raise an unhandled rejection when the resource cannot be fetched', function (done) {
    spyOn(window, 'fetch').and.callFake(failedFetch);
    const onUnhandledRejection = jasmine.createSpy('onUnhandledRejection');
    window.addEventListener('unhandledrejection', onUnhandledRejection);

    widget.refreshAction(target, SRC);

    setTimeout(function () {
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      // an unhandled rejection would be reported by the global error handler
      // and would show the full screen "An error occured" popup
      expect(onUnhandledRejection).not.toHaveBeenCalled();
      done();
    }, 100);
  });

  it('should not create a message when the forced refresh works', function (done) {
    spyOn(window, 'fetch').and.resolveTo();

    widget.refreshAction(target, SRC);

    setTimeout(function () {
      // forced reload must bypass the http cache
      expect(window.fetch).toHaveBeenCalledWith(SRC, { cache: 'reload', mode: 'no-cors' });
      // the source of the image must not be broken by the reload
      expect(target.getAttribute('src')).toBe(SRC);
      expect(getRefreshMessages()).toEqual([]);
      done();
    }, 50);
  });

  it('should report a failed forced refresh once in the message center', function (done) {
    spyOn(window, 'fetch').and.callFake(failedFetch);

    widget.refreshAction(target, SRC);

    setTimeout(function () {
      expect(getRefreshMessages().length).toBe(1);

      const [topic, message] = getRefreshMessages()[0];

      expect(topic).toBe('cv.refresh.' + widget.getPath());
      expect(message.topic).toBe(topic);
      expect(message.target).toBe('notificationCenter');
      expect(message.unique).toBe(true);
      expect(message.deletable).toBe(true);
      expect(message.severity).toBe('high');
      expect(message.condition).toBe(true);
      expect(message.message).toContain(SRC);

      // repeated failures must not spam the message center
      widget.refreshAction(target, SRC);
      setTimeout(function () {
        expect(getRefreshMessages().length).toBe(1);
        done();
      }, 50);
    }, 50);
  });

  it('should remove the failure message as soon as the refresh works again', function (done) {
    const fetchSpy = spyOn(window, 'fetch').and.callFake(failedFetch);

    widget.refreshAction(target, SRC);

    setTimeout(function () {
      expect(getRefreshMessages().length).toBe(1);
      expect(getRefreshMessages()[0][1].condition).toBe(true);

      // resource is reachable again
      fetchSpy.and.resolveTo();
      widget.refreshAction(target, SRC);

      setTimeout(function () {
        expect(getRefreshMessages().length).toBe(2);
        const message = getRefreshMessages()[1][1];
        // a unique message with a false condition is removed again
        expect(message.topic).toBe('cv.refresh.' + widget.getPath());
        expect(message.condition).toBe(false);

        // further successful refreshes must not touch the message center
        widget.refreshAction(target, SRC);
        setTimeout(function () {
          expect(getRefreshMessages().length).toBe(2);
          done();
        }, 50);
      }, 50);
    }, 50);
  });

  it('should remove a pending failure message when the widget gets destroyed', function (done) {
    spyOn(window, 'fetch').and.callFake(failedFetch);

    widget.refreshAction(target, SRC);

    setTimeout(function () {
      expect(getRefreshMessages().length).toBe(1);

      widget.dispose();

      expect(getRefreshMessages().length).toBe(2);
      const message = getRefreshMessages()[1][1];

      expect(message.unique).toBe(true);
      expect(message.condition).toBe(false);
      widget = null;
      done();
    }, 50);
  });

  it('should retry the refresh with the next interval after a failure', function (done) {
    const fetchSpy = spyOn(window, 'fetch').and.callFake(failedFetch);

    this.initWidget(widget);

    // refresh="1" -> one attempt per second, after two seconds the refresh
    // must have been retried at least once although the fetch failed
    qx.event.Timer.once(
      function () {
        expect(fetchSpy.calls.count()).toBeGreaterThanOrEqual(2);
        widget.dispose();
        widget = null;
        done();
      },
      this,
      2400
    );
  });

  it('should not refresh anymore when the widget has been removed', done => {
    widget.setupRefreshAction();
    spyOn(widget, 'isVisible').and.returnValue(true);
    widget.setRefresh(20);
    // continues in 20ms
    widget._maintainTimerState();
    widget.dispose();
    // an error would be reported by jasmine
    setTimeout(() => {
      expect(widget._timer).toBeNull();
      done();
    }, 60);
  });
});
