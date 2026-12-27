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
  let controller;
  // the config of the tests, changed by the describe blocks that need another one
  let source = CONFIG;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
  });

  beforeEach(() => {
    config = new DOMParser().parseFromString(source, 'text/xml');
    sourceMap = new cv.ui.manager.editor.visual.SourceMap();
    const marked = new DOMParser().parseFromString(sourceMap.getMarkedContent(config), 'text/xml');

    frame = document.createElement('iframe');
    frame.style.cssText = 'position: fixed; left: 0; top: 0; width: 600px; height: 500px; border: 0';
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    doc.body.innerHTML = marked.documentElement.innerHTML.replace(/<([\w-]+)([^>]*)\/>/g, '<$1$2></$1>');
    doc.querySelector('cv-page').classList.add('active');
    const style = doc.createElement('style');
    style.textContent = `body { margin: 0 } cv-page { display: block; width: 600px; height: 500px }
      cv-group { display: flex; height: 100px; margin-bottom: 20px } cv-group:not([open]) > * { display: none }
      cv-switch { width: 100px; height: 60px; margin: 20px }`;
    doc.head.appendChild(style);
    frame.contentWindow.QxConnector = { moving: false };
    controller = jasmine.createSpyObj('structureController', ['translate', 'observeVisibility']);
    frame.contentWindow.cv = { Application: { structureController: controller } };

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

  it('should paint again after another document has been loaded', () => {
    const { contentWindow } = frame;
    const callbacks = [];
    spyOn(contentWindow, 'requestAnimationFrame').and.callFake(callback => callbacks.push(callback));
    // left over from creating the layer
    canvas.__paintRequested = false;
    canvas._schedulePaint();
    canvas._schedulePaint();
    const { length } = callbacks;
    // the old window never calls it
    canvas.unload();
    canvas._createLayer(frame.contentDocument);
    canvas._schedulePaint();

    expect(callbacks.length).toBeGreaterThan(length);
    spyOn(canvas, '_paint');
    callbacks.pop()();

    expect(canvas._paint).toHaveBeenCalledTimes(1);
  });

  const fire = (type, x, y) => {
    canvas._layer.setPointerCapture = () => {};
    canvas._layer.dispatchEvent(
      new frame.contentWindow.PointerEvent(type, { clientX: x, clientY: y, button: 0, pointerId: 1 })
    );
  };

  it('should recognize the content of other editors', () => {
    expect(canvas._isOwnContent()).toBeTrue();
    const other = new cv.ui.manager.editor.visual.SourceMap();
    other.getMarkedContent(config);
    canvas.setSourceMap(other);

    expect(canvas._isOwnContent()).toBeFalse();
    canvas.setSourceMap(sourceMap);
    other.dispose();
  });

  describe('messages of the visu', () => {
    let handler;
    let received;
    let isActive;
    let popup;

    beforeEach(() => {
      isActive = true;
      received = [];
      popup = { getCurrentDomElement: () => null, close: jasmine.createSpy('close') };
      handler = { popups: { unknown: popup }, handleMessage: jasmine.createSpy('handleMessage') };
      Object.assign(frame.contentWindow.cv, {
        ui: { PopupHandler: handler },
        core: { notifications: { Router: { evaluateCondition: () => isActive } } }
      });
      canvas.addListener('message', ev => received.push(ev.getData()));
    });

    it('should send the errors to the editor', () => {
      const original = handler.handleMessage;
      canvas._interceptMessages(frame.contentWindow);
      canvas._interceptMessages(frame.contentWindow);
      const error = { topic: 'cv.error.1', title: 'Title', message: '<pre>a &lt; b<br>c</pre><div>Version</div>' };
      handler.handleMessage(error, {});
      isActive = false;
      handler.handleMessage({ topic: 'cv.client.connection' }, { type: 'error' });

      expect(received).toEqual([
        { topic: 'cv.error.1', title: 'Title', text: 'a < b\nc\nVersion', isActive: true },
        { topic: 'cv.client.connection', title: '', text: '', isActive: false }
      ]);
      expect(original).not.toHaveBeenCalled();
      // not from the visu itself
      const notification = { topic: 'cv.state.error', title: 'Door' };
      handler.handleMessage(notification, {});

      expect(original).toHaveBeenCalledOnceWith(notification, {});
      canvas.unload();
      handler.handleMessage(error, {});

      expect(received.length).toBe(2);
    });

    it('should also send what has already been shown', () => {
      const element = document.createElement('div');
      element.innerHTML = '<div class="head">Early</div><div class="main"><div class="message">Text</div></div>';
      popup.getCurrentDomElement = () => element;
      canvas._interceptMessages(frame.contentWindow);

      expect(received).toEqual([{ topic: 'unknown', title: 'Early', text: 'Text', isActive: true }]);
      expect(popup.close).toHaveBeenCalledTimes(1);
    });

    it('should not block any other popup', async () => {
      const doc = frame.contentDocument;
      canvas._paint();

      expect(canvas._boxes.catcher.style.clipPath).toBe('');
      const dialog = doc.createElement('div');
      dialog.className = 'popup popup_background';
      dialog.style.cssText = 'position: fixed; left: 50px; top: 60px; width: 100px; height: 80px';
      doc.body.appendChild(dialog);
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(canvas._boxes.catcher.style.clipPath).toMatch(/M ?50 60/);
      expect(doc.body.inert).toBeFalse();
      expect(dialog.inert).toBeFalse();
      expect(doc.querySelector('main').inert).toBeTrue();
      dialog.remove();
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(canvas._boxes.catcher.style.clipPath).toBe('');
      expect(doc.body.inert).toBeTrue();
      expect(doc.querySelector('main').inert).toBeFalse();
    });
  });

  it('should have a handle for every element that can be moved', () => {
    const moved = [];
    const { move } = canvas._boxes;
    const isShown = () => {
      canvas._paint();
      return move.style.display !== 'none';
    };
    canvas.addListener('moveElement', ev => moved.push(ev.getData()));
    canvas.setDragValidator(elem => elem !== node('p'));

    expect(isShown()).toBeFalse();
    canvas.setSelected(node('p'));

    expect(isShown()).toBeFalse();
    canvas.setSelected(node('g1'));

    expect(isShown()).toBeTrue();
    // cannot be operated
    canvas.setSelected(node('a'));

    expect(isShown()).toBeTrue();
    expect(canvas._operation).toBeFalsy();
    canvas._layer.setPointerCapture = () => {};
    move.dispatchEvent(
      new frame.contentWindow.PointerEvent('pointerdown', {
        clientX: 20,
        clientY: 20,
        button: 0,
        pointerId: 1,
        bubbles: true,
        composed: true
      })
    );
    // nothing has been moved yet
    expect(isShown()).toBeTrue();
    fire('pointermove', 230, 50);

    expect(isShown()).toBeFalse();
    fire('pointerup', 230, 50);

    expect(moved).toEqual([{ node: node('a'), target: node('b'), position: 'after' }]);
    expect(isShown()).toBeTrue();
  });

  it('should draw the frame around everything that belongs to a part of a tile', () => {
    const { selection, edit, move } = canvas._boxes;
    const getFrame = () => {
      canvas._paint();
      return ['left', 'top', 'width', 'height'].map(name => parseFloat(selection.style[name]));
    };
    const group = rendered('g1');
    group.innerHTML = `<cv-tile style="display:block;position:absolute;left:100px;top:40px;width:200px;height:200px">
      <cv-button style="display:block;position:absolute;left:50px;top:50px;width:40px;height:40px">
        <label style="position:absolute;left:-10px;top:40px;width:60px;height:20px"></label></cv-button></cv-tile>`;
    const [tile, button] = ['cv-tile', 'cv-button'].map(name => group.querySelector(name));
    const find = spyOn(canvas, '_findRendered').and.returnValue(button);
    canvas.setDragValidator(() => true);
    canvas.setEditValidator(() => true);
    canvas.setSelected(node('a'));

    // with the label below the button
    expect(getFrame()).toEqual([135, 85, 70, 70]);
    expect([move.style.left, move.style.top, edit.style.left]).toEqual(['121px', '71px', '191px']);
    // not larger than the tile
    button.style.left = '2px';

    expect(getFrame()).toEqual([100, 85, 57, 70]);
    // the whole tile still has the size of its box
    find.and.returnValue(tile);

    expect(getFrame()).toEqual([100, 40, 200, 200]);
  });

  it('should also find a button by its label', () => {
    const box = (left, top, width, height) =>
      `style="display:block;position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px"`;
    // the label of the first button is not in its row, the slider covers a part of it
    rendered('g1').style.height = '300px';
    rendered('g1').innerHTML = `<cv-tile data-cv-src="tile" ${box(100, 40, 200, 200)}>
      <cv-row data-cv-src="row" ${box(0, 50, 200, 40)}>
        <cv-button id="named" data-cv-src="named" ${box(50, 0, 40, 40)}><label class="button-label" ${box(-10, 40, 60, 20)}></label></cv-button>
      </cv-row>
      <cv-slider id="slider" data-cv-src="slider" ${box(0, 105, 200, 10)}></cv-slider>
      <cv-button ${box(150, 150, 20, 20)}><label class="button-label" ${box(0, 20, 20, 20)}></label></cv-button></cv-tile>`;

    expect(canvas._hitTest(170, 110).id).toBe('named');
    expect(canvas._hitTest(170, 135).id).toBe('named');
    expect(canvas._hitTest(170, 150).id).toBe('slider');
    expect(canvas._hitTest(120, 135).localName).toBe('cv-tile');
    // it belongs to the template of a widget
    expect(canvas._hitTest(260, 220).localName).toBe('cv-tile');
  });

  it('should have a button to edit the selected element', () => {
    const events = [];
    const { edit } = canvas._boxes;
    canvas.addListener('action', ev => events.push(ev.getData()));
    canvas.addListener('select', () => events.push('select'));
    canvas.setSelected(node('a'));
    canvas._paint();

    expect(edit.style.display).toBe('none');
    canvas.setEditValidator(elem => elem === node('a'));
    canvas._paint();
    const { right, top } = rendered('a').getBoundingClientRect();

    expect([edit.style.left, edit.style.top]).toEqual([right - 14 + 'px', top - 14 + 'px']);
    const { PointerEvent, MouseEvent } = frame.contentWindow;
    edit.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: right,
        clientY: top,
        button: 0,
        pointerId: 1,
        bubbles: true,
        composed: true
      })
    );

    // neither selects nor drags what is below it
    expect(canvas._drag).toBeFalsy();
    edit.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    edit.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, composed: true }));

    expect(events).toEqual(['edit']);
    canvas.setSelected(node('b'));
    canvas._paint();

    expect(edit.style.display).toBe('none');
  });

  it('should wait for the preview before it returns a backend', async () => {
    const client = {};
    let clients = {};
    frame.contentWindow.cv.io = { BackendConnections: { getClient: name => clients[name] } };

    expect(await canvas.getClient('main')).toBeNull();
    spyOn(canvas, 'setSource');
    canvas.load('some-visu');
    let found;
    const loading = canvas.getClient('main').then(result => (found = result));
    await Promise.resolve();

    expect(found).toBeUndefined();
    clients = { main: client };
    canvas.fireEvent('ready');
    await loading;

    expect(found).toBe(client);
  });

  describe('elements that are not visible in the visu', () => {
    beforeAll(() => {
      source = `<config><main><cv-page id="p">
        <cv-group id="g1" open="true"><cv-switch id="a"/></cv-group>
        <cv-dynamic id="d"><cv-ref id="r" selector="#g1" when="1"/><cv-address>1/1/1</cv-address></cv-dynamic>
        <h1 id="h"/>
      </cv-page></main></config>`;
    });

    afterAll(() => {
      source = CONFIG;
    });

    const show = () => {
      const copy = rendered('g1').cloneNode(true);
      copy.id = 'copy';
      rendered('r').append(copy);
      rendered('r').setAttribute('active', 'true');
      rendered('d').style.display = 'contents';
      rendered('r').style.display = 'contents';
    };

    it('should select dynamic content that is empty', () => {
      const rect = rendered('d').getBoundingClientRect();

      expect(rect.height).toBeGreaterThan(40);
      expect(canvas._hitTest(300, rect.top + 20)).toBe(rendered('d'));
    });

    it('should select dynamic content by the copies it shows', () => {
      show();
      const copy = rendered('copy').getBoundingClientRect();

      expect(rendered('d').getBoundingClientRect().height).toBe(0);
      const rect = canvas._getRect(rendered('d'));

      expect([rect.left, rect.top, rect.width, rect.height]).toEqual([copy.left, copy.top, copy.width, copy.height]);
      // also by the widgets in it
      expect(canvas._findSelectable(copy.left + 50, copy.top + 40)).toBe(rendered('d'));
      canvas.setSelected(node('d'));
      canvas._paint();

      expect(canvas._boxes.selection.style.height).toBe(copy.height + 'px');
      expect(canvas._isOperable(rendered('d'))).toBeFalse();
    });

    it('should select an empty heading', () => {
      expect(rendered('h').getBoundingClientRect().height).toBeGreaterThan(20);
    });

    it('should show elements that are hidden by an address', () => {
      const win = frame.contentWindow;
      const hide = jasmine.createSpy('applyVisibility');
      const AbstractComponent = function (element, visibility, widget) {
        this._element = element;
        element._instance = this;
        this.isWidget = () => !!widget;
        this.getVisibility = () => visibility;
      };
      AbstractComponent.prototype._applyVisibility = hide;
      win.cv.ui = { structure: { tile: { components: { AbstractComponent } } } };
      const hidden = new AbstractComponent(rendered('d'), 'excluded');
      rendered('d').style.display = 'none';
      const tile = frame.contentDocument.createElement('cv-tile');
      rendered('a').append(tile);
      const widget = new AbstractComponent(tile, 'visible', true);
      canvas._interceptVisibility(win);

      expect(rendered('d').style.display).toBe('');
      expect(rendered('d').hasAttribute('data-cv-hidden')).toBeTrue();
      hidden._applyVisibility('visible', 'excluded');

      expect(rendered('d').hasAttribute('data-cv-hidden')).toBeFalse();
      widget._applyVisibility('hidden', 'visible');

      expect(rendered('a').hasAttribute('data-cv-hidden')).toBeTrue();
      expect(hide).not.toHaveBeenCalled();

      // parts of a widget that cannot be selected
      new AbstractComponent(frame.contentDocument.createElement('div'), 'visible')._applyVisibility(
        'hidden',
        'visible'
      );

      expect(hide).toHaveBeenCalledOnceWith('hidden', 'visible');
    });
  });

  it('should drag new elements from outside', () => {
    spyOn(HTMLElement.prototype, 'setPointerCapture');
    spyOn(canvas, '_getFrameRect').and.callFake(() => frame.getBoundingClientRect());
    frame.style.left = '100px';
    const inserted = [];
    canvas.addListener('insertElement', ev => inserted.push(ev.getData()));
    const newNode = config.createElement('cv-switch');
    const getGhost = () => document.querySelector('.cv-visual-editor-ghost');
    const drag = (type, x, y) => getGhost().dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y }));
    const start = () => {
      canvas.startDrag(newNode, 'Switch', new PointerEvent('pointermove', { clientX: 10, clientY: 10, pointerId: 1 }));
    };
    start();

    expect(getGhost().textContent).toBe('Switch');
    // not above the canvas
    expect(canvas._drag.target).toBeNull();
    drag('pointerup');

    expect(getGhost()).toBeNull();
    expect(inserted).toEqual([]);

    start();
    drag('pointermove', 270, 50);
    drag('pointerup');

    expect(inserted).toEqual([{ node: newNode, target: node('b'), position: 'before' }]);
    expect(getGhost()).toBeNull();
    expect(canvas._drag).toBeNull();

    start();
    drag('pointermove', 270, 50);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(getGhost()).toBeNull();
    expect(inserted.length).toBe(1);

    // not possible as long as nothing is rendered
    canvas._layer = null;
    start();

    expect(getGhost()).toBeNull();
  });

  describe('changing the size', () => {
    let resized;
    const press = () => {
      canvas._layer.setPointerCapture = () => {};
      canvas._boxes.handle.dispatchEvent(
        new frame.contentWindow.PointerEvent('pointerdown', {
          clientX: 120,
          clientY: 80,
          button: 0,
          pointerId: 1,
          bubbles: true,
          composed: true
        })
      );
    };
    const handle = () => {
      canvas._paint();
      return canvas._boxes.handle.style.display !== 'none';
    };

    beforeEach(() => {
      const doc = frame.contentDocument;
      const style = doc.createElement('style');
      style.textContent = `cv-switch[size="2x1"] { width: 240px } cv-switch[size="1x2"] { height: 140px }
        cv-switch[size="2x2"] { width: 240px; height: 140px }`;
      doc.head.appendChild(style);
      resized = [];
      canvas.addListener('resizeElement', ev => resized.push(ev.getData()));
      canvas.setSizeProvider(elem => (elem.nodeName === 'cv-switch' ? ['1x1', '2x1', '1x2', '2x2'] : []));
      canvas.setSelected(node('a'));
    });

    it('should only be possible for elements with several sizes', () => {
      expect(handle()).toBeTrue();
      canvas.setSelected(node('g1'));

      expect(handle()).toBeFalse();
      canvas.setSelected(null);

      expect(handle()).toBeFalse();
      // nothing would change
      canvas.setSizeProvider(() => ['1x1']);
      canvas.setSelected(node('b'));

      expect(handle()).toBeFalse();
      expect(rendered('a').hasAttribute('size')).toBeFalse();
    });

    it('should use the size that fits best', () => {
      press();
      fire('pointermove', 230, 90);

      expect(rendered('a').getAttribute('size')).toBe('2x1');
      canvas._paint();

      expect(canvas._boxes.size.textContent).toBe('2x1');
      fire('pointermove', 230, 180);

      expect(rendered('a').getAttribute('size')).toBe('2x2');
      fire('pointerup', 230, 180);

      expect(resized).toEqual([{ node: node('a'), size: '2x2' }]);
      // the editor changes it
      expect(rendered('a').hasAttribute('size')).toBeFalse();
      expect(canvas._resize).toBeNull();
    });

    it('should not change anything without a new size', () => {
      press();
      fire('pointermove', 230, 90);
      fire('pointermove', 125, 85);
      fire('pointerup', 125, 85);
      press();
      fire('pointermove', 230, 90);
      canvas._layer.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown', { key: 'Escape' }));

      expect(rendered('a').hasAttribute('size')).toBeFalse();
      fire('pointerup', 230, 90);

      expect(resized).toEqual([]);
      expect(canvas._selected).toBe(node('a'));
    });

    it('should know the default size of a template', () => {
      const template = frame.contentDocument.createElement('template');
      template.id = 'switch';
      template.setAttribute('size', '2x1');
      frame.contentDocument.body.appendChild(template);
      node('a').setAttribute('size', '1x1');
      rendered('a').setAttribute('size', '1x1');
      press();
      fire('pointermove', 230, 90);
      fire('pointerup', 230, 90);

      // nothing has to be configured for it
      expect(resized).toEqual([{ node: node('a'), size: null }]);
    });
  });

  it('should move the frame when the visu changes the size of the tiles', async () => {
    const { documentElement } = frame.contentDocument;
    canvas.setSelected(node('b'));
    rendered('a').style.width = 'var(--width, 100px)';
    canvas._paint();
    const left = canvas._boxes.selection.getBoundingClientRect().left;
    documentElement.style.setProperty('--width', '150px');
    await new Promise(resolve => {
      setTimeout(resolve, 100);
    });

    expect(canvas._boxes.selection.getBoundingClientRect().left).toBe(left + 50);
  });

  it('should show a hint on empty pages', () => {
    const hint = () => {
      canvas._paint();
      return canvas._boxes.hint.style.display === 'block' ? canvas._boxes.hint.textContent : null;
    };
    canvas.setEmptyHint('empty');

    expect(hint()).toBeNull();
    for (const child of Array.from(rendered('p').children)) {
      if (child.localName !== 'cv-page') {
        child.remove();
      }
    }

    expect(hint()).toBe('empty');
  });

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
    canvas.addListener('moveElement', ev => moved.push(ev.getData()));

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
    canvas.addListener('moveElement', moved);
    canvas.setDropValidator(() => false);
    fire('pointerdown', 50, 50);
    fire('pointermove', 250, 50);

    expect(canvas._layer.classList.contains('forbidden')).toBeTrue();

    fire('pointerup', 250, 50);

    expect(moved).not.toHaveBeenCalled();
  });

  it('should move the rendered element to the position in the config', () => {
    node('g3').appendChild(node('a'));

    expect(canvas.sync(node('a'))).toBeTrue();
    expect(rendered('a').parentElement.id).toBe('g3');

    node('g1').insertBefore(node('a'), node('b'));
    canvas.sync(node('a'));

    expect(rendered('a').nextElementSibling.id).toBe('b');
    expect(rendered('g3').classList.contains('empty')).toBeTrue();
    expect(frame.contentWindow.QxConnector.moving).toBeFalse();
  });

  it('should not allow to operate the visu', () => {
    expect(frame.contentDocument.elementFromPoint(50, 50)).toBe(canvas._layer);
    expect(frame.contentDocument.body.inert).toBeTrue();
  });

  const ids = parent => Array.from(rendered(parent).children).map(child => child.id).join('');

  describe('operating the selected widget', () => {
    let client;
    let connections;
    let written;

    beforeEach(() => {
      rendered('a').innerHTML =
        '<cv-button style="display: block; height: 40px"><cv-address>1/4/0</cv-address></cv-button>';
      written = [];
      client = {
        write: (...args) => written.push(args.slice(0, 2)),
        isConnected: () => true,
        getName: () => 'main',
        getType: () => 'knxd'
      };
      connections = { getClient: () => client };
      canvas._interceptWrites({ cv: { io: { BackendConnections: connections } } });
    });

    const address = () => rendered('a').querySelector('cv-address');
    const send = (value, encoded, source) => {
      address().dispatchEvent(new frame.contentWindow.CustomEvent('sendState', { detail: { value, source } }));
      connections.getClient().write('1/4/0', encoded, address());
    };
    const operate = id => {
      canvas.setSelected(node(id));
      canvas._startOperation();
      canvas._paint();
      return !!canvas._operation;
    };

    it('should only be possible for widgets that send something', () => {
      expect(operate('a')).toBeTrue();
      expect(operate('b')).toBeFalse();
      expect(operate('g1')).toBeFalse();
      address().setAttribute('mode', 'read');

      expect(operate('a')).toBeFalse();
      address().removeAttribute('mode');
      address().textContent = '-';

      expect(operate('a')).toBeFalse();
      rendered('b').innerHTML = '<cv-popup></cv-popup>';

      expect(operate('b')).toBeTrue();
    });

    it('should start after a delay, a double click must not operate the widget', () => {
      jasmine.clock().install();
      try {
        const { OPERATION_DELAY } = cv.ui.manager.editor.visual.TileCanvas;
        fire('pointerdown', 50, 50);
        jasmine.clock().tick(OPERATION_DELAY + 1);

        // still pressed
        expect(canvas._operation).toBeNull();
        fire('pointerup', 50, 50);
        jasmine.clock().tick(OPERATION_DELAY - 50);
        fire('pointerdown', 50, 50);
        fire('pointerup', 50, 50);
        jasmine.clock().tick(OPERATION_DELAY - 50);

        expect(canvas._operation).toBeNull();
        jasmine.clock().tick(100);

        expect(canvas._operation.element).toBe(rendered('a'));
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('should only release the selected widget', () => {
      const doc = frame.contentDocument;
      operate('a');

      expect(rendered('a').contains(doc.elementFromPoint(50, 50))).toBeTrue();
      expect(doc.elementFromPoint(190, 50)).toBe(canvas._layer);
      expect(doc.body.inert).toBeFalse();
      expect(rendered('b').inert).toBeTrue();
      expect(rendered('g2').inert).toBeTrue();
      expect(rendered('g1').inert).toBeFalse();
      canvas.setSelected(null);

      expect(doc.elementFromPoint(50, 50)).toBe(canvas._layer);
      expect(doc.body.inert).toBeTrue();
      expect(rendered('b').inert).toBeFalse();
    });

    it('should only show the values in the test mode', async () => {
      operate('a');
      const source = jasmine.createSpyObj('button', ['confirmCommand']);
      send(1, '81', source);
      canvas._paint();

      expect(written).toEqual([]);
      expect(canvas._boxes.sent.style.display).toBe('block');
      expect(canvas._boxes.sent.textContent).toContain('1/4/0 = 1 (81)');
      expect(canvas._boxes.sent.classList.contains('live')).toBeFalse();
      // the button does not wait for an answer
      await Promise.resolve();

      expect(source.confirmCommand).toHaveBeenCalled();
      canvas.setSelected(null);
      canvas._paint();

      expect(canvas._boxes.sent.style.display).toBe('none');
    });

    it('should send the values in the live mode', () => {
      operate('a');
      send(1, '81');
      address().lastSentValue = '81';
      canvas.setOperationMode('live');
      send(1, '81');
      canvas._paint();

      // the same value has not been sent before
      expect(address().lastSentValue).toBeNull();
      expect(written).toEqual([['1/4/0', '81']]);
      expect(canvas._boxes.sent.classList.contains('live')).toBeTrue();
      expect(canvas._boxes.selection.classList.contains('live')).toBeTrue();
    });

    it('should not send a delayed value of the test mode', () => {
      operate('a');
      address().dispatchEvent(new frame.contentWindow.CustomEvent('sendState', { detail: { value: 1 } }));
      canvas.setOperationMode('live');
      connections.getClient().write('1/4/0', '81', address());

      expect(written).toEqual([]);
    });

    it('should let the editor show other pages', () => {
      const pages = [];
      canvas.addListener('pageRequest', ev => pages.push(ev.getData()));
      client.getType = () => 'system';
      connections.getClient('system').write('nav:current-page', 'p');

      expect(pages).toEqual([]);
      canvas.setOperationMode('live');
      connections.getClient('system').write('nav:current-page', 'p');

      expect(pages).toEqual(['p']);
      expect(written).toEqual([]);
    });

    it('should move the widget with the handle', () => {
      const moved = [];
      canvas.addListener('moveElement', ev => moved.push(ev.getData()));
      operate('a');
      canvas._layer.setPointerCapture = () => {};
      canvas._boxes.move.dispatchEvent(
        new frame.contentWindow.PointerEvent('pointerdown', {
          clientX: 20,
          clientY: 20,
          button: 0,
          pointerId: 1,
          bubbles: true,
          composed: true
        })
      );

      expect(canvas._operation).toBeNull();
      fire('pointermove', 230, 50);
      fire('pointerup', 230, 50);

      expect(moved).toEqual([{ node: node('a'), target: node('b'), position: 'after' }]);
    });

    it('should handle the shortcuts of the editor in the widget', () => {
      const actions = [];
      canvas.addListener('action', ev => actions.push(ev.getData()));
      operate('a');
      const press = (key, options) =>
        rendered('a').dispatchEvent(
          new frame.contentWindow.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })
        );
      press('z', { ctrlKey: true });
      press('Delete');
      // operates the widget
      press('Enter');

      expect(actions).toEqual(['undo', 'delete']);
      press('Escape');

      expect(canvas._selected).toBeNull();
    });

    it('should only leave the shortcuts to a text field that it needs itself', () => {
      const actions = [];
      canvas.addListener('action', ev => actions.push(ev.getData()));
      operate('a');
      rendered('a').insertAdjacentHTML('beforeend', '<input type="text"/>');
      const press = key =>
        rendered('a')
          .querySelector('input')
          .dispatchEvent(
            new frame.contentWindow.KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true })
          );
      press('z');
      press('e');

      expect(actions).toEqual(['show-visu']);
    });

    it('should close a popup before anything else', () => {
      rendered('a').insertAdjacentHTML(
        'beforeend',
        '<cv-popup open style="position: fixed; left: 300px; top: 300px; width: 100px; height: 100px"></cv-popup>'
      );
      const popup = rendered('a').querySelector('cv-popup');
      popup.addEventListener('close', () => popup.removeAttribute('open'));
      operate('a');

      expect(frame.contentDocument.elementFromPoint(350, 350)).toBe(popup);
      fire('pointerdown', 190, 50);

      expect(popup.hasAttribute('open')).toBeFalse();
      expect(canvas._selected).toBe(node('a'));
    });

    it('should support overlapping holes', () => {
      const { getClipPath } = cv.ui.manager.editor.visual.TileCanvas;
      const outside = 'M0 0H100000V100000H0Z';

      expect(getClipPath([])).toBe(outside);
      expect(getClipPath([new DOMRect(0, 0, 10, 10), new DOMRect(5, 5, 10, 10), new DOMRect(1, 1, 0, 0)])).toBe(
        outside + 'M0 0H10V5H0ZM0 5H10V10H0ZM10 5H15V10H10ZM5 10H15V15H5Z'
      );
    });
  });

  it('should render added elements and remove deleted ones', () => {
    const copy = node('a').cloneNode(true);
    copy.setAttribute('id', 'new');
    node('b').before(copy);

    expect(canvas.sync(copy)).toBeTrue();
    expect(ids('g1')).toBe('anewb');
    expect(rendered('new').namespaceURI).toBe('http://www.w3.org/1999/xhtml');
    expect(canvas._getNode(rendered('new'))).toBe(copy);
    expect(controller.translate).toHaveBeenCalledTimes(1);
    expect(controller.observeVisibility).not.toHaveBeenCalled();

    copy.remove();

    expect(canvas.sync(copy)).toBeTrue();
    expect(ids('g1')).toBe('ab');

    // a group with its content
    const group = node('g1').cloneNode(true);
    group.setAttribute('id', 'g4');
    node('g3').after(group);
    canvas.sync(group);

    expect(ids('p')).toBe('g1g2g3g4');
    expect(Array.from(rendered('g4').children).map(child => canvas._getNode(child))).toEqual(
      Array.from(group.children)
    );
  });

  it('should maintain the empty state of groups', () => {
    node('g3').append(node('c'));
    canvas.sync(node('c'));

    expect(rendered('g2').classList.contains('empty')).toBeTrue();
    expect(rendered('g3').classList.contains('empty')).toBeFalse();
  });

  it('should render changed elements again', () => {
    node('a').setAttribute('mapping', 'OnOff');
    node('a').setAttribute('data-src', 'image.png');
    const old = rendered('a');

    expect(canvas.refresh(node('a'))).toBeTrue();
    expect(rendered('a')).not.toBe(old);
    expect(rendered('a').getAttribute('mapping')).toBe('OnOff');
    expect(ids('g1')).toBe('ab');
    // to load it when it gets visible
    expect(controller.observeVisibility).toHaveBeenCalledTimes(1);

    // unknown element
    expect(canvas.refresh(config.documentElement)).toBeFalse();
  });

  it('should open closed groups to show an element', () => {
    rendered('g2').prepend(frame.contentDocument.createElement('summary'));
    canvas.reveal(node('c'));

    expect(rendered('g2').hasAttribute('open')).toBeTrue();
    // only in the preview
    expect(node('g2').hasAttribute('open')).toBeFalse();

    // still open when it is rendered again
    canvas.refresh(node('g2'));

    expect(rendered('g2').hasAttribute('open')).toBeTrue();

    // but not when the user has changed it in the config
    node('g2').setAttribute('open', 'false');
    canvas.refresh(node('g2'));

    expect(rendered('g2').getAttribute('open')).toBe('false');
  });

  it('should translate keys to actions', () => {
    const actions = [];
    const outside = jasmine.createSpy('keydown');
    frame.contentDocument.addEventListener('keydown', outside);
    canvas.addListener('action', ev => actions.push(ev.getData()));
    const press = (key, options) =>
      canvas._layer.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown', { key, bubbles: true, ...options }));
    press('Delete');
    press('Enter');
    press('d', { ctrlKey: true });
    press('V', { metaKey: true });
    press('d');
    press('z', { ctrlKey: true, shiftKey: true });
    press('e', { ctrlKey: true });

    expect(actions).toEqual(['delete', 'edit', 'duplicate', 'paste', 'show-visu']);
    // the visu has its own shortcuts
    expect(outside).not.toHaveBeenCalled();
  });

  it('should select the element before the context menu is opened', () => {
    const events = [];
    spyOn(canvas, '_getFrameRect').and.callFake(() => frame.getBoundingClientRect());
    canvas.addListener('select', ev => events.push(ev.getData().getAttribute('id')));
    canvas.addListener('menu', ev => events.push(ev.getData()));
    frame.style.left = '30px';
    frame.style.top = '40px';
    canvas._layer.dispatchEvent(new frame.contentWindow.MouseEvent('contextmenu', { clientX: 50, clientY: 50 }));

    expect(events).toEqual(['a', { left: 80, top: 90 }]);
  });

  it('should load the visu again when the browser only opened the empty page', () => {
    canvas.load('/visu');
    spyOn(canvas, 'getSource').and.returnValue('about:blank');
    spyOn(canvas, 'setSource');
    canvas._onFrameLoad();

    expect(canvas.setSource).toHaveBeenCalledOnceWith('/visu');
    canvas.unload();
    canvas.setSource.calls.reset();
    canvas._onFrameLoad();

    expect(canvas.setSource).not.toHaveBeenCalled();
  });

  describe('with a header, a footer and a menu', () => {
    beforeAll(() => {
      source = `<config><header id="h"><cv-group id="hg" open="true"><cv-switch id="s"/><cv-switch id="t"/></cv-group></header>
        <main><cv-page id="p"><cv-group id="g1" open="true"><cv-switch id="a"/></cv-group></cv-page>
        <cv-page id="q"><cv-page id="r"/></cv-page></main>
        <footer id="f"><nav id="n"><cv-menu id="m"/></nav></footer></config>`;
    });

    afterAll(() => {
      source = CONFIG;
    });

    beforeEach(() => {
      const doc = frame.contentDocument;
      const style = doc.createElement('style');
      // the menu floats above the page, so the elements around it have no height
      style.textContent = `cv-page:not(.active) { display: none } header { padding-top: 20px } cv-group { margin: 0 }
        cv-menu { position: fixed; left: 100px; top: 400px; width: 300px; height: 50px }
        .link, p { position: absolute; top: 0; width: 100px; height: 50px; margin: 0 } p { left: 100px }`;
      doc.head.appendChild(style);
      rendered('m').innerHTML = `<ul><li><div class="link" data-page-id="p">P</div></li><li><div class="details">
        <div class="summary"><p>Q</p></div><ul style="display: none"><li><div class="link" data-page-id="r">R</div></li></ul>
        </div></li></ul>`;
    });

    const select = (x, y) => {
      const selected = [];
      const id = canvas.addListener('select', ev => selected.push(ev.getData()));
      fire('pointerdown', x, y);
      fire('pointerup', x, y);
      canvas.removeListenerById(id);
      return selected.map(elem => elem && elem.id).join();
    };

    it('should select everything in them', () => {
      expect(select(70, 60)).toBe('s');
      expect(select(500, 60)).toBe('hg');
      expect(select(500, 10)).toBe('h');
      // the page starts below of the header
      expect(select(70, 180)).toBe('a');
      expect(select(350, 420)).toBe('m');
    });

    it('should select the pages with the entries of the menu', () => {
      expect(select(150, 420)).toBe('p');
      expect(select(150, 420)).toBe('m');
      // has no link, because it has no content
      expect(select(250, 420)).toBe('q');
      expect(select(150, 420)).toBe('p');
    });

    it('should not switch to the menu when the context menu is opened', () => {
      spyOn(canvas, '_getFrameRect').and.returnValue(frame.getBoundingClientRect());
      canvas.setSelected(node('p'));
      canvas._layer.dispatchEvent(new frame.contentWindow.MouseEvent('contextmenu', { clientX: 150, clientY: 420 }));

      expect(canvas._selected).toBe(node('p'));
    });

    it('should drop elements in them', () => {
      expect(canvas._findDropTarget(240, 60, rendered('a'))).toEqual({
        element: rendered('t'),
        position: 'after',
        horizontal: true
      });
      expect(canvas._findDropTarget(70, 180, rendered('s')).element).toBe(rendered('a'));
    });
  });

  describe('with a title bar, a popup and a tile', () => {
    beforeAll(() => {
      source = `<config><main><cv-page id="p">
        <cv-group id="g1" open="true"><summary id="sum"><cv-button id="b1"/></summary><cv-switch id="a"/></cv-group>
        <cv-group id="g2"><summary id="sum2"><cv-button id="b2"/></summary><cv-switch id="c"/></cv-group>
        <cv-widget id="w"><cv-tile id="t"><cv-button id="b3"/></cv-tile></cv-widget>
        <cv-status id="s"><cv-popup id="pop"><cv-switch id="in"/></cv-popup></cv-status>
      </cv-page></main></config>`;
    });

    afterAll(() => {
      source = CONFIG;
    });

    beforeEach(() => {
      const doc = frame.contentDocument;
      const style = doc.createElement('style');
      style.textContent = `cv-group { flex-wrap: wrap; height: auto; margin: 0 } cv-group > summary, cv-group:not([open]) > summary { display: block;
        width: 600px; height: 40px } cv-button { display: block; width: 40px; height: 40px }
        cv-switch { display: block; margin: 0 } cv-widget, cv-tile { display: block; width: 100px; height: 60px }
        cv-status { display: block; width: 100px; height: 60px } cv-popup:not([open]) { display: none }
        cv-popup { position: fixed; left: 300px; top: 300px; width: 200px; height: 150px }`;
      doc.head.appendChild(style);
      rendered('pop').addEventListener('close', () => rendered('pop').removeAttribute('open'));
    });

    const press = (x, y) => {
      fire('pointerdown', x, y);
      fire('pointerup', x, y);
      return canvas._selected && canvas._selected.id;
    };
    const center = id => {
      const rect = rendered(id).getBoundingClientRect();
      return [rect.left + rect.width / 2, rect.top + rect.height / 2];
    };

    it('should select what is in the title bar, also of closed groups', () => {
      expect(press(...center('b1'))).toBe('b1');
      expect(press(...center('b2'))).toBe('b2');
      // the title bar itself belongs to the group
      expect(press(...center('sum'))).toBe('g1');
      expect(press(...center('sum2'))).toBe('g2');
    });

    it('should only drop elements in the title bar that are allowed there', () => {
      canvas.setDropValidator((elem, target) => elem.nodeName === 'cv-button' && target.closest('summary') !== null);
      const [x, y] = center('sum');
      canvas._drag = { node: node('b2'), element: rendered('b2') };

      expect(canvas._findDropTarget(x, y, rendered('b2')).element).toBe(rendered('b1'));
      canvas._drag = { node: node('c'), element: rendered('c') };

      expect(canvas._findDropTarget(x, y, rendered('c')).element).toBe(rendered('a'));
      canvas._drag = null;
    });

    it('should select the parts of a tile after the widget', () => {
      expect(press(...center('b3'))).toBe('w');
      expect(press(...center('b3'))).toBe('b3');
      canvas._onKeyDown(new KeyboardEvent('keydown', { key: 'Escape' }));

      expect(canvas._selected.id).toBe('t');
    });

    it('should show the popup while it is edited', () => {
      canvas.setSelected(node('pop'));

      expect(rendered('pop').hasAttribute('open')).toBeTrue();
      const outside = jasmine.createSpy('pointerup');
      frame.contentDocument.addEventListener('pointerup', outside);

      expect(press(...center('in'))).toBe('in');
      // would close a modal popup
      expect(outside).not.toHaveBeenCalled();
      expect(rendered('pop').hasAttribute('open')).toBeTrue();
      // everything else is behind of it
      expect(canvas._hitTest(...center('a'))).toBeNull();
      canvas._onKeyDown(new KeyboardEvent('keydown', { key: 'Escape' }));

      expect(canvas._selected.id).toBe('pop');
      expect(press(...center('a'))).toBe('s');
      expect(rendered('pop').hasAttribute('open')).toBeFalse();
      expect(press(...center('a'))).toBe('a');
    });

    it('should not move the only element of a popup', () => {
      canvas.setSelected(node('in'));

      expect(canvas._canDrag(node('in'), rendered('in'))).toBeFalse();
      const other = rendered('in').cloneNode(true);
      other.id = 'other';
      rendered('pop').appendChild(other);

      expect(canvas._canDrag(node('in'), rendered('in'))).toBeTrue();
      other.remove();
      canvas.setSelected(node('a'));

      expect(canvas._canDrag(node('a'), rendered('a'))).toBeTrue();
    });

    it('should keep the popup open when it is rendered again', () => {
      canvas.setSelected(node('in'));
      const old = rendered('pop');
      canvas.refresh(node('s'));

      expect(rendered('pop')).not.toBe(old);
      expect(rendered('pop').hasAttribute('open')).toBeTrue();
    });
  });

  describe('with a list', () => {
    beforeAll(() => {
      source = `<config><main><cv-page id="p">
        <cv-list id="l"><model id="m"><cv-data id="d0"/><cv-data id="d1"/><cv-data id="d2"/></model></cv-list>
        <cv-list id="script"><model><cv-data id="x"/><script/></model></cv-list>
      </cv-page></main></config>`;
    });

    afterAll(() => {
      source = CONFIG;
    });

    // sorted, so the order is not the one of the config
    const fill = id => {
      const ul = frame.contentDocument.createElement('ul');
      ul.style = 'margin: 0; padding: 20px 0 0 0';
      [2, 0, 1].forEach((index, row) => {
        const entry = frame.contentDocument.createElement('cv-listitem');
        entry.setAttribute('data-row', row);
        entry.style = 'display: block; height: 30px';
        entry.$$model = { index };
        ul.appendChild(entry);
      });
      rendered(id).replaceChildren(ul);
      rendered(id).style = 'display: block; width: 200px; height: 110px';
      return Array.from(ul.children);
    };
    const press = (x, y) => {
      fire('pointerdown', x, y);
      fire('pointerup', x, y);
      return canvas._selected && canvas._selected.id;
    };
    const center = element => {
      const rect = element.getBoundingClientRect();
      return [rect.left + rect.width / 2, rect.top + rect.height / 2];
    };

    it('should select the entries after the list', () => {
      const entries = fill('l');

      expect(press(...center(entries[0]))).toBe('l');
      expect(press(...center(entries[0]))).toBe('d2');
      expect(canvas._findRendered(node('d2'))).toBe(entries[0]);
      expect(press(...center(entries[1]))).toBe('d0');
      // next to the entries
      const { left, top } = rendered('l').getBoundingClientRect();

      expect(press(left + 5, top + 5)).toBe('l');
      press(...center(entries[1]));
      canvas._onKeyDown(new KeyboardEvent('keydown', { key: 'Escape' }));

      expect(canvas._selected.id).toBe('l');
    });

    it('should move the entries inside of the list', () => {
      const [first, second, third] = fill('l');
      const rect = third.getBoundingClientRect();

      expect(canvas._canDrag(node('d2'), first)).toBeTrue();
      expect(canvas._findDropTarget(rect.left + 100, rect.bottom - 3, first)).toEqual({
        element: third,
        position: 'after',
        horizontal: false
      });
      expect(canvas._findDropTarget(...center(first), first)).toBeNull();
      expect(canvas._findDropTarget(rect.left + 100, rect.bottom + 300, first)).toBeNull();
      second.remove();
      third.remove();

      expect(canvas._canDrag(node('d2'), first)).toBeFalse();
    });

    it('should find entries that are created later', async () => {
      canvas.setSelected(node('d1'));

      expect(canvas._findRendered(node('d1'))).toBe(rendered('l'));
      expect(canvas._canDrag(node('d1'), rendered('l'))).toBeFalse();
      const update = spyOn(canvas, '_updateOperation').and.callThrough();
      const entries = fill('l');
      await new Promise(resolve => setTimeout(resolve, 20));

      expect(update).toHaveBeenCalled();
      expect(canvas._findRendered(node('d1'))).toBe(entries[2]);
    });

    it('should not select entries that come from somewhere else', () => {
      const entries = fill('script');

      expect(press(...center(entries[0]))).toBe('script');
      expect(press(...center(entries[0]))).toBe('script');
    });
  });

  describe('with several tiles', () => {
    beforeAll(() => {
      source = `<config><main><cv-page id="p"><cv-group id="g" open="true">
        <summary id="sum"><cv-button id="b0"/></summary>
        <cv-widget id="w1"><cv-tile id="t1"><cv-row id="r1"><cv-button id="b1"/><cv-button id="b2"/></cv-row><cv-row id="r2"/></cv-tile></cv-widget>
        <cv-widget id="w2"><cv-tile id="t2"><cv-row id="r3"><cv-button id="b3"/></cv-row></cv-tile></cv-widget>
        <cv-widget id="w3"><cv-tile id="t3"/></cv-widget>
        <cv-switch id="s"/>
      </cv-group></cv-page></main></config>`;
    });

    afterAll(() => {
      source = CONFIG;
    });

    beforeEach(() => {
      const style = frame.contentDocument.createElement('style');
      // the widgets are at 0, 120, 240 and 360, their rows at 40 and 90 with a height of 40
      style.textContent = `cv-group { flex-wrap: wrap; height: auto; margin: 0 }
        cv-group > summary { display: block; width: 600px; height: 40px }
        cv-widget, cv-group > cv-switch { display: block; width: 100px; height: 150px; margin: 0 20px 0 0 }
        cv-tile { display: block; height: 150px } cv-row { display: flex; height: 40px; margin-bottom: 10px }
        cv-button { display: block; width: 30px; height: 30px }`;
      frame.contentDocument.head.appendChild(style);
      // like the schema: buttons in title bars, tiles and rows, rows only in tiles, widgets only in groups
      const parents = {
        'cv-button': ['summary', 'cv-tile', 'cv-row'],
        'cv-row': ['cv-tile'],
        'cv-widget': ['cv-group'],
        'cv-switch': ['cv-group']
      };
      canvas.setDropValidator((elem, target, position) => {
        const parent = position === 'inside' ? target : target.parentNode;
        return parents[elem.nodeName].includes(parent.nodeName);
      });
    });

    afterEach(() => {
      canvas._drag = null;
    });

    const target = (x, y, id) => {
      canvas._drag = { node: node(id), element: rendered(id) };
      const res = canvas._findDropTarget(x, y, rendered(id));
      return res && `${res.position} ${res.element.id}`;
    };

    it('should drop parts of a tile in another one', () => {
      expect(target(125, 55, 'b1')).toBe('before b3');
      expect(target(200, 55, 'b1')).toBe('after b3');
      // below the only row
      expect(target(150, 170, 'b1')).toBe('after r3');
      // a tile without content
      expect(target(270, 100, 'b1')).toBe('inside t3');
      // from the title bar
      expect(target(125, 55, 'b0')).toBe('before b3');
    });

    it('should drop parts in another row of the same tile', () => {
      expect(target(50, 110, 'b1')).toBe('inside r2');
      expect(target(35, 55, 'b1')).toBe('before b2');
      // it is already there
      expect(target(10, 50, 'b1')).toBeNull();
    });

    it('should drop rows next to other rows', () => {
      expect(target(150, 45, 'r2')).toBe('before r3');
      expect(target(150, 75, 'r2')).toBe('after r3');
      expect(target(50, 45, 'r2')).toBe('before r1');
      expect(target(270, 100, 'r2')).toBe('inside t3');
    });

    it('should still drop widgets next to each other', () => {
      expect(target(130, 55, 's')).toBe('before w2');
      expect(target(210, 55, 'w1')).toBe('after w2');
    });

    it('should use the next possible place if a row is full', () => {
      canvas.setDropValidator(
        (elem, elemTarget, position) =>
          (position === 'inside' ? elemTarget : elemTarget.parentNode).nodeName === 'cv-tile'
      );

      expect(target(125, 50, 'b1')).toBe('before r3');
    });

    it('should drop new parts in tiles, but new widgets next to them', () => {
      const add = (x, y, name) => {
        canvas._drag = { node: config.createElement(name), element: null };
        const res = canvas._findDropTarget(x, y, null);
        return `${res.position} ${res.element.id}`;
      };

      expect(add(200, 55, 'cv-button')).toBe('after b3');
      expect(add(130, 55, 'cv-switch')).toBe('before w2');
    });

    it('should move a part with the mouse', () => {
      const moved = [];
      canvas.addListener('moveElement', ev => moved.push(ev.getData()));
      // the first click selects the widget
      fire('pointerdown', 10, 50);
      fire('pointerup', 10, 50);
      fire('pointerdown', 10, 50);
      fire('pointermove', 200, 55);
      fire('pointerup', 200, 55);

      expect(moved).toEqual([{ node: node('b1'), target: node('b3'), position: 'after' }]);
    });
  });

  describe('with a widget pair', () => {
    beforeAll(() => {
      source = `<config><main><cv-page id="p">
        <cv-group id="g1" open="true">
          <cv-widget-pair id="pair"><cv-switch id="top"/><cv-switch id="bottom"/></cv-widget-pair>
          <cv-switch id="a"/>
        </cv-group>
      </cv-page></main></config>`;
    });

    afterAll(() => {
      source = CONFIG;
    });

    beforeEach(() => {
      const style = frame.contentDocument.createElement('style');
      style.textContent = `cv-widget-pair { display: flex; flex-direction: column; width: 100px; height: 100px; margin: 0 }
        cv-widget-pair > cv-switch { width: 100px; height: 40px; margin: 5px 0 }`;
      frame.contentDocument.head.appendChild(style);
    });

    it('should mark the widgets of the pair', () => {
      expect(rendered('top')).not.toBeNull();
      expect(canvas._isOpenContainer(rendered('pair'))).toBeTrue();
    });

    it('should select the pair first and then the widget in it', () => {
      const selected = [];
      canvas.addListener('select', ev => selected.push(ev.getData() && ev.getData().getAttribute('id')));
      const click = (x, y) => {
        fire('pointerdown', x, y);
        fire('pointerup', x, y);
      };
      click(50, 25);
      click(50, 25);
      click(50, 75);
      canvas._layer.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      canvas._layer.dispatchEvent(new frame.contentWindow.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      expect(selected).toEqual(['pair', 'top', 'bottom', 'pair', null]);
    });

    it('should only swap the widgets of the pair', () => {
      const target = (x, y, dragged) => {
        const res = canvas._findDropTarget(x, y, dragged);
        return res && `${res.position} ${res.element.id}`;
      };

      expect(target(50, 10, rendered('bottom'))).toBe('before top');
      expect(target(50, 85, rendered('top'))).toBe('after bottom');
      // other widgets are placed next to the pair
      expect(target(30, 25, rendered('a'))).toBe('before pair');
      expect(target(30, 25, null)).toBe('before pair');
    });
  });
});
