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
 * Configuration ({@link #init}): reading addresses and an optional value template.
 */
qx.Class.define('cv.ui.screensaver.Clock', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  members: {
    __timeEl: null,
    __dateEl: null,
    __clockTimer: null,
    __valueListeners: null,
    __valueNodes: null,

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

      const { values, valueTemplate } = this.getConfig();
      const entries = values || [];
      this.__valueNodes = entries.map(() => []);
      if (valueTemplate) {
        const content = document.createElement('div');
        content.className = 'cv-screensaver-values-template';
        const indexes = new Map(entries.map((entry, index) => [entry?.label, index]));
        let offset = 0;
        for (const match of valueTemplate.matchAll(/\$\{([^{}]+)\}/g)) {
          content.append(valueTemplate.slice(offset, match.index));
          const index = indexes.get(match[1]);
          if (index !== undefined) {
            const value = document.createElement('span');
            this.__valueNodes[index].push(value);
            content.appendChild(value);
          }
          offset = match.index + match[0].length;
        }
        content.append(valueTemplate.slice(offset));
        const container = document.createElement('div');
        container.className = 'cv-screensaver-values';
        container.appendChild(content);
        root.appendChild(container);
      } else if (entries.length) {
        const list = document.createElement('ul');
        list.className = 'cv-screensaver-values';
        entries.forEach((entry, index) => {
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
          this.__valueNodes[index].push(value);
          item.appendChild(value);
          list.appendChild(item);
        });
        root.appendChild(list);
      }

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
      this.__valueNodes = null;
      this.__timeEl = null;
      this.__dateEl = null;
    },

    /**
     * @param index {Number} index of the value entry
     * @return {String|null} currently displayed text or null when not shown
     */
    getValueText(index) {
      return this.__valueNodes?.[index]?.[0]?.textContent ?? null;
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
      const nodes = this.__valueNodes?.[index];
      if (!nodes?.length) {
        return;
      }
      const entry = this.getConfig().values[index];
      const value = state !== null && state !== undefined && entry.transform ? cv.Transform.decode(entry, state) : state;
      for (const node of nodes) {
        node.textContent = String(value ?? '');
      }
    },

    /**
     * @param date {Date} date to format
     * @return {String} localized time (hours and minutes)
     */
    _formatTime(date) {
      try {
        const locale = qx.locale.Manager.getInstance().getLocale()?.replace(/_/g, '-');
        return new window.Intl.DateTimeFormat(locale || undefined, {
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
        const locale = qx.locale.Manager.getInstance().getLocale()?.replace(/_/g, '-');
        return new window.Intl.DateTimeFormat(locale || undefined, {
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
        model.addUpdateListener(entry.address, callback, this, entry.backend);
        this.__valueListeners.push({ address: entry.address, backend: entry.backend, callback });
        this._renderValue(index, model.getState(entry.address, entry.backend));
      });
    },

    /**
     * Remove all address subscriptions.
     */
    __unsubscribeValues() {
      if (this.__valueListeners && this.__valueListeners.length) {
        const model = cv.data.Model.getInstance();
        this.__valueListeners.forEach(listener => {
          model.removeUpdateListener(listener.address, listener.callback, this, listener.backend);
        });
      }
      this.__valueListeners = [];
    }
  }
});
