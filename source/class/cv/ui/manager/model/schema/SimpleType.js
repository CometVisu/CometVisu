/* SimpleType.js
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
 * a single SimpleType from the schema.
 * Should be useable for SimpleContent, too.
 * Is usable for attributes, too.
 */
qx.Class.define('cv.ui.manager.model.schema.SimpleType', {
  extend: cv.ui.manager.model.schema.Base,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct(node, schema) {
    super(node, schema);
    this.__enumerations = [];
    this.__enumerationNodes = {};
    this.__pattern = [];
    this.__regexCache = {};
    this.__bases = [];
    this.parse();
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    type: {
      refine: true,
      init: 'simpleType'
    },

    optional: {
      check: 'Boolean',
      init: false
    },

    /**
     * the baseType of this element, which is one of the xsd-namespaced types (like 'string')
     * @var string
     */
    baseType: {
      check: 'String',
      nullable: true
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    // list of patterns for every restriction
    __pattern: null,
    __enumerations: null,
    // value => its definition in the schema
    __enumerationNodes: null,
    __bases: null,
    __regexCache: null,

    parse() {
      const node = this.getNode();
      this.setOptional(node.getAttribute('use') === 'required');
      this.__fillNodeData(node);
    },

    /**
     * parse a node, find it's data (restrictions, extensions, bases ... whatever)
     *
     * @param   node    DOMNode the node to parse
     */
    __fillNodeData(node) {
      const schema = this.getSchema();

      if (node.hasAttribute('ref')) {
        // it's a ref, seek other element!
        const refName = node.getAttribute('ref');
        node = schema.getReferencedNode('attribute', refName);

        if (!node) {
          throw new Error('schema/xsd appears to be invalid, can not find element ' + refName);
        }
      }

      if (node.hasAttribute('type')) {
        // hacked: allow this to be used for attributes
        const baseType = node.getAttribute('type');

        if (!baseType.match(/^xsd:/)) {
          // if it's not an xsd-default-basetype, we need to find out what it is
          const subnode = schema.getReferencedNode('simpleType', baseType);
          this.__fillNodeData(subnode);
        } else {
          this.setBaseType(baseType);
        }
        // is this attribute optional?
        this.setOptional(node.getAttribute('use') !== 'required');

        return;
      }

      const subNodes = Array.from(
        node.querySelectorAll(
          ':scope > restriction, :scope > extension, :scope > simpleType > restriction, :scope > simpleType > extension, ' +
            // a complex type without child elements, its content is still a simple type
            ':scope > simpleContent > restriction, :scope > simpleContent > extension'
        )
      );

      subNodes.forEach(subNode => {
        const baseType = subNode.getAttribute('base');

        if (!baseType.match(/^xsd:/)) {
          // don't dive in for default-types, they simply can not be found
          const subnode = schema.getReferencedNode('simpleType', baseType);
          this.__fillNodeData(subnode);
        } else {
          this.setBaseType(baseType);
        }
        const patterns = Array.from(subNode.querySelectorAll(':scope > pattern'));
        if (patterns.length > 0) {
          this.__pattern.push(patterns.map(patternNode => patternNode.getAttribute('value')));
        }

        Array.from(subNode.querySelectorAll(':scope > enumeration')).forEach(enumerationNode => {
          const value = enumerationNode.getAttribute('value');
          this.__enumerations.push(value);
          this.__enumerationNodes[value] = enumerationNode;
        });
      });

      if (!this.getBaseType()) {
        this.setBaseType('xsd:anyType');
      }
      this.__bases.push(this.getBaseType());
    },

    /**
     * @return {Boolean} true if any text is allowed, that includes an empty one
     */
    isAnyTextAllowed() {
      return (
        ['xsd:string', 'xsd:normalizedString', 'xsd:token', 'xsd:anyType'].includes(this.getBaseType()) &&
        this.__enumerations.length === 0 &&
        this.__pattern.length === 0
      );
    },

    /**
     * check if a given value is valid for this type
     *
     * @param   value   mixed   the value to check
     * @return  boolean         if the value is valid
     */
    isValueValid(value) {
      const baseType = this.getBaseType();
      const schema = this.getSchema();
      if (!baseType) {
        throw new Error('something is wrong, do not have a baseType for type');
      }

      if (value === '') {
        // empty values are valid if this node is optional!
        return this.isOptional();
      }

      if (baseType.search(/^xsd:/) === -1) {
        // created our own type, will need to find and use it.
        const typeNode = schema.getTypeNode('simple', baseType);
        const subType = new cv.ui.manager.model.schema.SimpleType(typeNode, schema);

        return subType.isValueValid(value);
      }
      // xsd:-namespaces types, those are the originals
      switch (baseType) {
        case 'xsd:string':
        case 'xsd:normalizedString':
        case 'xsd:token':
        case 'xsd:anyURI':
        case 'xsd:anyType':
          if (!(typeof value == 'string')) {
            // it's not a string, but it should be.
            // pretty much any input a user gives us is string, so this is pretty much moot.
            return false;
          }
          break;
        case 'xsd:decimal':
          if (!value.match(/^[-+]?[0-9]*(\.[0-9]+)?$/)) {
            return false;
          }
          break;
        case 'xsd:unsignedByte':
        case 'xsd:nonNegativeInteger':
          if (!value.match(/^[+]?[0-9]+$/)) {
            return false;
          }
          break;
        case 'xsd:positiveInteger':
          if (!value.match(/^[+]?0*[1-9][0-9]*$/)) {
            return false;
          }
          break;
        case 'xsd:integer':
          if (!value.match(/^[-+]?[0-9]+$/)) {
            return false;
          }
          break;
        case 'xsd:float':
          if (!value.match(/^[-+]?[0-9]*\.?[0-9]+([eE][-+]?[0-9]+)?$/)) {
            return false;
          }
          break;
        case 'xsd:boolean':
          if (!value.match(/^(true|false|0|1)$/)) {
            return false;
          }
          break;
        default:
          throw new Error('not implemented baseType ' + baseType);
      }

      // check if the value is in our list of valid values, if there is such a list
      if (this.__enumerations.length > 0) {
        if (!this.__enumerations.includes(value)) {
          return false;
        }
      }

      // the value has to match one pattern of every restriction
      return this.__pattern.every(patterns => patterns.some(pattern => this.__matches(pattern, value)));
    },

    __matches(pattern, value) {
      if (!Object.prototype.hasOwnProperty.call(this.__regexCache, pattern)) {
        // XSD patterns always have to match the whole value (XSD Datatypes, Appendix G), and $ is a normal character
        this.__regexCache[pattern] = this.regexFromString(
          `^(?:${pattern.replace(/\\([\s\S])|(\$)/g, '\\$1$2')})$`
        );
      }
      return this.__regexCache[pattern].test(value);
    },

    /**
     * get this elements enumeration (if there is any)
     *
     * @return  array   list of allowed values (if there are any)
     */
    getEnumeration() {
      if (this.getBaseType() === 'xsd:boolean') {
        // special handling for boolean, as we KNOW it to be an enumeration
        return ['true', 'false'];
      }

      return this.__enumerations;
    },

    /**
     * @param value {String} one of the enumeration
     * @return {String[]} the appinfo texts of this value
     */
    getEnumerationAppinfo(value) {
      const node = this.getEnumerationNode(value);
      return node
        ? Array.from(node.querySelectorAll(':scope > annotation > appinfo')).map(info => info.textContent.trim())
        : [];
    },

    /**
     * @param value {String} one of the enumeration
     * @return {Element|null} its definition in the schema
     */
    getEnumerationNode(value) {
      return this.__enumerationNodes[value] || null;
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this.__regexCache = null;
  }
});
