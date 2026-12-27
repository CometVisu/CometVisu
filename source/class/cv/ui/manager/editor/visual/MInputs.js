/* MInputs.js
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
 * Inputs that are used by the form and by the wizards of the visual editor
 *
 * @since 0.13.0
 */
qx.Mixin.define('cv.ui.manager.editor.visual.MInputs', {
  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    /**
     * @param options {Map[]} with the keys label and value
     * @param commit {Function} called with the value the user has selected and the widget
     * @return {Map} with the keys widget, setOptions(options), update(value) and focus()
     */
    _createSelect(options, commit) {
      const select = new cv.ui.manager.form.VirtualSelectBox();
      const createOption = ({ label, value, group }) => {
        const option = new cv.ui.manager.form.Option('' + label);
        option.setValue(value);
        option.setUserData('group', group);
        return option;
      };
      const getGroup = option => option.getUserData('group') || '' + this.tr('Other');
      const updateGrouping = entries => select.setGrouping(entries.some(({ group }) => group) ? getGroup : null);
      const model = new qx.data.Array(options.map(createOption));
      // only changes by the user are interesting
      let updating = false;
      select.set({ labelPath: 'label', model });
      updateGrouping(options);
      select.addListener('changeValue', ev => {
        const option = ev.getData();
        if (option && !updating) {
          commit(option.getValue(), select);
        }
      });
      return {
        widget: select,
        // the current value is still shown, see update
        setOptions: newOptions => {
          const old = model.toArray().map(option => option.getValue());
          if (old.length !== newOptions.length || newOptions.some(({ value }, index) => value !== old[index])) {
            updating = true;
            model.removeAll().forEach(option => option.dispose());
            updateGrouping(newOptions);
            model.append(newOptions.map(createOption));
            updating = false;
          }
        },
        update: value => {
          let option = model.toArray().find(option => option.getValue() === value);
          if (!option) {
            // keep what is configured, even if it is not known
            option = createOption({ label: value, value });
            model.push(option);
          }
          updating = true;
          select.setValue(option);
          updating = false;
        },
        focus: () => select.focus()
      };
    },

    _createSmallButton(icon, toolTip, callback) {
      const button = new qx.ui.form.Button(null, cv.theme.dark.Images.getIcon(icon, 18));
      button.set({ padding: 4, minWidth: 0, toolTipText: toolTip });
      button.addListener('execute', callback);
      return button;
    }
  }
});
