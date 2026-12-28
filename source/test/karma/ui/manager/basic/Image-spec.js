/* Image-spec.js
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
 * 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA
 */

/**
 * Image that also supports SVG source code, and that keeps the ratio of an image
 */
describe('testing the image of the manager', () => {
  const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle r="5"/></svg>';
  let appRoot;
  let image;
  let url;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
    qx.$$resources['cvtest/a.png'] = [20, 10, 'png', 'cv'];
    qx.$$resources['cvtest/a-disabled.png'] = [20, 10, 'png', 'cv'];
    const canvas = document.createElement('canvas');
    canvas.width = 40;
    canvas.height = 20;
    url = canvas.toDataURL();
  });

  afterAll(() => {
    delete qx.$$resources['cvtest/a.png'];
    delete qx.$$resources['cvtest/a-disabled.png'];
  });

  beforeEach(() => {
    const container = document.body.appendChild(document.createElement('div'));
    container.style.cssText = 'width: 600px; height: 400px';
    appRoot = new qx.ui.root.Inline(container, true, true);
    appRoot.setLayout(new qx.ui.layout.Canvas());
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    image = new cv.ui.manager.basic.Image();
    appRoot.add(image);
  });

  afterEach(function () {
    image.destroy();
    const node = appRoot.getContentElement().getDomElement();
    appRoot.destroy();
    this.flushDisposeQueue();
    qx.html.Element.flush();
    node.remove();
  });

  const getElement = () => {
    qx.ui.core.queue.Manager.flush();
    return image.getContentElement().getDomElement();
  };
  const getSize = () => {
    qx.ui.core.queue.Manager.flush();
    const { width, height } = image.getSizeHint();
    return [width, height];
  };
  const load = (source, type = 'loaded') =>
    new Promise(resolve => {
      image.addListenerOnce(type, resolve);
      image.setSource(source);
    });
  const getBackground = () => getElement().style.backgroundImage;

  it('should show the source code of a svg', () => {
    image.setSource(SVG);

    expect(getElement().querySelectorAll('svg > circle').length).toBe(1);
    expect(getSize()).toEqual([40, 40]);
    image.setSource(SVG.replace('circle', 'rect'));

    expect(getElement().querySelectorAll('svg').length).toBe(1);
    expect(getElement().querySelectorAll('svg > rect').length).toBe(1);
    image.resetSource();

    expect(getElement().children.length).toBe(0);
  });

  it('should show different kinds of images one after the other', async () => {
    image.setSource('cvtest/a.png');
    const first = getElement();

    expect(getBackground()).toContain('cvtest/a.png');
    expect(getSize()).toEqual([20, 10]);
    image.setSource('@MaterialIcons/home');

    expect(getElement()).not.toBe(first);
    expect(getBackground()).toBe('');
    expect(getElement().textContent.length).toBeGreaterThan(0);
    expect(getElement().style.fontFamily).toContain('Material Icons');
    image.setSource(SVG);

    expect(getElement().querySelector('circle')).not.toBeNull();
    expect(appRoot.getContentElement().getDomElement().textContent).toBe('');
    image.setSource('cvtest/a.png');

    expect(getElement()).toBe(first);
    expect(getBackground()).toContain('cvtest/a.png');
    image.setScale(true);

    expect(getElement().tagName).toBe('IMG');
    expect(getElement().src).toContain('cvtest/a.png');
  });

  it('should use the size and color for font icons', () => {
    image.set({ source: '@MaterialIcons/home/30', textColor: '#ff0000' });

    expect(getElement().style.fontSize).toBe('30px');
    expect(getElement().style.color).toBe('rgb(255, 0, 0)');
    image.setTextColor(null);

    expect(getElement().style.color).toBe('');
    image.set({ source: '@MaterialIcons/home', scale: true, width: 50, height: 60 });

    expect(getElement().style.fontSize).toBe('50px');
    // the size of the source is more important
    image.setSource('@MaterialIcons/home/12');

    expect(image.getScale()).toBeFalse();
  });

  it('should show another image when it is disabled', () => {
    image.setSource('cvtest/a.png');
    image.setEnabled(false);

    expect(getBackground()).toContain('cvtest/a-disabled.png');
    expect(image.hasState('replacement')).toBeTrue();
    image.setEnabled(true);

    expect(getBackground()).toContain('cvtest/a.png');
    image.setSource(SVG);
    image.setEnabled(false);

    expect(image.hasState('replacement')).toBeFalse();
    expect(getElement().querySelector('circle')).not.toBeNull();
  });

  it('should load images that are not part of the application', async () => {
    await load(url);

    expect(getSize()).toEqual([40, 20]);
    expect(getBackground()).toContain('data:image/png');
    image.resetSource();
    // is already loaded
    await load(url);

    expect(getSize()).toEqual([40, 20]);
    spyOn(image, 'warn');
    spyOn(image, 'debug');
    await load('cvtest/unknown.png', 'loadingFailed');

    expect(image.warn).toHaveBeenCalledTimes(1);
    expect(image.debug).toHaveBeenCalledTimes(1);
    // is not loaded again
    image.setSource('cvtest/a.png');
    image.setSource('cvtest/unknown.png');

    expect(getBackground()).not.toContain('cvtest/a.png');
  });

  it('should ignore an image that is not needed anymore', async () => {
    const events = [];
    ['loaded', 'aborted'].forEach(type => image.addListener(type, () => events.push(type)));
    image.setSource('cvtest/a.png');
    image.setSource('cvtest/a-disabled.png');
    await new Promise(resolve => {
      setTimeout(resolve, 100);
    });

    // one event for each source
    expect(events).toEqual(['aborted', 'loaded']);
  });

  it('should keep the ratio of the image', () => {
    const resize = settings => {
      const test = new cv.ui.manager.basic.Image();
      test.set({ ...settings, source: 'cvtest/a.png' });
      const { width, height } = test.getSizeHint();
      test.destroy();
      return [width, height];
    };

    expect(resize({ forceRatio: 'width', maxWidth: 10 })).toEqual([10, 5]);
    expect(resize({ forceRatio: 'width', minWidth: 40 })).toEqual([40, 20]);
    expect(resize({ forceRatio: 'width', maxWidth: 60 })).toEqual([20, 10]);
    expect(resize({ forceRatio: 'width', maxWidth: 60, allowScaleUp: true })).toEqual([60, 30]);
    expect(resize({ forceRatio: 'height', maxHeight: 5 })).toEqual([10, 5]);
    expect(resize({ forceRatio: 'height', minHeight: 20 })).toEqual([40, 20]);
    expect(resize({ forceRatio: 'height', maxHeight: 30, allowScaleUp: true })).toEqual([60, 30]);
    expect(resize({ forceRatio: 'auto', maxWidth: 10, maxHeight: 4 })).toEqual([8, 4]);
    expect(resize({ forceRatio: 'auto', minWidth: 40 })).toEqual([40, 20]);
    expect(resize({ forceRatio: 'auto', maxWidth: 60, maxHeight: 20, allowScaleUp: true })).toEqual([40, 20]);
  });

  it('should find images with the path of the application', () => {
    image.setSource('resource/cvtest/a.png');

    expect(image.getSource()).toBe('cvtest/a.png');
    image.setSource('resource/cvtest/unknown.png');

    expect(image.getSource()).toBe('resource/cvtest/unknown.png');
  });
});
