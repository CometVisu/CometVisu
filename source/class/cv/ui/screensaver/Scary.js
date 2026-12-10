/* Scary.js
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
 * A nighttime storm over the live visu, with optional Halloween decorations.
 * A strong strike temporarily animates an actual widget; cancelling the
 * animation restores its appearance without editing the widget.
 */
qx.Class.define('cv.ui.screensaver.Scary', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  statics: {
    STRIKE_DELAY: 4.5,
    STRIKE_JITTER: 7,
    AIM_CHANCE: 0.58,
    MEAN_BREAK_INTERVAL: 30
  },

  members: {
    __frame: null,
    __timer: null,
    __layoutChanged: null,
    __broken: null,

    _createContent() {
      this.hide();
      this.__broken = new Map();

      const root = document.createElement('div');
      root.className = 'cv-screensaver-scary';
      const config = this.getConfig();
      const sky = this.__addLayer(root, 'sky');
      const decorations = config['jack-o-lantern'] === true || config['jack-o-lantern'] === 'true'
        ? document.createElement('div') : null;
      if (decorations) {
        decorations.className = 'cv-screensaver-scary-decorations';
        root.appendChild(decorations);
      }
      const pumpkins = new Map();
      const spider = config.spider === true || config.spider === 'true' ? this.__addLayer(root, 'spider') : null;
      const side = spider && (Math.random() < 0.5 ? 'left' : 'right');
      if (spider) {
        spider.canvas.classList.add(side);
      }
      const web = spider ? this.__makeWeb() : null;
      const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      root.classList.toggle('no-sky', !sky.context);

      const epoch = performance.now();
      let nextStrike = !still && sky.context ? 1.8 + Math.random() * 2.2 : Infinity;
      let nextSkyPaint = Infinity;
      let nextSpiderPaint = Infinity;
      let strike = null;
      let layoutDirty = true;

      const frame = now => {
        this.__frame = null;
        const elapsed = Math.max(0, (now - epoch) / 1000);

        if (elapsed >= nextStrike) {
          for (const [element, damage] of this.__broken) {
            if (elapsed >= damage.until || !element.isConnected) {
              damage.animation.cancel();
              this.__broken.delete(element);
              layoutDirty = true;
            }
          }
        }
        if (layoutDirty && decorations) {
          this.__placePumpkins(decorations, pumpkins, root.getBoundingClientRect());
        }
        let skyDirty = layoutDirty;
        if (elapsed >= nextStrike) {
          strike = this.__strike(sky.canvas.getBoundingClientRect(), elapsed);
          const storm = cv.ui.screensaver.Scary;
          nextStrike = elapsed + storm.STRIKE_DELAY + Math.random() * storm.STRIKE_JITTER;
          if (strike.broken) {
            for (const [element, lantern] of pumpkins) {
              if (strike.broken.contains(element)) {
                lantern.root.remove();
                pumpkins.delete(element);
              }
            }
          }
          skyDirty = true;
        } else if (strike && elapsed - strike.time >= 1.2) {
          strike = null;
          skyDirty = true;
        }

        if (skyDirty || elapsed >= nextSkyPaint) {
          const size = this.__measure(sky);
          if (size) {
            this.__drawSky(sky.context, size, strike, elapsed, pumpkins);
          }
          nextSkyPaint = strike ? elapsed + 0.026 : Infinity;
        }

        if (spider && (layoutDirty || elapsed >= nextSpiderPaint)) {
          const size = this.__measure(spider);
          nextSpiderPaint = size ? this.__drawWeb(spider.context, size, side, web, elapsed, still) : Infinity;
        }
        layoutDirty = false;

        const next = Math.min(nextStrike, nextSkyPaint, nextSpiderPaint);
        if (Number.isFinite(next)) {
          const remaining = Math.max(0, Math.round(epoch + next * 1000 - performance.now()));
          this.__timer = window.setTimeout(() => {
            this.__timer = null;
            this.__frame = window.requestAnimationFrame(frame);
          }, remaining);
        }
      };

      this.__layoutChanged = () => {
        layoutDirty = true;
        this.__cancelFrame();
        this.__frame = window.requestAnimationFrame(frame);
      };
      window.addEventListener('resize', this.__layoutChanged);
      if (decorations) {
        window.addEventListener('scroll', this.__layoutChanged, true);
      }
      this.__layoutChanged();
      return root;
    },

    _onHide() {
      this.__cancelFrame();
      if (this.__layoutChanged) {
        window.removeEventListener('resize', this.__layoutChanged);
        window.removeEventListener('scroll', this.__layoutChanged, true);
        this.__layoutChanged = null;
      }
      if (this.__broken) {
        for (const { animation } of this.__broken.values()) {
          animation.cancel();
        }
        this.__broken = null;
      }
    },

    __cancelFrame() {
      if (this.__timer !== null) {
        window.clearTimeout(this.__timer);
        this.__timer = null;
      }
      if (this.__frame !== null) {
        window.cancelAnimationFrame(this.__frame);
        this.__frame = null;
      }
    },

    __addLayer(parent, name) {
      const canvas = document.createElement('canvas');
      canvas.className = 'cv-screensaver-scary-' + name;
      canvas.setAttribute('aria-hidden', 'true');
      parent.appendChild(canvas);
      return { canvas, context: canvas.getContext('2d') };
    },

    __placePumpkins(decorations, pumpkins, view) {
      const candidates = this.__visibleTargets(view, true)
        .filter(({ rect }) => rect.top > view.top + 38 && rect.top < view.bottom - 12)
        .map(candidate => ({
          ...candidate,
          rank: pumpkins.get(candidate.element)?.rank ?? Math.random()
        }))
        .sort((a, b) => Number(pumpkins.has(b.element)) - Number(pumpkins.has(a.element)) || a.rank - b.rank);
      const selected = [];
      const preferredSize = Math.max(26, Math.min(48, Math.min(view.width, view.height) * 0.063));
      const limit = Math.min(6, Math.floor(view.width / 210) + 2);
      for (const { element, rect, rank } of candidates) {
        if (selected.length >= limit) {
          break;
        }
        const size = Math.min(preferredSize, rect.width * 0.64);
        const first = Math.max(size / 2, rect.left - view.left + size * 0.35);
        const last = Math.min(view.width - size / 2, rect.right - view.left - size * 0.35);
        const fraction = pumpkins.get(element)?.fraction ?? Math.random();
        const x = first + (last - first) * fraction;
        const y = rect.top - view.top;
        if (size < 22 || first > last ||
            selected.some(point => Math.hypot(point.x - x, point.y - y) < preferredSize * 2.2 ||
              point.element.contains(element) || element.contains(point.element)) ||
            !document.elementsFromPoint(view.left + x, rect.top + 2).some(node => element.contains(node)) ||
            !this.__hasVisibleLedge(element, view.left + x, rect.top)) {
          continue;
        }
        selected.push({ element, x, y, size, rank, fraction });
      }

      const active = new Set(selected.map(point => point.element));
      for (const [element, lantern] of pumpkins) {
        if (!active.has(element)) {
          lantern.root.remove();
          pumpkins.delete(element);
        }
      }
      for (const { element, x, y, size, rank, fraction } of selected) {
        let lantern = pumpkins.get(element);
        if (!lantern) {
          const root = document.createElement('div');
          root.className = 'cv-screensaver-scary-lantern';
          root.style.setProperty('--candle-period', 2.3 + Math.random() * 2 + 's');
          root.style.setProperty('--candle-phase', -Math.random() * 3 + 's');
          decorations.appendChild(root);
          const glow = document.createElement('div');
          glow.className = 'cv-screensaver-scary-pumpkin-light';
          root.appendChild(glow);
          lantern = {
            root, rank, fraction,
            body: this.__addLayer(root, 'pumpkin'),
            flame: this.__addLayer(root, 'pumpkin-flame')
          };
          pumpkins.set(element, lantern);
        }
        lantern.x = x;
        lantern.y = y;
        lantern.size = size;
        lantern.root.style.width = size + 'px';
        lantern.root.style.height = size + 'px';
        lantern.root.style.left = x - size / 2 + 'px';
        lantern.root.style.top = y - size * 0.84 + 'px';
        for (const [layer, lit] of [[lantern.body, false], [lantern.flame, true]]) {
          const bounds = this.__measure(layer);
          if (bounds?.resized) {
            this.__drawPumpkin(layer.context, bounds, lit);
          }
        }
      }
    },

    __hasVisibleLedge(element, x, top) {
      const style = window.getComputedStyle(element);
      const above = window.document.elementsFromPoint(x, top - 2)
        .filter(node => !node.closest('.cv-screensaver-overlay, .cv-screensaver-scary'))
        .map(node => window.getComputedStyle(node))
        .find(paint => paint.backgroundImage !== 'none' || this.__color(paint.backgroundColor)[3] > 0);

      const background = this.__color(above?.backgroundColor ?? 'rgb(255, 255, 255)');
      const standsOut = color => {
        const [red, green, blue, alpha] = this.__color(color);
        return alpha * Math.hypot(red - background[0], green - background[1], blue - background[2]) >= 28;
      };
      return (parseFloat(style.borderTopWidth) > 0 && standsOut(style.borderTopColor)) ||
        (style.backgroundImage !== 'none' && style.backgroundImage !== above?.backgroundImage) ||
        standsOut(style.backgroundColor);
    },

    __color(color) {
      const channels = color.match(/[0-9.]+/g)?.map(Number);
      return channels?.length >= 3 ? [channels[0], channels[1], channels[2], channels[3] ?? 1] : [0, 0, 0, 0];
    },

    __measure({ canvas, context }) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!context || !width || !height) {
        return null;
      }
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      const pixelWidth = Math.round(width * scale);
      const pixelHeight = Math.round(height * scale);
      const resized = canvas.width !== pixelWidth || canvas.height !== pixelHeight;
      if (resized) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
      }
      return { width, height, resized };
    },

    __visibleTargets(view, forDecorations = false) {
      const candidates = [];
      const targets = '.widget, cv-widget, cv-tile, cv-energy, button, header, footer, nav';
      const selector = forDecorations
        ? targets + ', .widget .actor, .widget .actor > div, .navbar, .group, hr' : targets;
      const damaged = [...this.__broken.keys()];
      for (const element of document.body.querySelectorAll(selector)) {
        if (damaged.some(target => target.contains(element)) ||
            element.closest('.cv-screensaver-overlay') ||
            element.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) {
          continue;
        }
        const rect = element.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + Math.min(rect.height / 2, 14);
        if (rect.width >= 24 && rect.height >= (forDecorations ? 3 : 20) && x > view.left && x < view.right &&
            y > view.top + view.height * 0.12 && y < view.bottom &&
            document.elementsFromPoint(x, y).some(node => element.contains(node))) {
          candidates.push({ element, rect, x: x - view.left, y: y - view.top });
        }
      }
      return candidates;
    },

    __strike(view, time) {
      const storm = cv.ui.screensaver.Scary;
      const fromLeft = Math.random() < 0.5;
      const candidates = Math.random() < storm.AIM_CHANCE ? this.__visibleTargets(view) : [];
      const side = candidates.filter(candidate => fromLeft ? candidate.x < view.width * 0.40 : candidate.x > view.width * 0.60);
      const pool = side.length && Math.random() < 0.8 ? side : candidates;
      const target = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
      const lane = 0.06 + Math.random() ** 1.65 * 0.28;
      const x = target?.x ?? view.width * (fromLeft ? lane : 1 - lane);
      const y = target?.y ?? view.height * (0.44 + Math.random() * 0.37);
      const drift = (Math.random() - 0.5) * Math.min(view.width * 0.15, y * 0.30);
      const startX = Math.max(4, Math.min(view.width - 4, x + drift));
      const main = this.__bolt(startX, -12, x, y, 12);
      const branches = [];
      for (let i = 2; i < main.length - 2; i++) {
        const [bx, by] = main[i];
        const heading = i % 2 ? -1 : 1;
        const branch = this.__bolt(bx, by, bx + heading * (30 + Math.random() * view.width * 0.14),
          by + view.height * (0.08 + Math.random() * 0.11), 5);
        branches.push(branch);
        if (Math.random() < 0.60) {
          const [fx, fy] = branch[2];
          branches.push(this.__bolt(fx, fy, fx + heading * (18 + Math.random() * 45),
            fy + 22 + Math.random() * 36, 4));
        }
      }

      // With visible targets, the mean inter-strike time and these two rolls
      // yield roughly one strong hit per MEAN_BREAK_INTERVAL seconds.
      const breakChance = (storm.STRIKE_DELAY + storm.STRIKE_JITTER / 2) /
        (storm.AIM_CHANCE * storm.MEAN_BREAK_INTERVAL);
      const broken = target && typeof target.element.animate === 'function' && Math.random() < breakChance;
      if (broken) {
        if (this.__broken.size >= 8) {
          const [element, { animation }] = this.__broken.entries().next().value;
          animation.cancel();
          this.__broken.delete(element);
        }
        const crack = 'polygon(0 0, 100% 0, 100% 84%, 80% 75%, 67% 94%, 53% 82%, 34% 100%, 0 100%)';
        const animation = target.element.animate([
          { translate: '0px 0px', rotate: '0deg', clipPath: crack, opacity: 1 },
          { offset: 0.14, translate: '-5px -5px', rotate: '-4deg', clipPath: crack, opacity: 1 },
          { translate: '42px ' + view.height + 'px', rotate: '34deg', clipPath: crack, opacity: 0 }
        ], { duration: 1000, easing: 'ease-in', fill: 'forwards' });
        this.__broken.set(target.element, { animation, until: time + 96 });
      }
      const sparks = target ? Array.from({ length: broken ? 18 : 8 }, () => ({
        vx: (Math.random() - 0.5) * 145,
        vy: -25 - Math.random() * 95,
        size: 1 + Math.random() * (broken ? 6 : 2),
        angle: Math.random() * Math.PI
      })) : [];
      return { x, y, main, branches, sparks, time, broken: broken ? target.element : null };
    },

    __bolt(x1, y1, x2, y2, segments) {
      const spread = Math.max(8, Math.min(38, Math.abs(y2 - y1) * 0.115));
      const points = [[x1, y1]];
      for (let i = 1; i < segments; i++) {
        const fraction = i / segments;
        points.push([
          x1 + (x2 - x1) * fraction + (i % 2 ? 1 : -1) * (0.2 + Math.random() * 0.8) * spread,
          y1 + (y2 - y1) * fraction
        ]);
      }
      points.push([x2, y2]);
      return points;
    },

    __reveal(context, x, y, radius, strength) {
      const light = context.createRadialGradient(x, y, 0, x, y, radius);
      light.addColorStop(0, 'rgba(0, 0, 0, ' + strength + ')');
      light.addColorStop(1, 'transparent');
      context.fillStyle = light;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    },

    __drawSky(context, { width, height }, strike, elapsed, pumpkins) {
      const age = strike ? elapsed - strike.time : Infinity;
      const flash = Math.max(0, 1 - age / 0.48) ** 2;
      context.clearRect(0, 0, width, height);
      context.fillStyle = 'rgba(2, 5, 17, ' + (0.91 - 0.32 * flash) + ')';
      context.fillRect(0, 0, width, height);

      // Reveal live content near the lamps without repainting the full sky for candle flicker.
      context.globalCompositeOperation = 'destination-out';
      for (const { x, y, size } of pumpkins.values()) {
        this.__reveal(context, x, y - size * 0.22, size * 1.85, 0.38);
      }
      if (flash > 0) {
        this.__reveal(context, strike.x, strike.y, Math.min(width, height) * 0.47, 0.82 * flash);
      }
      context.globalCompositeOperation = 'source-over';

      if (!strike) {
        return;
      }
      if (flash > 0) {
        context.save();
        context.lineJoin = 'round';
        context.shadowColor = '#8faaff';
        context.shadowBlur = 14;
        for (const points of [strike.main, ...strike.branches]) {
          context.globalAlpha = flash * (points === strike.main ? 1 : 0.58);
          context.beginPath();
          context.moveTo(...points[0]);
          for (const point of points.slice(1)) {
            context.lineTo(...point);
          }
          context.strokeStyle = '#c9dbff';
          context.lineWidth = points === strike.main ? 5 : 2;
          context.stroke();
          context.strokeStyle = '#fff';
          context.lineWidth = points === strike.main ? 2 : 0.8;
          context.stroke();
        }
        context.restore();
      }

      context.fillStyle = '#ffcb82';
      context.globalAlpha = Math.max(0, 1 - age / 1.2);
      for (const spark of strike.sparks) {
        context.save();
        context.translate(strike.x + spark.vx * age, strike.y + spark.vy * age + 175 * age ** 2);
        context.rotate(spark.angle + age * 5);
        context.fillRect(-spark.size / 2, -spark.size / 2, spark.size, spark.size * 0.6);
        context.restore();
      }
      context.globalAlpha = 1;
    },

    __drawPumpkin(context, { width, height }, lit) {
      context.clearRect(0, 0, width, height);
      context.save();
      const scale = Math.min(width, height) / 100;
      context.translate(width / 2, height * 0.57);
      context.scale(scale, scale);

      if (!lit) {
        context.fillStyle = '#495124';
        context.beginPath();
        context.moveTo(-7, -23);
        context.quadraticCurveTo(-7, -38, 6, -40);
        context.lineTo(10, -35);
        context.quadraticCurveTo(3, -33, 5, -24);
        context.closePath();
        context.fill();

        for (const [x, radius, light] of [[-20, 17, '#df560b'], [20, 17, '#df560b'],
          [-10, 19, '#ff8720'], [10, 19, '#ff8720'], [0, 13, '#ff9b27']]) {
          const rind = context.createLinearGradient(x, -25, x, 27);
          rind.addColorStop(0, light);
          rind.addColorStop(1, '#8c2508');
          context.fillStyle = rind;
          context.strokeStyle = '#9b380e';
          context.lineWidth = 0.8;
          context.beginPath();
          context.ellipse(x, 0, radius, 27 - Math.abs(x) * 0.15, x * 0.008, 0, Math.PI * 2);
          context.fill();
          context.stroke();
        }
      }

      context.fillStyle = lit ? '#ffe797' : '#67230b';
      if (lit) {
        context.shadowColor = '#ffb224';
        context.shadowBlur = 6;
      }
      for (const points of [
        [[-24, -10], [-8, -4], [-20, 1]],
        [[24, -10], [8, -4], [20, 1]],
        [[0, -3], [-4, 5], [4, 5]],
        [[-23, 5], [-12, 12], [-9, 8], [-4, 14], [6, 14], [8, 9], [12, 12], [24, 5],
          [18, 17], [9, 21], [5, 18], [-3, 22], [-13, 19]]
      ]) {
        context.beginPath();
        context.moveTo(...points[0]);
        for (const point of points.slice(1)) {
          context.lineTo(...point);
        }
        context.closePath();
        context.fill();
      }
      context.restore();
    },

    __walk(plan, to, { thread = null, curve = null, string = null, pause = 0, speed = 0.14 } = {}) {
      const from = plan.point;
      const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
      if (distance > 0) {
        const start = plan.end + pause;
        plan.end = start + distance / speed;
        plan.steps.push({ from, to, start, end: plan.end, thread, curve, string });
        plan.point = to;
      }
    },

    __sag(from, to, hub, amount) {
      return [
        (from[0] + to[0]) * (1 - amount) / 2 + hub[0] * amount,
        (from[1] + to[1]) * (1 - amount) / 2 + hub[1] * amount
      ];
    },

    __along({ from, to, curve }, fraction) {
      const rest = 1 - fraction;
      if (curve) {
        return [
          rest ** 2 * from[0] + 2 * rest * fraction * curve[0] + fraction ** 2 * to[0],
          rest ** 2 * from[1] + 2 * rest * fraction * curve[1] + fraction ** 2 * to[1]
        ];
      }
      return [rest * from[0] + fraction * to[0], rest * from[1] + fraction * to[1]];
    },

    __heading({ from, to, curve }, fraction) {
      const a = curve ?? from;
      const b = curve ?? to;
      return Math.atan2(
        (1 - fraction) * (b[1] - from[1]) + fraction * (to[1] - a[1]),
        (1 - fraction) * (b[0] - from[0]) + fraction * (to[0] - a[0])
      );
    },

    __makeWeb() {
      const hub = [0.41, 0.34];
      const anchors = [[0.04, 0.12], [0.38, 0.035], [0.78, 0.06], [0.9, 0.35],
        [0.72, 0.62], [0.34, 0.67], [0.025, 0.48]];
      // Vertices next to the monitor edges can extend their spokes into short
      // anchor lines. The open rim is held by the frame between those ties.
      const tiedVertices = new Set([1, 2, 6]);
      const edgeAnchor = ([x, y]) => {
        const dx = x - hub[0];
        const dy = y - hub[1];
        const toSide = dx < 0 ? -x / dx : Infinity;
        const toTop = dy < 0 ? -y / dy : Infinity;
        return toSide < toTop ? [0, y + dy * toSide] : [x + dx * toTop, 0];
      };
      const build = { point: edgeAnchor(anchors[0]), end: 1.4, steps: [] };
      const inner = [];

      // Start on the edge of the screen and fasten the frame to both edges as it grows.
      this.__walk(build, anchors[0], { thread: 'frame' });
      for (let i = 1; i <= anchors.length; i++) {
        const index = i % anchors.length;
        const point = anchors[index];
        const curve = this.__sag(build.point, point, hub, 0.045);
        this.__walk(build, point, { thread: 'frame', curve, pause: 0.45 });
        if (tiedVertices.has(index)) {
          this.__walk(build, edgeAnchor(point), { thread: 'frame', pause: 0.35 });
          this.__walk(build, point, { pause: 0.5 });
        }
      }

      // Lay the spokes from the supported rim and travel along existing strands between them.
      for (let i = 0; i < anchors.length; i++) {
        this.__walk(build, hub, { thread: 'frame', pause: 0.55 });
        this.__walk(build, anchors[i]);
        const next = anchors[(i + 1) % anchors.length];
        this.__walk(build, next, { curve: this.__sag(anchors[i], next, hub, 0.045) });
      }

      // Weave inward with loose strands that bow between adjoining spokes.
      const turns = anchors.length * 5;
      for (let i = 0; i <= turns; i++) {
        const anchor = anchors[i % anchors.length];
        const radius = 0.87 - 0.68 * i / turns;
        const point = [
          hub[0] + (anchor[0] - hub[0]) * radius,
          hub[1] + (anchor[1] - hub[1]) * radius
        ];
        if (i >= anchors.length * 2 && i < anchors.length * 3) {
          inner.push(point);
        }
        this.__walk(build, point, {
          thread: i > 0 ? 'silk' : null,
          curve: i > 0 ? this.__sag(build.point, point, hub, 0.17) : null,
          pause: i % anchors.length === 0 ? 0.8 : 0
        });
      }
      this.__walk(build, hub);
      return { hub, anchors, inner, build, patrol: null, finished: null };
    },

    __webPaths(web, time) {
      const complete = time >= web.build.end;
      if (complete && web.finished) {
        return web.finished;
      }
      const paths = { frame: new window.Path2D(), silk: new window.Path2D() };
      for (const step of web.build.steps) {
        if (step.start >= time) {
          break;
        }
        if (!step.thread) {
          continue;
        }
        const path = paths[step.thread];
        const fraction = Math.min(1, (time - step.start) / (step.end - step.start));
        const [x, y] = this.__along(step, fraction);
        path.moveTo(...step.from);
        if (step.curve) {
          const cx = step.from[0] + (step.curve[0] - step.from[0]) * fraction;
          const cy = step.from[1] + (step.curve[1] - step.from[1]) * fraction;
          path.quadraticCurveTo(cx, cy, x, y);
        } else {
          path.lineTo(x, y);
        }
      }
      if (complete) {
        web.finished = paths;
      }
      return paths;
    },

    __makePatrol(web, time) {
      const { hub, anchors } = web;
      const plan = { point: hub, end: time + 2.5 + Math.random() * 4, steps: [] };
      const start = Math.floor(Math.random() * anchors.length);
      const direction = Math.random() < 0.5 ? 1 : -1;
      const stroll = { speed: 0.10, pause: 0.6 };
      let descended = false;
      let index = start;
      for (let i = 0; i < 4; i++) {
        index = (start + i * direction + anchors.length) % anchors.length;
        const point = anchors[index];
        this.__walk(plan, point, {
          ...stroll,
          curve: i ? this.__sag(plan.point, point, hub, 0.045) : null
        });
        if (!descended && point[1] > 0.55 && Math.random() < 0.48) {
          this.__walk(plan, [point[0], 0.97], { string: point, speed: 0.11, pause: 1.4 });
          this.__walk(plan, point, { string: point, speed: 0.085, pause: 2.7 });
          descended = true;
        }
      }
      const inward = index < anchors.length / 2 ? 1 : -1;
      for (let i = 0; i < 3; i++) {
        const point = web.inner[index + i * inward];
        this.__walk(plan, point, { ...stroll, curve: i ? this.__sag(plan.point, point, hub, 0.17) : null });
      }
      this.__walk(plan, hub, stroll);
      return plan;
    },

    __drawWeb(context, { width, height }, side, web, elapsed, still) {
      context.clearRect(0, 0, width, height);
      context.save();
      if (side === 'right') {
        context.translate(width, 0);
        context.scale(-1, 1);
      }
      const size = Math.min(width, height);
      const buildTime = still ? web.build.end : Math.min(elapsed, web.build.end);
      let plan = web.build;
      if (!still && elapsed >= plan.end) {
        if (!web.patrol || elapsed >= web.patrol.end) {
          web.patrol = this.__makePatrol(web, elapsed);
        }
        plan = web.patrol;
      }
      const index = still ? -1 : plan.steps.findIndex(step => elapsed < step.end);
      const nextStep = plan.steps[index];
      const moving = nextStep && elapsed >= nextStep.start;
      const progress = moving ? (elapsed - nextStep.start) / (nextStep.end - nextStep.start) : 0;
      const pose = nextStep ? this.__along(nextStep, progress) : web.hub;
      let direction = nextStep ? this.__heading(nextStep, progress) : 0;
      if (index > 0) {
        const previous = this.__heading(plan.steps[index - 1], 1);
        const turn = Math.min(1, Math.max(0, (elapsed - nextStep.start) / 0.45));
        const difference = Math.atan2(Math.sin(direction - previous), Math.cos(direction - previous));
        direction = previous + difference * turn;
      }

      const paths = this.__webPaths(web, buildTime);
      context.save();
      context.scale(size, size);
      context.strokeStyle = 'rgba(204, 219, 236, 0.58)';
      context.lineWidth = 0.9 / size;
      context.stroke(paths.frame);
      context.strokeStyle = 'rgba(204, 219, 236, 0.42)';
      context.lineWidth = 0.64 / size;
      context.stroke(paths.silk);
      if (nextStep?.string) {
        context.beginPath();
        context.moveTo(...nextStep.string);
        context.lineTo(...pose);
        context.stroke();
      }
      context.restore();

      const spiderSize = Math.max(4, size * 0.034);
      context.translate(pose[0] * size, pose[1] * size);
      context.rotate(direction);
      context.scale(spiderSize, spiderSize);
      this.__drawSpider(context, elapsed, moving);
      context.restore();
      return nextStep ? (moving ? Math.min(nextStep.end, elapsed + 0.065) : nextStep.start) : Infinity;
    },

    __drawSpider(context, elapsed, moving) {
      // Four pairs of legs radiate from the small front body, each with a knee and a foot.
      const legs = [
        [0.58, 1.03, 0.62, 1.55, 1.07],
        [0.44, 0.76, 0.93, 1.05, 1.65],
        [0.32, 0.12, 1.07, -0.41, 1.72],
        [0.22, -0.42, 0.85, -1.30, 1.27]
      ];
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.beginPath();
      for (const side of [-1, 1]) {
        legs.forEach(([hip, kx, ky, fx, fy], index) => {
          const phase = elapsed * 8.5 + index * 1.65 + (side < 0 ? Math.PI : 0);
          const stride = moving ? Math.sin(phase) * 0.26 : 0;
          const lift = moving ? Math.max(0, Math.cos(phase)) * 0.14 : 0;
          context.moveTo(hip, side * 0.16);
          context.lineTo(kx + stride * 0.45, side * (ky - lift * 0.35));
          context.lineTo(fx + stride, side * (fy - lift));
        });
      }
      context.strokeStyle = '#937765';
      context.lineWidth = 0.145;
      context.stroke();
      context.strokeStyle = '#21171a';
      context.lineWidth = 0.086;
      context.stroke();

      context.fillStyle = '#2c1f20';
      context.beginPath();
      context.ellipse(0.10, 0, 0.24, 0.12, 0, 0, Math.PI * 2);
      context.fill();

      // A round, patterned abdomen and a smaller cephalothorax leave a visible waist.
      const abdomen = context.createRadialGradient(-0.63, -0.24, 0.05, -0.55, 0, 0.72);
      abdomen.addColorStop(0, '#9a765c');
      abdomen.addColorStop(0.48, '#624636');
      abdomen.addColorStop(1, '#20171b');
      context.fillStyle = abdomen;
      context.beginPath();
      context.ellipse(-0.61, 0, 0.64, 0.55, 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(178, 133, 95, 0.62)';
      context.lineWidth = 0.06;
      for (const x of [-0.87, -0.68, -0.49]) {
        context.beginPath();
        context.moveTo(x + 0.10, -0.25);
        context.quadraticCurveTo(x - 0.10, 0, x + 0.10, 0.25);
        context.stroke();
      }

      const head = context.createRadialGradient(0.37, -0.10, 0.02, 0.45, 0, 0.37);
      head.addColorStop(0, '#755a49');
      head.addColorStop(1, '#20171a');
      context.fillStyle = head;
      context.beginPath();
      context.ellipse(0.45, 0, 0.35, 0.29, 0, 0, Math.PI * 2);
      context.fill();
    }
  }
});
