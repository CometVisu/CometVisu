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

  it('parses send-mode, throttle-interval and orientation', function() {
    const widget = this.createTestElement('slide', {
      'send-mode': 'release', 'throttle-interval': '100', orientation: 'vertical'
    });

    expect(widget.getSendMode()).toBe('release');
    expect(widget.getThrottleInterval()).toBe(100);
    expect(widget.getOrientation()).toBe('vertical');
  });

  describe('dragging', () => {
    let slide;
    let sent;
    let create;

    const WIDTH = 200;
    const button = () => slide.getDomElement().querySelector('button');
    const actor = () => slide.getActor();
    const pointer = (type, x, y = 0, target) => {
      const rect = actor().getBoundingClientRect();
      const event = new PointerEvent(type, {
        clientX: rect.left + x,
        clientY: rect.top + y,
        isPrimary: true,
        button: 0,
        pointerId: 1,
        bubbles: true,
        cancelable: true
      });
      const node = target || (type === 'pointerdown' ? actor() : document);
      node.dispatchEvent(event);
    };
    const key = name => {
      button().dispatchEvent(new KeyboardEvent('keydown', {key: name, bubbles: true, cancelable: true}));
    };

    beforeEach(function() {
      this.disableThrottling();
      create = (attributes, initialRaw) => {
        sent = [];
        slide = this.createTestElement('slide', attributes, null, 'Test_slide', {transform: 'DPT:5.001'});
        Object.assign(slide.getActor().style, { width: WIDTH + 'px', padding: 0, border: 0 });
        spyOn(slide, 'sendToBackend').and.callFake(value => {
          sent.push(value);
          return {};
        });
        this.initWidget(slide);
        const { states } = cv.ui.structure.pure.layout.ResizeHandler;
        states.setPageSizeInvalid(false);
        if (initialRaw !== undefined) {
          slide.update('Test_slide', initialRaw);
        }
      };
    });

    it('does not send on pointerdown, only after horizontal intent in live mode', () => {
      create({step: 1, format: '%d %%'}, 'CC'); // 80 %
      pointer('pointerdown', 0.8 * WIDTH - 8);

      expect(sent).toEqual([]);
      expect(slide.getBasicValue()).toBe(80);
      // below the 6 px threshold: still nothing
      pointer('pointermove', 0.8 * WIDTH - 8 + 4);

      expect(sent).toEqual([]);
      // crosses the threshold horizontally: live mode now reports the value
      pointer('pointermove', 0.8 * WIDTH - 8 + 20);

      expect(sent.map(Math.round)).toEqual([90]);
      pointer('pointerup', 0.8 * WIDTH - 8 + 20);
    });

    it('sends once on release in send-on-finish mode only when the value changed', () => {
      create({step: 1, format: '%d %%', send_on_finish: 'true'}, 'CC');
      pointer('pointerdown', 0.8 * WIDTH);
      pointer('pointermove', 0.8 * WIDTH + 40);

      expect(sent).toEqual([]);
      expect(slide.getBasicValue()).toBe(100);
      pointer('pointerup', 0.8 * WIDTH + 40);

      expect(sent.map(Math.round)).toEqual([100]);
    });

    // Regression: Behanghöhe - a stationary handle tap 8 px off centre must
    // not change the value or issue a command.
    it('produces zero commands for a stationary handle tap 8 px off centre', () => {
      create({step: 1, format: '%d %%', send_on_finish: 'true'}, 'CC'); // 80 %

      expect(slide.getBasicValue()).toBe(80);

      pointer('pointerdown', 0.8 * WIDTH - 8);
      pointer('pointerup', 0.8 * WIDTH - 8);

      expect(sent).toEqual([]);
      expect(slide.getBasicValue()).toBe(80);
    });

    it('produces zero commands for a stationary handle tap in live mode', () => {
      create({step: 1, format: '%d %%'}, 'CC'); // 80 %

      pointer('pointerdown', 0.8 * WIDTH - 8);
      pointer('pointerup', 0.8 * WIDTH - 8);

      expect(sent).toEqual([]);
      expect(slide.getBasicValue()).toBe(80);
    });

    // Regression: Sollwert Wohnen - scrolling vertically from 16 % of the
    // track must retain 21.0 °C and issue no command.
    it('produces zero commands for a vertical scroll starting on the bare track', () => {
      create({min: 10, max: 30, step: 0.5, format: '%.1f °C', send_on_finish: 'true'}, '36');

      expect(slide.getBasicValue()).toBe(21);

      // 16 % of the track, far away from the handle (which sits at 55 %)
      pointer('pointerdown', 0.16 * WIDTH, 0);
      pointer('pointermove', 0.16 * WIDTH, -120);
      pointer('pointerup', 0.16 * WIDTH, -120);

      expect(sent).toEqual([]);
      expect(slide.getBasicValue()).toBe(21);
    });

    it('preserves the grab offset from the handle centre', () => {
      create({step: 1, format: '%d %%'}, 'CC'); // 80 %

      // grab 12 px left of centre and drag 20 px right: the value follows the
      // movement (80 -> 90), not the absolute pointer position (which would be 84)
      pointer('pointerdown', 0.8 * WIDTH - 12);
      pointer('pointermove', 0.8 * WIDTH - 12 + 20);

      expect(slide.getBasicValue()).toBe(90);
      pointer('pointerup', 0.8 * WIDTH - 12 + 20);
    });

    it('produces no command when a drag returns to the origin before release', () => {
      create({step: 1, format: '%d %%', send_on_finish: 'true'}, 'CC'); // 80 %

      pointer('pointerdown', 0.8 * WIDTH);
      pointer('pointermove', 0.8 * WIDTH + 40);

      expect(slide.getBasicValue()).toBe(100);
      pointer('pointermove', 0.8 * WIDTH);

      expect(slide.getBasicValue()).toBe(80);
      pointer('pointerup', 0.8 * WIDTH);

      expect(sent).toEqual([]);
      expect(slide.getBasicValue()).toBe(80);
    });

    it('seeks on a deliberate bare-track tap released in place', () => {
      create({step: 1, format: '%d %%', send_on_finish: 'true'}, 'CC');

      pointer('pointerdown', 0.3 * WIDTH);
      pointer('pointerup', 0.3 * WIDTH);

      expect(sent.map(Math.round)).toEqual([30]);
      expect(Math.round(slide.getBasicValue())).toBe(30);
    });

    it('restores the latest confirmed value and sends nothing on cancellation', () => {
      create({step: 1, format: '%d %%', send_on_finish: 'true'}, 'CC');

      pointer('pointerdown', 0.8 * WIDTH);
      pointer('pointermove', 0.8 * WIDTH + 40);

      expect(slide.getBasicValue()).toBe(100);
      // a newer confirmed value arrives from the bus while the finger is down
      slide.update('Test_slide', '36'); // ~21 %

      expect(slide.getBasicValue()).toBe(100); // preview is still shown
      pointer('pointercancel', 0.8 * WIDTH + 40);

      expect(sent).toEqual([]);
      expect(Math.round(slide.getBasicValue())).toBe(21);
    });

    it('shows the original-position mark during adjustment and removes it afterwards', () => {
      create({step: 1, format: '%d %%', send_on_finish: 'true'}, 'CC');
      const actorEl = actor();

      pointer('pointerdown', 0.8 * WIDTH);

      expect(actorEl.classList.contains('cv-adjusting')).toBe(false);
      pointer('pointermove', 0.8 * WIDTH + 40);

      expect(actorEl.classList.contains('cv-adjusting')).toBe(true);
      expect(actorEl.querySelector('.ui-slider-mark').style.left).toBe('80%');
      pointer('pointerup', 0.8 * WIDTH + 40);

      expect(actorEl.classList.contains('cv-adjusting')).toBe(false);
    });

    it('should accept values from the bus after the browser has canceled it', () => {
      create({step: 1, format: '%d %%'}, 'CC');
      pointer('pointerdown', 0.2 * WIDTH);
      pointer('pointercancel', 0.2 * WIDTH);
      const count = sent.length;
      pointer('pointermove', 0.4 * WIDTH);

      expect(sent.length).toBe(count);
      slide.update('Test_slide', 'ff');

      expect(slide.getBasicValue()).toBe(100);
    });

    it('adjusts with the keyboard and supports Home and End', () => {
      create({step: 1, format: '%d %%'}, 'CC'); // 80 %

      key('ArrowRight');

      expect(slide.getBasicValue()).toBe(81);
      key('ArrowLeft');

      expect(slide.getBasicValue()).toBe(80);
      key('Home');

      expect(slide.getBasicValue()).toBe(0);
      key('End');

      expect(slide.getBasicValue()).toBe(100);
      expect(sent).toContain(81);
      expect(sent).toContain(100);
    });

    it('exposes slider ARIA values and updates them', () => {
      create({min: 0, max: 100, step: 1, format: '%d %%'}, 'CC');
      const b = button();

      expect(b.getAttribute('role')).toBe('slider');
      expect(b.getAttribute('aria-valuemin')).toBe('0');
      expect(b.getAttribute('aria-valuemax')).toBe('100');
      expect(b.getAttribute('aria-valuenow')).toBe('80');
      expect(b.getAttribute('aria-valuetext')).toBe('80 %');

      key('ArrowRight');

      expect(b.getAttribute('aria-valuenow')).toBe('81');
    });

    it('sends once on release with send-mode="release"', () => {
      create({step: 1, format: '%d %%', 'send-mode': 'release'}, 'CC');
      pointer('pointerdown', 0.8 * WIDTH);
      pointer('pointermove', 0.8 * WIDTH + 40);

      expect(sent).toEqual([]);
      pointer('pointerup', 0.8 * WIDTH + 40);

      expect(sent.map(Math.round)).toEqual([100]);
    });

    it('sends during the drag and the final value on release in throttle mode', () => {
      create({step: 1, format: '%d %%', 'send-mode': 'throttle'}, 'CC'); // 80
      pointer('pointerdown', 0.8 * WIDTH);
      pointer('pointermove', 0.8 * WIDTH + 20); // 90

      expect(sent.map(Math.round)).toEqual([90]);
      pointer('pointermove', 0.8 * WIDTH + 40); // 100

      expect(sent.map(Math.round)).toEqual([90, 100]);
      pointer('pointerup', 0.8 * WIDTH + 40);

      // the final value was already sent during the drag - no duplicate
      expect(sent.map(Math.round)).toEqual([90, 100]);
    });

    it('flushes the final throttle value on release when throttling suppressed it', () => {
      // A throttle that only queued a delayed call which gets aborted on release
      // forces the final value to be flushed explicitly.
      cv.util.Function.throttle.and.callFake(() => ({ call: () => {}, abort: () => {} }));
      create({step: 1, format: '%d %%', 'send-mode': 'throttle'}, 'CC'); // 80
      pointer('pointerdown', 0.8 * WIDTH);
      pointer('pointermove', 0.8 * WIDTH + 40); // 100

      expect(sent).toEqual([]);
      pointer('pointerup', 0.8 * WIDTH + 40);

      expect(sent.map(Math.round)).toEqual([100]);
    });

    it('applies touch-action only while dragging', () => {
      create({step: 1, format: '%d %%'}, 'CC');
      const actorEl = actor();

      expect(actorEl.style.touchAction).toBe('');
      pointer('pointerdown', 0.8 * WIDTH);

      expect(actorEl.style.touchAction).toBe('pan-y');
      pointer('pointerup', 0.8 * WIDTH);

      expect(actorEl.style.touchAction).toBe('');
    });

    it('maps vertical pointer positions to the value', function () {
      const widget = this.createTestElement('slide', {
        min: 0, max: 100, step: 1, format: '%d %%',
        orientation: 'vertical', 'send-mode': 'release'
      }, null, 'Test_slide', {transform: 'DPT:5.001'});
      const actorEl = widget.getActor();
      Object.assign(actorEl.style, { height: '200px', width: '20px', padding: 0, border: 0 });
      const verticalSent = [];
      spyOn(widget, 'sendToBackend').and.callFake(value => {
        verticalSent.push(value);
        return {};
      });
      this.initWidget(widget);
      cv.ui.structure.pure.layout.ResizeHandler.states.setPageSizeInvalid(false);
      widget.update('Test_slide', '00'); // 0 %

      expect(actorEl.classList.contains('ui-slider-vertical')).toBe(true);
      const handle = widget.getDomElement().querySelector('button');

      expect(handle.getAttribute('aria-orientation')).toBe('vertical');
      const rect = actorEl.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const bottom = rect.bottom - 2;
      actorEl.dispatchEvent(new PointerEvent('pointerdown', {
        clientX: x, clientY: bottom, isPrimary: true, button: 0, pointerId: 1, bubbles: true, cancelable: true
      }));

      expect(actorEl.style.touchAction).toBe('pan-x');
      document.dispatchEvent(new PointerEvent('pointermove', {
        clientX: x, clientY: bottom - 100, isPrimary: true, button: 0, pointerId: 1, bubbles: true, cancelable: true
      }));
      document.dispatchEvent(new PointerEvent('pointerup', {
        clientX: x, clientY: bottom - 100, isPrimary: true, button: 0, pointerId: 1, bubbles: true, cancelable: true
      }));

      expect(widget.getBasicValue()).toBeGreaterThan(40);
      expect(actorEl.style.touchAction).toBe('');
    });
  });

  it('should ignore size changes after it has been removed', function() {
    const slide = this.createTestElement('slide');
    const frames = [];
    const resize = () => {
      cv.ui.structure.pure.layout.ResizeHandler.states.fireDataEvent('changePageSizeInvalid', true);

      expect(frames.length).toBeGreaterThan(0);
      while (frames.length) {
        frames.shift()();
      }
    };
    spyOn(window, 'requestAnimationFrame').and.callFake(callback => frames.push(callback));
    // the element is removed first, the widget later
    this.container.remove();
    slide.setDomElement(null);

    expect(resize).not.toThrow();
    expect(resize).not.toThrow();
    cv.ui.structure.pure.layout.ResizeHandler.states.fireDataEvent('changePageSizeInvalid', true);
    slide.dispose();

    expect(() => frames.forEach(callback => callback())).not.toThrow();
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

  it('renders a stationary value readout with a subordinate unit that follows the value', function() {
    var widgetInstance = this.createTestElement('slide', {min: 0, max: 100, format: '%d %%'}, null, 'Test_slide', {transform: 'DPT:5.001'});
    this.initWidget(widgetInstance);

    var readout = widgetInstance.getDomElement().querySelector('.ui-slider-value');

    expect(readout).not.toBeNull();

    widgetInstance.update('Test_slide', '64');
    const handle = widgetInstance.getDomElement().querySelector('button');
    const text = readout.textContent.replace(/\s+/g, '');

    expect(text).toMatch(/^\d+%$/);
    expect(text).toBe(handle.textContent.replace(/\s+/g, ''));
    expect(readout.querySelector('.cv-unit')).not.toBeNull();
    expect(readout.querySelector('.cv-unit').textContent.trim()).toBe('%');
  });
});
