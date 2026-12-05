/* TileHostState-spec.js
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
 * Unit tests for state propagation to the <cv-tile> host (#1541)
 */
describe('testing state propagation to the <cv-tile> host', function () {
  let oldController;

  beforeEach(function () {
    oldController = cv.Application.structureController;
    cv.Application.structureController = cv.ui.structure.tile.Controller.getInstance();
  });

  afterEach(function () {
    cv.Application.structureController = oldController;
  });

  it('should propagate the active/inactive state to the tile', function () {
    const element = this.createTileWidgetWithComponent(
      'cv-button',
      {},
      '<cv-address mode="read">a1</cv-address>'
    );
    const button = element._instance;
    const tile = element.parentElement;

    button.setOn(true);

    expect(element.getAttribute('data-state')).toBe('active');
    expect(tile.getAttribute('data-state')).toBe('active');

    button.setOn(false);

    expect(element.getAttribute('data-state')).toBe('inactive');
    expect(tile.getAttribute('data-state')).toBe('inactive');
  });

  it('should not leak state across widget-pair boundaries', function () {
    const widget = this.createHTMLElement(
      'cv-widget',
      {},
      '<cv-widget-pair>' +
        '<cv-tile><cv-button><cv-address mode="read">a1</cv-address></cv-button></cv-tile>' +
        '<cv-tile><cv-button><cv-address mode="read">a2</cv-address></cv-button></cv-tile>' +
        '</cv-widget-pair>',
      true
    );
    this.container = widget;
    const tiles = widget.querySelectorAll('cv-tile');
    const buttons = widget.querySelectorAll('cv-button');

    buttons[0]._instance.setOn(true);

    expect(tiles[0].getAttribute('data-state')).toBe('active');
    expect(tiles[1].hasAttribute('data-state')).toBeFalsy();
  });

  it('should not propagate state out of a popup', function () {
    const element = this.createTileWidgetWithComponent(
      'cv-button',
      {},
      '<cv-address mode="read">a1</cv-address>'
    );
    const button = element._instance;
    const tile = element.parentElement;

    button.setInPopup(true);
    button.setOn(true);

    expect(element.getAttribute('data-state')).toBe('active');
    expect(tile.hasAttribute('data-state')).toBeFalsy();
  });
});
