/* Image.js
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
 * Adds an image to your visualization. Using the auto-refresh setting this widget can be used e.g. to show
 * a camera picture.
 *
 * @widgetexample
 * <image src="resource/icons/CometVisu_orange.png" width="45px" height="32px">
 *   <layout colspan="2" />
 * </image>
 *
 * @author Christian Mayer
 * @since 0.8.0 (2012)
 * @asset(qx/static/blank.gif)
 */
qx.Class.define('cv.ui.structure.pure.Image', {
  extend: cv.ui.structure.pure.AbstractWidget,

  include: [cv.ui.common.Refresh, cv.ui.common.Update],

  /*
  ******************************************************
    PROPERTIES
  ******************************************************
  */
  properties: {
    width: { check: 'String', init: '100%' },
    height: { check: 'String', nullable: true },
    cropTop: { check: 'String' },
    cropBottom: { check: 'String' },
    src: { check: 'String', init: '' },
    widthFit: { check: 'Boolean', init: false },
    placeholder: {
      check: ['none', 'src', 'hide', 'exclude'],
      init: 'none'
    }
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    __src: null,

    // overridden
    _getInnerDomString() {
      // #1535: dynamic geometry as CSS custom properties, applied by the design
      // CSS instead of hard width/height/crop inline styles.
      let imgStyle = '';
      if (this.getWidth()) {
        imgStyle += '--cv-image-width:' + this.getWidth() + ';';
      }
      if (this.getHeight()) {
        imgStyle += '--cv-image-height:' + this.getHeight() + ';';
      }
      if (this.getCropTop() !== '' || this.getCropBottom() !== '') {
        let top = '0%';
        let bottom = '';
        if (this.getCropTop() !== '') {
          top = '-' + this.getCropTop();
          bottom = '--cv-image-margin-bottom:' + top + ';';
        }
        if (this.getCropBottom() !== '') {
          bottom = '--cv-image-margin-bottom:calc(' + top + ' - ' + this.getCropBottom() + ');';
        }
        imgStyle += '--cv-image-object-position:0% ' + top + ';' + bottom;
      }

      let hidden = false;
      let src = this.__getSrc();
      if (!src) {
        switch (this.getPlaceholder()) {
          case 'hide':
            src = qx.util.ResourceManager.getInstance().toUri('qx/static/blank.gif');

            break;

          case 'exclude':
            hidden = true;
            break;

          case 'src':
            this.error('no src placeholder defined');
            break;
        }
      }

      const classes = [];
      if (imgStyle !== '') {
        classes.push('cv-image-styled');
      }
      if (this.getWidthFit() === true) {
        classes.push('cv-image-fit');
      }
      if (this.getCropTop() !== '' || this.getCropBottom() !== '') {
        classes.push('cv-image-cropped');
      }
      if (hidden) {
        classes.push('cv-image-hidden');
      }
      const classAttr = classes.length ? ' class="' + classes.join(' ') + '"' : '';
      return '<div class="actor"><img src="' + src + '"' + classAttr + ' style="' + imgStyle + '" /></div>';
    },

    /**
     * Return the real src value
     */
    __getSrc() {
      if (!this.__src) {
        let src = this.getSrc();
        const parsedUri = qx.util.Uri.parseUri(this.getSrc());
        if (!parsedUri.protocol && !src.startsWith('/')) {
          // is relative URI, use the ResourceManager
          src = qx.util.ResourceManager.getInstance().toUri(src);
        }
        this.__src = src || '';
      }
      return this.__src;
    },

    handleUpdate(text, address) {
      const valueElem = this.getValueElement();
      if (!text) {
        switch (this.getPlaceholder()) {
          case 'src':
            text = this.__getSrc();
            valueElem.style.display = 'inline';
            break;

          case 'hide':
            text = qx.util.ResourceManager.getInstance().toUri('qx/static/blank.gif');

            valueElem.style.display = 'inline';
            break;

          case 'exclude':
            valueElem.style.display = 'none';
            break;
        }
      } else {
        valueElem.style.display = 'inline';
      }
      valueElem.setAttribute('src', text);
    },

    // overridden
    getValueElement() {
      return this.getDomElement().querySelector('img');
    },

    // overridden
    _applyVisible(value) {
      const valueElem = this.getValueElement();
      if (!valueElem || this.getRefresh() > 0) {
        return;
      }
      if (value === true) {
        valueElem.setAttribute('src', this.__getSrc());
      } else {
        valueElem.setAttribute('src', '');
      }
    }
  },

  defer(statics) {
    cv.ui.structure.WidgetFactory.registerClass('image', statics);
  }
});
