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

describe('the action dispatcher of the manager', () => {
  let button;
  let dispatcher;
  let main;
  let widget;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  const createHandler = (...actions) => ({
    canHandleAction: action => actions.includes(action),
    handleAction: jasmine.createSpy('handleAction'),
    configureButton: jasmine.createSpy('configureButton'),
    unConfigureButton: jasmine.createSpy('unConfigureButton')
  });

  beforeEach(function () {
    button = { setEnabled: jasmine.createSpy('setEnabled') };
    spyOn(cv.ui.manager.MenuBar, 'getInstance').and.returnValue({
      getButtonConfiguration: () => ({ save: {}, about: { general: true }, unknown: {} }),
      getButton: action => (action === 'unknown' ? null : button)
    });
    widget = createHandler('save');
    main = createHandler('save', 'close');
    dispatcher = this.createSingleton(cv.ui.manager.control.ActionDispatcher);
    spyOn(dispatcher, 'getMain').and.returnValue(main);
    spyOn(dispatcher, 'getFocusedWidget').and.returnValue(widget);
  });

  afterEach(() => dispatcher.isDisposed() || dispatcher.dispose());

  it('should prefer the focused widget', () => {
    qx.event.message.Bus.dispatchByName('cv.manager.action.save', 'data');

    expect(widget.handleAction).toHaveBeenCalledOnceWith('save', 'data');
    expect(main.handleAction).not.toHaveBeenCalled();
  });

  it('should use the main widget for everything else', () => {
    qx.event.message.Bus.dispatchByName('cv.manager.action.close', null);

    expect(main.handleAction).toHaveBeenCalledOnceWith('close', null);
    expect(dispatcher.hasHandler('close')).toBeTrue();
    expect(dispatcher.hasHandler('unknown')).toBeFalse();
  });

  it('should only enable the buttons that can be used', () => {
    main.canHandleAction = () => false;
    widget.canHandleAction = () => false;
    dispatcher.updateBarButtons();

    expect(button.setEnabled.calls.allArgs()).toEqual([[false], [true]]);
    expect(widget.configureButton).toHaveBeenCalledWith('save', button);
  });

  it('should not handle actions anymore after it has been disposed', () => {
    dispatcher.dispose();
    qx.event.message.Bus.dispatchByName('cv.manager.action.save', null);

    expect(widget.handleAction).not.toHaveBeenCalled();
  });
});
