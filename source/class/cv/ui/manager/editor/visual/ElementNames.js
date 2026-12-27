/* ElementNames.js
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
 * Names of the elements that are understandable without knowing the config, e.g. "Switch" instead of "cv-switch"
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.ElementNames', {
  type: 'static',

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    MAX_LENGTH: 40,

    // they have to be translated again when they are used, the language might not be known yet when this class is
    // loaded
    NAMES: {
      'cv-page': qx.locale.Manager.tr('Page'),
      'cv-group': qx.locale.Manager.tr('Group'),
      'cv-switch': qx.locale.Manager.tr('Switch'),
      'cv-dimmer': qx.locale.Manager.tr('Dimmer'),
      'cv-shutter': qx.locale.Manager.tr('Shutter'),
      'cv-rtc': qx.locale.Manager.tr('Thermostat'),
      'cv-media-player': qx.locale.Manager.tr('Media player'),
      'cv-info': qx.locale.Manager.tr('Value'),
      'cv-status': qx.locale.Manager.tr('Status'),
      'cv-small-status': qx.locale.Manager.tr('Small status'),
      'cv-status-chart': qx.locale.Manager.tr('Value with chart'),
      'cv-energy': qx.locale.Manager.tr('Energy flow'),
      'cv-widget-pair': qx.locale.Manager.tr('Two small widgets'),
      'cv-widget': qx.locale.Manager.tr('Custom widget'),
      'cv-dynamic': qx.locale.Manager.tr('Dynamic content'),
      'cv-ref': qx.locale.Manager.tr('Shown content'),
      'cv-link': qx.locale.Manager.tr('Link'),
      'cv-web': qx.locale.Manager.tr('Web page'),
      'cv-popup': qx.locale.Manager.tr('Popup'),
      header: qx.locale.Manager.tr('Header'),
      footer: qx.locale.Manager.tr('Footer'),
      aside: qx.locale.Manager.tr('Sidebar'),
      nav: qx.locale.Manager.tr('Navigation'),
      'cv-menu': qx.locale.Manager.tr('Menu'),
      'cv-menu-item': qx.locale.Manager.tr('Menu entry'),
      'cv-breadcrumbs': qx.locale.Manager.tr('Path to the current page'),
      'cv-button': qx.locale.Manager.tr('Button'),
      'cv-value': qx.locale.Manager.tr('Value display'),
      'cv-select': qx.locale.Manager.tr('Selection list'),
      'cv-slider': qx.locale.Manager.tr('Slider'),
      'cv-spinner': qx.locale.Manager.tr('Number input'),
      'cv-image': qx.locale.Manager.tr('Image'),
      'cv-chart': qx.locale.Manager.tr('Chart'),
      'cv-list': qx.locale.Manager.tr('List'),
      'cv-color': qx.locale.Manager.tr('Color selection'),
      'cv-icon': qx.locale.Manager.tr('Icon'),
      'cv-flow': qx.locale.Manager.tr('Flow diagram'),
      'cv-plugin': qx.locale.Manager.tr('Plugin'),
      'cv-round-progress': qx.locale.Manager.tr('Round gauge'),
      'cv-tile': qx.locale.Manager.tr('Tile'),
      'cv-row': qx.locale.Manager.tr('Row'),
      summary: qx.locale.Manager.tr('Title bar'),
      dataset: qx.locale.Manager.tr('Data series'),
      'cv-option': qx.locale.Manager.tr('Option'),
      model: qx.locale.Manager.tr('Data of the list'),
      template: qx.locale.Manager.tr('Template'),
      'cv-data': qx.locale.Manager.tr('Entry'),
      'cv-address': qx.locale.Manager.tr('Address'),
      config: qx.locale.Manager.tr('Look of the visu'),
      h1: qx.locale.Manager.tr('Heading'),
      h2: qx.locale.Manager.tr('Heading'),
      h3: qx.locale.Manager.tr('Heading'),
      h4: qx.locale.Manager.tr('Heading'),
      p: qx.locale.Manager.tr('Text'),
      label: qx.locale.Manager.tr('Text'),
      'cv-backend': qx.locale.Manager.tr('Backend'),
      'cv-mapping': qx.locale.Manager.tr('Mapping'),
      'cv-styling': qx.locale.Manager.tr('Styling'),
      'cv-state-notification': qx.locale.Manager.tr('Notification'),
      'cv-screensaver': qx.locale.Manager.tr('Screen saver'),
      'cv-burn-in': qx.locale.Manager.tr('Burn-in protection'),
      style: qx.locale.Manager.tr('CSS rules'),
      'cv-loader': qx.locale.Manager.tr('Additional file')
    },

    // slots with a text that identifies a widget, the best one first
    TITLE_SLOTS: ['primaryLabel', 'label', 'title', 'secondaryLabel'],

    /**
     * @param name {String} name of an XML element
     * @return {String} name that can be shown to the user, elements without one keep their own name
     */
    getTypeName(name) {
      return Object.prototype.hasOwnProperty.call(this.NAMES, name) ? this.NAMES[name].translate().toString() : name;
    },

    /**
     * @param node {Element} page, group or widget
     * @return {String} what the user sees in the visu, e.g. Switch "Ceiling light"
     */
    getTitle(node) {
      const title = this.getOwnTitle(node);
      return this.getTypeName(node.nodeName) + (title ? ` "${title}"` : '');
    },

    /**
     * @param text {String} text that might contain the key of a translation, e.g. tr('kitchen')
     * @return {String}
     */
    stripTranslation(text) {
      return text.replace(/tr\('([^']+)'\)/, '$1');
    },

    /**
     * @param node {Element} page, group or widget
     * @return {String} the name or title the user has given to it, empty if there is none
     */
    getOwnTitle(node) {
      const { MetaFields } = cv.ui.manager.editor.visual;
      if (MetaFields.isSupported(node.nodeName)) {
        return MetaFields.getTitle(node);
      }
      if (node.nodeName === 'cv-ref') {
        const { ElementFields } = cv.ui.manager.editor.visual;
        const group = ElementFields.getReferencedGroup(node);
        const content = group ? ElementFields.getPathTitle(group) : node.getAttribute('selector');
        return [node.getAttribute('when'), content].filter(text => text).join(' → ');
      }
      const title = this.stripTranslation(this.getOriginalTitle(node));
      return title.length > this.MAX_LENGTH ? title.substring(0, this.MAX_LENGTH).trim() + '…' : title;
    },

    /**
     * @param node {Element} page, group or widget
     * @return {String} the name or title like it is written in the config, e.g. to use it for another element
     */
    getOriginalTitle(node) {
      const candidates = [node.getAttribute(node.nodeName === 'cv-popup' ? 'title' : 'name')];
      if (node.nodeName === 'cv-data') {
        candidates.push(node.getAttribute('label'), ...Array.from(node.attributes).map(({ value }) => value));
      }
      if (node.children.length === 0) {
        candidates.push(node.textContent);
      }
      for (const slot of this.TITLE_SLOTS) {
        const child = Array.from(node.children).find(
          child => ['span', 'label'].includes(child.nodeName) && child.getAttribute('slot') === slot
        );
        candidates.push(child ? child.textContent : '');
      }
      // new elements that need a text have a dash as placeholder
      return (
        candidates
          .map(candidate => (candidate || '').trim().replace(/\s+/g, ' '))
          .find(value => value && value !== '-') || ''
      );
    }
  }
});
