/* Router-spec.js 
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


describe('test the notification router', function () {
  var router = null;

  beforeEach(function() {
    router = cv.core.notifications.Router.getInstance();
  });

  afterEach(function() {
    router.clear();
  });

  it('should evaluate a message condition', function() {
    // no condition means true
    expect(cv.core.notifications.Router.evaluateCondition({})).toBeTruthy();

    expect(cv.core.notifications.Router.evaluateCondition({condition: true})).toBeTruthy();
    expect(cv.core.notifications.Router.evaluateCondition({condition: false})).toBeFalsy();

    expect(cv.core.notifications.Router.evaluateCondition({
      condition: function () {
        return true;
      }
    })).toBeTruthy();

    expect(cv.core.notifications.Router.evaluateCondition({
      condition: function() {
        return false;
      }
    })).toBeFalsy();

    expect(cv.core.notifications.Router.evaluateCondition({condition: 'unknown-condition'})).toBeFalsy();
  });

  it('should test the static message dispatching', function() {
    spyOn(router, 'dispatchMessage');

    expect(router.dispatchMessage).not.toHaveBeenCalled();
    cv.core.notifications.Router.dispatchMessage('test.unknown', {});

    expect(router.dispatchMessage).toHaveBeenCalled();
  });

  it('should test the routing', function() {
    var callCounter = 0;
    qx.Class.define('cv.test.MessageHandler', {
      extend: qx.core.Object,
      implement: cv.core.notifications.IHandler,

      members: {
        handleMessage: function() {
          callCounter++;
        }
      }
    });

    var handler = new cv.test.MessageHandler();
    spyOn(handler, 'handleMessage').and.callThrough();

    router.registerMessageHandler(handler, {
      'test.message': {},
      'test.wildcard.*': {}
    });

    expect(handler.handleMessage).not.toHaveBeenCalled();

    router.dispatchMessage('test.unknown', {});

    expect(handler.handleMessage).not.toHaveBeenCalled();

    router.dispatchMessage('test.message.other', {});

    expect(handler.handleMessage).not.toHaveBeenCalled();

    router.dispatchMessage('test.message', {});

    expect(handler.handleMessage).toHaveBeenCalled();

    // test the wildcard
    handler.handleMessage.calls.reset();

    expect(handler.handleMessage).not.toHaveBeenCalled();

    router.dispatchMessage('test.wildcard.anything.thats.possible', {});

    expect(handler.handleMessage).toHaveBeenCalled();

    // get target from message
    spyOn(cv.ui.PopupHandler, 'handleMessage');
    router.dispatchMessage('test.message', {target: 'popup'});

    expect(cv.ui.PopupHandler.handleMessage).toHaveBeenCalled();

    handler.handleMessage.calls.reset();
    // test unknown topic
    router.dispatchMessage('unknown.message', {});

    expect(handler.handleMessage).not.toHaveBeenCalled();

    // for some reason the spy does not count the number of calls right, so we use our own counter
    callCounter = 0;
    // dispatch with wildcard
    router.dispatchMessage('test.*', {});

    expect(cv.ui.PopupHandler.handleMessage).toHaveBeenCalled();
    expect(callCounter).toEqual(2);

    qx.Class.undefine('cv.test.MessageHandler');
  });

  it('should test the state notification handling', function() {
    const previousPopup = cv.ui.PopupHandler.popups.unknown;
    const popup = new cv.ui.Popup('unknown');
    cv.ui.PopupHandler.popups.unknown = popup;
    var config = {
      '0/0/1': [{
        topic: 'cv.state.0/0/1',
        target: cv.ui.PopupHandler,
        severity: 'normal',
        skipInitial: true,
        deletable: true,
        unique: true,
        valueMapping: 'mapping-name',
        addressMapping: 'mapping-name',
        titleTemplate: 'Kitchen light on',
        messageTemplate: 'turned on at {{ time }} o\'clock',
        condition: 1,
        addressConfig: {transform: 'raw'}
      }]
    };
    try {
      // Exercise the same popup after it has already been opened and closed.
      popup.create({title: 'Previous notification'});
      popup.close();
      router.registerStateUpdateHandler(config);

      var model = cv.data.Model.getInstance();
      model.onUpdate('0/0/1', 1);

      // initial state should trigger no popup
      expect(popup.getCurrentDomElement()).toBeNull();

      model.onUpdate('0/0/1', 0);
      // still no popup cause value is 0
      expect(popup.getCurrentDomElement()).toBeNull();

      model.onUpdate('0/0/1', 1);
      const element = popup.getCurrentDomElement();

      expect(element).not.toBeNull();
      expect(document.body.contains(element)).toBeTrue();
      expect(element && element.querySelector('.head').textContent).toBe('Kitchen light on');

      model.onUpdate('0/0/1', 0);
      // as the condition isn't met anymore the popup must be gone
      expect(popup.getCurrentDomElement()).toBeNull();
      expect(document.body.contains(element)).toBeFalse();
    } finally {
      router.unregisterStateUpdatehandler(['0/0/1']);
      popup.dispose();
      cv.ui.PopupHandler.popups.unknown = previousPopup;
    }
  });

  it('should test the target mapping', function() {
    expect(cv.core.notifications.Router.getTarget('popup')).toEqual(cv.ui.PopupHandler);
    expect(cv.core.notifications.Router.getTarget('notificationCenter')).toEqual(cv.ui.NotificationCenter.getInstance());

    // prevent speech target if no browser support
    const speechSynthesis = spyOnProperty(window, 'speechSynthesis').and.returnValue(undefined);

    expect(cv.core.notifications.Router.getTarget('speech')).toBeNull();
    speechSynthesis.and.callThrough();

    expect(cv.core.notifications.Router.getTarget('speech')).toEqual(cv.core.notifications.SpeechHandler.getInstance());

    expect(cv.core.notifications.Router.getTarget('unknown')).toBeNull();
  });
});
