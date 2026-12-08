/* InlineStyles-spec.js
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
 * Unit tests for the targeted inline-style cleanup in the pure structure
 * (#1535). Static visual values must be classes, dynamic geometry must be CSS
 * custom properties - never blocking inline width/height/text-align/float.
 */
describe('testing pure widget inline-style cleanup', function () {
  describe('infotrigger', function () {
    it('should use a class instead of the float inline style', function () {
      const [, element] = this.createTestWidgetString('infotrigger', {}, '<label>Test</label>');

      const wrapper = element.querySelector('.cv-float-left');
      expect(wrapper).not.toBeNull();
      expect(wrapper.getAttribute('style')).toBeNull();
    });

    it('should use alignment classes instead of inline text-align', function () {
      const [, element] = this.createTestWidgetString('infotrigger', { align: 'right' }, '<label>Test</label>');

      const actors = element.querySelectorAll('.actor');
      expect(actors.length).toBeGreaterThan(0);
      actors.forEach(actor => {
        expect(actor).toHaveClass('align-right');
        expect(actor.getAttribute('style')).toBeNull();
      });
    });
  });

  describe('multitrigger', function () {
    it('should use a class instead of the float inline style', function () {
      const [, element] = this.createTestWidgetString('multitrigger', {}, '<label>Test</label>');

      const container = element.querySelector('.actor_container');
      expect(container).not.toBeNull();
      expect(container).toHaveClass('cv-float-left');
      expect(container.getAttribute('style')).toBeNull();
    });
  });

  describe('group', function () {
    it('should align the heading with a class, not an inline style', function () {
      const [, element] = this.createTestWidgetString('group', { name: 'Test', align: 'center' }, '<text/>');

      const h2 = element.querySelector('h2');
      expect(h2).not.toBeNull();
      expect(h2).toHaveClass('align-center');
      expect(h2.getAttribute('style')).toBeNull();
    });
  });

  describe('colorchooser', function () {
    it('should use the historic-width class instead of an inline width', function () {
      const [, element] = this.createTestWidgetString('colorchooser', { id: 'test' });

      const actors = element.querySelector('.actors');
      expect(actors).not.toBeNull();
      expect(actors).toHaveClass('cc-historic-width');
      expect(actors.style.width).toBe('');
    });
  });

  describe('audio', function () {
    it('should pass the size as CSS custom properties, not width/height', function () {
      const [, element] = this.createTestWidgetString('audio', { id: 'test', width: '50%', height: '50%' });

      const audio = element.querySelector('audio');
      expect(audio).toHaveClass('cv-audio-sized');
      const style = audio.getAttribute('style');
      expect(style).toContain('--cv-audio-width:50%');
      expect(style).toContain('--cv-audio-height:50%');
      expect(audio.style.width).toBe('');
      expect(audio.style.height).toBe('');
    });
  });

  describe('image', function () {
    it('should pass the size as CSS custom properties, not width/height', function () {
      const [, element] = this.createTestWidgetString('image', {
        src: '/source/resource/icons/comet_64_ff8000.png',
        width: '50%',
        height: '51%'
      });

      const img = element.querySelector('img');
      expect(img).toHaveClass('cv-image-styled');
      const style = img.getAttribute('style');
      expect(style).toContain('--cv-image-width:50%');
      expect(style).toContain('--cv-image-height:51%');
      expect(img.style.width).toBe('');
      expect(img.style.height).toBe('');
    });

    it('should hide a placeholder via a class, not display:none', function () {
      const [, element] = this.createTestWidgetString('image', { src: '', placeholder: 'exclude' });

      const img = element.querySelector('img');
      expect(img).toHaveClass('cv-image-hidden');
      expect(img.style.display).toBe('');
    });
  });
});
