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


/**
 * Unit tests for the clock plugin
 */
describe('testing the clock plugin', () => {
  // the hands are elements with a size, 1 unit is 1 pixel
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">
      <g id="Hour24Group"><path id="Hour24"/></g><path id="Hour"/><path id="Minute"/><path id="Second"/>
      <text id="AM">AM</text><text id="PM">PM</text><text id="Digits"><tspan>-</tspan></text>
      <circle id="HotSpotHour" r="5"/><circle id="HotSpotMinute" r="5"/><circle id="HotSpotSecond" r="5"/>
    </svg>`;
  let create;
  let clock;
  let sent;

  const settled = () => new Promise(resolve => {
    setTimeout(resolve, 20);
  });
  const $ = id => clock.getDomElement().querySelector('#' + id);
  const angle = id => Math.round(parseFloat($(id).getAttribute('transform').substring('rotate('.length)));
  const digits = () => $('Digits').textContent;
  /**
   * @param type {String} event type
   * @param hotSpot {String|null} ID of the element
   * @param degree {Number} position on the clock face
   * @param buttons {Number}
   */
  const pointer = (type, hotSpot, degree, buttons = 1) => {
    const element = clock.getDomElement().querySelector('svg');
    const matrix = element.getScreenCTM();
    const x = 60 + 50 * Math.sin((degree * Math.PI) / 180);
    const y = 60 - 50 * Math.cos((degree * Math.PI) / 180);
    (hotSpot ? $(hotSpot) : document).dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      buttons,
      clientX: type === 'pointercancel' ? 0 : matrix.e + x * matrix.a,
      clientY: type === 'pointercancel' ? 0 : matrix.f + y * matrix.d
    }));
  };
  const drag = (hotSpot, ...degrees) => {
    pointer('pointerdown', hotSpot, degrees[0]);
    degrees.forEach(degree => pointer('pointermove', null, degree));
    pointer('pointerup', null, degrees[degrees.length - 1], 0);
  };

  beforeAll(done => {
    cv.TemplateEngine.getInstance().loadParts(['plugin-clock']).then(done, done.fail);
  });

  beforeEach(function () {
    this.disableThrottling();
    sent = [];
    spyOn(window, 'fetch').and.callFake(() => Promise.resolve(new Response(svg)));
    create = async (attributes = {}, transform = 'DPT:10.001') => {
      clock = this.createTestElement('clock', attributes, '', '1/1/1', { transform, mode: 'readwrite' });
      this.container.style.width = '120px';
      this.container.style.height = '120px';
      spyOn(clock, 'sendToBackend').and.callFake(value => {
        sent.push(value instanceof Date ? value.toTimeString().split(' ')[0] : value);
      });
      this.initWidget(clock);
      await settled();
    };
  });

  it('should show the time', async () => {
    await create();

    expect(digits()).toBe('00:00:00');
    clock._update('1/1/1', new Date(2026, 0, 1, 15, 30, 20), true);

    expect(digits()).toBe('15:30:20');
    expect(angle('Hour')).toBe(105);
    expect(angle('Hour24')).toBe(233);
    expect(angle('Minute')).toBe(182);
    expect(angle('Second')).toBe(120);
    expect($('AM').getAttribute('display')).toBe('none');
    expect($('PM').getAttribute('display')).toBe('');
    // needed to fit into the widget
    expect(clock.getDomElement().querySelector('svg').getAttribute('viewBox')).toBe('0 0 120 120');
  });

  it('should support times as text', async () => {
    await create();
    clock._update('1/1/1', '08:05:30', true);

    expect(digits()).toBe('08:05:30');
    expect(clock.getValue().getHours()).toBe(8);
    clock._update('1/1/1', '25:61', true);

    expect(digits()).toBe('00:00:00');
    clock._update('1/1/1', null, true);

    expect(digits()).toBe('00:00:00');
  });

  it('should hide parts', async () => {
    await create({ hide_24h: 'true', hide_am_pm: 'true', hide_seconds: 'true' });
    clock._update('1/1/1', '08:05:30', true);

    expect($('Hour24Group').getAttribute('display')).toBe('none');
    expect($('AM').getAttribute('display')).toBe('none');
    expect($('PM').getAttribute('display')).toBe('none');
    expect($('Second').getAttribute('display')).toBe('none');
    expect(digits()).toBe('08:05');
  });

  it('should set the time by dragging the hands', async () => {
    await create({ send_on_finish: 'true' });
    clock._update('1/1/1', new Date(2026, 0, 1, 10, 0, 0), true);
    drag('HotSpotHour', 300, 345);

    expect(digits()).toBe('11:30:00');
    // over the top
    drag('HotSpotHour', 345, 15);

    expect(digits()).toBe('12:30:00');
    drag('HotSpotHour', 15, 345);

    expect(digits()).toBe('11:30:00');
    drag('HotSpotMinute', 180, 354.1, 6.1);

    expect(digits().substring(0, 5)).toBe('12:01');
    drag('HotSpotMinute', 6.1, 354.1);

    expect(digits().substring(0, 5)).toBe('11:59');
    drag('HotSpotSecond', 354, 12);

    expect(digits()).toBe('11:59:02');
    drag('HotSpotSecond', 12, 354);

    expect(digits()).toBe('11:58:59');
  });

  it('should send the time after dragging', async () => {
    await create({ send_on_finish: 'true' });
    pointer('pointerdown', 'HotSpotHour', 0);
    pointer('pointermove', null, 90);

    expect(sent).toEqual([]);
    pointer('pointerup', null, 90, 0);

    expect(sent).toEqual(['03:00:00']);
    pointer('pointermove', null, 180);

    expect(digits()).toBe('03:00:00');
  });

  it('should send the time while dragging', async () => {
    await create();
    pointer('pointerdown', 'HotSpotHour', 0);

    expect(sent).toEqual(['00:00:00']);
    pointer('pointerup', null, 0, 0);
  });

  it('should keep the time when dragging is canceled', async () => {
    await create({ send_on_finish: 'true' });
    pointer('pointerdown', 'HotSpotHour', 0);
    pointer('pointermove', null, 90);
    pointer('pointercancel', null, 0, 0);

    expect(digits()).toBe('03:00:00');
    pointer('pointermove', null, 180);

    expect(digits()).toBe('03:00:00');
  });

  it('should show a bigger clock in a popup', async () => {
    spyOn(cv.ui.PopupHandler, 'showPopup');
    await create({ src_popup: 'plugins/clock/clock_full.svg', title_popup: 'Clock' });
    clock.getDomElement().querySelector('svg').dispatchEvent(new MouseEvent('click'));
    const [type, { title, content }] = cv.ui.PopupHandler.showPopup.calls.mostRecent().args;

    expect([type, title]).toEqual(['clock', 'Clock']);
    clock._update('1/1/1', '08:05:30', true);

    expect(content.querySelector('#Digits').textContent).toBe('08:05:30');
    expect(digits()).toBe('08:05:30');
  });

  it('should report a missing SVG', async function () {
    window.fetch.and.resolveTo(new Response('', { status: 404 }));
    const error = spyOn(cv.plugins.Clock.prototype, 'error');
    await create();

    expect(error).toHaveBeenCalled();
    expect(clock.getActor().innerHTML).toBe('');
  });
});
