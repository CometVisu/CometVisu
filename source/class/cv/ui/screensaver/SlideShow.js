/* SlideShow.js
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
 * Slide show screen saver.
 *
 * Supports explicit URLs, administrator-defined server directories and
 * URLs that return text or JSON lists.
 *
 * @asset(screensaver/directory.php)
 */
qx.Class.define('cv.ui.screensaver.SlideShow', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  members: {
    __root: null,
    __front: null,
    __back: null,
    __timer: null,
    __images: null,
    __imageBase: null,
    __index: -1,
    __requests: null,
    __loading: false,
    __source: null,
    __objectUrls: null,

    // overridden
    _createContent() {
      const root = document.createElement('div');
      root.className = 'cv-screensaver-slideshow';
      if (this._isHardTransition()) {
        root.classList.add('hard');
      }

      // two layers allow soft (crossfade) transitions
      const front = document.createElement('img');
      front.className = 'cv-screensaver-slide';
      front.alt = '';
      const back = document.createElement('img');
      back.className = 'cv-screensaver-slide';
      back.alt = '';
      back.style.opacity = '0';
      root.appendChild(front);
      root.appendChild(back);

      this.__root = root;
      this.__front = front;
      this.__back = back;
      this.__images = [];
      this.__index = -1;
      this.__imageBase = null;

      this.__requests = new window.AbortController();
      this.__objectUrls = new Map();
      const explicit = this.__explicitImages();
      const config = this.getConfig();
      if (explicit.length === 1 && this.__getInterval() > 0) {
        this.__source = 'images';
      } else if (!explicit.length) {
        this.__source = config.directorySource ? 'directorySource' : config.listUrl ? 'listUrl' : null;
      }

      if (this.__source) {
        this.__startTimer();
        this._next();
      } else if (explicit.length) {
        this.__start(explicit);
      }
      return root;
    },

    // overridden
    _onHide() {
      if (this.__timer) {
        this.__timer.dispose();
        this.__timer = null;
      }
      this.__requests?.abort();
      for (const layer of [this.__front, this.__back]) {
        if (layer) {
          this.__releaseImage(layer);
          layer.removeAttribute('src');
        }
      }
      this.__requests = null;
      this.__objectUrls = null;
      this.__source = null;
      this.__loading = false;
      this.__root = null;
      this.__front = null;
      this.__back = null;
      this.__images = [];
      this.__index = -1;
      this.__imageBase = null;
    },

    /*
    -----------------------------------------------
      public helpers (also used by tests)
    -----------------------------------------------
    */

    /**
     * @return {Number} number of loaded images
     */
    getImageCount() {
      return this.__images ? this.__images.length : 0;
    },

    /**
     * @return {String|null} currently shown image URL
     */
    getCurrentImage() {
      if (this.__index < 0) {
        return this.__objectUrls?.get(this.__front) ?? null;
      }
      const url = this.__expandUrl(this.__images[this.__index]);
      return this.__imageBase ? new window.URL(url, this.__imageBase).href : url;
    },

    /**
     * @return {Boolean} true for a hard (instant) image change
     */
    _isHardTransition() {
      return String(this.getConfig().transition || '').toLowerCase() === 'hard';
    },

    /**
     * Advance to the next image.
     *
     * @return {Promise<void>} resolves after loading and displaying the image
     */
    next() {
      return this._next();
    },

    /**
     * @return {Number} configured slide interval in ms
     */
    _getDelayMs() {
      const interval = this.__getInterval();
      return (interval > 0 ? interval : 10) * 1000;
    },

    __getInterval() {
      const config = this.getConfig();
      const interval = parseFloat(config.interval ?? config.delay);
      return Number.isFinite(interval) ? interval : 0;
    },

    /*
    -----------------------------------------------
      internals
    -----------------------------------------------
    */

    /**
     * @return {Array<String>} explicitly configured images
     */
    __explicitImages() {
      const raw = this.getConfig().images;
      if (!raw) {
        return [];
      }
      if (Array.isArray(raw)) {
        return raw.slice();
      }
      return String(raw)
        .split(/[\s,]+/)
        .filter(Boolean);
    },

    __expandUrl(value) {
      return String(value)
        .replaceAll('{clientID}', () => encodeURIComponent(cv.Config.clientID ?? ''))
        .replaceAll('{width}', () => String(window.innerWidth))
        .replaceAll('{height}', () => String(window.innerHeight));
    },

    async __fetch(url) {
      const response = await window.fetch(url, { cache: 'no-store', signal: this.__requests.signal });
      if (!response.ok) {
        throw new Error('HTTP ' + response.status);
      }
      return response;
    },

    __releaseImage(layer) {
      const url = this.__objectUrls.get(layer);
      if (url) {
        window.URL.revokeObjectURL(url);
        this.__objectUrls.delete(layer);
      }
    },

    async __loadNext() {
      const root = this.__root;
      this.__loading = true;
      try {
        const config = this.getConfig();
        const source = this.__source;
        const directory = source === 'directorySource';
        const endpoint = directory ? 'resource/screensaver/directory.php?clientID={clientID}'
          : source === 'images' ? this.__explicitImages()[0] : config.listUrl;
        const url = new window.URL(this.__expandUrl(endpoint), document.baseURI);
        if (directory) {
          url.searchParams.set('source', config.directorySource);
        }
        const response = await this.__fetch(url.href);
        if (source === 'images') {
          const image = await response.blob();
          if (this.__root === root) {
            await this.__displayImage(window.URL.createObjectURL(image), true);
          }
          return;
        }

        const contentType = response.headers.get('Content-Type') || '';
        if (/^image\//i.test(contentType)) {
          throw new Error('Expected an image URL list');
        }
        const body = (await response.text()).trim();
        const page = /\bjson\b/i.test(contentType) || /^[\[{]/.test(body)
          ? JSON.parse(body)
          : body.split(/\r?\n/).map(line => line.trim());
        if (this.__root !== root) {
          return;
        }
        const list = Array.isArray(page) ? page : page?.images;
        if (!Array.isArray(list)) {
          throw new Error('Expected an array of image URLs');
        }
        const base = response.url || url.href;
        const images = list.filter(name => typeof name === 'string' && name.trim() &&
          window.URL.canParse(this.__expandUrl(name), base)
        );
        if (images.length) {
          this.__images = this._shuffle(images);
          this.__imageBase = base;
          this.__index = 0;
          await this.__displayImage(this.getCurrentImage());
        }
      } catch (err) {
        if (this.__root === root) {
          this.warn('Could not load slide show images: ' + err);
        }
      } finally {
        if (this.__root === root) {
          this.__loading = false;
          this.__timer.restart();
        }
      }
    },

    /**
     * @param images {Array<String>} image URLs
     */
    __start(images) {
      const list = this._shuffle(images || []);
      if (!list.length || !this.__front) {
        return;
      }
      this.__images = list;
      this.__index = 0;
      this.__front.src = this.getCurrentImage();
      this.__front.style.opacity = '1';
      if (this.__back) {
        this.__back.style.opacity = '0';
      }
      if (list.length > 1) {
        this.__startTimer();
      }
    },

    __startTimer() {
      this.__timer = new qx.event.Timer(this._getDelayMs());
      this.__timer.addListener('interval', this._next, this);
      this.__timer.start();
    },

    /**
     * @param images {Array<String>} image URLs
     * @return {Array<String>} shuffled copy (or a copy when shuffle is off)
     */
    _shuffle(images) {
      const list = images.slice();
      const shuffle = this.getConfig().shuffle;
      if (shuffle === false || shuffle === 'false') {
        return list;
      }
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = list[i];
        list[i] = list[j];
        list[j] = tmp;
      }
      return list;
    },

    /**
     * Change to the next image.
     */
    async _next() {
      if (!this.__root || this.__loading) {
        return;
      }
      const paginate = this.__source === 'listUrl' && [true, 'true'].includes(this.getConfig().paginate);
      if (this.__source && (!this.__images.length ||
          (paginate && this.__index === this.__images.length - 1))) {
        await this.__loadNext();
        return;
      }
      if (this.__images.length) {
        const root = this.__root;
        this.__index = (this.__index + 1) % this.__images.length;
        this.__loading = paginate;
        try {
          await this.__displayImage(this.getCurrentImage());
        } finally {
          if (paginate && this.__root === root) {
            this.__loading = false;
            this.__timer.restart();
          }
        }
      }
    },

    async __displayImage(src, direct = false) {
      const root = this.__root;
      const incoming = this.__back;
      const outgoing = this.__front;
      this.__releaseImage(incoming);
      if (direct) {
        this.__objectUrls.set(incoming, src);
      }
      incoming.src = src;

      try {
        if (typeof incoming.decode === 'function') {
          await incoming.decode();
        }
      } catch (err) {
        if (direct) {
          if (this.__root === root) {
            this.__releaseImage(incoming);
            incoming.removeAttribute('src');
          }
          throw err;
        }
      }

      if (this.__root === root && this.__back === incoming && incoming.getAttribute('src') === src) {
        incoming.style.opacity = '1';
        outgoing.style.opacity = '0';
        this.__front = incoming;
        this.__back = outgoing;
      }
    }
  }
});
