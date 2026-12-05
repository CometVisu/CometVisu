/* AbstractBasicWidget.js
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
 *
 */
qx.Class.define('cv.ui.structure.pure.AbstractBasicWidget', {
  extend: qx.core.Object,
  include: [cv.ui.common.MOptimisticState],
  type: 'abstract',

  /*
  ******************************************************
    CONSTRUCTOR
  ******************************************************
  */
  construct(props) {
    super();
    props = this._beforePropsApplied(props) || props;
    for (let prop in props) {
      if (this['set' + qx.Bootstrap.firstUp(prop)] !== undefined) {
        this.set(prop, props[prop]);
      }
    }
  },

  /*
  ******************************************************
    PROPERTIES
  ******************************************************
  */
  properties: {
    /**
     * Internal path to the widget
     */
    path: {
      check: 'String'
    },

    /**
     * The widget type
     */
    $$type: {
      check: 'String'
    },

    /**
     * The parents page type
     */
    pageType: {
      check: ['text', '2d', '3d'],
      init: 'text'
    }
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    __parentWidget: null,
    _domElement: null,

    /**
     * Can be overridden to modify props before they are applied in the constructor
     * @param {object} props 
     * @returns {object}
     */
    _beforePropsApplied(props) {
      return props;
    },

    /**
     * Override DomElement
     * @param node {Node}
     */
    setDomElement(node) {
      this._domElement = node;
    },

    setParentWidget(value) {
      this.__parentWidget = value;
    },

    getParentWidget() {
      if (cv.Config.lazyLoading === true && this.__parentWidget === null && this.getPath() !== 'id_') {
        // creating parent widget on demand
        const parentData = cv.util.Tree.getParentData(this.getPath());
        // console.log(parentData.$$type + " (" + parentData.path + ") is parent of " + this.get$$type() + " (" + this.getPath() + ")");
        const parent = cv.ui.structure.WidgetFactory.createInstance(parentData.$$type, parentData);

        this.setParentWidget(parent);
      }
      return this.__parentWidget;
    },

    /**
     * Returns the DOMElement of this widget
     * @return {Element}
     */
    getDomElement() {
      if (!this._domElement) {
        this._domElement = document.querySelector('#' + this.getPath());
      }
      return this._domElement;
    },

    /**
     * Return the outermost <code>.widget_container</code> element that belongs
     * to this widget. This is where the normalized state attributes
     * (<code>data-state</code>, <code>data-value</code>, <code>data-pending</code>)
     * are exposed.
     *
     * @return {Element|null} the container element or null if it cannot be found
     */
    getContainerElement() {
      const elem = this.getDomElement();
      if (!elem) {
        return null;
      }
      if (elem.classList && elem.classList.contains('widget_container')) {
        return elem;
      }
      return elem.closest ? elem.closest('.widget_container') : null;
    },

    /**
     * Element that receives the optimistic state attributes (<code>data-pending</code>, ...).
     * @return {Element|null}
     */
    getStateTargetElement() {
      const container = this.getContainerElement();
      return container || this.getDomElement();
    },

    /**
     * @return {var} the last confirmed value used to revert on timeout
     */
    getConfirmedValue() {
      return typeof this.getBasicValue === 'function' ? this.getBasicValue() : undefined;
    },

    /**
     * Re-apply the confirmed value (default: nothing to do, the pure widgets
     * only change on backend echo). Can be overridden by widgets that optimistically
     * change their DOM.
     *
     * @param value {var} the last confirmed value
     */
    applyConfirmedValue(value) {},

    /**
     * Generates the DOM string for this widget
     * @return {String|null}
     */
    getDomString() {
      return this._getInnerDomString ? this._getInnerDomString() : undefined;
    },

    /**
     * Get the widgets parent page. This might not be the same as the parent widget.
     * @return {cv.ui.structure.pure.Page|null}
     */
    getParentPage() {
      let parent = this.getParentWidget();
      while (parent) {
        if (parent.get$$type() === 'page') {
          return parent;
        }
        parent = parent.getParentWidget();
      }
      return null;
    },

    /**
     * Get the parent element that defines if this widget is visible. Can be either a page or a navbar
     * @return {cv.ui.structure.pure.Page|cv.ui.structure.pure.NavBar|null}
     */
    getVisibilityParent() {
      let parent = this.getParentWidget();
      while (parent) {
        if (parent.get$$type() === 'page' || parent.get$$type() === 'navbar') {
          return parent;
        }
        parent = parent.getParentWidget();
      }
      return null;
    }
  }
});
