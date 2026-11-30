/* AbstractEditor.js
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
 * Abstract base class for all editors.
 */
qx.Class.define('cv.ui.manager.editor.AbstractEditor', {
  extend: qx.ui.core.Widget,
  implement: [cv.ui.manager.editor.IEditor, cv.ui.manager.IActionHandler],

  type: 'abstract',

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this._initClient();
    if (this._client) {
      this._client.addListener('error', function(ev) {
        if (ev.getRequest().getStatus() === 401) {
          this.fireEvent('unauthorized');
        }
      }, this);
    }
    // The async Clipboard API is the only reliable way to read the OS
    // clipboard programmatically. It is only available in secure contexts
    // (HTTPS or localhost). `document.queryCommandSupported('paste')` returns
    // false in all modern browsers and must not be used to detect paste
    // support, see https://w3c.github.io/editing/execCommand.html.
    this._nativePasteSupported = !!(navigator.clipboard && typeof navigator.clipboard.readText === 'function');
  },

  /*
  ***********************************************
   EVENTS
  ***********************************************
  */
  events: {
   'unauthorized': 'qx.event.type.Event'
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
      apply: '_loadFile',
      event: 'changeFile'
    },

    content: {
      nullable: true,
      event: 'changeContent',
      apply: '_applyContent'
    },

    handlerOptions: {
      check: 'Map',
      nullable: true,
      apply: '_applyHandlerOptions'
    },

    /**
     * External viewers just open the file in a new frame but to not show a new tab in the manager for the opened file
     */
    external: {
      check: 'Boolean',
      init: false
    },

    ready: {
      check: 'Boolean',
      init: true,
      event: 'changeReady'
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // fake clipboard data when native clipboard is not supported
    CLIPBOARD: null,

    /**
     * Let the browser handle the paste shortcut natively inside an embedded
     * editor (e.g. Monaco).
     *
     * CometVisu registers a global `paste` command with the `Ctrl+V` shortcut.
     * qooxdoo's shortcut handler calls `event.stop()`, which also calls
     * `preventDefault()` on the native keydown event. That suppresses the
     * browser's built-in paste, so content copied in another application never
     * reaches the editor. Stopping the keydown from bubbling up to the global
     * shortcut handler keeps the default action (the native paste) intact.
     *
     * @param element {Element} DOM element that contains the embedded editor
     */
    preventPasteShortcut(element) {
      if (!element || element.__cvPasteShortcutGuard) {
        return;
      }
      element.__cvPasteShortcutGuard = true;
      qx.bom.Event.addNativeListener(element, 'keydown', function (e) {
        const key = (e.key || '').toLowerCase();
        const isPasteShortcut = (key === 'v' && (e.ctrlKey || e.metaKey)) || (key === 'insert' && e.shiftKey);
        if (isPasteShortcut) {
          // do not prevent the default action, only keep it away from the
          // qooxdoo shortcut handler which would block the native paste
          e.stopPropagation();
        }
      });
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _handledActions: null,
    _nativePasteSupported: false,

    canHandleAction(actionName) {
      if (actionName === 'save' && this.getFile() && !this.getFile().isWriteable()) {
        return false;
      }
      return this._handledActions && this._handledActions.includes(actionName);
    },

    handleAction(actionName) {
      if (this.canHandleAction(actionName)) {
        switch (actionName) {
          case 'save':
            this.save();
            break;
        }
      }
    },

    configureButton(button) {},
    unConfigureButton(button) {},

    _initClient() {
      this._client = cv.io.rest.Client.getFsClient();
    },

    _applyHandlerOptions() {},

    _loadFile(file, old) {
      if (old) {
        qx.event.message.Bus.unsubscribe(old.getBusTopic(), this._onChange, this);
      }
      if (file && file.getType() === 'file') {
        if (file.getContent() !== null) {
          this.setContent(file.getContent());
        } else {
          this._loadFromFs();
        }
        qx.event.message.Bus.subscribe(file.getBusTopic(), this._onChange, this);
      } else {
        this.resetContent();
      }
    },

    _loadFromFs() {
      this._client.readSync(
        { path: this.getFile().getFullPath() },
        function (err, res) {
          if (err) {
            cv.ui.manager.snackbar.Controller.error(err);
          } else {
            if (res instanceof XMLDocument) {
              res = new XMLSerializer().serializeToString(res);
            }
            this.setContent(res);
          }
        },
        this
      );
    },

    _onChange(ev) {
      const data = ev.getData();
      if (data.type === 'fsContentChanged' && data.source !== this) {
        this.setContent(data.data);
      }
    },

    // must be overridden by inheriting classes
    _applyContent() {},

    // must be overridden by inheriting classes
    getCurrentContent() {},

    _handleSaveResponse(type, err) {
      if (err) {
        cv.ui.manager.snackbar.Controller.error(err);
      } else {
        const message = type === 'created' ? this.tr('File has been created') : this.tr('File has been saved');
        cv.ui.manager.snackbar.Controller.info(message);
        this._onSaved();
        const file = this.getFile();
        if (file) {
          // file content loaded from FS is outdated now
          file.resetContent();
          qx.event.message.Bus.dispatchByName(file.getBusTopic(), {
            type: type,
            file: file,
            data: this.getCurrentContent(),
            source: this
          });
        }
      }
    },

    save(callback, overrideHash) {
      const file = this.getFile();
      if (file.isModified()) {
        if (file.isTemporary()) {
          this._client.createSync(
            {
              path: file.getFullPath(),
              hash: overrideHash || file.getHash(),
              type: 'file'
            },

            this.getCurrentContent(),
            callback || qx.lang.Function.curry(this._handleSaveResponse, 'created'),
            this
          );
        } else {
          this._client.updateSync(
            {
              path: file.getFullPath(),
              hash: overrideHash || file.getHash()
            },

            this.getCurrentContent(),
            callback || qx.lang.Function.curry(this._handleSaveResponse, 'contentChanged'),

            this
          );
        }
      }
    },

    _onSaved() {
      const file = this.getFile();
      if (file) {
        file.resetModified();
        file.resetTemporary();
      }
    },

    showErrors(path, errorList) {},
    showDecorations(path, decorators) {}
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    if (this._client) {
      this._client = null;
    }
  }
});
