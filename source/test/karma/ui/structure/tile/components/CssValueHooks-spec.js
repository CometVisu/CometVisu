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
 *
 */

/**
 * Unit tests for the generic CSS value hooks of tile components
 */
describe('testing the CSS value hooks of tile components', () => {
  let oldController;

  beforeEach(function () {
    oldController = cv.Application.structureController;
    cv.Application.structureController = cv.ui.structure.tile.Controller.getInstance();
  });

  afterEach(function () {
    cv.Application.structureController = oldController;
  });

  it('should publish the numeric value of a cv-value on the element', function () {
    const element = this.createTileWidgetWithComponent(
      'cv-value',
      {},
      '<cv-address>css-value-a</cv-address><label class="value"/>'
    );
    cv.data.Model.getInstance().onUpdate('css-value-a', 21.5);

    expect(element.style.getPropertyValue('--cv-value')).toBe('21.5');
    expect(element.style.getPropertyValue('--cv-min')).toBe('');
    expect(element.style.getPropertyValue('--cv-max')).toBe('');
    expect(element.style.getPropertyValue('--cv-value-fraction')).toBe('');
  });

  it('should publish value, range and fraction of a cv-spinner', function () {
    const element = this.createTileWidgetWithComponent(
      'cv-spinner',
      { min: 15, max: 25, 'step-width': 0.5 },
      '<cv-address>css-value-b</cv-address><label class="value"/>'
    );
    cv.data.Model.getInstance().onUpdate('css-value-b', 20);

    expect(element.style.getPropertyValue('--cv-value')).toBe('20');
    expect(element.style.getPropertyValue('--cv-min')).toBe('15');
    expect(element.style.getPropertyValue('--cv-max')).toBe('25');
    expect(element.style.getPropertyValue('--cv-value-fraction')).toBe('0.5');
  });

  it('should use the range of every component with min and max', function () {
    const element = this.createTileWidgetWithComponent(
      'cv-slider',
      { min: 0, max: 100 },
      '<cv-address>css-value-slider</cv-address>'
    );
    cv.data.Model.getInstance().onUpdate('css-value-slider', 25);

    expect(element.style.getPropertyValue('--cv-min')).toBe('0');
    expect(element.style.getPropertyValue('--cv-max')).toBe('100');
    expect(element.style.getPropertyValue('--cv-value-fraction')).toBe('0.25');
  });

  it('should clamp the fraction to the range', function () {
    const element = this.createTileWidgetWithComponent(
      'cv-spinner',
      { min: 15, max: 25 },
      '<cv-address>css-value-c</cv-address><label class="value"/>'
    );
    const update = value => cv.data.Model.getInstance().onUpdate('css-value-c', value);

    update(30);

    expect(element.style.getPropertyValue('--cv-value')).toBe('30');
    expect(element.style.getPropertyValue('--cv-value-fraction')).toBe('1');

    update(10);

    expect(element.style.getPropertyValue('--cv-value-fraction')).toBe('0');
  });

  it('should publish named values on the enclosing tile', function () {
    const widget = this.createHTMLElement(
      'cv-widget',
      {},
      '<cv-tile>' +
        '<cv-spinner css-value="target" min="15" max="25"><cv-address>css-target</cv-address>' +
        '<label class="value primary"/></cv-spinner>' +
        '<cv-value css-value="measured"><cv-address>css-measured</cv-address><label class="value"/></cv-value>' +
        '</cv-tile>',
      true
    );
    this.container = widget;
    const tile = widget.querySelector('cv-tile');
    const model = cv.data.Model.getInstance();

    model.onUpdate('css-target', 21.5);
    model.onUpdate('css-measured', 20);

    expect(tile.style.getPropertyValue('--cv-value-target')).toBe('21.5');
    expect(tile.style.getPropertyValue('--cv-value-target-min')).toBe('15');
    expect(tile.style.getPropertyValue('--cv-value-target-max')).toBe('25');
    expect(tile.style.getPropertyValue('--cv-value-target-fraction')).toBe('0.65');
    expect(tile.style.getPropertyValue('--cv-value-measured')).toBe('20');
    expect(tile.style.getPropertyValue('--cv-value-measured-fraction')).toBe('');
  });

  it('should not publish values of nested components on the tile', function () {
    const widget = this.createHTMLElement(
      'cv-widget',
      {},
      '<cv-tile>' +
        '<cv-spinner css-value="target" min="15" max="25"><cv-address>css-nested-target</cv-address>' +
        '<cv-value css-value="measured"><cv-address>css-nested-measured</cv-address></cv-value>' +
        '<label class="value primary"/></cv-spinner>' +
        '</cv-tile>',
      true
    );
    this.container = widget;
    const tile = widget.querySelector('cv-tile');
    const model = cv.data.Model.getInstance();

    model.onUpdate('css-nested-target', 21.5);
    model.onUpdate('css-nested-measured', 20);

    expect(tile.style.getPropertyValue('--cv-value-target')).toBe('21.5');
    expect(tile.style.getPropertyValue('--cv-value-measured')).toBe('');
  });

  it('should remove the properties when the value is missing', function () {
    const widget = this.createHTMLElement(
      'cv-widget',
      {},
      '<cv-tile>' +
        '<cv-spinner css-value="target" transform="OH:number" min="15" max="25">' +
        '<cv-address>css-missing</cv-address><label class="value primary"/></cv-spinner>' +
        '</cv-tile>',
      true
    );
    this.container = widget;
    const tile = widget.querySelector('cv-tile');
    const element = widget.querySelector('cv-spinner');
    const update = state => cv.data.Model.getInstance().onUpdate('css-missing', state);

    update('21.5');

    expect(element.style.getPropertyValue('--cv-value')).toBe('21.5');
    expect(tile.style.getPropertyValue('--cv-value-target')).toBe('21.5');
    expect(tile.style.getPropertyValue('--cv-value-target-fraction')).toBe('0.65');

    update('NULL');

    expect(element.style.getPropertyValue('--cv-value')).toBe('');
    expect(element.style.getPropertyValue('--cv-value-fraction')).toBe('');
    expect(tile.style.getPropertyValue('--cv-value-target')).toBe('');
    expect(tile.style.getPropertyValue('--cv-value-target-fraction')).toBe('');
  });
});
