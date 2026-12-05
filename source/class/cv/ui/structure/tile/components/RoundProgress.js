/* RoundProgress.js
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
 * Shows a round progress bar (partially filled circle).
 * This component must be used inside a cv-value component, it is not meant to be used standalone.
 *
 * @author Tobias Bräutigam
 * @since 2022
 */
qx.Class.define('cv.ui.structure.tile.components.RoundProgress', {
  extend: cv.ui.structure.tile.components.AbstractComponent,
  include: cv.ui.structure.tile.MVisibility,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct(element) {
    super(element);
    this.addListener('changeVisible', this._applyVisible, this);
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    progress: {
      check: 'Number',
      apply: '_applyProgress'
    },

    text: {
      check: 'String',
      apply: '_applyText'
    },

    type: {
      check: ['circle', 'semiCircle'],
      init: 'circle'
    },

    min: {
      check: 'Number',
      init: 0
    },

    max: {
      check: 'Number',
      init: 100
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __writeAddresses: null,
    __circumference: null,
    __start: null,
    __normalizedRadius: null,
    __radius: null,
    __label: null,
    __valueElement: null,
    __canvas: null,
    __availableLabelWidth: null,
    __defaultLabelFontSize: null,
    _queuedFitText: null,

    _init() {
      super._init();
      const element = this._element;
      const style = document.querySelector(':root').style;
      const hasFixedRadius = element.hasAttribute('radius');
      const cellHeight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tileCellHeight'));
      const getRadius = cellWidth => Math.min(cellWidth, cellHeight || cellWidth);
      const radius = (this.__radius =
        element.getAttribute('radius') || getRadius(parseFloat(style.getPropertyValue('--tileCellWidth')) || 56));
      const strokeWidth = element.getAttribute('stroke') || 8;
      const normalizedRadius = (this.__normalizedRadius = radius - strokeWidth / 2);
      this.__circumference = normalizedRadius * 2 * Math.PI;

      if (element.hasAttribute('min')) {
        const min = parseInt(element.getAttribute('min'));
        if (!isNaN(min)) {
          this.setMin(min);
        }
      }

      if (element.hasAttribute('max')) {
        const max = parseInt(element.getAttribute('max'));
        if (!isNaN(max)) {
          this.setMax(max);
        }
      }

      if (element.hasAttribute('type')) {
        this.setType(element.getAttribute('type'));
      }
      const type = this.getType();
      let height = type === 'semiCircle' ? radius : radius * 2;
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('height', height);
      svg.setAttribute('width', '' + (radius * 2));
      svg.setAttribute('type', type);

      if (type === 'circle') {
        if (!element.hasAttribute('no-background')) {
          const bg = document.createElementNS(ns, 'circle');
          bg.classList.add('bg');
          bg.setAttribute('r', '' +normalizedRadius);
          bg.setAttribute('cx', '50%');
          bg.setAttribute('cy', '50%');
          bg.setAttribute('fill', 'transparent');
          bg.setAttribute('stroke-width', strokeWidth);
          if (element.hasAttribute('background-color')) {
            bg.style.stroke = element.getAttribute('background-color');
          }
          svg.appendChild(bg);
        }
        const bar = document.createElementNS(ns, 'circle');
        bar.classList.add('bar');
        bar.setAttribute('r', '' +normalizedRadius);
        bar.setAttribute('cx', '50%');
        bar.setAttribute('cy', '50%');
        bar.setAttribute('stroke-width', strokeWidth);
        bar.setAttribute('stroke-dasharray', `${this.__circumference} ${this.__circumference}`);
        bar.setAttribute('stroke-dashoffset', this.__circumference);
        if (element.hasAttribute('foreground-color')) {
          bar.style.stroke = element.getAttribute('foreground-color');
        }
        svg.appendChild(bar);
      } else if (type === 'semiCircle') {
        if (!element.hasAttribute('no-background')) {
          const bg = document.createElementNS(ns, 'path');
          bg.classList.add('bg');
          bg.setAttribute('d', `M ${strokeWidth / 2} ${radius} A ${normalizedRadius} ${normalizedRadius} 0 0 1 ${
            radius * 2 - strokeWidth / 2
          } ${radius}`);
          bg.setAttribute('fill', 'transparent');
          bg.setAttribute('stroke-width', strokeWidth);
          if (element.hasAttribute('background-color')) {
            bg.style.stroke = element.getAttribute('background-color');
          }
          svg.appendChild(bg);
        }
        this.__start = {
          x: strokeWidth / 2,
          y: radius
        };
        const bar = document.createElementNS(ns, 'path');
        bar.classList.add('bar');
        bar.setAttribute('d', `M ${strokeWidth / 2} ${radius} A ${normalizedRadius} ${normalizedRadius} 0 0 0 ${
          strokeWidth / 2
        } ${radius}`);
        bar.setAttribute('fill', 'transparent');
        bar.setAttribute('stroke-width', strokeWidth);
        if (element.hasAttribute('foreground-color')) {
          bar.style.stroke = element.getAttribute('foreground-color');
        }
        svg.appendChild(bar);
      }
      // The value label may be followed by a caption (e.g. "PV production
      // today"). Keep the value in its own element so it can be fitted to the
      // gauge independently of the caption. We created the DOM ourselves, so
      // keep direct references instead of querying for them later.
      const label = document.createElement('label');
      const valueElement = document.createElement('span');
      valueElement.classList.add('value');
      label.appendChild(valueElement);
      this.__label = label;
      this.__valueElement = valueElement;
      element.replaceChildren(svg, label);
      // expose the concrete arc radius to the stylesheet so designs can place
      // the value label below a semi-circle arc without guessing sizes
      element.style.setProperty('--cv-progress-radius', radius + 'px');

      this.__availableLabelWidth = radius * 2 - strokeWidth * 2 - 24;

      if (!hasFixedRadius) {
        qx.event.message.Bus.subscribe('cv.design.tile.cellWidthChanged', ev => {
          this.__radius = getRadius(ev.getData());
          this.__normalizedRadius = this.__radius - strokeWidth / 2;
          this.__circumference = this.__normalizedRadius * 2 * Math.PI;
          this.__availableLabelWidth = this.__radius * 2 - strokeWidth * 2 - 24;
          height = type === 'semiCircle' ? this.__radius : this.__radius * 2;
          const svg = element.querySelector(':scope > svg');
          svg.setAttribute('height', '' + height);
          svg.setAttribute('width', '' + this.__radius * 2);
          if (type === 'circle') {
            this._element.querySelectorAll(':scope > svg > circle').forEach(circle => {
              circle.setAttribute('r', '' + this.__normalizedRadius);
              if (circle.classList.contains('bar')) {
                circle.setAttribute('stroke-dasharray', this.__circumference + ' ' + this.__circumference);

                circle.setAttribute('stroke-dashoffset', '' + this.__circumference);
              }
            });
          } else if (type === 'semiCircle') {
            this.__start.y = this.__radius;
            const bg = this._element.querySelector(':scope > svg > path.bg');
            if (bg) {
              bg.setAttribute(
                'd',
                `M ${strokeWidth / 2} ${this.__radius} A ${this.__normalizedRadius} ${this.__normalizedRadius} 0 0 1 ${
                  this.__radius * 2 - strokeWidth / 2
                } ${this.__radius}`
              );
            }
          }
          this._applyProgress(this.isPropertyInitialized('progress') ? this.getProgress() : 0);
          if (this.__label && this.__label.textContent) {
            this._fitText();
          }
        });
      }
      // Apply any progress value that was set before _init() created the SVG
      this._applyProgress(this.isPropertyInitialized('progress') ? this.getProgress() : 0);
      if (this.isPropertyInitialized('text')) {
        this._applyText(this.getText());
      }
    },

    __convert(angle) {
      const angleRad = angle * (Math.PI / 180.0);
      return {
        x: this.__radius - this.__normalizedRadius * Math.cos(angleRad),
        y: this.__radius - this.__normalizedRadius * Math.sin(angleRad)
      };
    },

    _applyProgress(value) {
      if (this.isConnected()) {
        let valueElement;
        let end;
        let valueInRange = value - this.getMin();
        let percent = Math.max(0, Math.min(100, (100 / (this.getMax() - this.getMin())) * valueInRange));

        switch (this.getType()) {
          case 'circle':
            valueElement = this._element.querySelector(':scope > svg > circle.bar');
            if (!valueElement) {
              return;
            }
            valueElement.setAttribute(
              'stroke-dashoffset',
              '' + this.__circumference - (percent / 100) * this.__circumference
            );

            break;

          case 'semiCircle':
            valueElement = this._element.querySelector(':scope > svg > path.bar');
            if (!valueElement) {
              return;
            }
            end = this.__convert((180 / 100) * percent);
            valueElement.setAttribute(
              'd',
              [
                'M',
                this.__start.x,
                this.__start.y,
                'A',
                this.__normalizedRadius,
                this.__normalizedRadius,
                0,
                0,
                1,
                end.x,
                end.y
              ].join(' ')
            );

            break;
        }
      }
    },

    _fitText() {
      if (this.__label && this.__label.textContent) {
        if (this.isVisible()) {
          // only the value itself has to fit the gauge (the semi-circle has a
          // dedicated spot for it, the caption is a separate element)
          const valueElement = this.__valueElement || this.__label;
          const text = valueElement.textContent || '';
          if (!this.__canvas) {
            this.__canvas = document.createElement('canvas');
            this.__context = this.__canvas.getContext('2d');
            const compStyle = window.getComputedStyle(valueElement);
            this.__context.font = compStyle.getPropertyValue('font');
            this.__defaultLabelFontSize = compStyle.getPropertyValue('font-size');
          }
          const metrics = this.__context.measureText(text);
          if (metrics.width > this.__availableLabelWidth) {
            // adjust font-size
            const factor = this.__availableLabelWidth / metrics.width;
            this.__label.style.fontSize = Math.floor(parseInt(this.__defaultLabelFontSize) * factor) + 'px';
          } else {
            this.__label.style.fontSize = this.__defaultLabelFontSize;
          }
          this._queuedFitText = false;
        } else {
          this._queuedFitText = true;
        }
      }
    },

    _applyVisible(ev) {
      if (ev.getData() && this._queuedFitText) {
        this._fitText();
      }
    },

    _applyText(value) {
      if (this.isConnected()) {
        if (!this.__label) {
          this.__label = this._element.querySelector(':scope > label');
        }
        if (!this.__label) {
          return;
        }
        // prefer the value element we created ourselves in _init()
        const valueElement = this.__valueElement || this.__label;
        valueElement.textContent = value ?? '';
        if (!value) {
          // empty text, just reset to default font size
          if (this.__defaultLabelFontSize) {
            this.__label.style.fontSize = this.__defaultLabelFontSize;
          }
        } else {
          this._fitText();
        }
      }
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this.__label = null;
    this.__valueElement = null;
  },

  defer(QxClass) {
    customElements.define(
      cv.ui.structure.tile.Controller.PREFIX + 'round-progress',
      class extends QxConnector {
        constructor() {
          super(QxClass);
        }
      }
    );
  }
});
