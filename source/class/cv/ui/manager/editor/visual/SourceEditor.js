/* SourceEditor.js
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
 * Small XML editor for the source of a single element or of the whole config. Every instance has its own model, so it does not interfere
 * with the source editor of the manager.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.SourceEditor', {
  extend: qx.ui.core.Widget,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this.setMinHeight(120);
    this.addListenerOnce('appear', this._init, this);
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** The user has changed the text, data is the text */
    input: 'qx.event.type.Data',

    /** Monaco has been loaded */
    ready: 'qx.event.type.Event'
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    readOnly: {
      check: 'Boolean',
      init: false,
      apply: '_applyReadOnly'
    },

    /**
     * Function that returns the XML in front of the text, needed for the suggestions, see
     * {@link cv.ui.manager.editor.completion.Config#setContext}
     */
    completionContext: {
      check: 'Function',
      nullable: true,
      init: null
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    __counter: 0
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _editor: null,
    __value: '',
    __errors: null,
    __setting: false,
    // line that is shown as soon as the editor has been loaded
    __line: null,

    /**
     * @param value {String} text that is shown, the input event is not fired
     */
    setValue(value) {
      this.__value = value;
      this.__line = null;
      if (this._editor && this._editor.getValue() !== value) {
        this.__setting = true;
        try {
          this._editor.setValue(value);
        } finally {
          this.__setting = false;
        }
      }
    },

    /**
     * @return {String}
     */
    getValue() {
      return this.__value;
    },

    /**
     * @return {Boolean} true if the user is typing in this editor
     */
    hasFocus() {
      return !!this._editor && this._editor.hasTextFocus();
    },

    focus() {
      if (this._editor) {
        this._editor.focus();
      } else {
        this.addListenerOnce('ready', () => this._editor && this._editor.focus());
      }
    },

    /**
     * Scroll to an error and set the cursor to it
     * @param error {Map} see {@link #setErrors}
     * @param error.line {Number?}
     * @param error.startColumn {Number?}
     */
    showError({ line, startColumn }) {
      if (!this._editor) {
        this.__line = { line, startColumn };
        return;
      }
      const lineNumber = Math.min(Math.max(line || 1, 1), this._editor.getModel().getLineCount());
      this._editor.setPosition({ lineNumber, column: startColumn || 1 });
      this._editor.revealLineInCenter(lineNumber);
    },

    /**
     * Mark errors in the text
     * @param errors {Map[]} with the keys message, and optionally line, startColumn and endColumn (counted from 1)
     */
    setErrors(errors) {
      this.__errors = errors;
      if (!this._editor) {
        return;
      }
      const { monaco } = window;
      const model = this._editor.getModel();
      const lineCount = model.getLineCount();
      const markers = errors.map(({ message, line, startColumn, endColumn }) => {
        const lineNumber = Math.min(Math.max(line || 1, 1), lineCount);
        const maxColumn = model.getLineMaxColumn(lineNumber);
        return {
          severity: monaco.MarkerSeverity.Error,
          message,
          startLineNumber: lineNumber,
          endLineNumber: lineNumber,
          startColumn: Math.min(startColumn || 1, maxColumn),
          endColumn: Math.min(endColumn || maxColumn, maxColumn)
        };
      });
      monaco.editor.setModelMarkers(model, 'visual-editor', markers);
    },

    _applyReadOnly(value) {
      if (this._editor) {
        this._editor.updateOptions({ readOnly: value });
      }
    },

    _init() {
      if (this.isDisposed()) {
        return;
      }
      if (!window.monaco) {
        cv.ui.manager.editor.Source.load(this._init, this);
        return;
      }
      const domElement = this.getContentElement().getDomElement();
      const { monaco } = window;
      const id = ++cv.ui.manager.editor.visual.SourceEditor.__counter;
      const model = monaco.editor.createModel(this.__value, 'xml', monaco.Uri.parse(`cv://visual-editor/${id}.xml`));
      cv.ui.manager.editor.completion.Config.setContext(model.uri.toString(), () => {
        const getContext = this.getCompletionContext();
        return getContext ? getContext() : '';
      });
      model.updateOptions({ tabSize: 2, indentSize: 2, insertSpaces: true });
      this._editor = monaco.editor.create(domElement, {
        model,
        automaticLayout: true,
        // the errors and suggestions are often wider than this small editor, they would be cut off at its border
        fixedOverflowWidgets: true,
        folding: true,
        formatOnPaste: true,
        lineNumbersMinChars: 3,
        minimap: { enabled: false },
        readOnly: this.getReadOnly(),
        renderValidationDecorations: 'on',
        scrollBeyondLastLine: false,
        theme: 'vs-dark',
        wordWrap: 'on'
      });
      cv.ui.manager.editor.AbstractEditor.enableClipboardShortcuts(domElement, () => this._editor);
      this._editor.onDidChangeModelContent(() => {
        this.__value = this._editor.getValue();
        if (!this.__setting) {
          this.fireDataEvent('input', this.__value);
        }
      });
      if (this.__errors) {
        this.setErrors(this.__errors);
      }
      if (this.__line) {
        this.showError(this.__line);
        this.__line = null;
      }
      this.fireEvent('ready');
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    if (this._editor) {
      const model = this._editor.getModel();
      cv.ui.manager.editor.completion.Config.setContext(model.uri.toString(), null);
      this._editor.dispose();
      model.dispose();
      this._editor = null;
    }
  }
});
