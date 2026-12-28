/* ConfigUpgrader.js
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
 * Upgrade config file to the current library version
 * @since 0.12.0
 * @author Tobias Bräutigam
 */
qx.Class.define('cv.util.ConfigUpgrader', {
  extend: qx.core.Object,

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __indentation: 2,
    __log: null,

    /**
     * Upgrade config source
     * @param source {String|Document} content of a config file
     * @return {Array} error message (null if there is none), the document and the list of changes
     */
    upgrade(source) {
      this.__log = [];
      if (typeof source === 'string') {
        source = qx.xml.Document.fromString(source);
      }
      if (source.querySelector('parsererror')) {
        return [qx.locale.Manager.tr('Invalid config file!'), source, this.__log];
      }
      // read version from config
      const pagesNode = source.documentElement;
      const isTileStructure = pagesNode.tagName.toLowerCase() === 'config';
      const systemLibVersion = isTileStructure ? cv.Version.LIBRARY_VERSION_TILE : cv.Version.LIBRARY_VERSION_PURE;
      let version = isTileStructure
        ? parseInt(pagesNode.getAttribute('version'))
        : parseInt(pagesNode.getAttribute('lib_version'));
      if (isNaN(version)) {
        return [qx.locale.Manager.tr('The version of the config file is unknown'), source, this.__log];
      }
      if (version === systemLibVersion) {
        // nothing to do
        return [null, source, this.__log];
      }
      const suffix = isTileStructure ? 'Tile' : 'Pure';
      while (version < systemLibVersion) {
        // upgrade step by step
        const method = this['from' + version + 'to' + (version + 1) + suffix];
        if (method) {
          version = method.call(this, source);
        } else {
          return [qx.locale.Manager.tr('Upgrader from version %1 not implemented', version), source, this.__log];
        }
      }
      this.info('  - ' + this.__log.join('\n  - '));
      return [null, source, this.__log];
    },

    from7to8Pure(source) {
      const c = this.__removePlugin(source, 'gweather');
      this.__setVersion(source, 8);
      if (c > 0) {
        this.__log.push('removed ' + c + ' \'plugin\'-nodes with obsolete plugin (gweather)');
      }
      return 8;
    },

    from8to9Pure(source) {
      let c = 0;
      const singleIndent = ''.padEnd(this.__indentation, ' ');
      source.querySelectorAll('multitrigger').forEach(node => {
        let level = this.__getLevel(node);
        level++;
        const indent = ''.padEnd(this.__indentation * level, ' ');
        const buttonConf = {};
        const attributesToDelete = [];
        const nameRegex = /^button([\d]+)(label|value)$/;
        for (let i = 0, l = node.attributes.length; i < l; i++) {
          const match = nameRegex.exec(node.attributes[i].name);
          if (match) {
            if (!Object.prototype.hasOwnProperty.call(buttonConf, match[1])) {
              buttonConf[match[1]] = {};
            }
            buttonConf[match[1]][match[2]] = node.attributes[i].value;
            attributesToDelete.push(node.attributes[i]);
          }
        }
        attributesToDelete.forEach(attr => node.removeAttributeNode(attr));
        const buttonIds = Object.keys(buttonConf).sort((a, b) => a - b);
        if (buttonIds.length > 0) {
          const buttons = source.createElement('buttons');
          buttonIds.forEach(bid => {
            const button = source.createElement('button');
            button.textContent = buttonConf[bid].value;
            if (buttonConf[bid].label) {
              button.setAttribute('label', buttonConf[bid].label);
            }
            const ind = source.createTextNode('\n' + indent + singleIndent);
            buttons.appendChild(ind);
            buttons.appendChild(button);
          });
          buttons.appendChild(source.createTextNode('\n' + indent));
          node.appendChild(source.createTextNode(singleIndent));
          node.appendChild(buttons);
          node.appendChild(source.createTextNode('\n' + ''.padEnd(this.__indentation * (level - 1), ' ')));

          c++;
        }
      });
      if (c > 0) {
        this.__log.push('converted ' + c + ' \'multitrigger\'-nodes to new button configuration');
      }
      c = this.__removePlugin(source, 'colorchooser');
      if (c > 0) {
        this.__log.push('removed ' + c + ' \'plugin\'-nodes with obsolete plugin (colorchooser)');
      }
      this.__setVersion(source, 9);
      return 9;
    },

    /**
     * Convert the legacy bus initiated page switch (attributes <code>ga</code>,
     * <code>transform</code> and <code>clients</code> on a page) into one or
     * more invisible <code>systemtrigger</code> widgets on the first page.
     *
     * The per-client trigger values of the legacy <code>clients</code>
     * attribute (e.g. <code>floor_basement:0, floor_ground:1</code>) are kept
     * by emitting one systemtrigger per entry, using <code>whitelist</code> and
     * <code>value</code>.
     *
     * @param source {Document} the parsed config document
     */
    from9to10Pure(source) {
      let c = 0;
      const root = source.documentElement;
      const legacyPages = Array.from(source.querySelectorAll('page[ga]'));

      // collect existing page names so placeholder names do not clash
      const usedNames = new Set();
      source.querySelectorAll('page[name]').forEach(page => usedNames.add(page.getAttribute('name')));
      let placeholder = 0;

      legacyPages.forEach(page => {
        const ga = page.getAttribute('ga');
        const transform = page.getAttribute('transform') || 'DPT:1.001';
        const clients = page.getAttribute('clients') || '';

        page.removeAttribute('ga');
        page.removeAttribute('transform');
        page.removeAttribute('clients');
        if (!ga) {
          // has never been used without an address
          return;
        }

        let name = page.getAttribute('name');
        if (!name) {
          do {
            name = 'page' + placeholder++;
          } while (usedNames.has(name));
          usedNames.add(name);
          page.setAttribute('name', name);
          this.__log.push('assigned placeholder name "' + name + '" to a page without a name');
        }

        let entries;
        if (clients.trim() === '') {
          // legacy default: trigger on value 1
          entries = [{ client: null, value: '1' }];
        } else {
          entries = clients
            .split(',')
            .map(part => {
              const match = part.trim().match(/^([^: ]+) *(?:: *([^ ]+))?$/);
              return match ? { client: match[1], value: match[2] } : null;
            })
            .filter(entry => entry !== null);
        }

        entries.forEach(entry => {
          const host = this.__getOrCreateMeta(source, root);
          this.__appendSystemTrigger(source, host, ga, transform, name, entry);
          c++;
        });
      });

      this.__setVersion(source, 10);
      if (c > 0) {
        this.__log.push('converted ' + c + ' bus initiated page switch(es) to <systemtrigger> in <meta>');
      }
      return 10;
    },

    /**
     * Remove all entries of a plugin that does not exist anymore, together with their indentation.
     *
     * @param source {Document} the parsed config document
     * @param name {String} name of the plugin
     * @return {Number} the number of removed entries
     * @private
     */
    __removePlugin(source, name) {
      const nodes = source.querySelectorAll(`plugins > plugin[name='${name}']`);
      nodes.forEach(node => {
        const indentNode = node.previousSibling;
        if (indentNode && indentNode.nodeType === Node.TEXT_NODE) {
          indentNode.remove();
        }
        node.remove();
      });
      return nodes.length;
    },

    /**
     * Create and append one systemtrigger element.
     *
     * @param source {Document} the parsed config document
     * @param host {Element} the <code>meta</code> element to append to
     * @param ga {String} the group address
     * @param transform {String} the transform of the group address
     * @param pageName {String} the target page name
     * @param entry {Object} the parsed legacy client entry
     * @private
     */
    __appendSystemTrigger(source, host, ga, transform, pageName, entry) {
      const trigger = source.createElement('systemtrigger');
      trigger.setAttribute('target', 'page');
      trigger.setAttribute('select', pageName);
      if (entry.client && entry.client !== '*') {
        trigger.setAttribute('whitelist', entry.client);
      }
      if (entry.value !== undefined && entry.value !== null && entry.value !== '') {
        trigger.setAttribute('value', entry.value);
      }
      const address = source.createElement('address');
      address.setAttribute('transform', transform);
      address.setAttribute('mode', 'readwrite');
      address.textContent = ga;

      trigger.appendChild(source.createTextNode('\n        '));
      trigger.appendChild(address);
      trigger.appendChild(source.createTextNode('\n      '));

      host.appendChild(source.createTextNode('\n      '));
      host.appendChild(trigger);
      host.appendChild(source.createTextNode('\n    '));
    },

    /**
     * Get the <code>meta</code> element, creating it if necessary.
     *
     * @param source {Document} the parsed config document
     * @param root {Element} the root element of the config
     * @return {Element} the <code>meta</code> element
     * @private
     */
    __getOrCreateMeta(source, root) {
      let meta = Array.from(root.children).find(child => child.nodeName.toLowerCase() === 'meta');
      if (!meta) {
        meta = source.createElement('meta');
        root.insertBefore(meta, root.firstChild);
      }
      return meta;
    },

    __getLevel(node) {
      let level = 1;
      let parent = node.parentNode;
      while (parent && parent.nodeName !== 'pages') {
        parent = parent.parentNode;
        level++;
      }
      return level;
    },

    __setVersion(xml, version, isTile) {
      if (isTile === true) {
        xml.documentElement.setAttribute('version', version);
      } else {
        xml.documentElement.setAttribute('lib_version', version);
      }
    }
  }
});
