/* IconChooser.js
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
 * Shows the icons that can be used in the tile structure
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.IconChooser', {
  extend: cv.ui.manager.editor.visual.AbstractChooser,

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // icon fonts, every icon is a CSS class
    FONTS: ['icons/fonts/knx-uf-iconset.css', 'designs/shared/fonts/remixicon/remixicon.css'],
    __icons: null,

    /**
     * Load the fonts and find out which icons they contain
     * @return {Promise<String[]>} names of all icons
     */
    getIcons() {
      if (!this.__icons) {
        this.__icons = Promise.all(
          this.FONTS.map(async font => {
            const url = qx.util.ResourceManager.getInstance().toUri(font);
            const response = await window.fetch(url);
            if (!response.ok) {
              throw new Error('could not load ' + url);
            }
            const css = await response.text();
            await cv.util.ScriptLoader.includeStylesheet(url);
            return Array.from(css.matchAll(/\.((?:ri|knxuf)-[\w-]+)::?before/g)).map(match => match[1]);
          })
        ).then(names => Array.from(new Set(names.flat())));
        this.__icons.catch(() => {
          // try it again next time
          this.__icons = null;
        });
      }
      return this.__icons;
    },

    /**
     * The size is fixed, because the font might not be loaded yet when the label is measured.
     * @param name {String} name of the icon
     * @param size {Number} font size
     * @return {String} HTML code, empty if this is not the name of an icon
     */
    getHtml(name, size) {
      return /^(ri|knxuf)-[\w-]+$/.test(name)
        ? `<i class="${name}" style="display:inline-block;width:${size}px;height:${size}px;font-size:${size}px;line-height:1;text-align:center;vertical-align:middle"></i>`
        : '';
    }
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    /**
     * Icons that are shown first
     */
    preferred: {
      check: 'Array',
      init: []
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    // overridden
    async _loadItems() {
      const icons = await cv.ui.manager.editor.visual.IconChooser.getIcons();
      const preferred = this.getPreferred().filter(name => icons.includes(name));
      return Array.from(new Set(preferred.concat(icons))).map(name => ({
        value: name,
        text: name.toLowerCase().replace(/[_-]/g, ' ') + ' ' + name.toLowerCase()
      }));
    },

    // overridden
    _showItems(items) {
      const { getHtml } = cv.ui.manager.editor.visual.IconChooser;
      const list = this.getChildControl('list');
      list.setHtml(
        '<style>.cv-icon-chooser{display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:2px}' +
          '.cv-icon-chooser button{height:44px;padding:0;border:0;border-radius:4px;background:none;color:inherit;cursor:pointer}' +
          '.cv-icon-chooser button:hover,.cv-icon-chooser button:focus{background:rgba(128,128,128,.4)}</style>' +
          '<div class="cv-icon-chooser">' +
          items
            .map(
              ({ value }) =>
                `<button type="button" data-icon="${value}" title="${value}" aria-label="${value}">${getHtml(value, 26)}</button>`
            )
            .join('') +
          '</div>'
      );
      const element = list.getContentElement().getDomElement();
      if (element) {
        element.scrollTop = 0;
      }
    },

    _onTap(ev) {
      const target = ev.getOriginalTarget();
      const button = target && target.closest && target.closest('[data-icon]');
      if (button) {
        this._select({ value: button.dataset.icon });
      }
    },

    // overridden
    _createChildControlImpl(id) {
      let control;
      switch (id) {
        case 'list':
          control = new qx.ui.embed.Html();
          control.set({ overflowY: 'auto', textColor: 'text-on-surface', selectable: false });
          control.addListener('tap', this._onTap, this);
          this._add(control, { flex: 1 });
          break;
      }
      return control || super._createChildControlImpl(id);
    }
  }
});
