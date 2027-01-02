/* ColorChooser-spec.js 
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
 * Unit tests for colorchooser
 *
 * @author Tobias Bräutigam
 * @since 2016
 */
describe('testing a colorchooser', function() {
  it('should test the colorchooser creator', function() {
    const [widget, element] = this.createTestWidgetString('colorchooser', {id: 'test'}, '<label>Test</label>');

    expect(element).toHaveClass('colorchooser');
    expect(element).toHaveLabel('Test');

    expect(widget.getPath()).toBe('id_0');
  });

  // test bug reported here:
  // https://knx-user-forum.de/forum/supportforen/cometvisu/963486-problem-milight-colorchooser-mit-oh-als-backend
  it('should test the colorchooser with incoming data in RGB mode', function() {
    let widgetInstance = this.createTestElement('colorchooser', {'controls':'RGB-r;RGB-g;RGB-b'}, '', 'Rgb_Test', {
      transform: 'OH:color',
      variant: 'rgb'
    });

    let actor1 = widgetInstance.getActor();
    expect(actor1).not.toBe(null);
    expect(actor1).toHaveClass('cc_RGB-r');
    let actor2 = actor1.nextElementSibling;
    expect(actor2).toHaveClass('cc_RGB-g');
    let actor3 = actor2.nextElementSibling;
    expect(actor3).toHaveClass('cc_RGB-b');

    let actor1range = actor1.getElementsByClassName('ui-slider-range')[0];
    let actor2range = actor2.getElementsByClassName('ui-slider-range')[0];
    let actor3range = actor3.getElementsByClassName('ui-slider-range')[0];

    expect(actor1range.style.clipPath).toBe('inset(0px 100% 0px 0px)');
    expect(actor2range.style.clipPath).toBe('inset(0px 100% 0px 0px)');
    expect(actor3range.style.clipPath).toBe('inset(0px 100% 0px 0px)');

    widgetInstance.update('Rgb_Test', '94,0,8'); // HSB: 94,0,8 = HSB => RGB = 0.2, 0.2, 0.2

    expect(actor1range.style.clipPath).toBe('inset(0px 80% 0px 0px)');
    expect(actor2range.style.clipPath).toBe('inset(0px 80% 0px 0px)');
    expect(actor3range.style.clipPath).toBe('inset(0px 80% 0px 0px)');

    widgetInstance.update('Rgb_Test', '320, 60, 10'); // HSB: 320, 60, 10 => RGB:  0.25, 0.10, 0.20

    expect(actor1range.style.clipPath).toBe('inset(0px 75% 0px 0px)');
    expect(actor2range.style.clipPath).toBe('inset(0px 90% 0px 0px)');
    expect(actor3range.style.clipPath).toBe('inset(0px 80% 0px 0px)');
  });

  it('should test the colorchooser with incoming data in R variant', function() {
    let widgetInstance = this.createTestElement('colorchooser', {'controls':'RGB-r;RGB-g;RGB-b'}, '', 'Rgb_Test', {
      transform: 'OH:number',
      variant: 'r'
    });

    let actor1 = widgetInstance.getActor();
    expect(actor1).not.toBe(null);
    expect(actor1).toHaveClass('cc_RGB-r');
    let actor2 = actor1.nextElementSibling;
    expect(actor2).toHaveClass('cc_RGB-g');
    let actor3 = actor2.nextElementSibling;
    expect(actor3).toHaveClass('cc_RGB-b');

    let actor1range = actor1.getElementsByClassName('ui-slider-range')[0];
    let actor2range = actor2.getElementsByClassName('ui-slider-range')[0];
    let actor3range = actor3.getElementsByClassName('ui-slider-range')[0];

    expect(actor1range.style.clipPath).toBe('inset(0px 100% 0px 0px)');
    expect(actor2range.style.clipPath).toBe('inset(0px 100% 0px 0px)');
    expect(actor3range.style.clipPath).toBe('inset(0px 100% 0px 0px)');

    // simulate the initial incoming data
    widgetInstance.update('Rgb_Test', '20');

    expect(actor1range.style.clipPath).toBe('inset(0px 80% 0px 0px)');
    expect(actor2range.style.clipPath).toBe('inset(0px 100% 0px 0px)');
    expect(actor3range.style.clipPath).toBe('inset(0px 100% 0px 0px)');
  });

  describe('usage', () => {
    let create;
    let sent;
    let chooser;

    const actor = type => chooser.getDomElement().querySelector('.cc_' + type);
    const clip = type => Math.round(parseFloat(actor(type).querySelector('.ui-slider-range').style.clipPath.split(' ')[1]));
    /**
     * @param type {String} event type
     * @param element {Element} target of the event
     * @param x {Number} relative position on the actor
     * @param y {Number} relative position on the actor
     * @param buttons {Number}
     */
    const pointer = (type, element, x, y = 0.5, buttons = 1) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      (type === 'pointerdown' ? element : document).dispatchEvent(new PointerEvent(type, {
        buttons,
        clientX: type === 'pointercancel' ? 0 : left + x * width,
        clientY: type === 'pointercancel' ? 0 : top + y * height
      }));
    };

    beforeEach(function () {
      this.disableThrottling();
      create = (attributes, address, addressAttributes, sizesKnown = true) => {
        sent = [];
        chooser = this.createTestElement('colorchooser', attributes, '', address, addressAttributes);
        // sizes that are usually defined by the design
        chooser.getDomElement().querySelectorAll('.actor').forEach(element => {
          const round = element.matches('.cc_box, .cc_wheel');
          Object.assign(element.style, {
            position: 'relative',
            width: '200px',
            height: round ? '0' : '20px',
            padding: round ? '200px 0 0 0' : '0'
          });
          element.querySelectorAll('.hue').forEach(hue => (hue.style.width = '200px'));
          element.querySelectorAll('.sv_box, .sv_triangle').forEach(inner => (inner.style.width = '100px'));
        });
        spyOn(cv.io.BackendConnections, 'getClient').and.returnValue({
          isConnected: () => false,
          write: (id, value) => sent.push([id, value])
        });
        this.initWidget(chooser);
        if (sizesKnown) {
          chooser.invalidateScreensize();
        }
      };
    });

    it('should send the color of a slider', () => {
      create({ controls: 'RGB-r', send_on_finish: 'true' }, ['1/1/1', '1/1/2'], [
        { transform: 'OH:number', variant: 'r' },
        { transform: 'OH:number', variant: 'g' }
      ]);
      const slider = actor('RGB-r');
      pointer('pointerdown', slider, 0.25);

      expect(clip('RGB-r')).toBe(75);
      pointer('pointermove', slider, 0.6);

      expect(clip('RGB-r')).toBe(40);
      expect(sent).toEqual([]);

      // values from the bus are ignored while dragging
      chooser.update('1/1/1', '10');

      expect(clip('RGB-r')).toBe(40);
      pointer('pointerup', slider, 1.5, 0.5, 0);

      expect(clip('RGB-r')).toBe(0);
      expect(sent.map(([id, value]) => [id, Math.round(parseFloat(value))])).toContain(['1/1/1', 100]);
      pointer('pointermove', slider, 0.2);

      expect(clip('RGB-r')).toBe(0);
    });

    it('parses send-mode and throttle-interval', () => {
      create({'send-mode': 'release', 'throttle-interval': '120'}, '1/1/1');

      expect(chooser.getSendMode()).toBe('release');
      expect(chooser.getThrottleInterval()).toBe(120);
    });

    it('uses pointer capture and touch-action only while dragging', () => {
      create({ controls: 'RGB-r' }, '1/1/1', { transform: 'OH:number', variant: 'r' });
      const slider = actor('RGB-r');
      const setCapture = spyOn(slider, 'setPointerCapture');
      const releaseCapture = spyOn(slider, 'releasePointerCapture');
      spyOn(slider, 'hasPointerCapture').and.returnValue(true);

      slider.dispatchEvent(new PointerEvent('pointerdown', { buttons: 1, clientX: 100, clientY: 10, pointerId: 7 }));

      expect(setCapture).toHaveBeenCalledWith(7);
      expect(slider.style.touchAction).toBe('none');

      document.dispatchEvent(new PointerEvent('pointerup', { clientX: 100, clientY: 10, pointerId: 7 }));

      expect(releaseCapture).toHaveBeenCalledWith(7);
      expect(slider.style.touchAction).toBe('');
    });

    it('sends a single command on release in send-mode="release"', () => {
      create({ controls: 'RGB-r', 'send-mode': 'release' }, '1/1/1', { transform: 'OH:number', variant: 'r' });
      const slider = actor('RGB-r');

      pointer('pointerdown', slider, 0.25);

      expect(sent).toEqual([]);
      pointer('pointermove', slider, 0.6);

      expect(sent).toEqual([]);
      pointer('pointerup', slider, 0.6, 0.5, 0);

      expect(sent.length).toBe(1);
    });

    it('should accept values from the bus after the browser has canceled the dragging', () => {
      create({ controls: 'RGB-r', send_on_finish: 'true' }, '1/1/1', { transform: 'OH:number', variant: 'r' });
      const slider = actor('RGB-r');
      pointer('pointerdown', slider, 0.5);
      // e.g. because the page is scrolled
      pointer('pointercancel', slider, 0, 0, 0);

      expect(clip('RGB-r')).toBe(50);
      pointer('pointermove', slider, 0.9);

      expect(clip('RGB-r')).toBe(50);
      chooser.update('1/1/1', '20');

      expect(clip('RGB-r')).toBe(80);
      expect(sent).toEqual([]);
    });

    it('should be usable without knowing the current color', () => {
      create({ controls: 'h' }, '1/1/1', { transform: 'OH:number', variant: 'h' }, false);
      pointer('pointerdown', actor('h'), 0.5);
      pointer('pointerup', actor('h'), 0.5, 0.5, 0);

      expect(sent.map(([, value]) => Math.round(parseFloat(value)))).toEqual([180]);
    });

    ['box', 'triangle', 'LCh-box', 'LCh-triangle'].forEach(control => {
      it(`should change hue and saturation with the control ${control}`, () => {
        const type = control.endsWith('box') ? 'box' : 'wheel';
        create({ controls: control, send_on_finish: 'true' }, '1/1/1', { transform: 'DPT:232.600', variant: 'rgb' });
        const element = actor(type);
        const component = control.startsWith('LCh') ? 'LCh' : 'hsv';
        const color = () => chooser.getColor().getComponent(component);
        // right side of the ring
        pointer('pointerdown', element, 0.98);
        pointer('pointerup', element, 0.98, 0.5, 0);

        expect(color().h).toBeCloseTo(0.25, 2);
        // the rotation of the handles follows
        const rotated = element.querySelector(type === 'box' ? '.handle_hue' : '.sv_triangle');

        expect(parseFloat(rotated.style.transform.substring('rotate('.length))).toBeCloseTo(90, 0);

        // drag to the colorful corner, positions outside are limited
        pointer('pointerdown', element, 0.5);
        const [x, y] = type === 'box' ? [-1, -1] : [2, 0.5];
        pointer('pointermove', element, x, y);
        pointer('pointerup', element, x, y, 0);

        if (component === 'hsv') {
          expect(color().s).toBeCloseTo(1, 2);
          expect(color().v).toBeCloseTo(1, 2);
        } else {
          expect(color().C).toBeGreaterThan(0.9);
        }

        expect(color().h).toBeCloseTo(0.25, 1);
        expect(sent.length).toBeGreaterThan(0);
      });
    });

    it('should ignore clicks next to the wheel', () => {
      create({ controls: 'triangle' }, '1/1/1', { transform: 'DPT:232.600', variant: 'rgb' });
      pointer('pointerdown', actor('wheel'), 0.01, 0.01);

      expect(sent).toEqual([]);
    });

    it('should select a color temperature', () => {
      create({ controls: 'T:2000-6000', send_on_finish: 'true' }, '1/1/1', { transform: 'OH:number', variant: 'T' });
      pointer('pointerdown', actor('T'), 0.5);
      pointer('pointerup', actor('T'), 0.5, 0.5, 0);

      expect(chooser.getColor().getComponent('T')).toBeCloseTo(4000, -2);
      expect(clip('T')).toBe(50);
    });

    it('should show the colors sent as different variants', () => {
      create({ controls: 'h;s;v' }, ['1/1/1', '1/1/2', '1/1/3', '1/1/4'], [
        { transform: 'OH:number', variant: 'h' },
        { transform: 'OH:number', variant: 's' },
        { transform: 'OH:number', variant: 'v' },
        { transform: 'DPT:232.600', variant: 'rgb' }
      ]);
      chooser.update('1/1/4', '00FF00');

      expect([clip('h'), clip('s'), clip('v')]).toEqual([67, 0, 0]);
      chooser.update('1/1/1', '180');

      expect(clip('h')).toBe(50);
      chooser.update('1/1/2', '25');
      chooser.update('1/1/3', '75');

      expect(chooser.getColor().getComponent('hsv').s).toBeCloseTo(0.25, 2);
      expect(chooser.getColor().getComponent('hsv').v).toBeCloseTo(0.75, 2);
    });

    it('should report values that are no color', () => {
      create({ controls: 'h' }, ['1/1/1', '1/1/2'], [
        { transform: 'OH:number', variant: 'h' },
        { transform: 'OH:number', variant: 'rgb' }
      ]);
      const notify = spyOn(cv.core.notifications.Router, 'dispatchMessage');
      chooser.update('1/1/1', 'text');
      chooser.update('1/1/2', '5');

      expect(notify).toHaveBeenCalledTimes(2);
      expect(notify.calls.mostRecent().args[1].message.toString()).toContain('1/1/2');
    });
  });

  describe('variants', () => {
    let chooser;
    let sent;
    let decoded;

    beforeEach(function () {
      this.disableThrottling();
      sent = [];
      spyOn(cv.Transform, 'decode').and.callFake(() => decoded);
    });

    const create = (test, variant) => {
      chooser = test.createTestElement('colorchooser', { controls: 'v' }, '', '1/1/1', { transform: 'raw', variant });
      Object.assign(chooser.getDomElement().querySelector('.actor').style, { width: '200px', height: '20px' });
      test.initWidget(chooser);
      chooser.invalidateScreensize();
      spyOn(chooser, 'sendToBackend').and.callFake(value => sent.push(value));
    };
    // changes the brightness
    const change = () => {
      const slider = chooser.getDomElement().querySelector('.actor');
      const { left, top } = slider.getBoundingClientRect();
      slider.dispatchEvent(new PointerEvent('pointerdown', { buttons: 1, clientX: left + 100, clientY: top + 10 }));
      document.dispatchEvent(new PointerEvent('pointerup', { clientX: left + 100, clientY: top + 10 }));
      return sent.pop();
    };

    [
      ['h', 90, 'hsv', ({ h }) => h * 360],
      ['s', 40, 'hsv', ({ s }) => s * 100],
      ['v', 20, 'hsv', ({ v }) => v * 100],
      ['hsv', { h: 90, s: 40, v: 20 }, 'hsv', ({ h, s, v }) => ({ h: h * 360, s: s * 100, v: v * 100 })],
      ['g', 30, 'rgb', ({ g }) => g * 100],
      ['rgb', { r: 10, g: 20, b: 30 }, 'rgb', ({ r, g, b }) => ({ r: r * 100, g: g * 100, b: b * 100 })],
      ['RGBW-w', 30, 'rgbw', ({ w }) => w * 100],
      [
        'rgbw',
        { r: 10, g: 20, b: 30, w: 5 },
        'rgbw',
        ({ r, g, b, w }) => ({ r: r * 100, g: g * 100, b: b * 100, w: w * 100 })
      ],
      ['xy', { x: 0.4, y: 0.35 }, 'xy', ({ x, y }) => ({ x, y })],
      ['x', 0.4, 'xy', ({ x }) => x],
      ['Y', 0.3, 'Y', Y => Y]
    ].forEach(([variant, value, component, convert]) => {
      it(`should receive and send the variant ${variant}`, function () {
        create(this, variant);
        const isNumber = typeof value === 'number';
        const compare = (actual, expected) =>
          Object.entries(isNumber ? { value: expected } : expected).forEach(([name, part]) =>
            expect((isNumber ? { value: actual } : actual)[name])
              .withContext(name)
              .toBeCloseTo(part, 1)
          );
        decoded = isNumber ? value : new Map(Object.entries(value));
        chooser.update('1/1/1', 'data');
        compare(convert(chooser.getColor().getComponent(component)), value);
        const result = change();

        expect(result instanceof Map).toBe(!isNumber);
        compare(isNumber ? result : Object.fromEntries(result), convert(chooser.getColor().getComponent(component)));
      });
    });

    it('should only use the valid parts of a xyY value', function () {
      create(this, 'xyY');
      const receive = values => {
        decoded = new Map(Object.entries(values));
        chooser.update('1/1/1', JSON.stringify(values));
      };
      receive({ x: 0.4, y: 0.35, Y: 0.5, cValid: true, YValid: true });
      receive({ x: 0.1, y: 0.1, Y: 0.25, cValid: false, YValid: true });
      const color = chooser.getColor();

      expect(color.getComponent('xy').x).toBeCloseTo(0.4, 2);
      expect(color.getComponent('Y')).toBeCloseTo(0.25, 2);
      receive({ x: 0.1, y: 0.1, Y: 0.9, cValid: false, YValid: false });

      expect(color.getComponent('Y')).toBeCloseTo(0.25, 2);
      expect([...change().keys()]).toEqual(['x', 'y', 'Y']);
    });

    it('should report invalid values', function () {
      const notify = spyOn(cv.core.notifications.Router, 'dispatchMessage');
      ['s', 'hsv', 'g', 'rgb', 'RGBW-r', 'rgbw', 'Y', 'xyY'].forEach((variant, i) => {
        this.container && this.container.remove();
        cv.ui.structure.WidgetFactory.clear();
        create(this, variant);
        decoded = 'invalid';
        chooser.update('1/1/1', 'data');

        expect(notify).withContext(variant).toHaveBeenCalledTimes(i + 1);
      });
    });

    it('should read the properties of the lights', () => {
      const xml = new DOMParser().parseFromString(
        `<colorchooser r_wavelength="650" r_scale="255" r_curve="exponential" g_x="0.2" g_y="0.7" g_strength="0.5"
           g_curve="logarithmic" b_curve="0;0.5;1" w_wavelength="500" w_curve="linear"/>`,
        'application/xml'
      ).documentElement;
      const { r, g, b, w } = cv.parser.pure.widgets.ColorChooser.parse(xml, 'id_9', null, 'text').baseColors;
      const { x, y } = cv.util.Color.wavelength2xy(650);

      expect(r).toEqual({ x, y, Y: 0.2126, scale: 255, curve: 'exp' });
      expect(g).toEqual({ x: 0.2, y: 0.7, Y: 0.5, scale: 100, curve: 'log' });
      expect(b).toEqual({ x: 0.15, y: 0.06, Y: 0.0722, scale: 100, curve: [0, 0.5, 1] });
      expect(w).toEqual({ x: 0.3127, y: 0.329, Y: 1, scale: 100, curve: [1] });
    });
  });
});
