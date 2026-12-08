/* OptimisticState-spec.js (tile)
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
 * Integration tests for the optimistic state contract in the tile structure
 */
describe('testing the optimistic state of a tile button', function () {
  let oldController;

  beforeEach(function () {
    oldController = cv.Application.structureController;
    cv.Application.structureController = cv.ui.structure.tile.Controller.getInstance();
    jasmine.clock().install();
  });

  afterEach(function () {
    jasmine.clock().uninstall();
    cv.Application.structureController = oldController;
  });

  it('should be pending on a click and propagate it to the tile', function () {
    const element = this.createTileWidgetWithComponent(
      'cv-button',
      {},
      '<cv-address mode="read">a1</cv-address>'
    );
    const button = element._instance;
    const tile = element.parentElement;
    spyOn(button, 'createRipple');

    button.onClicked({ stopPropagation() {} });

    expect(element.getAttribute('data-pending')).toBe('true');
    expect(tile.getAttribute('data-pending')).toBe('true');

    button.confirmCommand();

    expect(tile.getAttribute('data-pending')).toBe('false');
  });

  it('should show an error on the tile when the acknowledgement times out', function () {
    const element = this.createTileWidgetWithComponent(
      'cv-button',
      {},
      '<cv-address mode="read">a1</cv-address>'
    );
    const button = element._instance;
    const tile = element.parentElement;
    spyOn(button, 'createRipple');

    button.onClicked({ stopPropagation() {} });
    jasmine.clock().tick(button.getAckTimeout() + 1);

    expect(tile.getAttribute('data-pending')).toBe('false');
    expect(tile.getAttribute('data-error')).toBe('true');
  });

  it('should revert to the confirmed value', function () {
    const element = this.createTileWidgetWithComponent(
      'cv-button',
      {},
      '<cv-address mode="read">a1</cv-address>'
    );
    const button = element._instance;

    button.setOn(false);
    button.setOn(true);

    button.applyConfirmedValue(button.getOffValue());

    expect(button.isOn()).toBe(false);
  });
});
