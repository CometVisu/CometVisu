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
});
