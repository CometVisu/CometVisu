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

describe('testing the canvas of the visual editor', () => {
  const CONFIG = `<config><main><cv-page id="p">
    <cv-group id="g1" open="true"><cv-switch id="a"/><cv-switch id="b"/></cv-group>
    <cv-group id="g2"><cv-switch id="c"/></cv-group>
    <cv-group id="g3" open="true"/>
  </cv-page></main></config>`;

  let canvas;
  let frame;
  let config;
  let sourceMap;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    config = new DOMParser().parseFromString(CONFIG, 'text/xml');
    sourceMap = new cv.ui.manager.editor.visual.SourceMap();
    const marked = new DOMParser().parseFromString(sourceMap.getMarkedContent(config), 'text/xml');

    frame = document.createElement('iframe');
    frame.style.cssText = 'position: fixed; left: 0; top: 0; width: 600px; height: 500px; border: 0';
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    doc.body.innerHTML = marked.querySelector('main').outerHTML.replace(/<([\w-]+)([^>]*)\/>/g, '<$1$2></$1>');
    doc.querySelector('cv-page').classList.add('active');
    const style = doc.createElement('style');
    style.textContent = `body { margin: 0 } cv-page { display: block; width: 600px; height: 500px }
      cv-group { display: flex; height: 100px; margin-bottom: 20px } cv-group:not([open]) > * { display: none }
      cv-switch { width: 100px; height: 60px; margin: 20px }`;
    doc.head.appendChild(style);
    frame.contentWindow.QxConnector = { moving: false };

    canvas = new cv.ui.manager.editor.visual.TileCanvas();
    spyOn(canvas, 'getDocument').and.returnValue(doc);
    spyOn(canvas, 'getWindow').and.returnValue(frame.contentWindow);
    canvas.setSourceMap(sourceMap);
    canvas._createLayer(doc);
  });

  afterEach(() => {
    canvas.destroy();
    sourceMap.dispose();
    frame.remove();
  });

  const node = id => config.querySelector('#' + id);
  const rendered = id => frame.contentDocument.getElementById(id);

  const fire = (type, x, y) => {
    canvas._layer.setPointerCapture = () => {};
    canvas._layer.dispatchEvent(
      new frame.contentWindow.PointerEvent(type, { clientX: x, clientY: y, button: 0, pointerId: 1 })
    );
  };

  it('should find the innermost element', () => {
    const hit = (x, y) => canvas._hitTest(x, y).id;

    expect(hit(50, 50)).toBe('a');
    expect(hit(400, 50)).toBe('g1');
    expect(hit(50, 170)).toBe('g2');
    expect(hit(50, 450)).toBe('p');
  });

  it('should find the position to drop an element', () => {
    const target = (x, y) => {
      const res = canvas._findDropTarget(x, y, rendered('a'));
      return res && `${res.position} ${res.element.id}`;
    };

    expect(target(50, 50)).toBeNull();
    expect(target(170, 50)).toBe('before b');
    expect(target(250, 50)).toBe('after b');
    expect(target(500, 50)).toBe('after b');
    expect(target(500, 3)).toBe('before g1');
    // closed group
    expect(target(500, 130)).toBe('before g2');
    expect(target(500, 210)).toBe('after g2');
    // empty group
    expect(target(500, 290)).toBe('inside g3');
    expect(target(50, 450)).toBe('after g3');
  });

  it('should select and drag elements', () => {
    const selected = [];
    const moved = [];
    canvas.addListener('select', ev => selected.push(ev.getData()));
    canvas.addListener('move', ev => moved.push(ev.getData()));

    // a simple click does not move anything
    fire('pointerdown', 50, 50);
    fire('pointermove', 52, 50);
    fire('pointerup', 52, 50);

    expect(selected).toEqual([node('a')]);
    expect(moved).toEqual([]);

    fire('pointerdown', 50, 50);
    fire('pointermove', 250, 50);
    fire('pointerup', 250, 50);

    expect(moved).toEqual([{ node: node('a'), target: node('b'), position: 'after' }]);
    expect(rendered('a').style.opacity).toBe('');
  });

  it('should not drop elements where the editor does not allow it', () => {
    const moved = jasmine.createSpy('move');
    canvas.addListener('move', moved);
    canvas.setDropValidator(() => false);
    fire('pointerdown', 50, 50);
    fire('pointermove', 250, 50);

    expect(canvas._layer.classList.contains('forbidden')).toBeTrue();

    fire('pointerup', 250, 50);

    expect(moved).not.toHaveBeenCalled();
  });

  it('should move the rendered element to the position in the config', () => {
    node('g3').appendChild(node('a'));

    expect(canvas.syncPosition(node('a'))).toBeTrue();
    expect(rendered('a').parentElement.id).toBe('g3');

    node('g1').insertBefore(node('a'), node('b'));
    canvas.syncPosition(node('a'));

    expect(rendered('a').nextElementSibling.id).toBe('b');
    expect(rendered('g3').classList.contains('empty')).toBeTrue();
    expect(frame.contentWindow.QxConnector.moving).toBeFalse();
  });

  it('should not allow to operate the visu', () => {
    expect(frame.contentDocument.elementFromPoint(50, 50)).toBe(canvas._layer);
    expect(frame.contentDocument.body.inert).toBeTrue();
  });
});
