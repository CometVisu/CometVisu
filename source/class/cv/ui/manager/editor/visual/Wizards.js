/* Wizards.js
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
 * The features of widgets that can be configured with a wizard, see resource/manager/visual-wizards.xml.
 * They are applied to a config by {@link cv.ui.manager.editor.visual.Features}.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.Wizards', {
  type: 'static',

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    FILE: 'manager/visual-wizards.xml',

    STEP_TYPES: ['address', 'component', 'mapping', 'styling', 'options', 'source'],

    /**
     * @return {String} address of the file that contains the wizards
     */
    getUrl() {
      return qx.util.ResourceManager.getInstance().toUri(this.FILE);
    },

    /**
     * @return {Promise<Map[]>} all wizards in the current language, maps with these keys:
     *  <li>id, icon, name, description</li>
     *  <li>address: the cv-address element that belongs to this feature, null if it is another element</li>
     *  <li>element: the other element (e.g. cv-popup), null if it is an address</li>
     *  <li>self: names of the widgets that are such an element themselves</li>
     *  <li>required: true if it cannot be removed</li>
     *  <li>withoutSlot: names of the elements that can have it although they do not have its slot</li>
     *  <li>onlyFor: names of the elements with the slot that can have it, empty if all can have it</li>
     *  <li>notFor: names of the elements with the slot that cannot have it</li>
     *  <li>notWith: name of an attribute that cannot be used at the same time, or null</li>
     *  <li>samples: what can be shown in the preview, maps with the keys name and value, age or open</li>
     *  <li>otherSlots: map with the slots of the elements that use another one for this address</li>
     *  <li>steps: maps with the keys type, question and name (null for the usual one), for the type 'mapping' also
     *    result and values, for the types 'mapping' and 'styling' also attribute (of the widget, null if it is a
     *    condition), for the type 'source' also attribute, owner and values, for the type 'component' also slot,
     *    withClass and values, and for the type 'options' also options, which are maps with the keys attribute, owner,
     *    isText, isNumber (a text that has to be a number), isSigned (this number can be negative), isOptional, name
     *    and values. The owner of an attribute is 'widget', the name of a child element or null for the address or
     *    element of the feature. All values are maps with the keys id and name, those of an option also have isDefault,
     *    those of a source chooser and example, and those of a component isDefault, description, defaults (map with the
     *    attributes of a new one) and options.</li>
     */
    async getWizards() {
      const { Definitions } = cv.ui.manager.editor.visual;
      const doc = await Definitions.load(this.getUrl());
      return Array.from(doc.documentElement.children).map(wizard => {
        const binding = wizard.querySelector(':scope > binding');
        const element = binding.firstElementChild;
        const isAddress = element.nodeName === 'cv-address';
        return {
          id: wizard.id,
          icon: wizard.getAttribute('icon'),
          name: Definitions.getText(wizard, 'name'),
          description: Definitions.getText(wizard, 'description'),
          required: wizard.getAttribute('required') === 'true',
          address: isAddress ? element : null,
          element: isAddress ? null : element,
          self: this.__getList(binding, 'self'),
          withoutSlot: this.__getList(binding, 'without-slot'),
          onlyFor: this.__getList(binding, 'only-for'),
          notFor: this.__getList(binding, 'not-for'),
          notWith: binding.getAttribute('not-with'),
          samples: Array.from(wizard.querySelectorAll(':scope > sample')).map(sample => ({
            name: Definitions.getText(sample, 'name'),
            value: sample.getAttribute('value'),
            age: sample.getAttribute('age'),
            open: sample.getAttribute('open') === 'true'
          })),
          otherSlots: Object.fromEntries(this.__getList(binding, 'other-slots').map(entry => entry.split(':'))),
          steps: Array.from(wizard.querySelectorAll(':scope > step')).map(step => this.__getStep(step))
        };
      });
    },

    __getList(element, attribute) {
      return (element.getAttribute(attribute) || '').split(/\s+/).filter(name => name);
    },

    __getStep(step) {
      const type = step.getAttribute('type');
      if (!this.STEP_TYPES.includes(type)) {
        throw new Error('unknown type of a wizard step: ' + type);
      }
      const { Definitions } = cv.ui.manager.editor.visual;
      const result = {
        type,
        question: Definitions.getText(step, 'question'),
        name: Definitions.getText(step, 'name') || null
      };
      if (!['address', 'component', 'options'].includes(type)) {
        result.attribute = step.getAttribute('attribute');
      }
      if (type === 'mapping') {
        result.result = step.getAttribute('result');
        result.values = this.__getValues(step);
      } else if (type === 'source') {
        result.owner = step.getAttribute('on');
        result.values = this.__getValues(step, value => ({
          chooser: value.getAttribute('chooser'),
          example: value.getAttribute('example')
        }));
      } else if (type === 'component') {
        result.slot = step.getAttribute('slot');
        result.withClass = this.__getList(step, 'with-class');
        result.values = this.__getValues(step, value => ({
          isDefault: value.getAttribute('default') === 'true',
          description: Definitions.getText(value, 'description'),
          defaults: Object.fromEntries(
            Array.from(value.querySelector(`:scope > ${value.id}`).attributes).map(attribute => [
              attribute.name,
              attribute.value
            ])
          ),
          options: this.__getOptions(value)
        }));
      } else if (type === 'options') {
        result.options = this.__getOptions(step);
      }
      return result;
    },

    __getOptions(parent) {
      const { Definitions } = cv.ui.manager.editor.visual;
      return Array.from(parent.querySelectorAll(':scope > option')).map(option => ({
        attribute: option.getAttribute('attribute'),
        owner: option.getAttribute('on'),
        isText: option.hasAttribute('input'),
        isNumber: ['number', 'integer'].includes(option.getAttribute('input')),
        isSigned: option.getAttribute('input') === 'integer',
        isOptional: option.getAttribute('optional') === 'true',
        name: Definitions.getText(option, 'name'),
        values: this.__getValues(option, value => ({ isDefault: value.getAttribute('default') === 'true' }))
      }));
    },

    __getValues(parent, getMore) {
      return Array.from(parent.querySelectorAll(':scope > value')).map(value =>
        Object.assign(
          { id: value.id, name: cv.ui.manager.editor.visual.Definitions.getText(value, 'name') },
          getMore ? getMore(value) : {}
        )
      );
    }
  }
});
