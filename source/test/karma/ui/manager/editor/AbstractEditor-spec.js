/*
 * Copyright (c) 2026, Christian Mayer and the CometVisu contributors.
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

describe('cv.ui.manager.editor.AbstractEditor.enableClipboardShortcuts', () => {
  let container;
  let textarea;
  let editor;
  let originalPaste;
  let originalCopy;
  let pasteSpy;
  let copySpy;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    const AbstractEditor = cv.ui.manager.editor.AbstractEditor;

    container = document.createElement('div');
    textarea = document.createElement('textarea');
    container.appendChild(textarea);
    document.body.appendChild(container);

    editor = {
      getModel: () => ({ getValueInRange: () => 'selected text' }),
      getSelection: () => ({ isEmpty: () => false }),
      executeEdits() {},
      pushUndoStop() {},
      focus() {}
    };

    originalPaste = AbstractEditor.pasteIntoEditor;
    originalCopy = AbstractEditor.copyFromEditor;
    pasteSpy = jasmine.createSpy('pasteIntoEditor');
    copySpy = jasmine.createSpy('copyFromEditor');
    AbstractEditor.pasteIntoEditor = pasteSpy;
    AbstractEditor.copyFromEditor = copySpy;

    AbstractEditor.enableClipboardShortcuts(container, () => editor);
  });

  afterEach(() => {
    const AbstractEditor = cv.ui.manager.editor.AbstractEditor;
    AbstractEditor.pasteIntoEditor = originalPaste;
    AbstractEditor.copyFromEditor = originalCopy;
    container.remove();
  });

  /**
   * Dispatches a keydown event and reports whether it reached the documentElement
   * (where the global qooxdoo shortcuts are registered).
   * @param {KeyboardEventInit} init
   * @param {Element} target
   * @return {Map} event and whether it reached the documentElement
   */
  function fireKeydown(init, target) {
    const event = new KeyboardEvent('keydown', Object.assign({ bubbles: true, cancelable: true }, init));
    let reachedDocumentElement = false;
    const listener = () => {
      reachedDocumentElement = true;
    };
    document.documentElement.addEventListener('keydown', listener);
    (target || textarea).dispatchEvent(event);
    document.documentElement.removeEventListener('keydown', listener);
    return { event, reachedDocumentElement };
  }

  it('pastes on Ctrl+V, keeps it from the global shortcut and prevents the native paste', () => {
    const { event, reachedDocumentElement } = fireKeydown({ key: 'v', ctrlKey: true });

    expect(reachedDocumentElement).toBe(false);
    // we insert the clipboard content ourselves, so the native paste is prevented
    expect(event.defaultPrevented).toBe(true);
    expect(pasteSpy).toHaveBeenCalledWith(editor);
  });

  it('pastes on Cmd+V (macOS)', () => {
    const { reachedDocumentElement } = fireKeydown({ key: 'v', metaKey: true });

    expect(reachedDocumentElement).toBe(false);
    expect(pasteSpy).toHaveBeenCalledWith(editor);
  });

  it('pastes on Shift+Insert', () => {
    const { reachedDocumentElement } = fireKeydown({ key: 'Insert', shiftKey: true });

    expect(reachedDocumentElement).toBe(false);
    expect(pasteSpy).toHaveBeenCalledWith(editor);
  });

  it('copies on Ctrl+C, keeps it from the global shortcut', () => {
    const { event, reachedDocumentElement } = fireKeydown({ key: 'c', ctrlKey: true });

    expect(reachedDocumentElement).toBe(false);
    expect(event.defaultPrevented).toBe(true);
    expect(copySpy).toHaveBeenCalledWith(editor, false);
  });

  it('cuts on Ctrl+X', () => {
    const { event, reachedDocumentElement } = fireKeydown({ key: 'x', ctrlKey: true });

    expect(reachedDocumentElement).toBe(false);
    expect(event.defaultPrevented).toBe(true);
    expect(copySpy).toHaveBeenCalledWith(editor, true);
  });

  it('does not swallow other shortcuts like Ctrl+S', () => {
    const { event, reachedDocumentElement } = fireKeydown({ key: 's', ctrlKey: true });

    expect(reachedDocumentElement).toBe(true);
    expect(event.defaultPrevented).toBe(false);
  });

  it('does not swallow plain typing', () => {
    const { event, reachedDocumentElement } = fireKeydown({ key: 'v' });

    expect(reachedDocumentElement).toBe(true);
    expect(event.defaultPrevented).toBe(false);
  });

  it('leaves nested real inputs to their native handling', () => {
    const input = document.createElement('input');
    container.appendChild(input);

    const { event, reachedDocumentElement } = fireKeydown({ key: 'v', ctrlKey: true }, input);

    // the global shortcut is bypassed, but the input keeps its native paste
    expect(reachedDocumentElement).toBe(false);
    expect(event.defaultPrevented).toBe(false);
    expect(pasteSpy).not.toHaveBeenCalled();
  });
});

describe('the clipboard of the text editors', () => {
  let AbstractEditor;
  let editor;
  let text;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    AbstractEditor = cv.ui.manager.editor.AbstractEditor;
  });

  beforeEach(() => {
    text = 'selected';
    const selection = { isEmpty: () => !text };
    editor = {
      getModel: () => ({ getValueInRange: () => text }),
      getSelection: () => selection,
      executeEdits: jasmine.createSpy('executeEdits'),
      pushUndoStop: () => {},
      focus: () => {}
    };
    spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    spyOn(navigator.clipboard, 'readText').and.resolveTo('from another program');
  });

  afterEach(() => {
    AbstractEditor.CLIPBOARD = null;
  });

  it('should copy the selected text', () => {
    expect(AbstractEditor.copyFromEditor(editor, false)).toBeTrue();
    expect(navigator.clipboard.writeText).toHaveBeenCalledOnceWith('selected');
    expect(editor.executeEdits).not.toHaveBeenCalled();
    text = '';

    expect(AbstractEditor.copyFromEditor(editor, true)).toBeFalse();
    expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);
  });

  it('should delete the text that is cut', () => {
    expect(AbstractEditor.copyFromEditor(editor, true)).toBeTrue();
    expect(editor.executeEdits.calls.mostRecent().args[1][0].text).toBe('');
  });

  it('should use its own clipboard if there is no permission for the one of the browser', async () => {
    const paste = async () => {
      AbstractEditor.pasteIntoEditor(editor);
      await new Promise(resolve => {
        setTimeout(resolve, 0);
      });
      return editor.executeEdits.calls.mostRecent().args[1][0].text;
    };
    AbstractEditor.copyFromEditor(editor, false);

    expect(await paste()).toBe('from another program');
    navigator.clipboard.readText.and.rejectWith(new Error('NotAllowed'));

    expect(await paste()).toBe('selected');
  });

  describe('commands of Monaco', () => {
    let monaco;
    let commands;

    beforeEach(() => {
      monaco = window.monaco;
      commands = {};
      window.monaco = {
        editor: { registerCommand: (id, handler) => (commands[id] = handler), getEditors: () => [] }
      };
      spyOn(AbstractEditor, 'pasteIntoEditor');
      AbstractEditor._clipboardCommandsOverridden = false;
      AbstractEditor._lastClipboardEditor = null;
    });

    afterEach(() => {
      window.monaco = monaco;
      AbstractEditor._clipboardCommandsOverridden = false;
      AbstractEditor._lastClipboardEditor = null;
    });

    const run = name => commands[`editor.action.clipboard${name}Action`]();

    it('should be used for the last editor with the focus', () => {
      let focus;
      editor.onDidFocusEditorText = callback => (focus = callback);
      const other = { ...editor, onDidFocusEditorText: () => {} };
      AbstractEditor.trackClipboardEditor(editor);
      AbstractEditor.trackClipboardEditor(other);

      expect(run('Paste')).toBeTrue();
      expect(AbstractEditor.pasteIntoEditor.calls.mostRecent().args[0]).toBe(other);
      focus();
      run('Paste');

      expect(AbstractEditor.pasteIntoEditor.calls.mostRecent().args[0]).toBe(editor);
      expect(run('Copy')).toBeTrue();
      expect(editor.executeEdits).not.toHaveBeenCalled();
      expect(run('Cut')).toBeTrue();
      expect(editor.executeEdits).toHaveBeenCalledTimes(1);
    });

    it('should search the editor with the focus', () => {
      AbstractEditor.overrideClipboardCommands();

      expect(['Paste', 'Copy', 'Cut'].map(run)).toEqual([false, false, false]);
      // has been closed
      AbstractEditor._lastClipboardEditor = { getModel: () => null };
      window.monaco.editor.getEditors = () => [{ ...editor, hasTextFocus: () => false }, { ...editor, hasTextFocus: () => true }];

      expect(run('Cut')).toBeTrue();
    });
  });

  it('should also copy without the clipboard of the browser', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    let copied;
    spyOn(document, 'execCommand').and.callFake(() => {
      copied = document.activeElement.value;
      return true;
    });
    navigator.clipboard.writeText.and.throwError('not allowed');
    AbstractEditor.writeClipboardText('text');

    expect(copied).toBe('text');
    expect(document.activeElement).toBe(input);
    expect(document.querySelector('textarea[readonly]')).toBeNull();
    input.remove();
  });
});
