/* IconTools-spec.js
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
 * Unit tests for icons that are recolored
 */
describe('testing cv.util.IconTools', () => {
  const { IconTools } = cv.util;
  let counter = 0;

  /**
   * @return {String} URL of an image with an opaque and a transparent pixel, it is different for every call
   */
  const createImage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 1;
    const context = canvas.getContext('2d');
    context.fillStyle = `rgb(0, 0, ${++counter})`;
    context.fillRect(0, 0, 1, 1);
    return canvas.toDataURL();
  };

  const createBrokenImage = () => 'data:image/png;base64,' + ++counter;

  const getPixels = canvas => Array.from(canvas.getContext('2d').getImageData(0, 0, 2, 1).data);

  const waitFor = async condition => {
    for (let i = 0; i < 100 && !condition(); i++) {
      await new Promise(resolve => {
        setTimeout(resolve, 5);
      });
    }
    return condition();
  };

  const isPainted = canvas => canvas.width === 2 && getPixels(canvas)[3] === 255;

  const loaded = url => waitFor(() => IconTools.iconCache[url].icon.complete);

  it('should recolor an icon as soon as it is loaded', async () => {
    const icon = IconTools.recolorNonTransparent(createImage())('#ff8000', '', 'icon');

    expect(icon.localName).toBe('canvas');
    expect(icon.classList.contains('icon')).toBeTrue();
    expect(await waitFor(() => isPainted(icon))).toBeTrue();
    expect(getPixels(icon)).toEqual([255, 128, 0, 255, 0, 0, 0, 0]);
  });

  it('should recolor an icon that is already loaded', async () => {
    const url = createImage();
    const create = IconTools.recolorNonTransparent(url);
    create('red', '', 'icon');
    await loaded(url);

    expect(getPixels(create('blue', '', 'icon')).slice(0, 4)).toEqual([0x44, 0x44, 0xff, 255]);
    expect(getPixels(create(undefined, '', 'icon')).slice(0, 4)).toEqual([255, 255, 255, 255]);
  });

  it('should fill an icon that has been added as text', async () => {
    const container = document.createElement('div');
    container.innerHTML = IconTools.recolorNonTransparent(createImage())('green', 'style="width:5px"', 'icon custom_a', true);
    const icon = container.firstChild;

    expect(icon.style.width).toBe('5px');
    cv.IconHandler.getInstance().fillIcons([icon]);

    expect(await waitFor(() => isPainted(icon))).toBeTrue();
    expect(getPixels(icon).slice(0, 4)).toEqual([0x44, 0xff, 0x44, 255]);
  });

  it('should ignore elements that are no recolored icon', () => {
    const icon = document.createElement('i');
    icon.className = 'icon knxuf-light_light';

    expect(() => IconTools.fillRecoloredIcon(icon)).not.toThrow();
    icon.className = '';

    expect(() => IconTools.fillRecoloredIcon(icon)).not.toThrow();
  });

  it('should not wait for an icon that cannot be loaded', async () => {
    const broken = createBrokenImage();
    const create = IconTools.recolorNonTransparent(broken);
    create('red', '', 'icon');
    const icon = IconTools.recolorNonTransparent(createImage())('red', '', 'icon');

    expect(await waitFor(() => isPainted(icon))).toBeTrue();
    await loaded(broken);

    expect(() => create('red', '', 'icon')).not.toThrow();
    // nothing is left that would be checked again and again
    expect(await waitFor(() => !IconTools.iconDelayFn)).toBeTrue();
  });

  it('should create icons of the KNX user forum', () => {
    spyOn(cv.util.ScriptLoader, 'includeStylesheet');
    const create = IconTools.svgKUF('light_light');
    const icon = create('red', 'width:5px;', 'icon custom_a');

    expect(icon.className).toBe('icon custom_a knxuf-light_light');
    expect(icon.style.width).toBe('5px');
    expect(icon.style.color).toBe('rgb(255, 68, 68)');
    expect(create(undefined, '', 'icon', true)).toBe('<i class="knxuf-light_light icon"></i>');
    expect(create('#123456', '', 'icon', true)).toContain('style="color:#123456;"');
  });
});
