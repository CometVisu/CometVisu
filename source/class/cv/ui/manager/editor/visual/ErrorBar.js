/* ReferenceEditor.js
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
 * Shows the errors of the visu in the preview. It does not cover anything, so the user can continue, undo the last change
 * or load the preview again.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.ErrorBar', {
  extend: qx.ui.container.Composite,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super(new qx.ui.layout.VBox(6));
    this.set({ decorator: 'cv-visual-error', padding: [6, 8], visibility: 'excluded' });
    this.__errors = new Map();
    ['row', 'text'].forEach(id => this._createChildControl(id));
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** The user wants to load the preview again */
    reload: 'qx.event.type.Event'
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // an error might happen again and again
    MAX_ERRORS: 20
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    // topic => map with the keys title and text
    __errors: null,

    /**
     * @param topic {String} the last error with the same topic is replaced
     * @param title {String}
     * @param text {String?} details
     */
    addError(topic, title, text) {
      this.__errors.delete(topic);
      this.__errors.set(topic, { title, text: text || '' });
      if (this.__errors.size > cv.ui.manager.editor.visual.ErrorBar.MAX_ERRORS) {
        this.__errors.delete(this.__errors.keys().next().value);
      }
      this._update();
    },

    /**
     * @param topic {String}
     */
    removeError(topic) {
      if (this.__errors.delete(topic)) {
        this._update();
      }
    },

    clear() {
      this.__errors.clear();
      this.getChildControl('text').exclude();
      this._update();
    },

    _update() {
      const errors = Array.from(this.__errors.values());
      if (errors.length === 0) {
        this.exclude();
        return;
      }
      const { title, text } = errors[errors.length - 1];
      const summary = [title, text.split('\n')[0]].filter(part => part).join(': ');
      const count = errors.length > 1 ? ' ' + this.tr('(%1 errors)', errors.length) : '';
      this.getChildControl('message').set({ value: summary + count, toolTipText: qx.bom.String.escape(summary) });
      const hasDetails = errors.some(error => error.text);
      this.getChildControl('details').setVisibility(hasDetails ? 'visible' : 'excluded');
      this.getChildControl('text').setValue(
        errors.map(error => [error.title, error.text].filter(part => part).join('\n')).join('\n\n')
      );
      this._updateDetails();
      this.show();
    },

    _updateDetails() {
      const isOpen = this.getChildControl('text').isVisible();
      this.getChildControl('details').setLabel(isOpen ? this.tr('Hide details') : this.tr('Show details'));
    },

    // overridden
    _createChildControlImpl(id) {
      let control;
      switch (id) {
        case 'row':
          control = new qx.ui.container.Composite(new qx.ui.layout.HBox(8));
          control.add(this.getChildControl('message'), { flex: 1 });
          ['details', 'reload', 'close'].forEach(name => control.add(this.getChildControl(name)));
          this.add(control);
          break;

        case 'message':
          control = new qx.ui.basic.Label();
          control.set({ alignY: 'middle', minWidth: 0, allowGrowX: true });
          break;

        case 'details':
          control = new qx.ui.form.Button();
          control.addListener('execute', () => {
            const text = this.getChildControl('text');
            text.setVisibility(text.isVisible() ? 'excluded' : 'visible');
            this._updateDetails();
          });
          break;

        case 'reload':
          control = new qx.ui.form.Button(this.tr('Reload preview'));
          control.addListener('execute', () => this.fireEvent('reload'));
          break;

        case 'close':
          control = new qx.ui.form.Button(null, cv.theme.dark.Images.getIcon('close', 18));
          control.set({ padding: 4, toolTipText: this.tr('Close') });
          control.addListener('execute', () => this.clear());
          break;

        case 'text':
          // can be copied for a bug report
          control = new qx.ui.form.TextArea();
          control.set({ readOnly: true, height: 160, wrap: false, visibility: 'excluded' });
          this.add(control);
          break;
      }
      return control || super._createChildControlImpl(id);
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this.__errors = null;
  }
});
