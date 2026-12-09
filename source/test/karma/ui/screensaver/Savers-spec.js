/* Savers-spec.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General
 * Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

/**
 * Unit tests for the individual screen savers (#1530).
 */
describe('testing the screen saver implementations', function () {
  let container;

  beforeEach(function () {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(function () {
    container.remove();
  });

  it('shows a plain black screen', function () {
    const saver = new cv.ui.screensaver.Black();
    saver.init({});

    saver.show(container);

    expect(container.querySelector('.cv-screensaver-black')).not.toBeNull();

    saver.destroy();
  });

  it('plays direct video muted and releases it on hide', function () {
    const saver = new cv.ui.screensaver.Video();
    saver.init({ url: 'stream.m3u8' });
    saver.show(container);
    const video = container.querySelector('video');
    const pause = spyOn(video, 'pause').and.callThrough();
    const load = spyOn(video, 'load').and.callThrough();

    expect(video.src).toBe(new URL('stream.m3u8', document.baseURI).href);
    expect(video.muted && video.autoplay && video.playsInline).toBe(true);

    saver.destroy();
    expect(pause).toHaveBeenCalled();
    expect(load).toHaveBeenCalled();
    expect(video.hasAttribute('src')).toBe(false);
    expect(container.querySelector('video')).toBeNull();
  });

  it('creates a muted autoplay embed for a YouTube watch URL', function () {
    const saver = new cv.ui.screensaver.Video();
    saver.init({ url: 'https://www.youtube.com/watch?v=zY-ep8L9KGQ' });

    // Keep the frame detached from the document so the test needs no network.
    saver.show(document.createElement('div'));
    const frame = saver.getContent().querySelector('iframe');
    expect(frame.src).toBe('https://www.youtube.com/embed/zY-ep8L9KGQ?autoplay=1&mute=1&playsinline=1');
    expect(frame.allow).toBe('autoplay');

    saver.destroy();
    expect(frame.parentNode).toBeNull();
  });

  it('lights the dark visu, drops a struck widget, and restores it when scary closes', function () {
    const Scary = cv.ui.screensaver.Scary;
    expect(Scary).toBeDefined();
    if (!Scary) {
      return;
    }

    let frame;
    let timer;
    spyOn(window, 'requestAnimationFrame').and.callFake(callback => {
      frame = callback;
      return 1;
    });
    const cancelFrame = spyOn(window, 'cancelAnimationFrame');
    const timerSet = spyOn(window, 'setTimeout').and.callFake(callback => {
      timer = callback;
      return 1;
    });
    const timerClear = spyOn(window, 'clearTimeout');
    const time = spyOn(performance, 'now').and.returnValue(0);
    const advance = now => {
      time.and.returnValue(now);
      if (timer) {
        const callback = timer;
        timer = null;
        callback();
      }
      frame(now);
    };
    const random = spyOn(Math, 'random').and.returnValue(0);
    container.style.cssText = 'position:relative; width:400px; height:260px; background:#243040';
    const widget = document.createElement('div');
    widget.className = 'widget';
    widget.style.cssText = 'position:absolute; left:160px; top:110px; width:100px; height:50px; background:#526479';
    container.appendChild(widget);
    const otherWidget = document.createElement('header');
    otherWidget.style.cssText = widget.style.cssText;
    otherWidget.style.left = '35px';
    otherWidget.style.top = '175px';
    container.appendChild(otherWidget);
    for (const [left, background] of [[30, 'transparent'], [275, '#243040']]) {
      const wrapper = widget.cloneNode();
      wrapper.style.left = left + 'px';
      wrapper.style.top = '50px';
      wrapper.style.background = background;
      container.appendChild(wrapper);
    }
    const cancel = jasmine.createSpy('cancel');
    const animate = spyOn(widget, 'animate').and.returnValue({ cancel });
    const animateOther = spyOn(otherWidget, 'animate').and.returnValue({ cancel });

    const saver = new Scary();
    saver.init(cv.ui.screensaver.Manager.parseOptions('jack-o-lantern=true;spider=true'));
    try {
      saver.show(container);
      const spider = container.querySelector('.cv-screensaver-scary-spider');
      const spiderContext = spider.getContext('2d');
      const legJoints = spyOn(spiderContext, 'lineTo').and.callThrough();
      const bodySegments = spyOn(spiderContext, 'ellipse').and.callThrough();
      let sample = 0;
      const placementSamples = [0.12, 0.78, 0.23, 0.9, 0.45, 0.5];
      random.and.callFake(() => placementSamples[sample++ % placementSamples.length]);
      advance(0);
      expect(legJoints.calls.count()).toBeGreaterThanOrEqual(16);
      expect(bodySegments.calls.count()).toBeGreaterThanOrEqual(3);
      const sky = container.querySelector('.cv-screensaver-scary-sky');
      const context = sky.getContext('2d');
      const alpha = () => context.getImageData(0, 0, 1, 1).data[3];
      const night = alpha();
      expect(night).toBeGreaterThan(210);
      expect(night).toBeLessThan(255);
      expect(animate).not.toHaveBeenCalled();

      const pumpkins = Array.from(container.querySelectorAll('.cv-screensaver-scary-pumpkin'));
      expect(pumpkins.length).toBe(2);
      const ledges = [widget, otherWidget].map(element => element.getBoundingClientRect());
      const fractions = [];
      const view = sky.getBoundingClientRect();
      for (const pumpkin of pumpkins) {
        const bounds = pumpkin.getBoundingClientRect();
        const x = bounds.left + bounds.width / 2;
        const base = bounds.top + bounds.height * 0.84;
        expect(bounds.width).toBeLessThan(55);
        const ledge = ledges.find(box => x >= box.left && x <= box.right && Math.abs(box.top - base) < 1);
        expect(ledge).toBeDefined();
        if (ledge) {
          fractions.push((x - ledge.left) / ledge.width);
        }
        const scale = sky.width / view.width;
        const nearby = context.getImageData(
          Math.round((x - view.left) * scale), Math.round((base - view.top + 10) * scale), 1, 1
        ).data[3];
        expect(nearby).toBeLessThan(night);
      }
      expect(Math.abs(fractions[0] - fractions[1])).toBeGreaterThan(0.2);
      const candles = container.querySelectorAll('.cv-screensaver-scary-pumpkin-flame');
      expect(candles.length).toBe(pumpkins.length);
      for (const candle of candles) {
        expect(getComputedStyle(candle).animationName).not.toBe('none');
      }

      const paths = spyOn(context, 'beginPath').and.callThrough();
      random.and.returnValue(0.3);
      advance(2200);
      expect(alpha()).toBeLessThan(night);
      expect(paths.calls.count()).toBeGreaterThan(7);
      const damage = [...animate.calls.allArgs(), ...animateOther.calls.allArgs()];
      expect(damage.length).toBe(1);
      expect(damage[0]?.[0].at(-1).opacity).toBe(0);
      expect(widget.parentElement).toBe(container);

      expect(spider.classList.contains('left')).toBe(true);
      const painted = canvas => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
        .data.filter((value, index) => index % 4 === 3 && value > 0).length;
      const initialWeb = painted(spider);
      advance(16000);
      expect(painted(spider)).toBeGreaterThan(initialWeb);
      const partlyBuilt = painted(spider);
      advance(90000);
      expect(painted(spider)).toBeGreaterThan(partlyBuilt);

      const belowWeb = () => {
        const row = Math.floor(spider.height * 0.8);
        return spider.getContext('2d').getImageData(0, row, spider.width, spider.height - row)
          .data.some((value, index) => index % 4 === 3 && value > 0);
      };
      random.and.returnValue(0.4);
      advance(170000);
      const hasSilk = (x, y, width, height) => spiderContext.getImageData(x, y, width, height)
        .data.some((value, index) => index % 4 === 3 && value > 0);
      expect(hasSilk(0, 0, spider.width, 1)).toBe(true);
      expect(hasSilk(0, 0, 1, spider.height)).toBe(true);
      const topOverhang = Math.ceil(spider.width * 0.9);
      expect(hasSilk(topOverhang, 0, spider.width - topOverhang, 1)).toBe(false);
      const beneathFrame = Math.floor(spider.height * 0.7);
      const aboveDrop = Math.floor(spider.height * 0.79);
      expect(hasSilk(0, beneathFrame, spider.width, aboveDrop - beneathFrame)).toBe(false);
      expect(belowWeb()).toBe(false);
      advance(190800);
      expect(belowWeb()).toBe(true);
      advance(197800);
      expect(belowWeb()).toBe(false);
    } finally {
      saver.destroy();
    }
    expect(cancel).toHaveBeenCalled();
    expect(timerSet).toHaveBeenCalled();
    expect(timerClear.calls.any() || cancelFrame.calls.any()).toBe(true);
    expect(widget.parentElement).toBe(container);
  });

  it('lets scary sleep until the next lightning when the spider is off', function () {
    let frame;
    const request = spyOn(window, 'requestAnimationFrame').and.callFake(callback => {
      frame = callback;
      return 1;
    });
    const wait = spyOn(window, 'setTimeout').and.returnValue(1);
    const cancel = spyOn(window, 'clearTimeout');
    spyOn(performance, 'now').and.returnValue(0);
    spyOn(Math, 'random').and.returnValue(0);
    container.style.cssText = 'position:relative; width:400px; height:260px';
    const saver = new cv.ui.screensaver.Scary();
    saver.init({ spider: false });
    try {
      saver.show(container);
      frame(0);
      expect(container.querySelector('.cv-screensaver-scary-spider')).toBeNull();
      expect(request.calls.count()).toBe(1);
      expect(wait).toHaveBeenCalledWith(jasmine.any(Function), 1800);
    } finally {
      saver.destroy();
    }
    expect(cancel).toHaveBeenCalledWith(1);
  });

  it('shows the clock face without a wake-up instruction', function () {
    container.style.display = 'flex';
    const saver = new cv.ui.screensaver.Clock();
    saver.init({});
    saver.show(container);

    const content = container.querySelector('.cv-screensaver-clock');
    expect(Array.from(content.children, child => child.className)).toEqual(['cv-screensaver-clock-face']);
    expect(content.querySelector('.cv-screensaver-time').textContent).not.toBe('');
    const motion = content.getAnimations()[0];
    expect(motion?.effect.getTiming().duration).toBeGreaterThan(60000);
    if (motion) {
      motion.pause();
      motion.currentTime = 0;
      const start = content.getBoundingClientRect();
      motion.currentTime = motion.effect.getTiming().duration / 4;
      expect(content.getBoundingClientRect().left).not.toBe(start.left);
    }

    saver.destroy();
  });

  it('formats the clock using the browser language and region', function () {
    const locale = spyOn(qx.locale.Manager.getInstance(), 'getLocale').and.returnValue('de_de');
    const saver = new cv.ui.screensaver.Clock();
    const date = new Date(2026, 11, 31, 20, 15);
    try {
      expect(saver._formatDate(date)).toBe('Donnerstag, 31. Dezember 2026');
      expect(saver._formatTime(date)).toBe('20:15');
      locale.and.returnValue('en_us');

      expect(saver._formatDate(date)).toBe('Thursday, December 31, 2026');
      expect(saver._formatTime(date)).toMatch(/^08:15\sPM$/);
    } finally {
      saver.destroy();
    }
  });

  it('settles snow on visible ledges with deeper drifts near corners', function () {
    let frame;
    let frameId = 0;
    spyOn(window, 'requestAnimationFrame').and.callFake(callback => {
      frame = callback;
      return ++frameId;
    });
    const cancelFrame = spyOn(window, 'cancelAnimationFrame');
    let seed = 817;
    spyOn(Math, 'random').and.callFake(() => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    });
    container.style.cssText = 'position: relative; width: 320px; height: 200px';
    const ledge = document.createElement('div');
    ledge.style.cssText = 'position: absolute; left: 40px; top: 90px; width: 240px; height: 40px; background: navy';
    container.appendChild(ledge);
    const before = ledge.getBoundingClientRect();
    const saver = new cv.ui.screensaver.SnowFall();
    saver.init({});

    try {
      saver.show(container);
      const canvas = container.querySelector('.cv-screensaver-snowfall canvas');
      expect(canvas).not.toBeNull();
      expect(ledge.getBoundingClientRect().toJSON()).toEqual(before.toJSON());
      if (!frame || !canvas) {
        return;
      }

      frame(0);
      const context = canvas.getContext('2d');
      const paint = spyOn(context, 'clearRect').and.callThrough();
      const curve = spyOn(Path2D.prototype, 'bezierCurveTo').and.callThrough();
      const fills = spyOn(context, 'fill').and.callThrough();
      for (let time = 10; time < 50; time += 10) {
        frame(time);
      }
      expect(paint).not.toHaveBeenCalled();
      expect(context.getImageData(0, 0, canvas.width, canvas.height).data.some(
        (value, index) => index % 4 === 3 && value > 0
      )).toBe(true);
      frame(50);
      expect(fills.calls.count()).toBeLessThanOrEqual(5);
      for (let time = 100; time <= 20000; time += 50) {
        frame(time);
      }

      const scale = canvas.width / 320;
      const depth = x => {
        const pixels = context.getImageData(Math.round(x * scale), Math.round(65 * scale), 1, Math.round(25 * scale)).data;
        let count = 0;
        for (let alpha = pixels.length - 1; alpha >= 0 && pixels[alpha] >= 175; alpha -= 4) {
          count++;
        }
        return count;
      };
      const middle = [130, 145, 160, 175, 190].map(depth);
      const corners = [46, 52, 58, 262, 268, 274].map(depth);
      expect(curve).toHaveBeenCalled();
      expect(Math.max(...middle)).toBeGreaterThan(0);
      expect(Math.max(...corners)).toBeGreaterThan(Math.max(...middle));
    } finally {
      saver.destroy();
    }

    expect(cancelFrame).toHaveBeenCalledWith(frameId);
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('lets snow reach a lower ledge and sheds snow from a full upper drift', function () {
    let frame;
    spyOn(window, 'requestAnimationFrame').and.callFake(callback => {
      frame = callback;
      return 1;
    });
    spyOn(window, 'cancelAnimationFrame');
    let seed = 817;
    spyOn(Math, 'random').and.callFake(() => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    });
    container.style.cssText = 'position: relative; width: 320px; height: 200px';
    for (const top of [65, 145]) {
      const ledge = document.createElement('div');
      ledge.style.cssText = 'position:absolute; left:0; width:320px; height:20px; background:navy';
      ledge.style.top = top + 'px';
      container.appendChild(ledge);
    }

    const saver = new cv.ui.screensaver.SnowFall();
    saver.init({});
    try {
      saver.show(container);
      frame(0);
      const canvas = container.querySelector('canvas');
      const context = canvas.getContext('2d');
      const scale = canvas.width / 320;
      let earlierDepths = [];
      let shed = false;
      let peakLower = 0;
      for (let time = 50; time <= 45000; time += 50) {
        frame(time);
        if (time % 250 !== 0) {
          continue;
        }
        const ledge = context.getImageData(0, Math.round(35 * scale), canvas.width, Math.round(30 * scale));
        const bins = Math.ceil(320 / 9);
        const depths = Array.from({ length: bins }, (_, i) => {
          const x = Math.round((i + 0.5) * canvas.width / bins);
          let depth = 0;
          while (depth < ledge.height && ledge.data[((ledge.height - 1 - depth) * ledge.width + x) * 4 + 3] >= 238) {
            depth++;
          }
          return depth / scale;
        });
        shed ||= depths.some((depth, i) => earlierDepths[i] >= 8 && earlierDepths[i] - depth >= 3);
        earlierDepths = depths;
        if (time % 500 === 0 && time >= 8000) {
          const lower = context.getImageData(
            Math.round(30 * scale), Math.round(140 * scale), Math.round(260 * scale), Math.round(5 * scale)
          );
          const settled = lower.data.filter((value, index) => index % 4 === 3 && value >= 238).length;
          peakLower = Math.max(peakLower, settled / scale ** 2);
        }
      }

      expect(peakLower).toBeGreaterThan(300);
      expect(shed).toBe(true);
    } finally {
      saver.destroy();
    }
  });

  it('spaces out releases and lets each clump settle whole or clear the drift it hits', function () {
    const saver = new cv.ui.screensaver.SnowFall();
    const random = spyOn(Math, 'random').and.returnValue(0.5);
    const ledge = (y, depth) => ({
      left: 0,
      right: 50,
      y,
      snow: new Float32Array([0, 0, depth, 0, 0]),
      releaseAt: new Float64Array(5)
    });
    const upper = ledge(60, 11);
    upper.releaseAt[2] = 1;
    const nearby = ledge(60, 11);
    nearby.releaseAt[2] = 1.1;
    const scene = { ledges: [upper, nearby], flakes: [], time: 1, spawn: 0 };
    saver._advance(scene, 50, 180, 0.05);

    expect(scene.flakes.length).toBe(1);
    const clump = scene.flakes[0];
    expect(clump?.radius).toBeGreaterThan(5);
    expect(clump?.mass).toBeCloseTo(11 - upper.snow[2], 4);
    if (!clump?.mass) {
      return;
    }

    scene.time += 5;
    scene.spawn = 0;
    saver._advance(scene, 50, 180, 0.05);
    expect(nearby.snow[2]).toBe(11);
    expect(scene.flakes.length).toBe(1);

    const impact = (depths, probability) => {
      random.and.returnValue(probability);
      const lower = {
        left: 0,
        right: 110,
        y: 120,
        snow: new Float32Array(depths),
        releaseAt: new Float64Array(depths.length)
      };
      const falling = { ...clump, x: 55, y: lower.y - depths[5] - clump.radius - 1 };
      const after = { ledges: [lower], flakes: [falling], time: 2, spawn: 0 };
      saver._advance(after, 110, 180, 0.05);
      return { falling: after.flakes, snow: lower.snow };
    };

    const full = [25, 25, 11, 11, 11, 11, 11, 11, 11, 25, 25];
    const settled = impact(full, 0.99);
    expect(settled.falling).toEqual([]);
    const total = depths => depths.reduce((sum, height) => sum + height, 0);
    expect(total(settled.snow)).toBeCloseTo(total(full) + clump.mass, 4);
    expect(settled.snow[0]).toBe(full[0]);
    expect(settled.snow[10]).toBe(full[10]);

    const avalanche = impact([6, 5, 4, 3, 7, 10, 8, 2, 4, 5, 6], 0.01);
    expect(Array.from(avalanche.snow)).toEqual([6, 5, 4, 3, 0, 0, 0, 2, 4, 5, 6]);
    expect(avalanche.falling.length).toBe(1);
    expect(avalanche.falling[0].mass).toBeCloseTo(clump.mass + 25, 4);
    expect(avalanche.falling[0].passed).toBe(avalanche.snow);
  });

  it('adds only a dusting when a tiny flake lands', function () {
    const saver = new cv.ui.screensaver.SnowFall();
    spyOn(Math, 'random').and.returnValue(0.99);
    const land = radius => {
      const ledge = { left: 0, right: 50, y: 80, snow: new Float32Array(5), releaseAt: new Float64Array(5) };
      const flake = { x: 25, y: ledge.y - radius - 1, radius, speed: 40, phase: 0 };
      const scene = { ledges: [ledge], flakes: [flake], time: 0, spawn: 0 };
      saver._advance(scene, 50, 180, 0.05);
      expect(scene.flakes.length).toBe(0);
      return ledge.snow.reduce((sum, depth) => sum + depth, 0);
    };

    const dusting = land(0.7);
    expect(dusting).toBeGreaterThan(0);
    expect(dusting).toBeLessThan(0.2);
    expect(land(2.4)).toBeGreaterThan(8 * dusting);
  });

  it('shows the configured fireworks jubilee message', function () {
    const saver = new cv.ui.screensaver.Fireworks();
    saver.init({ message: 'Happy New Year' });

    saver.show(container);

    expect(container.querySelector('.cv-screensaver-fireworks-message').textContent).toBe(
      'Happy New Year'
    );

    saver.destroy();
  });

  it('counts down before showing the greeting and launching fireworks', function () {
    let frame;
    let frameId = 0;
    spyOn(window, 'requestAnimationFrame').and.callFake(callback => {
      frame = callback;
      return ++frameId;
    });
    const cancelFrame = spyOn(window, 'cancelAnimationFrame');
    spyOn(performance, 'now').and.returnValue(0);
    spyOn(Math, 'random').and.returnValue(0.5);
    container.style.cssText = 'width: 360px; height: 240px; position: relative';
    const saver = new cv.ui.screensaver.Fireworks();
    saver.init({ countdown: true, message: 'Happy Birthday John' });

    try {
      saver.show(container);
      const countdown = container.querySelector('.cv-screensaver-fireworks-countdown');
      const greeting = container.querySelector('.cv-screensaver-fireworks-message');
      const canvas = container.querySelector('canvas');
      expect(countdown?.textContent).toBe('10');
      expect(greeting.hidden).toBe(true);
      expect(canvas).not.toBeNull();
      if (!frame || !canvas) {
        return;
      }

      frame(1000);
      expect(countdown.textContent).toBe('9');
      frame(9000);
      expect(countdown.textContent).toBe('1');
      const context = canvas.getContext('2d');
      const dimAlpha = context.getImageData(0, 0, 1, 1).data[3];
      expect(dimAlpha).toBeGreaterThan(230);
      expect(dimAlpha).toBeLessThan(255);

      frame(10000);
      expect(countdown.hidden).toBe(true);
      expect(greeting.hidden).toBe(false);
      expect(greeting.textContent).toBe('Happy Birthday John');
      const drawRocket = spyOn(context, 'arc').and.callThrough();
      frame(10500);
      expect(drawRocket.calls.count()).toBeGreaterThan(10);
      const rocketPixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      expect(rocketPixels.some((value, index) => index % 4 === 3 && value > dimAlpha)).toBe(true);

      frame(11500);
      const burstPixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      expect(burstPixels.some((value, index) => index % 4 === 3 && value < dimAlpha - 60)).toBe(true);
    } finally {
      saver.destroy();
    }

    expect(cancelFrame).toHaveBeenCalledWith(frameId);
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('uses the configured slide interval and accepts the legacy delay option', function () {
    const saver = new cv.ui.screensaver.SlideShow();
    saver.init({ images: 'a.jpg,b.jpg', interval: 3, delay: 5 });

    expect(saver._getDelayMs()).toBe(3000);

    saver.init({ images: 'a.jpg,b.jpg', delay: 5 });
    expect(saver._getDelayMs()).toBe(5000);

    saver.init({ images: 'a.jpg' });
    expect(saver._getDelayMs()).toBe(10000);

    saver.destroy();
  });

  it('advances the slideshow to the next image', function () {
    const saver = new cv.ui.screensaver.SlideShow();
    saver.init({ images: ['a.jpg', 'b.jpg', 'c.jpg'], delay: 5, shuffle: false });

    saver.show(container);

    expect(saver.getImageCount()).toBe(3);
    const first = saver.getCurrentImage();
    saver.next();
    expect(saver.getCurrentImage()).not.toBe(first);

    saver.destroy();
  });

  it('refreshes a paginated slideshow only after displaying the whole list', async function () {
    const saver = new cv.ui.screensaver.SlideShow();
    const pixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const listUrl = new URL('slides.json', document.baseURI).href;
    const fetch = spyOn(window, 'fetch').and.returnValues(
      Promise.resolve(new Response(JSON.stringify([pixel + '#first', pixel + '#second']))),
      Promise.resolve(new Response(JSON.stringify([pixel + '#new'])))
    );
    let finishDecoding;
    const pendingImage = new Promise(resolve => {
      finishDecoding = resolve;
    });
    spyOn(HTMLImageElement.prototype, 'decode').and.returnValues(
      Promise.resolve(), pendingImage, Promise.resolve()
    );
    const advance = spyOn(saver, '_next').and.callThrough();
    saver.init({ listUrl, paginate: true, shuffle: false });

    try {
      saver.show(container);
      await advance.calls.first().returnValue;
      expect(saver.getCurrentImage()).toBe(pixel + '#first');
      expect(fetch.calls.count()).toBe(1);

      const showSecond = saver.next();
      await saver.next();
      expect(fetch.calls.count()).toBe(1);

      finishDecoding();
      await showSecond;
      expect(saver.getCurrentImage()).toBe(pixel + '#second');
      expect(fetch.calls.count()).toBe(1);

      await saver.next();
      expect(saver.getCurrentImage()).toBe(pixel + '#new');
      expect(fetch.calls.allArgs().map(args => args[0])).toEqual([listUrl, listUrl]);
    } finally {
      saver.destroy();
    }
  });

  it('supports soft and hard image transitions', function () {
    const soft = new cv.ui.screensaver.SlideShow();
    soft.init({ images: 'a.jpg,b.jpg' });
    soft.show(container);
    expect(container.querySelector('.cv-screensaver-slideshow')).not.toHaveClass('hard');
    soft.destroy();

    const hard = new cv.ui.screensaver.SlideShow();
    hard.init({ images: 'a.jpg,b.jpg', transition: 'hard' });
    hard.show(container);
    expect(container.querySelector('.cv-screensaver-slideshow')).toHaveClass('hard');
    hard.destroy();
  });
});
