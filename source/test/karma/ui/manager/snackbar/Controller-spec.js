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

describe('the messages of the manager', () => {
  let appRoot;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  let controller;
  let node;

  beforeEach(function () {
    node = document.body.appendChild(document.createElement('div'));
    appRoot = new qx.ui.root.Inline(node);
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    jasmine.clock().install();
    controller = this.createSingleton(cv.ui.manager.snackbar.Controller);
    appRoot.add(controller);
  });

  afterEach(function () {
    jasmine.clock().uninstall();
    controller.destroy();
    appRoot.destroy();
    this.flushDisposeQueue();
    qx.html.Element.flush();
    node.remove();
  });

  const show = (type, message) => {
    cv.ui.manager.snackbar.Controller[type](message);
    qx.ui.core.queue.Manager.flush();
  };
  const info = message => show('info', message);
  const error = message => show('error', message);
  const getItems = () => controller.getChildControl('list').getChildren();
  const getTitles = () => getItems().map(item => String(item.getChildControl('content').getValue()));
  const wait = time => {
    jasmine.clock().tick(time);
    qx.ui.core.queue.Manager.flush();
  };

  it('should hide a message after some time', () => {
    expect(controller.isVisible()).toBeFalse();
    info('saved');

    expect(controller.isVisible()).toBeTrue();
    expect(getTitles()).toEqual(['saved']);
    wait(5100);

    expect(getTitles()).toEqual([]);
    expect(controller.isVisible()).toBeFalse();
  });

  it('should show errors until they are closed', () => {
    error({ status: 403, statusText: 'Forbidden' });
    wait(20000);

    expect(getTitles()).toEqual(['Forbidden']);
    getItems()[0].close();

    expect(controller.isVisible()).toBeFalse();
  });

  it('should hide every message, no matter in which order they appear', () => {
    info('first');
    wait(1000);
    info('second');
    wait(4100);

    expect(getTitles()).toEqual(['second']);
    wait(5100);

    expect(getTitles()).toEqual([]);
  });

  it('should hide a message that is shown behind an error', () => {
    error('failed');
    info('saved');
    getItems()[0].close();
    qx.ui.core.queue.Manager.flush();

    expect(getTitles()).toEqual(['saved']);
    wait(5100);

    expect(getTitles()).toEqual([]);
  });

  it('should keep an error that is shown behind a message', () => {
    info('saved');
    error('failed');
    wait(20000);

    expect(getTitles()).toEqual(['failed']);
  });
});
