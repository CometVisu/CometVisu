/* ElementFormRenderer.js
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
 * Special form renderer for editing XML-Config elements (allows special help texts for items)
 */
qx.Class.define('cv.ui.manager.form.ElementFormRenderer', {
  extend: qxl.dialog.FormRenderer,
  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    addItems(items, names, title) {
      if (title !== null) {
        this._add(this._createHeader(title), {
          row: this._row,
          column: 0,
          colSpan: 2
        });

        this._row++;
      }
      for (let i = 0; i < items.length; i++) {
        const widget = items[i];
        let label;
        if (!names[i]) {
          this._add(widget, {
            row: this._row,
            column: 0,
            colSpan: 2
          });
        } else {
          label = this._createLabel(names[i], widget);
          label.setRich(true);
          this._add(label, {
            row: this._row,
            column: 0
          });

          this._add(widget, {
            row: this._row,
            column: 1
          });
        }
        this._row++;
        if (widget.getUserData('help')) {
          label = new qx.ui.basic.Label(widget.getUserData('help'));
          label.setRich(true);
          label.setAppearance('helptext');
          this._add(label, {
            row: this._row,
            column: 1
          });

          this._row++;
        }
        this._add(new qx.ui.menu.Separator(), {
          row: this._row,
          column: 0,
          colSpan: 2
        });

        this._row++;
        if (i === 0) {
          widget.focus();
        }
      }
    }
  }
});
