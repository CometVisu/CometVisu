/* Savers-spec.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General
 * Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

/**
 * Unit tests for the individual screen savers (#1530).
 */
describe('testing the screen saver implementations', function () {
  let container;

  beforeEach(function () {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(function () {
    container.remove();
  });

  it('shows a plain black screen', function () {
    const saver = new cv.ui.screensaver.Black();
    saver.init({});

    saver.show(container);

    expect(container.querySelector('.cv-screensaver-black')).not.toBeNull();
    expect(saver.getBurnInTarget()).toBeNull();

    saver.destroy();
  });

  it('renders the snowfall placeholder', function () {
    const saver = new cv.ui.screensaver.SnowFall();
    saver.init({});

    saver.show(container);

    expect(container.querySelector('.cv-screensaver-snowfall')).not.toBeNull();
    expect(saver.getBurnInTarget()).toBeNull();

    saver.destroy();
  });

  it('shows the configured fireworks jubilee message', function () {
    const saver = new cv.ui.screensaver.Fireworks();
    saver.init({ message: 'Happy New Year' });

    saver.show(container);

    expect(container.querySelector('.cv-screensaver-fireworks-message').textContent).toBe(
      'Happy New Year'
    );

    saver.destroy();
  });

  it('uses the configured delay for the slideshow', function () {
    const saver = new cv.ui.screensaver.SlideShow();
    saver.init({ images: 'a.jpg,b.jpg', delay: 5 });

    expect(saver._getDelayMs()).toBe(5000);

    saver.init({ images: 'a.jpg' });
    expect(saver._getDelayMs()).toBe(10000);

    saver.destroy();
  });

  it('advances the slideshow to the next image', function () {
    const saver = new cv.ui.screensaver.SlideShow();
    saver.init({ images: ['a.jpg', 'b.jpg', 'c.jpg'], delay: 5, shuffle: false });

    saver.show(container);

    expect(saver.getImageCount()).toBe(3);
    const first = saver.getCurrentImage();
    saver.next();
    expect(saver.getCurrentImage()).not.toBe(first);
    expect(saver.getBurnInTarget()).toBeNull();

    saver.destroy();
  });

  it('supports soft and hard image transitions', function () {
    const soft = new cv.ui.screensaver.SlideShow();
    soft.init({ images: 'a.jpg,b.jpg' });
    soft.show(container);
    expect(container.querySelector('.cv-screensaver-slideshow')).not.toHaveClass('hard');
    soft.destroy();

    const hard = new cv.ui.screensaver.SlideShow();
    hard.init({ images: 'a.jpg,b.jpg', transition: 'hard' });
    hard.show(container);
    expect(container.querySelector('.cv-screensaver-slideshow')).toHaveClass('hard');
    hard.destroy();
  });
});
