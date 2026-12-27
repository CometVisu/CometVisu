/* Prettifier.js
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
 *
 */
qx.Class.define('cv.util.Prettifier', {
  type: 'static',

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    /**
     * Dumps an XML file with formatted content, including what is around the root element (e.g. a comment with the
     * license)
     * @param xml {XMLDocument}
     * @returns {string}
     */
    xml(xml) {
      const supported = [Node.ELEMENT_NODE, Node.COMMENT_NODE, Node.PROCESSING_INSTRUCTION_NODE];
      return (
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        Array.from(xml.childNodes)
          .filter(node => supported.includes(node.nodeType))
          .map(node => this._prettifyNode(node, 0))
          .join('')
      );
    },

    /**
     * Formats a single element like it is formatted in the file, but without indentation of its own
     * @param node {Element}
     * @returns {string}
     */
    node(node) {
      return this._prettifyNode(node, 0).trimEnd();
    },

    _prettifyNode(node, level, noFormat) {
      let tabs = Array(level).fill('  ').join('');
      let newLine = '\n';
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.textContent.trim()) {
          return (noFormat ? '' : tabs) + qx.xml.String.escape(node.textContent) + (noFormat ? '' : newLine);
        }
        return '';
      }
      if (node.nodeType === Node.COMMENT_NODE) {
        // a space would become part of the text around it, and there would be one more each time
        return (noFormat ? '' : tabs) + `<!--${node.textContent}-->${noFormat ? '' : ' ' + newLine}`;
      } else if (node.nodeType === Node.CDATA_SECTION_NODE) {
        return (noFormat ? '' : tabs) + `<![CDATA[${node.textContent}]]>${noFormat ? '' : ' ' + newLine}`;
      }
      if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
        return (noFormat ? '' : tabs) + `<?${node.target} ${node.data}?>${noFormat ? '' : newLine}`;
      }
      if (!node.tagName) {
        return this._prettifyNode(node.firstChild, level);
      }
      let output = (noFormat ? '' : tabs) + `<${node.tagName}`; // >\n
      let attr;
      let prefix;
      const namespaces = [];
      let attributesOutput = '';
      for (let i = 0; i < node.attributes.length; i++) {
        attr = node.attributes[i];
        prefix = '';
        if (attr.namespaceURI) {
          let nsIndex = namespaces.indexOf(attr.namespaceURI);
          if (!attr.prefix) {
            if (nsIndex < 0) {
              namespaces.push(attr.namespaceURI);
              nsIndex = namespaces.length - 1;
            }
            prefix = `ns${nsIndex + 1}:`;
          }
        }
        let value = attr.value
          .replaceAll('&', '&amp;')
          .replaceAll('"', '&quot;')
          .replaceAll('<', '&lt;');
        attributesOutput += ` ${prefix}${attr.name}="${value}"`;
      }
      namespaces.forEach((ns, index) => {
        output += ` xmlns:ns${index + 1}="${ns}"`;
      });
      output += attributesOutput;
      if (node.childNodes.length === 0) {
        return output + ' />' + (!noFormat ? newLine : '');
      }
      output += '>';

      let hasTextChild = Array.prototype.some.call(
        node.childNodes,
        child => child.nodeType === Node.TEXT_NODE && child.textContent.trim()
      );

      if (!noFormat && !hasTextChild) {
        output += newLine;
      }
      for (let i = 0; i < node.childNodes.length; i++) {
        output += this._prettifyNode(node.childNodes[i], level + 1, hasTextChild);
      }
      return output + (hasTextChild || noFormat ? '' : tabs) + `</${node.tagName}>` + (!noFormat ? newLine : '');
    }
  }
});
