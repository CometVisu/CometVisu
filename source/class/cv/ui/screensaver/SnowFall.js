/* SnowFall.js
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
 * Snow falling over the live visu. Rendered surfaces supply ledges for the
 * snow, while the canvas keeps flakes and drifts out of the page layout.
 */
qx.Class.define('cv.ui.screensaver.SnowFall', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  statics: {
    FLAKE_OPACITIES: [0.45, 0.65, 0.85],
    MAX_DRIFT_DEPTH: 30
  },

  members: {
    __frame: null,

    _createContent() {
      this.hide();
      const root = document.createElement('div');
      root.className = 'cv-screensaver-snowfall';
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      root.appendChild(canvas);

      const context = canvas.getContext('2d');
      if (!context) {
        return root;
      }
      const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const scene = { ledges: [], byElement: new Map(), flakes: [], spawn: 0, time: 0, nextRelease: 0 };
      let previousTime;
      let nextScan = 0;
      const frame = now => {
        this.__frame = null;
        if (previousTime !== undefined && now - previousTime < 50) {
          this.__frame = window.requestAnimationFrame(frame);
          return;
        }
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (width && height) {
          const scale = Math.min(window.devicePixelRatio || 1, 1.5);
          const resized = canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale);
          if (resized) {
            canvas.width = Math.round(width * scale);
            canvas.height = Math.round(height * scale);
          }
          if (resized || now >= nextScan) {
            this.__collectLedges(canvas, scene);
            nextScan = now + 650;
          }
          if (still) {
            for (const { snow } of scene.ledges) {
              for (let i = 0; i < snow.length; i++) {
                snow[i] = Math.min(i, snow.length - i - 1) < 2 ? 6 : 2;
              }
            }
          } else {
            if (previousTime === undefined) {
              for (let i = 0; i < Math.min(120, Math.ceil(width * height / 4600)); i++) {
                scene.flakes.push(this.__makeFlake(width, Math.random() * height));
              }
            }
            const elapsed = Math.min(0.1, (now - (previousTime ?? now)) / 1000);
            this._advance(scene, width, height, elapsed);
          }
          context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
          this.__paint(context, scene, width, height);
          previousTime = now;
        }
        if (!still || previousTime === undefined) {
          this.__frame = window.requestAnimationFrame(frame);
        }
      };
      this.__frame = window.requestAnimationFrame(frame);
      return root;
    },

    _onHide() {
      if (this.__frame !== null) {
        window.cancelAnimationFrame(this.__frame);
        this.__frame = null;
      }
    },

    __collectLedges(canvas, scene) {
      const viewport = canvas.getBoundingClientRect();
      const clips = new Map([[document.body, viewport]]);
      const byElement = new Map();
      const ledges = [];
      const seen = new Set();

      const addLedge = (element, side, left, right, y) => {
        const width = right - left;
        if (width < 12 || y <= 1 || y > viewport.height) {
          return;
        }
        const key = [left, right, y].map(Math.round).join('/');
        if (seen.has(key)) {
          return;
        }
        seen.add(key);

        const previous = scene.byElement.get(element)?.[side];
        const bins = Math.ceil(width / 9);
        const snow = previous?.snow.length === bins ? previous.snow : new Float32Array(bins);
        let releaseAt = null;
        if (element !== canvas) {
          releaseAt = previous?.releaseAt.length === bins ? previous.releaseAt : new Float64Array(bins);
        }
        if (previous && previous.snow !== snow) {
          for (let i = 0; i < bins; i++) {
            const oldBin = Math.floor(i * previous.snow.length / bins);
            snow[i] = previous.snow[oldBin];
            if (releaseAt) {
              releaseAt[i] = previous.releaseAt[oldBin];
            }
          }
        }
        const ledge = { left, right, y, snow, releaseAt };
        if (!byElement.has(element)) {
          byElement.set(element, []);
        }
        byElement.get(element)[side] = ledge;
        ledges.push(ledge);
      };

      for (const element of document.body.querySelectorAll(
        'div, section, article, header, footer, nav, aside, main, summary, button, hr, ' +
          '[role="separator"], cv-tile, cv-group, cv-widget, cv-energy'
      )) {
        if (element === canvas.parentElement || element.closest('.cv-screensaver-overlay')) {
          continue;
        }
        const rect = element.getBoundingClientRect();
        if (rect.right <= viewport.left || rect.left >= viewport.right || rect.bottom < viewport.top ||
            rect.top > viewport.bottom || rect.width < 12) {
          continue;
        }
        const style = window.getComputedStyle(element);
        if (style.visibility !== 'visible' || style.opacity === '0' ||
            element.checkVisibility?.({ opacityProperty: true }) === false) {
          continue;
        }
        const top = parseFloat(style.borderTopWidth) > 0 || style.backgroundImage !== 'none' ||
          !['transparent', 'rgba(0, 0, 0, 0)'].includes(style.backgroundColor) ||
          element.matches('hr, [role="separator"]');
        const bottom = parseFloat(style.borderBottomWidth) > 0;
        if (!top && !bottom) {
          continue;
        }

        const clip = this.__getClip(element.parentElement, clips);
        const left = Math.max(rect.left, clip.left) - viewport.left;
        const right = Math.min(rect.right, clip.right) - viewport.left;
        if (top && rect.top >= clip.top && rect.top < clip.bottom) {
          addLedge(element, 0, left, right, rect.top - viewport.top);
        }
        if (bottom && rect.bottom > clip.top && rect.bottom <= clip.bottom) {
          addLedge(element, 1, left, right, rect.bottom - viewport.top);
        }
      }
      addLedge(canvas, 0, 0, viewport.width, viewport.height);
      scene.ledges = ledges.sort((a, b) => a.y - b.y);
      scene.byElement = byElement;
      scene.driftPath = null;
    },

    __getClip(element, clips) {
      if (clips.has(element)) {
        return clips.get(element);
      }
      const parent = this.__getClip(element.parentElement, clips);
      const style = window.getComputedStyle(element);
      const clipX = style.overflowX !== 'visible';
      const clipY = style.overflowY !== 'visible';
      if (!clipX && !clipY) {
        clips.set(element, parent);
        return parent;
      }
      const bounds = element.getBoundingClientRect();
      const clip = {
        left: clipX ? Math.max(parent.left, bounds.left) : parent.left,
        right: clipX ? Math.min(parent.right, bounds.right) : parent.right,
        top: clipY ? Math.max(parent.top, bounds.top) : parent.top,
        bottom: clipY ? Math.min(parent.bottom, bounds.bottom) : parent.bottom
      };
      clips.set(element, clip);
      return clip;
    },

    __makeFlake(width, y = -4) {
      const radius = 0.65 + Math.random() * 2.2;
      const layers = cv.ui.screensaver.SnowFall.FLAKE_OPACITIES;
      return {
        x: Math.random() * width,
        y,
        radius,
        speed: 20 + radius * 13 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
        opacity: layers[Math.floor(Math.random() * layers.length)]
      };
    },

    _advance(scene, width, height, elapsed) {
      scene.time += elapsed;
      scene.spawn += Math.min(55, Math.max(16, width / 11)) * elapsed;
      while (scene.spawn >= 1 && scene.flakes.length < 360) {
        scene.flakes.push(this.__makeFlake(width));
        scene.spawn--;
      }
      scene.spawn %= 1;

      scene.flakes = scene.flakes.filter(flake => {
        let before = flake.y + flake.radius;
        flake.phase += elapsed * 1.25;
        flake.x += (4 + Math.sin(flake.phase) * 13) * elapsed;
        if (flake.mass) {
          flake.speed = Math.min(230, flake.speed + 150 * elapsed);
        }
        flake.y += flake.speed * elapsed;
        for (const ledge of scene.ledges) {
          const after = flake.y + flake.radius;
          if (ledge.y - cv.ui.screensaver.SnowFall.MAX_DRIFT_DEPTH > after) {
            break;
          }
          if (flake.x < ledge.left || flake.x >= ledge.right || before > ledge.y) {
            continue;
          }
          const { snow, releaseAt } = ledge;
          if (flake.passed === snow) {
            continue;
          }
          const binWidth = (ledge.right - ledge.left) / snow.length;
          const bin = Math.floor((flake.x - ledge.left) / binWidth);
          const surface = ledge.y - Math.min(snow[bin], cv.ui.screensaver.SnowFall.MAX_DRIFT_DEPTH);
          if (before <= surface && after >= surface) {
            if (flake.mass) {
              if (this.__landClump(flake, ledge, bin, scene)) {
                return false;
              }
              flake.passed = snow;
              flake.radius = this.__clumpRadius(flake.mass);
              before = surface;
              continue;
            }
            if (releaseAt && Math.random() < 0.22 + 0.22 * snow[bin] / this.__capacity(bin, snow.length)) {
              flake.passed = snow;
              continue;
            }
            // Spread the flake's area across the ledge instead of adding a fixed depth.
            const depth = 1.65 * flake.radius ** 2 / binWidth;
            for (let i = Math.max(0, bin - 1); i <= Math.min(bin + 1, snow.length - 1); i++) {
              const capacity = this.__capacity(i, snow.length);
              const share = i === bin ? 1 : 0.35;
              this.__deposit(ledge, i, depth * share * (capacity === 25 ? 1.8 : 1), scene);
            }
            return false;
          }
        }
        return flake.y - flake.radius < height && flake.x > -8 && flake.x < width + 8;
      });
      this.__releaseSnow(scene);
    },

    __capacity(bin, count) {
      return Math.min(bin, count - bin - 1) < 2 ? 25 : 11;
    },

    __deposit({ snow, releaseAt }, bin, amount, scene, whole = false) {
      const capacity = this.__capacity(bin, snow.length);
      const deposited = whole ? amount : Math.min(amount, Math.max(0, capacity - snow[bin]));
      snow[bin] += deposited;
      if (deposited > 0) {
        scene.driftPath = null;
      }
      if (releaseAt && snow[bin] >= capacity && releaseAt[bin] === 0) {
        releaseAt[bin] = scene.time + 8 + Math.random() * 8;
      }
    },

    __clumpRadius(mass) {
      return Math.min(16, 2.4 * Math.sqrt(mass));
    },

    __landClump(clump, ledge, bin, scene) {
      const { left, right, snow, releaseAt } = ledge;
      const binWidth = (right - left) / snow.length;
      const from = Math.max(left, clump.x - clump.radius * 1.2);
      const to = Math.min(right, clump.x + clump.radius * 1.2);
      const first = Math.floor((from - left) / binWidth);
      const last = Math.min(snow.length - 1, Math.ceil((to - left) / binWidth) - 1);
      // Only snow under the clump can be carried off, even on a continuous drift.
      if (releaseAt && snow[bin] > 0) {
        const chance = Math.min(0.7, 0.12 + clump.mass / 30 + snow[bin] / 50);
        if (Math.random() < chance) {
          for (let i = first; i <= last; i++) {
            clump.mass += snow[i];
            snow[i] = 0;
            releaseAt[i] = 0;
          }
          scene.driftPath = null;
          return false;
        }
      }

      for (let i = first; i <= last; i++) {
        const start = left + i * binWidth;
        const overlap = Math.min(to, start + binWidth) - Math.max(from, start);
        this.__deposit(ledge, i, clump.mass * overlap / (to - from), scene, true);
      }
      return true;
    },

    __releaseSnow(scene) {
      if (scene.time < (scene.nextRelease ?? 0) || scene.flakes.length >= 430) {
        return;
      }

      // Release one ready drift at a time, starting with the oldest.
      let dueLedge;
      let dueBin;
      let earliest = scene.time;
      for (const ledge of scene.ledges) {
        const { releaseAt } = ledge;
        if (releaseAt) {
          for (let i = 0; i < releaseAt.length; i++) {
            if (releaseAt[i] > 0 && releaseAt[i] <= earliest) {
              earliest = releaseAt[i];
              dueLedge = ledge;
              dueBin = i;
            }
          }
        }
      }
      if (!dueLedge) {
        return;
      }

      const { left, right, y, snow, releaseAt } = dueLedge;
      const binWidth = (right - left) / snow.length;
      const mass = snow[dueBin] * 0.72;
      const radius = this.__clumpRadius(mass);
      const startY = y - Math.min(snow[dueBin], cv.ui.screensaver.SnowFall.MAX_DRIFT_DEPTH) - radius * 0.5;
      snow[dueBin] -= mass;
      releaseAt[dueBin] = 0;
      scene.driftPath = null;
      scene.nextRelease = scene.time + 12 + Math.random() * 8;
      scene.flakes.push({
        x: left + (dueBin + 0.5) * binWidth,
        y: startY,
        mass,
        radius,
        speed: 58,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.96,
        passed: snow
      });
    },

    __driftPath(ledges) {
      const path = new window.Path2D();
      for (const { left, right, y, snow } of ledges) {
        if (!snow.some(depth => depth > 0)) {
          continue;
        }
        const step = (right - left) / snow.length;
        let x = left;
        let top = y;
        path.moveTo(x, top);
        for (let i = 0; i < snow.length; i++) {
          const depth = ((snow[i - 1] ?? snow[i]) + 2 * snow[i] + (snow[i + 1] ?? snow[i])) / 4;
          const nextX = left + (i + 0.5) * step;
          const nextTop = y - Math.min(depth, cv.ui.screensaver.SnowFall.MAX_DRIFT_DEPTH);
          const handle = (nextX - x) * 0.45;
          path.bezierCurveTo(x + handle, top, nextX - handle, nextTop, nextX, nextTop);
          x = nextX;
          top = nextTop;
        }
        path.bezierCurveTo(x + step * 0.25, top, right, y, right, y);
        path.closePath();
      }
      return path;
    },

    __paint(context, scene, width, height) {
      context.clearRect(0, 0, width, height);
      context.fillStyle = 'rgba(239, 248, 255, 0.94)';
      scene.driftPath ??= this.__driftPath(scene.ledges);
      context.fill(scene.driftPath);

      context.fillStyle = '#f5fbff';
      for (const layer of cv.ui.screensaver.SnowFall.FLAKE_OPACITIES) {
        context.globalAlpha = layer;
        context.beginPath();
        for (const { x, y, radius, opacity, mass } of scene.flakes) {
          if (!mass && opacity === layer) {
            context.moveTo(x + radius, y);
            context.arc(x, y, radius, 0, Math.PI * 2);
          }
        }
        context.fill();
      }

      context.globalAlpha = 0.96;
      context.beginPath();
      for (const { x, y, radius, mass, phase } of scene.flakes) {
        if (!mass) {
          continue;
        }
        context.moveTo(x + radius * 1.2 * Math.cos(phase), y + radius * 1.2 * Math.sin(phase));
        context.ellipse(x, y, radius * 1.2, radius * 0.87, phase, 0, Math.PI * 2);
        context.moveTo(x + radius * 1.04, y - radius * 0.26);
        context.arc(x + radius * 0.48, y - radius * 0.26, radius * 0.56, 0, Math.PI * 2);
      }
      context.fill();
      context.globalAlpha = 1;
    }
  }
});
