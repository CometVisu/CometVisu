/* MAnnotation.js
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
 * Code the extract data from annotations (e.g. appinfo, documentation) in Element/Attribute
 */
qx.Mixin.define('cv.ui.manager.model.schema.MAnnotation', {
  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    this.__linkRegex = new RegExp(':ref:[`\'](.+?)[`\']', 'g');
    this.__language = qx.locale.Manager.getInstance().getLanguage() === 'de' ? 'de' : 'en';
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    /**
     * cache for getAppinfo
     * @var array
     */
    __appInfoCache: null,
    __linkRegex: null,
    __language: null,

    /**
     * cache for getDocumentation
     * @var array
     */
    __documentationCache: null,
    __plainDocumentationCache: null,

    __getTextNodesByXPath(node, xpath) {
      const texts = [];
      const doc = node.ownerDocument;
      const nsResolver = doc.createNSResolver(doc.documentElement);
      let iterator = doc.evaluate(xpath, node, nsResolver, XPathResult.UNORDERED_NODE_ITERATOR_TYPE, null);

      try {
        let thisNode = iterator.iterateNext();

        while (thisNode) {
          texts.push(thisNode.textContent);

          thisNode = iterator.iterateNext();
        }
      } catch (e) {
        this.error('Error: Document tree modified during iteration ' + e);
      }
      return texts;
    },

    /**
     * get the appinfo information from the element, if any
     *
     * @return  array   list of texts, or empty list if none
     */
    getAppinfo() {
      if (this.__appInfoCache !== null) {
        return this.__appInfoCache;
      }
      const node = this.getNode();
      const appInfo = this.__getTextNodesByXPath(node, 'xsd:annotation/xsd:appinfo');

      const type = this.getType();
      if (type === 'element') {
        // only aggregate types appinfo if it is not an immediate child of the element-node, but referenced/typed
        if (node.querySelectorAll(':scope > complexType').length === 0) {
          appInfo.push(...this.__getTextNodesByXPath(this._type, 'xsd:annotation/xsd:appinfo'));
        }
      } else if (type === 'attribute') {
        if (node.hasAttribute('ref')) {
          // the attribute is a reference, so take appinfo from there, too

          const refName = node.getAttribute('ref');
          const ref = this.getSchema().getReferencedNode('attribute', refName);

          appInfo.push(...this.__getTextNodesByXPath(ref, 'xsd:annotation/xsd:appinfo'));
        }
      }

      // fill the cache
      this.__appInfoCache = appInfo;

      return appInfo;
    },

    /**
     * get the documentation information from the element, if any
     *
     * @return  array   list of texts, or empty list if none
     */
    getDocumentation() {
      if (this.__documentationCache === null) {
        this.__documentationCache = this.__getDocumentationTexts().map(text => this.__toHtml(text));
      }
      return this.__documentationCache;
    },

    /**
     * get the documentation without any markup, e.g. for the suggestions of the text editor
     *
     * @return  array   list of texts, or empty list if none
     */
    getPlainDocumentation() {
      if (this.__plainDocumentationCache === null) {
        this.__plainDocumentationCache = this.__getDocumentationTexts().map(text => this._toPlainText(text));
      }
      return this.__plainDocumentationCache;
    },

    __getDocumentationTexts() {
      const node = this.getNode();
      // any documentation this element itself might carry
      const documentation = this.__getDocumentationOfNode(node);

      const type = this.getType();
      if (type === 'element') {
        // only aggregate types documentation if it is not an immediate child of the element-node, but referenced/typed
        if (node.querySelectorAll(':scope > complexType').length === 0 && this._type !== node) {
          documentation.push(...this.__getDocumentationOfNode(this._type));
        }
        if (documentation.length === 0) {
          // an extended type, e.g. an address with a slot, still has the same meaning
          const extension = node.querySelector(
            ':scope > complexType > simpleContent > extension, :scope > complexType > complexContent > extension'
          );
          const base = extension && extension.getAttribute('base');
          if (base && !base.startsWith('xsd:')) {
            documentation.push(
              ...this.__getDocumentationOfNode(this.getSchema().getReferencedNode('complexType', base))
            );
          }
        }
      } else if (type === 'attribute') {
        let definition = node;
        if (node.hasAttribute('ref')) {
          // the attribute is a reference, so take documentation from there, too
          definition = this.getSchema().getReferencedNode('attribute', node.getAttribute('ref'));
          documentation.push(...this.__getDocumentationOfNode(definition));
        }
        const typeName = definition.getAttribute('type');
        if (documentation.length === 0 && typeName && !typeName.startsWith('xsd:')) {
          // all attributes of this type have the same meaning
          documentation.push(
            ...this.__getDocumentationOfNode(this.getSchema().getReferencedNode('simpleType', typeName))
          );
        }
      }
      return documentation;
    },

    __getDocumentationOfNode(node) {
      return this.__getTextNodesByXPath(
        node,
        `xsd:annotation/xsd:documentation[@xml:lang='${this.__language}']`
      );
    },

    /**
     * get the documentation of any node of the schema, e.g. one of the values of an attribute
     *
     * @param node {Element}
     * @return  array   list of texts, or empty list if none
     */
    _getDocumentationOf(node) {
      return this.__getDocumentationOfNode(node).map(text => this.__toHtml(text));
    },

    __toHtml(text) {
      return this.createDocumentationWebLinks(qx.bom.String.escape(text)).replaceAll(
        /``([^`]+)``/g,
        '<code>$1</code>'
      );
    },

    _toPlainText(text) {
      return text
        .replace(this.__linkRegex, (match, contents) => contents.replace(/ *<[^<]*>$/, ''))
        .replaceAll('``', '');
    },

    /**
     * Transform documentation text to link to the online documentation when it
     * contains a reference.
     * @param text {String} HTML
     * @return string The transformed input string.
     */
    createDocumentationWebLinks(text) {
      const { DocumentationMapping } = cv.ui.manager.model.schema;
      return text.replace(this.__linkRegex, (match, contents) => {
        const reference = contents.match(/^(.*?) *&lt;(.*)&gt;$/);
        const label = reference ? reference[1] : contents;
        const url = DocumentationMapping.getUrl(reference ? reference[2] : contents, this.__language);
        return url ? `<a class="doclink" target="_blank" href="${url}">${label}</a>` : label;
      });
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this.__appInfoCache = null;
    this.__documentationCache = null;
    this.__plainDocumentationCache = null;
    this.__linkRegex = null;
  }
});
