/* Clock.js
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
 * Generic ambient screen saver showing a clock, the date and optionally live
 * values from the {@link cv.data.Model}.
 *
 * Configuration ({@link #init}): `{ values: [ { address, label } ] }`
 */
qx.Class.define('cv.ui.screensaver.Clock', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  members: {
    __root: null,
    __timeEl: null,
    __dateEl: null,
    __clockTimer: null,
    __valueListeners: null,

    // overridden
    _createContent() {
      this.__valueListeners = [];

      const root = document.createElement('div');
      root.className = 'cv-screensaver-clock';

      const clock = document.createElement('div');
      clock.className = 'cv-screensaver-clock-face';
      const time = document.createElement('div');
      time.className = 'cv-screensaver-time';
      const date = document.createElement('div');
      date.className = 'cv-screensaver-date';
      clock.appendChild(time);
      clock.appendChild(date);
      root.appendChild(clock);

      const values = this.getConfig().values || [];
      if (values.length) {
        const list = document.createElement('ul');
        list.className = 'cv-screensaver-values';
        values.forEach((entry, index) => {
          if (!entry || !entry.address) {
            return;
          }
          const item = document.createElement('li');
          item.className = 'cv-screensaver-value';
          item.dataset.index = String(index);
          if (entry.label) {
            const label = document.createElement('span');
            label.className = 'cv-screensaver-label';
            label.textContent = entry.label;
            item.appendChild(label);
          }
          const value = document.createElement('span');
          value.className = 'cv-screensaver-value-text';
          value.dataset.address = entry.address;
          item.appendChild(value);
          list.appendChild(item);
        });
        root.appendChild(list);
      }

      const hint = document.createElement('div');
      hint.className = 'cv-screensaver-hint';
      hint.textContent = qx.locale.Manager.tr('Tap or press any key to wake up');
      root.appendChild(hint);

      this.__root = root;
      this.__timeEl = time;
      this.__dateEl = date;

      this._renderClock(new Date());
      this.__clockTimer = new qx.event.Timer(1000);
      this.__clockTimer.addListener('interval', () => this._renderClock(new Date()));
      this.__clockTimer.start();

      this.__subscribeValues();

      return root;
    },

    // overridden
    _onHide() {
      if (this.__clockTimer) {
        this.__clockTimer.stop();
        this.__clockTimer = null;
      }
      this.__unsubscribeValues();
      this.__root = null;
      this.__timeEl = null;
      this.__dateEl = null;
    },

    /**
     * @param index {Number} index of the value entry
     * @return {String|null} currently displayed text or null when not shown
     */
    getValueText(index) {
      if (!this.__root) {
        return null;
      }
      const element = this.__root.querySelector(
        '.cv-screensaver-value[data-index="' + index + '"] .cv-screensaver-value-text'
      );
      return element ? element.textContent : null;
    },

    /**
     * @param date {Date} the time to render
     */
    _renderClock(date) {
      if (this.__timeEl) {
        this.__timeEl.textContent = this._formatTime(date);
      }
      if (this.__dateEl) {
        this.__dateEl.textContent = this._formatDate(date);
      }
    },

    /**
     * @param index {Number} index of the value entry
     * @param state {variant} new value
     */
    _renderValue(index, state) {
      if (!this.__root) {
        return;
      }
      const element = this.__root.querySelector(
        '.cv-screensaver-value[data-index="' + index + '"] .cv-screensaver-value-text'
      );
      if (element) {
        element.textContent = state === undefined || state === null ? '' : String(state);
      }
    },

    /**
     * @param date {Date} date to format
     * @return {String} localized time (hours and minutes)
     */
    _formatTime(date) {
      try {
        const locale = qx.locale.Manager.getInstance().getLocale();
        const DateTimeFormat = window.Intl && window.Intl.DateTimeFormat;
        return new DateTimeFormat(locale || undefined, {
          hour: '2-digit',
          minute: '2-digit'
        }).format(date);
      } catch (e) {
        return ('0' + date.getHours()).slice(-2) + ':' + ('0' + date.getMinutes()).slice(-2);
      }
    },

    /**
     * @param date {Date} date to format
     * @return {String} localized date including weekday
     */
    _formatDate(date) {
      try {
        const locale = qx.locale.Manager.getInstance().getLocale();
        const DateTimeFormat = window.Intl && window.Intl.DateTimeFormat;
        return new DateTimeFormat(locale || undefined, {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        }).format(date);
      } catch (e) {
        return date.toDateString();
      }
    },

    /**
     * Subscribe to all configured addresses so the values update live.
     */
    __subscribeValues() {
      const values = this.getConfig().values || [];
      const model = cv.data.Model.getInstance();
      values.forEach((entry, index) => {
        if (!entry || !entry.address) {
          return;
        }
        const callback = (address, state) => this._renderValue(index, state);
        model.addUpdateListener(entry.address, callback, this);
        this.__valueListeners.push({ address: entry.address, callback });
        this._renderValue(index, model.getState(entry.address));
      });
    },

    /**
     * Remove all address subscriptions.
     */
    __unsubscribeValues() {
      if (this.__valueListeners && this.__valueListeners.length) {
        const model = cv.data.Model.getInstance();
        this.__valueListeners.forEach(listener => {
          model.removeUpdateListener(listener.address, listener.callback, this);
        });
      }
      this.__valueListeners = [];
    }
  }
});
