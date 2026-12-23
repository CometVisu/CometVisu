/* OpenFile.js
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
 * Data model for currently opened files, a combination of cv.ui.manager.model.FileItem and a certain FileHandler.
 */
qx.Class.define('cv.ui.manager.model.OpenFile', {
  extend: qx.core.Object,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct(file, handlerId) {
    super();
    if (file) {
      this.setFile(file);
    }
    if (handlerId) {
      this.setHandlerId(handlerId);
    }
  },
  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    file: {
      check: 'cv.ui.manager.model.FileItem || cv.ui.manager.model.CompareFiles',
      nullable: true,
      event: 'changeFile',
      apply: '_applyFile'
    },

    handlerId: {
      check: '!!qx.Class.getByName(value)',
      nullable: true,
      apply: '_maintainIcon'
    },

    handlerOptions: {
      check: 'Map',
      nullable: true
    },

    /**
     * The opening state: permanent false behaves like a quick preview, where
     * the current file content is replaces by the next selected file on single click.
     * In permanent mode a new tab will be created, which content will not be replaced.
     */
    permanent: {
      check: 'Boolean',
      init: false,
      event: 'changePermanent'
    },

    /**
     * Icon to show in e.g. the File-Tab
     */
    icon: {
      check: 'String',
      init: '',
      event: 'changeIcon'
    },

    closeable: {
      check: 'Boolean',
      init: true,
      event: 'changeCloseable'
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __ibid: null,

    _applyFile(value, old) {
      if (old) {
        old.removeListener('changeModified', this._maintainPermanent, this);
        old.removeRelatedBindings(this);
        this.__ibid = null;
      }
      if (value) {
        value.addListener('changeModified', this._maintainPermanent, this);
      }
      this._maintainIcon();
    },

    _maintainIcon() {
      // use the handlers icon is there is one, otherwise the file items icon
      const file = this.getFile();
      if (this.getHandlerId() && file) {
        const handlerClass = qx.Class.getByName(this.getHandlerId());
        if (handlerClass && handlerClass.ICON) {
          this.setIcon(handlerClass.ICON);
          if (this.__ibid) {
            file.removeBinding(this.__ibid);
            this.__ibid = null;
          }
        } else {
          this.__ibid = file.bind('icon', this, 'icon');
        }
      } else {
        this.resetIcon();
      }
    },

    _maintainPermanent() {
      if (this.getFile().isModified() && !this.isPermanent()) {
        // change to permanent once we have a modification
        this.setPermanent(true);
      }
    },

    /**
     * @return {cv.ui.manager.editor.IEditor|null} the editor this file is opened in, it might show another one
     */
    getEditor() {
      const registry = cv.ui.manager.control.FileHandlerRegistry.getInstance();
      const handlerId = this.getHandlerId();
      const fileHandler = handlerId ? registry.getFileHandlerById(handlerId) : registry.getFileHandler(this.getFile());
      const editor = fileHandler && fileHandler.instance;
      return editor && qx.Interface.objectImplements(editor, cv.ui.manager.editor.IEditor) ? editor : null;
    },

    /**
     * @param callback {Function?} called with the response instead of the default handling
     * @param overrideHash {String?}
     * @return {Promise<Boolean>|undefined} true if the file has been saved, nothing if the editor does not tell that
     */
    save(callback, overrideHash) {
      const file = this.getFile();
      const editor = this.getEditor();
      if (!file.isModified() || !editor) {
        return undefined;
      }
      if (editor instanceof cv.ui.manager.editor.AbstractEditor && editor.getFile() !== file) {
        return editor.saveFile(file, callback, overrideHash);
      }
      return editor.save(callback, overrideHash);
    }
  }
});
