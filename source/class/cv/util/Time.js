/* Time.js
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
 * Shared date/time formatting helper.
 *
 * It reuses the bundled <code>strftime</code> implementation
 * (<code>libs/strftime.js</code>, exposed as <code>Date.prototype.strftime</code>)
 * that the {@link cv.plugins.Strftime} widget uses, so the format specifiers
 * (e.g. <code>%H:%M</code> without seconds or <code>%H:%M:%S</code> with
 * seconds) behave identically everywhere.
 *
 * @since 1.1.0
 */
qx.Class.define('cv.util.Time', {
  type: 'static',

  /*
  ******************************************************
    STATICS
  ******************************************************
  */
  statics: {
    /**
     * Format a date with a strftime pattern.
     *
     * @param date {Date|Number} the date to format
     * @param pattern {String} the strftime pattern, e.g. <code>%d.%m.%Y %H:%M</code>
     * @param locale {String?} optional strftime locale (e.g. <code>de</code>)
     * @return {String} the formatted date, or an empty string without a pattern
     */
    format(date, pattern, locale) {
      if (!date || !pattern) {
        return '';
      }
      const source = date instanceof Date ? date : new Date(date);
      // work on a copy: setting the locale must not affect the caller's Date
      const d = new Date(source.getTime());
      if (locale) {
        d.locale = locale;
      }
      return typeof d.strftime === 'function' ? d.strftime(pattern) : d.toString();
    },

    /**
     * Whether a strftime pattern renders seconds, i.e. the displayed value can
     * change every second. Patterns like <code>%H:%M</code> only change once per
     * minute, so they do not need a per-second refresh.
     *
     * @param pattern {String} the strftime pattern
     * @return {Boolean} true when the pattern shows seconds
     */
    hasSeconds(pattern) {
      if (!pattern) {
        return false;
      }
      // %S, %T, %r, %X, %c and %s all carry second granularity
      const secondSpecifiers = 'STrXcs';
      for (let i = 0; i < pattern.length; i++) {
        if (pattern[i] === '%' && i + 1 < pattern.length) {
          if (secondSpecifiers.indexOf(pattern[i + 1]) > -1) {
            return true;
          }
          // skip the specifier so an escaped "%%" does not leak into the next char
          i++;
        }
      }
      return false;
    },

    /**
     * Keep a DOM element updated with the current date/time.
     *
     * The refresh interval follows the pattern: formats that show seconds update
     * every second, all other formats only once per minute. The next update is
     * aligned to the next full second or minute, so the displayed value flips
     * exactly when the unit changes instead of drifting by the timer frequency.
     *
     * @param target {Element} element whose text content is replaced
     * @param pattern {String} the strftime pattern
     * @param locale {String?} optional strftime locale
     * @return {Function} stops the clock
     */
    startClock(target, pattern, locale) {
      const period = cv.util.Time.hasSeconds(pattern) ? 1000 : 60000;
      let timer = null;
      let stopped = false;

      const render = () => {
        target.textContent = cv.util.Time.format(new Date(), pattern, locale);
      };
      const schedule = () => {
        // align to the next full second/minute so the value flips on time
        const delay = period - (Date.now() % period) || period;
        timer = setTimeout(() => {
          if (stopped) {
            return;
          }
          render();
          schedule();
        }, delay);
      };

      render();
      schedule();

      return () => {
        stopped = true;
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
      };
    }
  }
});
