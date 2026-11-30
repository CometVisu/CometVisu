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

describe('cv.ui.manager.editor.AbstractEditor.preventPasteShortcut', () => {
  let container;
  let textarea;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    container = document.createElement('div');
    textarea = document.createElement('textarea');
    container.appendChild(textarea);
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  /**
   * Dispatches a keydown event and reports whether it reached the documentElement
   * (where the global qooxdoo shortcuts are registered).
   * @param {KeyboardEventInit} init
   * @return {Map} event and whether it reached the documentElement
   */
  function fireKeydown(init) {
    const event = new KeyboardEvent('keydown', Object.assign({ bubbles: true, cancelable: true }, init));
    let reachedDocumentElement = false;
    const listener = () => {
      reachedDocumentElement = true;
    };
    document.documentElement.addEventListener('keydown', listener);
    textarea.dispatchEvent(event);
    document.documentElement.removeEventListener('keydown', listener);
    return { event, reachedDocumentElement };
  }

  it('stops Ctrl+V from reaching the global shortcut but keeps the default action', () => {
    cv.ui.manager.editor.AbstractEditor.preventPasteShortcut(container);

    const { event, reachedDocumentElement } = fireKeydown({ key: 'v', ctrlKey: true });

    expect(reachedDocumentElement).toBe(false);
    // preventing the default action would suppress the browser's native paste
    expect(event.defaultPrevented).toBe(false);
  });

  it('stops Cmd+V (macOS)', () => {
    cv.ui.manager.editor.AbstractEditor.preventPasteShortcut(container);

    const { reachedDocumentElement } = fireKeydown({ key: 'v', metaKey: true });

    expect(reachedDocumentElement).toBe(false);
  });

  it('stops Shift+Insert', () => {
    cv.ui.manager.editor.AbstractEditor.preventPasteShortcut(container);

    const { reachedDocumentElement } = fireKeydown({ key: 'Insert', shiftKey: true });

    expect(reachedDocumentElement).toBe(false);
  });

  it('does not swallow other shortcuts like Ctrl+S', () => {
    cv.ui.manager.editor.AbstractEditor.preventPasteShortcut(container);

    const { event, reachedDocumentElement } = fireKeydown({ key: 's', ctrlKey: true });

    expect(reachedDocumentElement).toBe(true);
    expect(event.defaultPrevented).toBe(false);
  });

  it('does not swallow plain typing', () => {
    cv.ui.manager.editor.AbstractEditor.preventPasteShortcut(container);

    const { reachedDocumentElement } = fireKeydown({ key: 'v' });

    expect(reachedDocumentElement).toBe(true);
  });
});
