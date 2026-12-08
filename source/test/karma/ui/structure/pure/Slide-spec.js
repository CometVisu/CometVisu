/* Slide-spec.js 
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
 * Unit tests for slide widget
 *
 */
describe('testing a slide widget', function() {
  // disabled until jquery dep has been removed
  it('should test the slide creator', function() {
    const [widget, element] = this.createTestWidgetString('slide', {}, '<label>Test</label>');

    expect(widget.getPath()).toBe('id_0');

    expect(element).toHaveClass('slide');
    expect(element).toHaveLabel('Test');
  });

  it('should test the min/max and step settings', function() {
    var widgetInstance = this.createTestElement('slide', {min: 30, max: 130, step: 5});

    expect(widgetInstance.getMin()).toBe(30);
    expect(widgetInstance.getMax()).toBe(130);
    expect(widgetInstance.getStep()).toBe(5);
  });

  it('should test the min/max settings from transform', function() {
    var widgetInstance = this.createTestElement('slide', {}, null, null, {transform: 'DPT:5.004'});

    expect(widgetInstance.getMin()).toBe(0.0);
    expect(widgetInstance.getMax()).toBe(255.0);
  });

  it('should test incoming data', function() {
    var widgetInstance = this.createTestElement('slide', {}, null, 'Test_slide', {transform: 'DPT:5.004'});
    this.initWidget(widgetInstance);
    widgetInstance.update('Test_slide', '64');

    expect(widgetInstance.getBasicValue()).toBe(100);
  });

  it('should not re-send incoming data', function() {
    var widgetInstance = this.createTestElement('slide', {}, null,
      ['Test_slide_read', 'Test_slide_write'],
      [{transform: 'DPT:5.004', mode: 'read'}, {transform: 'DPT:5.004', mode: 'write'}]);
    this.initWidget(widgetInstance);
    spyOn(widgetInstance, 'sendToBackend');
    widgetInstance.update('Test_slide_read', '64');

    expect(widgetInstance.getBasicValue()).toBe(100);
    expect(widgetInstance.sendToBackend).not.toHaveBeenCalled();
  });

  it('should center the handle on the value position when the value text width changes', function(done) {
    var widgetInstance = this.createTestElement('slide', {min: 0, max: 100, format: '%d.000000'}, null, 'Test_slide', {transform: 'DPT:5.001'});
    this.initWidget(widgetInstance);

    var handle = widgetInstance.getDomElement().querySelector('button');

    // There is no layout in the unit test DOM, so the handle width (which is
    // derived from the displayed value) is emulated from the handle content.
    spyOn(handle, 'getBoundingClientRect').and.callFake(function() {
      return {width: (handle.textContent || '').trim().length * 10, height: 20, left: 0, right: 0, top: 0, bottom: 0, x: 0, y: 0};
    });

    widgetInstance.update('Test_slide', '0');

    setTimeout(function() {
      var handleWidth = (handle.textContent || '').trim().length * 10;
      // the value text must have been rendered, otherwise this test is pointless
      expect(handleWidth).toBeGreaterThan(10);
      var translateX = new DOMMatrixReadOnly(getComputedStyle(handle).transform).m41;
      // min value => ratio 0 => the handle centre is the value position
      expect(translateX).toBeCloseTo(-handleWidth / 2, 1);
      done();
    }, 500);
  });
});
