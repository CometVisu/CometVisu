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
    }
  }
});
