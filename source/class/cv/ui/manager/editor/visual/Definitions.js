/* Definitions.js
 *
 * copyright (c) 2026, Christian Mayer and the CometVisu contributors.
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
 * Loads the files that define what the visual editor offers, e.g. the templates and the wizards. They contain their texts
 * in several languages.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.Definitions', {
  type: 'static',

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    __documents: new Map(),

    /**
     * @param url {String}
     * @return {Promise<XMLDocument>} the file is only loaded once
     */
    load(url) {
      if (!this.__documents.has(url)) {
        const loading = this.__load(url);
        this.__documents.set(url, loading);
        // try it again next time
        loading.catch(() => this.__documents.delete(url));
      }
      return this.__documents.get(url);
    },

    async __load(url) {
      const response = await window.fetch(url);
      if (!response.ok) {
        throw new Error('could not load ' + url);
      }
      const doc = new window.DOMParser().parseFromString(await response.text(), 'text/xml');
      if (doc.querySelector('parsererror')) {
        throw new Error('invalid content in ' + url);
      }
      return doc;
    },

    /**
     * @param parent {Element}
     * @param name {String} name of the child elements that contain the text
     * @return {String} text in the current language, or the English one
     */
    getText(parent, name) {
      const language = qx.locale.Manager.getInstance().getLanguage();
      const element =
        parent.querySelector(`:scope > ${name}[lang="${language}"]`) ||
        parent.querySelector(`:scope > ${name}[lang="en"]`);
      return element ? element.textContent.trim() : '';
    }
  }
});
