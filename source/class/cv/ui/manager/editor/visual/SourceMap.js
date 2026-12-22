/* SourceMap.js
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
 * Connects the elements of a config file with the elements that are rendered from it.
 *
 * The preview gets a copy of the config, in which all elements that can be edited have a marker attribute.
 * The original document is never changed, so the markers cannot end up in the saved file.
 *
 * Only pages, groups and the widgets they contain are marked, but not the content of the widgets. The same applies to
 * the areas around the pages (header, footer and sidebars) and the navigation in them. Widgets that
 * consist of other widgets (e.g. a widget pair) also have their widgets marked.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.SourceMap', {
  extend: qx.core.Object,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this.__ids = new WeakMap();
    this.__nodes = new Map();
    // all open editors use the same file for the preview, the content of the others must not be mixed up with ours
    this.__prefix = Math.random().toString(36).substring(2, 10) + '-';
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    ATTRIBUTE: 'data-cv-src',

    /**
     * Elements whose children can be edited
     */
    CONTAINERS: ['cv-page', 'cv-group'],

    /**
     * Widgets that consist of other widgets, which can be edited one by one
     */
    COMPOSED: ['cv-widget-pair'],

    /**
     * @param node {Element} element from the config or the rendered document
     * @return {Boolean} true for the header, the footer and the sidebars of the visu. Some widgets also have a header
     *   or footer, that is not meant here.
     */
    isArea(node) {
      const parent = node.parentNode ? node.parentNode.nodeName.toLowerCase() : '';
      switch (node.nodeName.toLowerCase()) {
        case 'header':
        case 'footer':
          // the content of the config is attached to the body
          return parent === 'config' || parent === 'body';
        case 'aside':
          return parent === 'main';
      }
      return false;
    },

    /**
     * @param node {Element} element from the config or the rendered document
     * @return {Boolean} true if it contains the menu in one of the areas
     */
    isNavigation(node) {
      return node.nodeName.toLowerCase() === 'nav' && !!node.parentNode && this.isArea(node.parentNode);
    },

    /**
     * @param node {Element} element from the config or the rendered document
     * @return {Boolean} true for pages, groups and the areas around the pages, new elements can be added to them
     */
    isContainer(node) {
      return this.CONTAINERS.includes(node.nodeName.toLowerCase()) || this.isArea(node) || this.isNavigation(node);
    },

    /**
     * @param node {Element} element from the config or the rendered document
     * @return {Boolean} true for widgets that consist of other widgets
     */
    isComposed(node) {
      return this.COMPOSED.includes(node.nodeName.toLowerCase());
    },

    /**
     * @param node {Element} element from the config or the rendered document
     * @return {Boolean} true if the children of this element can be selected
     */
    hasEditableChildren(node) {
      return this.isContainer(node) || this.isComposed(node);
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __ids: null,
    __nodes: null,
    __prefix: null,
    __counter: 0,

    /**
     * Returns the marker of a config element, it stays the same when the element is moved.
     * @param node {Element} config element
     * @return {String}
     */
    getId(node) {
      let id = this.__ids.get(node);
      if (!id) {
        id = this.__prefix + ++this.__counter;
        this.__ids.set(node, id);
        this.__nodes.set(id, node);
      }
      return id;
    },

    /**
     * @param id {String} marker
     * @return {Element|null} config element with this marker
     */
    getNode(id) {
      return this.__nodes.get(id) || null;
    },

    /**
     * Returns the content for the preview: a copy of the config with markers.
     * @param doc {XMLDocument} config
     * @return {String}
     */
    getMarkedContent(doc) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      const copy = doc.cloneNode(true);
      const targets = copy.documentElement.children;
      Array.from(doc.documentElement.children).forEach((child, i) => {
        const isArea = SourceMap.isArea(child);
        if (isArea) {
          targets[i].setAttribute(SourceMap.ATTRIBUTE, this.getId(child));
        }
        if (isArea || child.nodeName === 'main') {
          this.__markChildren(child, targets[i]);
        }
      });
      return new XMLSerializer().serializeToString(copy);
    },

    /**
     * @param node {Element} config element
     * @return {Element} copy of this element with markers
     */
    getMarkedCopy(node) {
      const SourceMap = cv.ui.manager.editor.visual.SourceMap;
      const copy = node.cloneNode(true);
      copy.setAttribute(SourceMap.ATTRIBUTE, this.getId(node));
      if (SourceMap.hasEditableChildren(node)) {
        this.__markChildren(node, copy);
      }
      return copy;
    },

    __markChildren(source, target) {
      const SourceMap = cv.ui.manager.editor.visual.SourceMap;
      const targets = target.children;
      Array.from(source.children).forEach((child, i) => {
        targets[i].setAttribute(SourceMap.ATTRIBUTE, this.getId(child));
        if (SourceMap.hasEditableChildren(child)) {
          this.__markChildren(child, targets[i]);
        }
      });
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this.__ids = null;
    this.__nodes = null;
  }
});
