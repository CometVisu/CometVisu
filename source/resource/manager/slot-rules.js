/*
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
 * Checks if widgets have child elements for all slots they need. XSD 1.0 cannot express that, so the schema marks those
 * slots with an appinfo, see the comment in visu_config_tile.xsd.
 *
 * There is no DOMParser inside of a worker and the errors need line numbers, so the XML is read with a simple scanner.
 * It is only used for documents that have already been parsed successfully.
 *
 * @since 0.13.0
 * @param scope {WorkerGlobalScope}
 */
(function(scope) {
  // comments, CDATA sections, processing instructions, doctypes, tags
  const TOKEN =
    /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<(\/?)([^\s/>]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  const ATTRIBUTE = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

  /**
   * @param xml {String} well-formed XML
   * @return {Map} root node, all nodes have the keys name, attributes, line, text and children
   */
  function parse(xml) {
    const root = { name: '', attributes: {}, line: 0, text: '', children: [] };
    const stack = [root];
    let line = 1;
    let position = 0;
    const countLines = end => {
      for (; position < end; position++) {
        if (xml[position] === '\n') {
          line++;
        }
      }
    };
    for (const match of xml.matchAll(TOKEN)) {
      const parent = stack[stack.length - 1];
      parent.text += xml.substring(position, match.index);
      countLines(match.index);
      const [, isEnd, name, attributes, isEmpty] = match;
      if (isEnd) {
        stack.pop();
      } else if (name) {
        // the line where the tag starts
        const node = { name, attributes: {}, line, text: '', children: [] };
        for (const [, key, value, other] of attributes.matchAll(ATTRIBUTE)) {
          node.attributes[key] = value === undefined ? other : value;
        }
        parent.children.push(node);
        if (!isEmpty) {
          stack.push(node);
        }
      }
      countLines(match.index + match[0].length);
    }
    return root;
  }

  /**
   * @param node {Map}
   * @param callback {Function} called with all descendants
   */
  function walk(node, callback) {
    for (const child of node.children) {
      // skip the content if the callback returns false
      if (callback(child) !== false) {
        walk(child, callback);
      }
    }
  }

  const localName = node => node.name.replace(/^.*:/, '');

  /**
   * @param xsd {String} content of the schema
   * @return {Map} element name => { required: String[], atLeastOne: String[], names: String[] }, names are those of the
   *   child elements that can be used for these slots
   */
  function getSlotRules(xsd) {
    const schema = parse(xsd);
    const types = {};
    walk(schema, node => {
      if (localName(node) !== 'complexType' || !node.attributes.name) {
        return true;
      }
      const rules = { required: [], atLeastOne: [], names: [] };
      walk(node, child => {
        if (localName(child) !== 'element') {
          return true;
        }
        walk(child, entry => {
          if (localName(entry) === 'element') {
            // belongs to a child of the child
            return false;
          }
          if (localName(entry) === 'attribute' && entry.attributes.name === 'slot') {
            walk(entry, value => {
              if (localName(value) === 'enumeration') {
                walk(value, info => {
                  const use = localName(info) === 'appinfo' && info.text.trim();
                  const list = { 'use:required': rules.required, 'use:at-least-one': rules.atLeastOne }[use];
                  if (list) {
                    if (!list.includes(value.attributes.value)) {
                      list.push(value.attributes.value);
                    }
                    if (!rules.names.includes(child.attributes.name)) {
                      rules.names.push(child.attributes.name);
                    }
                  }
                });
              }
            });
          }
          return true;
        });
        return false;
      });
      if (rules.names.length > 0) {
        types[node.attributes.name] = rules;
      }
      return true;
    });
    const elements = {};
    walk(schema, node => {
      if (localName(node) === 'element' && Object.prototype.hasOwnProperty.call(types, node.attributes.type)) {
        elements[node.attributes.name] = types[node.attributes.type];
      }
    });
    return elements;
  }

  /**
   * @param xml {String} well-formed XML
   * @param rules {Map} see getSlotRules
   * @return {String[]} errors in the same format as those of xmllint
   */
  function checkSlots(xml, rules) {
    const errors = [];
    walk(parse(xml), node => {
      if (!Object.prototype.hasOwnProperty.call(rules, node.name)) {
        return;
      }
      const { required, atLeastOne, names } = rules[node.name];
      const used = node.children.filter(child => names.includes(child.name)).map(child => child.attributes.slot);
      const addError = expected =>
        errors.push(
          `file_0.xml:${node.line}: element ${node.name}: Schemas validity error : Element '${node.name}': ` +
            `Missing child element. Expected is ${names.join(' or ')} with ${expected}.`
        );
      required.filter(slot => !used.includes(slot)).forEach(slot => addError(`slot="${slot}"`));
      if (atLeastOne.length > 0 && !atLeastOne.some(slot => used.includes(slot))) {
        addError(`one of the slots ${atLeastOne.map(slot => `"${slot}"`).join(', ')}`);
      }
    });
    return errors;
  }

  scope.getSlotRules = getSlotRules;
  scope.checkSlots = checkSlots;
})(this);
