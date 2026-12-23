/* Prompt.js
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
 * Asks the user for a text, optionally together with one of several options
 */
qx.Class.define('cv.ui.manager.dialog.Prompt', {
  extend: qxl.dialog.Prompt,
  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __optionGroup: null,

    _createWidgetContent() {
      super._createWidgetContent();
      this._textField.setLiveUpdate(true);
    },

    /**
     * Let the user also select one of these options
     * @param options {Map[]} with the keys label and selected
     */
    setOptions(options) {
      const box = new qx.ui.container.Composite(new qx.ui.layout.VBox(6));
      this.__optionGroup = new qx.ui.form.RadioGroup();
      options.forEach(({ label, selected }, index) => {
        const button = new qx.ui.form.RadioButton(label);
        button.setModel(index);
        box.add(button);
        this.__optionGroup.add(button);
        if (selected) {
          this.__optionGroup.setSelection([button]);
        }
      });
      this._textField.getLayoutParent().addBefore(box, this._textField);
    },

    /**
     * @return {Number} index of the selected option, -1 if there are none
     */
    getSelectedOption() {
      return this.__optionGroup ? this.__optionGroup.getModelSelection().getItem(0) : -1;
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this._disposeObjects('__optionGroup');
  }
});
