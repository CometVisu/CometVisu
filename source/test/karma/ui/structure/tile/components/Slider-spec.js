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
 * Unit tests for <cv-slider> component
 *
 * @author Tobias Bräutigam
 * @since 2025
 */
describe('testing the <cv-slider> component of the tile structure', () => {
  let oldController;

  beforeEach(function() {
    oldController = cv.Application.structureController;
    cv.Application.structureController = cv.ui.structure.tile.Controller.getInstance();
    document.body.classList.remove('loading');
    document.body.innerHTML = '';
  });

  afterEach(() => {
    cv.Application.structureController = oldController;
    document.body.classList.add('loading');
  });

  it('should create a default slider', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', {}, '');
    expect(element).not.toBeNull();
    expect(element.tagName).toBe('CV-SLIDER');
    expect(element.textContent).toBe('');
    expect(element._instance instanceof cv.ui.structure.tile.components.Slider).toBe(true);

    // check content
    expect(element.querySelector('input.slider')).not.toBeNull();
    expect(element.querySelector('label.value')).not.toBeNull();
  });

  it('should create a slider with increase/decrease icons and limits', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', {
      'step-width': 10,
      min: 10,
      max: 50
    }, '<cv-address transform="OH:number">test</cv-address><cv-icon class="decrease">ri-volume-down-line</cv-icon><cv-icon class="increase">ri-volume-up-line</cv-icon>');

    const slider = element._instance;
    expect(slider.getStepWidth()).toBe(10);
    expect(slider.getMin()).toBe(10);
    expect(slider.getMax()).toBe(50);

    // check content
    const dec = element.querySelector('.decrease');
    const inc = element.querySelector('.increase');
    expect(dec).not.toBeNull();
    expect(inc).not.toBeNull();

    const address = element.querySelector('cv-address');
    spyOn(address, 'dispatchEvent');
    inc.click();
    expect(address.dispatchEvent).toHaveBeenCalledWith(new CustomEvent('change', {detail: {value: 20, source: slider}}));
    dec.click();
    expect(address.dispatchEvent).toHaveBeenCalledWith(new CustomEvent('change', {detail: {value: 10, source: slider}}));
  });

  it('should create a slider without value label', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', {'hide-value': true}, '');
    expect(element.querySelector('label.value')).toBeNull();
  });

  it('should handle state updates', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', {}, '<cv-address transform="OH:number">test</cv-address>');
    const input = element.querySelector('input.slider');
    cv.data.Model.getInstance().onUpdate('test', 10);
    expect(input.value).toBe('10');
  });

  it('should create a slider with a throttle-interval', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', {'throttle-interval': 100}, '');
    expect(element._instance.getThrottleInterval()).toBe(100);
  });

  it('should not duplicate click handlers after reconnect', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', {
      'step-width': 10
    }, '<cv-address mode="write">test</cv-address><cv-icon class="decrease">ri-subtract-line</cv-icon><cv-icon class="increase">ri-add-line</cv-icon>');
    const address = element.querySelector('cv-address');
    const widget = element.closest('cv-widget');

    spyOn(address, 'dispatchEvent');

    widget.remove();
    document.body.appendChild(widget);

    element.querySelector('.increase').click();

    expect(address.dispatchEvent).toHaveBeenCalledTimes(1);
  });

  it('should not send values outside of the range', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', {
      'step-width': 5, min: 0, max: 100
    }, '<cv-address transform="OH:number">limitTest</cv-address><cv-icon class="decrease">ri-subtract-line</cv-icon><cv-icon class="increase">ri-add-line</cv-icon>');
    const address = element.querySelector('cv-address');
    const model = cv.data.Model.getInstance();
    const sent = [];
    address.addEventListener('sendState', ev => {
      sent.push(ev.detail.value);
      ev.stopImmediatePropagation();
    }, true);

    model.onUpdate('limitTest', 2);
    element.querySelector('.decrease').click();
    model.onUpdate('limitTest', 98);
    element.querySelector('.increase').click();

    expect(sent).toEqual([0, 100]);
  });

  // collect the values instead of sending them
  const collect = element => {
    const sent = [];
    element.querySelector('cv-address').addEventListener('sendState', ev => {
      sent.push(ev.detail.value);
      ev.stopImmediatePropagation();
    }, true);
    return sent;
  };

  it('should support decimal limits and steps', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', {
      'step-width': 0.1, min: 0.2, max: 1.5
    }, '<cv-address transform="OH:number">decimalTest</cv-address><cv-icon class="increase">ri-add-line</cv-icon>');
    const input = element.querySelector('input.slider');
    const sent = collect(element);

    expect([input.step, input.min, input.max]).toEqual(['0.1', '0.2', '1.5']);
    cv.data.Model.getInstance().onUpdate('decimalTest', 0.7);

    expect(input.value).toBe('0.7');
    element.querySelector('.increase').click();
    cv.data.Model.getInstance().onUpdate('decimalTest', 1.45);
    element.querySelector('.increase').click();

    expect(sent).toEqual([0.8, 1.5]);
  });

  it('should use attributes that have the same value as the defaults', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', { 'step-width': 5, min: 1, max: 100 }, '');
    const input = element.querySelector('input.slider');

    expect([input.step, input.min, input.max]).toEqual(['5', '1', '100']);
  });

  it('should send numbers', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', {
      'step-width': 0.5, 'throttle-interval': 0
    }, '<cv-address transform="OH:number">numberTest</cv-address>');
    const input = element.querySelector('input.slider');
    const sent = collect(element);
    input.value = '20.5';
    input.dispatchEvent(new Event('input'));

    expect(sent).toEqual([20.5]);
  });

  it('should read the send-mode attribute', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', { 'send-mode': 'release' }, '');

    expect(element._instance.getSendMode()).toBe('release');
  });

  it('should only send on release in send-mode="release"', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', {
      'step-width': 1, min: 0, max: 100, 'send-mode': 'release'
    }, '<cv-address transform="OH:number">releaseTest</cv-address>');
    const input = element.querySelector('input.slider');
    const sent = collect(element);

    input.value = '40';
    input.dispatchEvent(new Event('input'));

    expect(sent).toEqual([]);

    input.dispatchEvent(new Event('change'));

    expect(sent).toEqual([40]);
  });

  it('should send the final value on change in throttle mode without duplicates', function() {
    const element = this.createTileWidgetWithComponent('cv-slider', {
      'step-width': 1, min: 0, max: 100, 'send-mode': 'throttle', 'throttle-interval': 0
    }, '<cv-address transform="OH:number">throttleTest</cv-address>');
    const input = element.querySelector('input.slider');
    const sent = collect(element);

    input.value = '30';
    input.dispatchEvent(new Event('input'));
    input.value = '70';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));

    expect(sent).toEqual([30, 70]);
  });
});
