/* Templates.js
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
 * Everything the user can add to a config with one click: widgets for a purpose (e.g. a push button) that are already
 * filled with the texts, icons and addresses they need.
 *
 * They are defined in resource/manager/visual-templates.xml.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.Templates', {
  type: 'static',

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    FILE: 'manager/visual-templates.xml',

    /**
     * @return {String} address of the file that contains the templates
     */
    getUrl() {
      return qx.util.ResourceManager.getInstance().toUri(this.FILE);
    },

    /**
     * @return {Promise<Map[]>} all templates in the current language, maps with the keys id, category, icon, name,
     *   description, element (name of the XML element) and content (the XML element)
     */
    async getTemplates() {
      const { Definitions } = cv.ui.manager.editor.visual;
      const doc = await Definitions.load(this.getUrl());
      return Array.from(doc.querySelectorAll('category > template')).map(template => {
        const content = template.querySelector(':scope > content').firstElementChild;
        return {
          id: template.id,
          category: Definitions.getText(template.parentNode, 'name'),
          icon: template.getAttribute('icon'),
          name: Definitions.getText(template, 'name'),
          description: Definitions.getText(template, 'description'),
          element: content.nodeName,
          content
        };
      });
    },

    /**
     * Create the element that is added to a config
     * @param template {Map} see {@link #getTemplates}
     * @param doc {XMLDocument} the config
     * @return {Element} new element that is not part of the config yet
     */
    createNode(template, doc) {
      const node = doc.importNode(template.content, true);
      this.__prepare(node, template.name);
      const usesOpenHab = this.usesOpenHab(doc);
      for (const address of [node, ...node.querySelectorAll('cv-address')]) {
        if (usesOpenHab && address.hasAttribute('openhab')) {
          address.setAttribute('transform', 'OH:' + address.getAttribute('openhab'));
          if (address.hasAttribute('openhab-value')) {
            address.setAttribute('value', address.getAttribute('openhab-value'));
          }
        }
        address.removeAttribute('openhab');
        address.removeAttribute('openhab-value');
      }
      return node;
    },

    /**
     * @param doc {XMLDocument} config
     * @return {Boolean} true if new addresses are most likely openHAB items
     */
    usesOpenHab(doc) {
      const count = type => doc.querySelectorAll(`cv-address[transform^="${type}:"]`).length;
      const openHab = count('OH');
      const knx = count('DPT');
      if (openHab !== knx) {
        return openHab > knx;
      }
      const backend = doc.querySelector('cv-meta > cv-backend[type]');
      return !!backend && backend.getAttribute('type') === 'openhab';
    },

    // The text nodes between the elements are only there to make the file with the templates readable
    __prepare(node, name) {
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType === Node.ELEMENT_NODE) {
          this.__prepare(child, name);
        } else if (child.nodeType === Node.TEXT_NODE && child.nodeValue.trim()) {
          child.nodeValue = child.nodeValue.trim().replace('{name}', () => name);
        } else {
          child.remove();
        }
      }
      for (const attribute of Array.from(node.attributes)) {
        attribute.value = attribute.value.replace('{name}', () => name);
      }
    }
  }
});
