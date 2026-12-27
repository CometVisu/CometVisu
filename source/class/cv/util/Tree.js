/* Tree.js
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
 * Tree
 *
 * @author tobiasb
 * @since 2016
 */

/**
 * Helper methods for the widget/dom tree
 */
qx.Class.define('cv.util.Tree', {
  type: 'static',

  /*
  ******************************************************
    STATICS
  ******************************************************
  */
  statics: {
    /**
     * Checks if child is a child of parent
     * @param child {Node}
     * @param parent {Node}
     * @return {boolean}
     */
    isChildOf(child, parent) {
      while (child && child !== parent) {
        child = child.parentNode;
      }
      return !!child;
    },

    /*
     * *********************************************************
     * Widget tree helper functions
     * ********************************************************
     */
    getChildWidgets(widget, type) {
      return widget.getChildren().filter(function (child) {
        return !type || child.get$$type() === type;
      });
    },

    /**
     * Get the parent widget with optional type filter
     *
     * @param widget {cv.ui.structure.pure.AbstractWidget} start traversing up the with this widget
     * @param type {String?} only return parent of this type
     * @return {cv.ui.structure.pure.AbstractWidget|null}
     */
    getParentWidget(widget, type) {
      let parent = widget.getParentWidget();
      while (parent) {
        if (!type || parent.get$$type() === type) {
          return parent;
        }
        parent = parent.getParentWidget();
      }
      return null;
    },

    /*
     * *********************************************************
     * Widget data tree helper functions
     * ********************************************************
     */
    /**
     * Returns the data for the parent entry of the given path
     * @param path {String}
     * @return {var}
     */
    getParentData(path) {
      let data = {};

      /**
       * @param path
       */
      function traverseUp(path) {
        const parts = path.split('_');
        if (parts[parts.length - 1] === '') {
          parts.pop();
        } else {
          parts[parts.length - 1] = '';
        }
        return parts.join('_');
      }

      let parentPath = traverseUp(path);
      if (parentPath === 'id') {
        // no parent
        return null;
      }

      const model = cv.data.Model.getInstance();
      while (parentPath.length >= 2) {
        data = model.getWidgetData(parentPath);
        if (parentPath === 'id_' || (data.children && data.children.indexOf(path) >= 0)) {
          return data;
        }
        parentPath = traverseUp(parentPath);
      }
      return null;
    },

    /*
     * *********************************************************
     * DOM-Element tree helper functions
     * ********************************************************
     */
    getParent(element, until, selector, limit) {
      let parents = [];
      let parent = element.parentNode;
      while (parent && parent.nodeType === Node.ELEMENT_NODE && parent.getAttribute('id') !== 'pages') {
        let found = [parent];
        if (selector) {
          found = Array.prototype.filter.call(found, function (m) {
            return m.matches(selector);
          });
        }
        parents = parents.concat(found);
        if (limit && parents.length >= limit) {
          break;
        }
        if (
          until &&
          Array.prototype.filter.call([parent], function (m) {
            return m.matches(until);
          }).length > 0
        ) {
          break;
        }
        parent = parent.parentNode;
      }
      return parents;
    },

    getClosest(elem, selector) {
      const findClosest = function (current) {
        const found = Array.prototype.filter.call([current], function (m) {
          return m.matches(selector);
        });
        if (found.length) {
          return found[0];
        }
        current = current.parentNode; // One up
        if (current && current.parentNode) {
          return findClosest(current);
        }
        return null;
      };
      return findClosest(elem);
    }
  }
});
