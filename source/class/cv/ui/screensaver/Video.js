/* Video.js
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
 * Plays a browser-supported video or an embeddable YouTube stream.
 */
qx.Class.define('cv.ui.screensaver.Video', {
  extend: cv.ui.screensaver.AbstractScreenSaver,

  members: {
    __player: null,

    // overridden
    _createContent() {
      const root = document.createElement('div');
      root.className = 'cv-screensaver-video';
      const source = this.getConfig().url;
      if (!source || !window.URL.canParse(source, document.baseURI)) {
        this.warn('A video URL is required for the video screen saver');
        return root;
      }

      const url = new window.URL(source, document.baseURI);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        this.warn('The video screen saver requires an HTTP or HTTPS URL');
        return root;
      }

      const embed = this.__youtubeEmbed(url);
      if (embed === null) {
        this.warn('Invalid YouTube video URL');
        return root;
      }

      const player = document.createElement(embed ? 'iframe' : 'video');
      if (embed) {
        player.title = 'YouTube video';
        player.allow = 'autoplay';
        player.referrerPolicy = 'strict-origin-when-cross-origin';
        player.tabIndex = -1;
      } else {
        player.muted = true;
        player.defaultMuted = true;
        player.autoplay = true;
        player.playsInline = true;
        player.loop = true;
      }
      player.src = embed || url.href;
      root.appendChild(player);
      this.__player = player;
      return root;
    },

    // overridden
    _onHide() {
      const player = this.__player;
      if (!player) {
        return;
      }
      this.__player = null;
      if (player.localName === 'video') {
        player.pause();
        player.removeAttribute('src');
        player.load();
      } else {
        player.remove();
      }
    },

    /**
     * @param url {URL} configured video URL
     * @return {String|null|undefined} embed URL, null for an invalid YouTube URL,
     * or undefined for a direct video
     */
    __youtubeEmbed(url) {
      const host = url.hostname.replace(/^(www|m)\./, '');
      const [type, value] = url.pathname.substring(1).split('/');
      let id;
      if (host === 'youtu.be') {
        id = type;
      } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
        id = type === 'watch' ? url.searchParams.get('v') : ['embed', 'live', 'shorts'].includes(type) ? value : null;
      } else {
        return undefined;
      }
      if (!id || !/^[\w-]{11}$/.test(id)) {
        return null;
      }

      const domain = host === 'youtube-nocookie.com' ? host : 'youtube.com';
      return 'https://www.' + domain + '/embed/' + id + '?autoplay=1&mute=1&playsinline=1';
    }
  }
});
