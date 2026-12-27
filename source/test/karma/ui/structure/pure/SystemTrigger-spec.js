/* SystemTrigger-spec.js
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
 * Unit tests for the systemtrigger widget (#604)
 */
describe('testing a systemtrigger widget', function () {
  function createWidget(attributes) {
    attributes = attributes || {};
    const attrString = Object.keys(attributes)
      .map(key => ' ' + key + '="' + attributes[key] + '"')
      .join('');
    const source = qx.xml.Document.fromString(
      '<pages lib_version="10"><meta>' +
        '<systemtrigger' + attrString + '>' +
        '<address transform="DPT:5.010" mode="readwrite">1/2/3</address>' +
        '</systemtrigger>' +
        '</meta><page name="Start"></page></pages>'
    );
    cv.ui.structure.WidgetFactory.clear();
    new cv.parser.pure.MetaParser().parseSystemTriggers(source);
    const widget = cv.ui.structure.WidgetFactory.getInstanceById('_meta_systemtrigger_0', true);
    // Decoding the transform is not relevant for the mapping, feed the
    // already decoded value straight through.
    spyOn(widget, 'applyTransform').and.callFake((address, value) => value);
    return widget;
  }

  it('should map a numeric address value to the selected design', function () {
    const widget = createWidget.call(this, { target: 'design', select: 'pure,metal,discreet' });
    const writeSpy = jasmine.createSpy('write');
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: writeSpy });

    widget._update('1/2/3', 1);

    expect(writeSpy).toHaveBeenCalledWith('design', 'metal');
  });

  it('should accept a plain name as address value', function () {
    const widget = createWidget.call(this, { target: 'theme' });
    const writeSpy = jasmine.createSpy('write');
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: writeSpy });

    widget._update('1/2/3', 'light');

    expect(writeSpy).toHaveBeenCalledWith('theme', 'light');
  });

  it('should switch the current page for target="page"', function () {
    const widget = createWidget.call(this, { target: 'page', select: 'page1,page2' });
    const writeSpy = jasmine.createSpy('write');
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: writeSpy });

    widget._update('1/2/3', 1);

    expect(writeSpy).toHaveBeenCalledWith('nav:current-page', 'page2');
  });

  it('should ignore indices outside the select list', function () {
    const widget = createWidget.call(this, { target: 'design', select: 'pure,metal' });
    const writeSpy = jasmine.createSpy('write');
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: writeSpy });

    widget._update('1/2/3', 5);

    expect(writeSpy).not.toHaveBeenCalled();
  });

  it('should map boolean true/false to the second/first select entry', function () {
    const widget = createWidget.call(this, { target: 'theme', select: 'light,dark' });
    const writeSpy = jasmine.createSpy('write');
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: writeSpy });

    widget._update('1/2/3', true);
    expect(writeSpy).toHaveBeenCalledWith('theme', 'dark');

    widget._update('1/2/3', false);
    expect(writeSpy).toHaveBeenCalledWith('theme', 'light');
  });

  it('should ignore the address content with a single select entry', function () {
    const widget = createWidget.call(this, { target: 'page', select: 'home' });
    const writeSpy = jasmine.createSpy('write');
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: writeSpy });

    widget._update('1/2/3', 0);
    expect(writeSpy).toHaveBeenCalledWith('nav:current-page', 'home');

    widget._update('1/2/3', 'anything');
    expect(writeSpy).toHaveBeenCalledWith('nav:current-page', 'home');
  });

  it('should not apply the cached value for a single select entry', function () {
    const widget = createWidget.call(this, { target: 'page', select: 'home' });
    expect(widget._shouldApplyCachedValue()).toBe(false);
  });

  it('should apply the cached value when no select is configured', function () {
    const widget = createWidget.call(this, { target: 'design' });
    expect(widget._shouldApplyCachedValue()).toBe(true);
  });

  it('should apply the cached value with multiple select entries', function () {
    const widget = createWidget.call(this, { target: 'design', select: 'a,b' });
    expect(widget._shouldApplyCachedValue()).toBe(true);
  });

  it('should only act when the decoded value matches the configured value', function () {
    const widget = createWidget.call(this, { target: 'design', select: 'pure,metal', value: '1' });
    const writeSpy = jasmine.createSpy('write');
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: writeSpy });

    widget._update('1/2/3', 0);
    expect(writeSpy).not.toHaveBeenCalled();

    widget._update('1/2/3', 1);
    expect(writeSpy).toHaveBeenCalledWith('design', 'metal');
  });

  it('should treat boolean true as 1 for the value filter', function () {
    const widget = createWidget.call(this, { target: 'theme', select: 'light,dark', value: '1' });
    const writeSpy = jasmine.createSpy('write');
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: writeSpy });

    widget._update('1/2/3', false);
    expect(writeSpy).not.toHaveBeenCalled();

    widget._update('1/2/3', true);
    expect(writeSpy).toHaveBeenCalledWith('theme', 'dark');
  });

  describe('client ID filter', function () {
    let original;

    beforeEach(function () {
      original = cv.Config.clientID;
    });

    afterEach(function () {
      cv.Config.clientID = original;
    });

    it('should act on all clients by default', function () {
      cv.Config.clientID = 'visu-kitchen';
      const widget = createWidget.call(this, { target: 'design' });
      expect(widget._isClientAllowed()).toBe(true);
    });

    it('should only allow whitelisted clients', function () {
      cv.Config.clientID = 'visu-kitchen';
      const widget = createWidget.call(this, { target: 'design', whitelist: 'visu-*' });
      expect(widget._isClientAllowed()).toBe(true);
    });

    it('should reject clients that are not whitelisted', function () {
      cv.Config.clientID = 'panel-1';
      const widget = createWidget.call(this, { target: 'design', whitelist: 'visu-*' });
      expect(widget._isClientAllowed()).toBe(false);
    });

    it('should support ? as a single character placeholder', function () {
      cv.Config.clientID = 'visu-a';
      const widget = createWidget.call(this, { target: 'design', whitelist: 'visu-?' });
      expect(widget._isClientAllowed()).toBe(true);

      cv.Config.clientID = 'visu-ab';
      expect(widget._isClientAllowed()).toBe(false);
    });

    it('should never act on a blacklisted client', function () {
      cv.Config.clientID = 'visu-kitchen';
      const widget = createWidget.call(this, { target: 'design', whitelist: 'visu-*', blacklist: 'visu-kitchen' });
      expect(widget._isClientAllowed()).toBe(false);
    });

    it('should allow clients that are not blacklisted', function () {
      cv.Config.clientID = 'visu-floor';
      const widget = createWidget.call(this, { target: 'design', blacklist: 'visu-kitchen' });
      expect(widget._isClientAllowed()).toBe(true);
    });

    it('should reject a whitelist when no client ID is known', function () {
      cv.Config.clientID = null;
      const widget = createWidget.call(this, { target: 'design', whitelist: 'visu-*' });
      expect(widget._isClientAllowed()).toBe(false);
    });

    it('should not act when the client is not allowed', function () {
      cv.Config.clientID = 'panel-1';
      const widget = createWidget.call(this, { target: 'design', whitelist: 'visu-*' });
      const writeSpy = jasmine.createSpy('write');
      spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: writeSpy });

      widget._update('1/2/3', 0);

      expect(writeSpy).not.toHaveBeenCalled();
    });
  });

  it('should send changes of the theme to the address', function () {
    const widget = createWidget.call(this, { target: 'theme', select: 'light,dark' });
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: () => {}, isConnected: () => false });
    const send = spyOn(widget, 'sendToBackend');
    widget._onDomReady();
    const change = theme => cv.data.Model.getInstance().onUpdate('theme', theme, 'system');
    change('dark');

    expect(send.calls.mostRecent().args[0]).toBe(1);
    // unknown
    change('auto');
    // has been set by the address
    widget._update('1/2/3', 0);
    change('light');

    expect(send).toHaveBeenCalledTimes(1);
    widget.dispose();
    change('dark');

    expect(send).toHaveBeenCalledTimes(1);
  });

  it('should send changes of the page to the address', function () {
    const widget = createWidget.call(this, { target: 'page', select: 'Start,Kitchen,id_3_' });
    spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({ write: () => {}, isConnected: () => false });
    const send = spyOn(widget, 'sendToBackend');
    const model = cv.data.Model.getInstance();
    model.setWidgetData('id_1_', { name: 'Kitchen' });
    model.setWidgetData('id_3_', { name: 'Other' });
    widget._onDomReady();
    const change = path => qx.event.message.Bus.dispatchByName('path.pageChanged', path);
    change('id_1_');
    change('id_3_');

    expect(send.calls.allArgs().map(([value]) => value)).toEqual([1, 2]);
    // has been set by the address
    widget._update('1/2/3', 1);
    change('id_1_');

    expect(send).toHaveBeenCalledTimes(2);
  });
});
