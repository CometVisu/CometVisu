/* Fireworks.js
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
 * Fireworks over a dimmed view of the visu. The canvas is translucent and
 * briefly lets more of the view show through near each burst.
 *
 * Options: `countdown` (true for ten seconds or a custom number of seconds)
 * and `message` (optional greeting displayed when the fireworks begin).
 */
qx.Class.define('cv.ui.screensaver.Fireworks', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  members: {
    __frame: null,

    _createContent() {
      this.hide();
      const root = document.createElement('div');
      root.className = 'cv-screensaver-fireworks';
      const canvas = document.createElement('canvas');
      canvas.className = 'cv-screensaver-fireworks-sky';
      canvas.setAttribute('aria-hidden', 'true');
      root.appendChild(canvas);

      const { countdown, message } = this.getConfig();
      const seconds = countdown === true || countdown === 'true' ? 10 : Number(countdown);
      const duration = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
      const counter = document.createElement('div');
      counter.className = 'cv-screensaver-fireworks-countdown';
      root.appendChild(counter);

      const greeting = document.createElement('div');
      greeting.className = 'cv-screensaver-fireworks-message';
      greeting.textContent = message == null ? '' : String(message);
      root.appendChild(greeting);

      const updateText = remaining => {
        counter.hidden = remaining === 0;
        const text = remaining ? String(remaining) : '';
        if (counter.textContent !== text) {
          counter.textContent = text;
        }
        greeting.hidden = remaining > 0 || !greeting.textContent;
      };
      let remaining = duration;
      updateText(remaining);

      const context = canvas.getContext('2d');
      const animate = context && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      root.classList.toggle('is-static', !animate);

      const start = performance.now() + duration * 1000;
      const display = { rockets: [], bursts: [], nextLaunch: 0 };
      const frame = now => {
        this.__frame = null;
        const elapsed = (now - start) / 1000;
        const nextCount = Math.max(0, Math.ceil(-elapsed));
        if (nextCount !== remaining) {
          remaining = nextCount;
          updateText(remaining);
        }
        if (animate) {
          this.__drawSky(canvas, context, display, elapsed);
        }
        if (animate || remaining > 0) {
          this.__frame = window.requestAnimationFrame(frame);
        }
      };
      if (animate || duration > 0) {
        this.__frame = window.requestAnimationFrame(frame);
      }
      return root;
    },

    _onHide() {
      if (this.__frame !== null) {
        window.cancelAnimationFrame(this.__frame);
        this.__frame = null;
      }
    },

    __drawSky(canvas, context, display, elapsed) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) {
        return;
      }
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * scale);
      const pixelHeight = Math.round(height * scale);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
      context.globalCompositeOperation = 'source-over';
      context.clearRect(0, 0, width, height);
      context.fillStyle = 'rgba(0, 0, 0, 0.94)';
      context.fillRect(0, 0, width, height);
      if (elapsed < 0) {
        return;
      }

      if (elapsed >= display.nextLaunch) {
        const x = 0.15 + Math.random() * 0.7;
        display.rockets.push({
          origin: x,
          x: Math.max(0.1, Math.min(0.9, x + (Math.random() - 0.5) * 0.35)),
          y: 0.15 + Math.random() * 0.45,
          hue: Math.floor(Math.random() * 360),
          start: elapsed,
          flight: 0.95 + Math.random() * 0.55
        });
        display.nextLaunch = elapsed + 0.23 + Math.random() * 0.36;
      }

      display.rockets = display.rockets.filter(rocket => {
        const burstTime = rocket.start + rocket.flight;
        if (elapsed < burstTime) {
          return true;
        }
        if (elapsed - burstTime < 2.4) {
          display.bursts.push(this.__makeBurst(rocket, burstTime));
        }
        return false;
      });
      display.bursts = display.bursts.filter(burst => elapsed - burst.start < 2.4);

      const size = Math.min(width, height);
      // Cut soft holes through the dark layer before painting the sparks.
      context.globalCompositeOperation = 'destination-out';
      for (const burst of display.bursts) {
        const age = elapsed - burst.start;
        const strength = 0.95 * Math.exp(-age * 1.65);
        const x = burst.x * width;
        const y = burst.y * height;
        this.__glow(context, x, y, size * (0.31 + 0.10 * age), 'rgba(0, 0, 0, ' + strength + ')');
      }

      context.globalCompositeOperation = 'lighter';
      for (const rocket of display.rockets) {
        this.__drawRocket(context, rocket, elapsed, width, height, size);
      }
      for (const burst of display.bursts) {
        this.__drawBurst(context, burst, elapsed, width, height, size);
      }
    },

    __rocketPosition(rocket, progress, width, height) {
      const rise = 1 - (1 - progress) ** 1.6;
      return [
        (rocket.origin + (rocket.x - rocket.origin) * progress) * width,
        (1.02 - (1.02 - rocket.y) * rise) * height
      ];
    },

    __drawRocket(context, rocket, elapsed, width, height, size) {
      const progress = (elapsed - rocket.start) / rocket.flight;
      for (let i = 9; i >= 0; i--) {
        const [x, y] = this.__rocketPosition(rocket, Math.max(0, progress - i * 0.019), width, height);
        context.fillStyle = 'rgba(255, 195, 115, ' + (1 - i / 10) + ')';
        context.beginPath();
        context.arc(x, y, Math.max(0.8, size * (0.004 - i * 0.00034)), 0, Math.PI * 2);
        context.fill();
      }
      const [x, y] = this.__rocketPosition(rocket, progress, width, height);
      this.__glow(context, x, y, size * 0.04, 'rgba(255, 220, 150, 0.35)');
    },

    __makeBurst(rocket, start) {
      const count = 54 + Math.floor(Math.random() * 24);
      const sparks = Array.from({ length: count }, (_, index) => {
        const angle = ((index + Math.random()) / count) * Math.PI * 2;
        const speed = 0.12 + Math.random() * 0.29;
        return {
          x: Math.cos(angle) * speed,
          y: Math.sin(angle) * speed,
          hue: rocket.hue + Math.random() * 32 - 16,
          life: 0.95 + Math.random() * 1.45
        };
      });
      return { x: rocket.x, y: rocket.y, hue: rocket.hue, start, sparks };
    },

    __drawBurst(context, burst, elapsed, width, height, size) {
      const age = elapsed - burst.start;
      const x = burst.x * width;
      const y = burst.y * height;
      this.__glow(context, x, y, size * 0.20, `hsla(${burst.hue}, 95%, 65%, ${0.55 * Math.exp(-age * 4)})`);

      const trailAge = Math.max(0, age - 0.065);
      const distance = (1 - Math.exp(-1.6 * age)) / 1.6;
      const trailDistance = (1 - Math.exp(-1.6 * trailAge)) / 1.6;
      const fall = age * age * size * 0.055;
      const trailFall = trailAge * trailAge * size * 0.055;
      context.lineCap = 'round';
      context.lineWidth = Math.max(1, size * 0.0025);
      for (const spark of burst.sparks) {
        if (age >= spark.life) {
          continue;
        }
        const alpha = (1 - age / spark.life) ** 1.3;
        context.strokeStyle = `hsla(${spark.hue}, 100%, 73%, ${alpha})`;
        context.beginPath();
        context.moveTo(x + spark.x * size * trailDistance, y + spark.y * size * trailDistance + trailFall);
        context.lineTo(x + spark.x * size * distance, y + spark.y * size * distance + fall);
        context.stroke();
      }
    },

    __glow(context, x, y, radius, color) {
      const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, 'transparent');
      context.fillStyle = gradient;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }
});
