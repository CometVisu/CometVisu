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
 * Configuration (`screensaver_options`):
 * - `directory`  image directory (all images are shown in random order)
 * - `manifest`   file inside the directory that lists the images
 *                (default `slides.json`; may be JSON array or `{ "images": [] }`)
 * - `images`     explicit comma/space separated image URLs (alternative to
 *                `directory`, useful without directory listing support)
 * - `delay`      seconds between image changes (default 10)
 * - `transition` `soft` (crossfade, default) or `hard` (instant change)
 * - `shuffle`    `true`/`false` (default `true`)
 *
 * When only `directory` is configured the saver first tries the manifest and
 * then a server directory listing (e.g. Apache/nginx autoindex).
 */
qx.Class.define('cv.ui.screensaver.SlideShow', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  members: {
    __root: null,
    __front: null,
    __back: null,
    __timer: null,
    __images: null,
    __index: -1,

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

      const explicit = this.__explicitImages();
      if (explicit.length) {
        this.__start(explicit);
      } else {
        this._discoverImages()
          .then(images => {
            if (this.__root) {
              this.__start(images);
            }
          })
          .catch(err => this.warn('Could not load slide show images: ' + err));
      }
      return root;
    },

    // overridden
    _onHide() {
      if (this.__timer) {
        this.__timer.stop();
        this.__timer = null;
      }
      if (this.__front) {
        this.__front.src = '';
      }
      if (this.__back) {
        this.__back.src = '';
      }
      this.__root = null;
      this.__front = null;
      this.__back = null;
      this.__images = [];
      this.__index = -1;
    },

    // overridden: full screen images change constantly, no pixel shifting
    getBurnInTarget() {
      return null;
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
      return this.__images && this.__index >= 0 ? this.__images[this.__index] : null;
    },

    /**
     * @return {Boolean} true for a hard (instant) image change
     */
    _isHardTransition() {
      return String(this.getConfig().transition || '').toLowerCase() === 'hard';
    },

    /**
     * Advance to the next image.
     */
    next() {
      this._next();
    },

    /**
     * @return {Number} configured delay in ms
     */
    _getDelayMs() {
      const delay = parseFloat(this.getConfig().delay);
      return (isNaN(delay) || delay <= 0 ? 10 : delay) * 1000;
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

    /**
     * Discover the images to show.
     *
     * @return {Promise<Array<String>>} image URLs
     */
    _discoverImages() {
      const config = this.getConfig();
      const directory = config.directory;
      if (!directory) {
        return Promise.resolve([]);
      }
      const base = String(directory).replace(/\/+$/, '');
      const manifest = config.manifest || 'slides.json';
      return this._fetchManifest(base + '/' + manifest, base).catch(() =>
        this._parseDirectoryListing(base + '/')
      );
    },

    /**
     * @param url {String} manifest URL
     * @param base {String} image directory
     * @return {Promise<Array<String>>} image URLs
     */
    _fetchManifest(url, base) {
      return window
        .fetch(url, { cache: 'no-cache' })
        .then(response => {
          if (!response.ok) {
            throw new Error('manifest HTTP ' + response.status);
          }
          return response.json();
        })
        .then(json => {
          let list = [];
          if (Array.isArray(json)) {
            list = json;
          } else if (json && Array.isArray(json.images)) {
            list = json.images;
          }
          return list.map(name => {
            const value = String(name);
            if (/^(https?:)?\/\//.test(value) || value.charAt(0) === '/') {
              return value;
            }
            return base + '/' + value.replace(/^\.?\//, '');
          });
        });
    },

    /**
     * Best effort fallback: parse a server generated directory listing.
     *
     * @param url {String} directory URL
     * @return {Promise<Array<String>>} image URLs
     */
    _parseDirectoryListing(url) {
      return window
        .fetch(url, { cache: 'no-cache' })
        .then(response => {
          if (!response.ok) {
            throw new Error('directory HTTP ' + response.status);
          }
          return response.text();
        })
        .then(html => {
          const parser = new window.DOMParser();
          const doc = parser.parseFromString(html, 'text/html');
          const images = [];
          doc.querySelectorAll('a[href]').forEach(anchor => {
            const href = anchor.getAttribute('href');
            if (/\.(jpe?g|png|gif|webp|avif|bmp|svg)(\?.*)?$/i.test(href)) {
              images.push(new window.URL(href, new window.URL(url, window.location.href)).href);
            }
          });
          return images;
        });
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
      this.__front.src = list[0];
      this.__front.style.opacity = '1';
      if (this.__back) {
        this.__back.style.opacity = '0';
      }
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
    _next() {
      if (!this.__root || !this.__front || this.__images.length < 1) {
        return;
      }
      this.__index = (this.__index + 1) % this.__images.length;
      const src = this.__images[this.__index];
      const incoming = this.__back;
      const outgoing = this.__front;
      if (!incoming) {
        outgoing.src = src;
        return;
      }
      incoming.src = src;

      const swap = () => {
        if (!this.__root) {
          return;
        }
        incoming.style.opacity = '1';
        outgoing.style.opacity = '0';
        // swap the roles for the next transition
        this.__front = incoming;
        this.__back = outgoing;
      };

      if (typeof incoming.decode === 'function') {
        incoming.decode().then(swap).catch(swap);
      } else {
        swap();
      }
    }
  }
});
