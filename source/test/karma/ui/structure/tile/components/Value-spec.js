/*
 * Copyright (c) 2025-2026, Christian Mayer and the CometVisu contributors.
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
 * Unit tests for <cv-value> component
 *
 * @author Tobias Bräutigam
 * @since 2025
 */
describe('testing the <cv-value> component of the tile structure', () => {
  let oldController;
  let oldTestMode;

  beforeEach(function() {
    oldController = cv.Application.structureController;
    oldTestMode = cv.Config.testMode;
    cv.Application.structureController = cv.ui.structure.tile.Controller.getInstance();
    document.body.classList.remove('loading');
    document.body.innerHTML = '';
  });

  afterEach(() => {
    cv.Application.structureController = oldController;
    cv.Config.testMode = oldTestMode;
    document.body.classList.add('loading');
  });

  it('should create a default value', function() {
    const element = this.createTileWidgetWithComponent('cv-value', {}, '');

    expect(element).not.toBeNull();
    expect(element.tagName).toBe('CV-VALUE');
    expect(element.textContent).toBe('');
    expect(element._instance instanceof cv.ui.structure.tile.components.Value).toBe(true);
  });

  it('should create a text value', function() {
    const element = this.createTileWidgetWithComponent('cv-value', {},
      '<label class="value">Text</label><cv-address mode="read">test</cv-address>');

    const label = element.querySelector('.value');

    expect(label.textContent).toBe('Text');
    cv.data.Model.getInstance().onUpdate('test', 'Hello World');

    expect(label.textContent).toBe('Hello World');
  });

  it('should create an icon value', function() {
    const element = this.createTileWidgetWithComponent('cv-value', {},
      '<cv-icon class="value">unknown</cv-icon><cv-address mode="read">test</cv-address>');

    cv.data.Model.getInstance().onUpdate('test', 'on-icon');

    expect(element.querySelector('.value')._instance.getId()).toBe('on-icon');
  });

  it('should create an icon value with styling', function() {
    spyOn(cv.Application.structureController, 'styleValue').and.callFake((styling, value, store) => value === 'ON' ? 'style-class' : '');
    const element = this.createTileWidgetWithComponent('cv-value', {styling: 'test'},
      '<cv-icon class="value">unknown</cv-icon><cv-address mode="read">test</cv-address>');

    cv.data.Model.getInstance().onUpdate('test', 'ON');
    const icon = element.querySelector('.value')._instance;

    expect(icon.getId()).toBe('ON');
    expect(icon.getStyleClass()).toBe('style-class');

    // make sure that in can handle icons that are not initialized yet
    element.querySelector('.value')._instance = null;
    spyOn(window, 'requestAnimationFrame').and.callFake(callback => {
      element.querySelector('.value')._instance = icon;
      callback();
    });
    cv.data.Model.getInstance().onUpdate('test', 'OFF');

    expect(icon.getId()).toBe('OFF');
    expect(icon.getStyleClass()).toBe('');
  });

  it('should restore an icon value when the page gets activated later', function(done) {
    cv.Config.testMode = false;
    cv.data.Model.getInstance().onUpdate('test', 'on-icon');

    const page = document.createElement('cv-page');
    const widget = document.createElement('cv-widget');
    const tile = document.createElement('cv-tile');
    const element = document.createElement('cv-value');
    element.innerHTML = '<cv-icon class="value">unknown</cv-icon><cv-address mode="read">test</cv-address>';

    tile.appendChild(element);
    widget.appendChild(tile);
    page.appendChild(widget);
    document.body.appendChild(page);

    expect(element.querySelector('.value')._instance.getId()).toBeNull();

    page.classList.add('active');
    qx.event.message.Bus.dispatchByName('cv.ui.structure.tile.currentPage', page);

    window.requestAnimationFrame(() => {
      expect(element.querySelector('.value')._instance.getId()).toBe('on-icon');
      expect(element.querySelector('.value').classList.contains('on-icon')).toBe(true);
      done();
    });
  });

  it('should create a meter value', function() {
    const element = this.createTileWidgetWithComponent('cv-value', {},
      '<meter class="value"></meter><cv-address mode="read">test</cv-address>');

    cv.data.Model.getInstance().onUpdate('test', 50);

    expect(element.querySelector('.value').getAttribute('value')).toBe('50');
  });

  it('should create a round progress value', function() {
    const element = this.createTileWidgetWithComponent('cv-value', {},
      '<cv-round-progress class="value"></cv-round-progress><cv-address mode="read">test</cv-address>');

    cv.data.Model.getInstance().onUpdate('test', 50);

    expect(element.querySelector('.value')._instance.getProgress()).toBe(50);
    expect(element.querySelector('.value')._instance.getText()).toBe('50');

    // should also handle strings
    cv.data.Model.getInstance().onUpdate('test', '75');

    expect(element.querySelector('.value')._instance.getProgress()).toBe(75);
    expect(element.querySelector('.value')._instance.getText()).toBe('75');
  });

  it('should create a text value with overflowing content', function() {
    const element = this.createTileWidgetWithComponent('cv-value', {style: 'display: block; width: 100px; overflow: hidden;'},
      '<label class="value" style="display: inline-block; white-space: nowrap;">Text</label><cv-address mode="read">Title</cv-address>');

    const label = element.querySelector('.value');
    const value = element._instance;
    cv.data.Model.getInstance().onUpdate('Title', 'Hello World this is a very long string that should overflow');
    value.setVisible(false);
    value._detectOverflow();
    value.setVisible(true);
    value._detectOverflow();

    expect(label.classList.contains('scroll')).toBe(true);
    value.setVisible(false);
    value._detectOverflow();

    expect(label.classList.contains('scroll')).toBe(false);

    value.setVisible(true);
    value._detectOverflow();

    expect(label.classList.contains('scroll')).toBe(true);
    cv.data.Model.getInstance().onUpdate('Title', 'Hello');
    value._detectOverflow();

    expect(label.classList.contains('scroll')).toBe(false);
  });

  describe('without a number from the backend', () => {
    const NUMBER = '<cv-address transform="OH:number" mode="read">missingNumber</cv-address>';
    const update = state => cv.data.Model.getInstance().onUpdate('missingNumber', state);

    beforeEach(() => update('5'));

    it('should show a placeholder that can be distinguished from 0', function() {
      const element = this.createTileWidgetWithComponent('cv-value', { format: '%.1f W' }, '<label class="value"></label>' + NUMBER);
      const label = element.querySelector('label');

      expect(label.textContent).toBe('5.0 W');
      [['NULL', '\u2013'], ['0', '0.0 W'], ['UNDEF', '\u2013'], ['7', '7.0 W']].forEach(([state, expected]) => {
        update(state);

        expect(label.textContent).toBe(expected);
      });
    });

    it('should use the NULL entries of mapping and styling, but no other ones', function() {
      const meta = document.createElement('div');
      meta.innerHTML = `
        <cv-mapping name="missingMapping"><entry value="0">zero</entry><entry value="NULL">missing</entry></cv-mapping>
        <cv-styling name="missingStyling"><entry value="0">red</entry></cv-styling>`;
      document.body.appendChild(meta);
      const element = this.createTileWidgetWithComponent('cv-value',
        { mapping: 'missingMapping', styling: 'missingStyling' }, '<label class="value"></label>' + NUMBER);
      update('0');

      expect(element.querySelector('label').textContent).toBe('zero');
      expect(element).toHaveClass('red');

      update('NULL');

      expect(element.querySelector('label').textContent).toBe('missing');
      expect(element).not.toHaveClass('red');
      meta.remove();
    });

    it('should not use the placeholder for icons, switches and texts', function() {
      const meta = document.createElement('div');
      meta.innerHTML = '<cv-mapping name="iconMapping"><entry value="0">ri-zero</entry></cv-mapping>';
      document.body.appendChild(meta);
      const icon = this.createTileWidgetWithComponent('cv-value', { mapping: 'iconMapping' }, '<cv-icon class="value"></cv-icon>' + NUMBER);
      const label = this.createTileWidgetWithComponent('cv-value', {}, '<label class="value"></label>' + NUMBER.replace('number', 'switch'));
      update('NULL');

      expect(icon.querySelector('cv-icon')._instance.getId()).toBe('ri-zero');
      expect(label.querySelector('label').textContent).toBe('0');
      meta.remove();
    });

    it('should not replace a value that has been mapped by the address', function() {
      const meta = document.createElement('div');
      meta.innerHTML = '<cv-mapping name="addressMapping"><entry value="0">zero</entry></cv-mapping>';
      document.body.appendChild(meta);
      const element = this.createTileWidgetWithComponent('cv-value', {},
        '<label class="value"></label>' + NUMBER.replace('mode', 'mapping="addressMapping" mode'));
      update('NULL');

      expect(element.querySelector('label').textContent).toBe('zero');
      meta.remove();
    });

    it('should show the placeholder in sliders and spinners', function() {
      ['cv-slider', 'cv-spinner'].forEach(name => {
        const element = this.createTileWidgetWithComponent(name, { format: '%d %%' }, NUMBER);
        update('NULL');

        expect(element.querySelector('label.value').textContent).toBe('\u2013');
        update('0');

        expect(element.querySelector('label.value').textContent).toBe('0 %');
      });
    });
  });
});
