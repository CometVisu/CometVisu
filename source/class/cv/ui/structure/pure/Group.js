/* Group.js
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
 * A group can be used to group a couple of widgets and optionally surround them with a border or name the group.
 *
 * @widgetexample <settings selector=".widget_container[data-type=group]">
 *  <screenshot name="group_with_border">
 *    <caption>Group with border and name</caption>
 *    <data address="0/0/0">1</data>
 *    <data address="0/0/1">21</data>
 *  </screenshot>
 *  </settings>
 *  <group name="Example Group">
 *    <layout colspan="6" />
 *    <text><label>Some Text</label></text>
 *    <switch>
 *      <layout colspan="3" />
 *      <label>Switch</label>
 *      <address transform="DPT:1.001" mode="readwrite">0/0/0</address>
 *    </switch>
 *    <info format="%.1f °C">
 *      <layout colspan="3" />
 *      <label>Temperature</label>
 *      <address transform="DPT:9.001">0/0/1</address>
 *    </info>
 *  </group>
 *
 * @widgetexample <settings selector=".widget_container[data-type=group]">
 *  <screenshot name="group_without_border">
 *    <caption>Hidden Group: no border no name</caption>
 *    <data address="0/0/0">1</data>
 *    <data address="0/0/1">21</data>
 *  </screenshot>
 *  </settings>
 *  <group nowidget="true">
 *    <layout colspan="6" />
 *    <text><label>Some Text</label></text>
 *    <switch>
 *      <layout colspan="3" />
 *      <label>Switch</label>
 *      <address transform="DPT:1.001" mode="readwrite">0/0/0</address>
 *    </switch>
 *    <info format="%.1f °C">
 *      <layout colspan="3" />
 *      <label>Temperature</label>
 *      <address transform="DPT:9.001">0/0/1</address>
 *    </info>
 *  </group>
 *
 * @author Christian Mayer
 * @since 0.8.0 (2012)
 */
qx.Class.define('cv.ui.structure.pure.Group', {
  extend: cv.ui.structure.pure.AbstractWidget,
  include: cv.ui.common.HasChildren,

  /*
  ******************************************************
    PROPERTIES
  ******************************************************
  */
  properties: {
    noWidget: {
      check: 'Boolean',
      init: false
    },

    name: {
      check: 'String',
      init: ''
    },

    target: {
      check: 'String',
      nullable: true
    }
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    /**
     * Action performed when the group got clicked. If a target is specified in the group attributes
     * the action will switch to the page defined by the target.
     *
     *
     * @param  event {Event}
     */
    action(event) {
      if (this.getTarget()) {
        cv.Application.structureController.scrollToPage(this.getTarget());
        if (event.getBubbles()) {
          event.stopPropagation();
        }
      }
    },

    // overridden, group has no actor
    getActor() {
      return this.getDomElement();
    },

    // overridden
    _onDomReady() {
      super._onDomReady();
      this.getDomElement().style['z-index'] = 1;
    },

    // overridden
    getDomString() {
      // #1535: heading alignment via a class instead of an inline style.
      const alignClass = cv.ui.structure.pure.AbstractWidget.getAlignClass(this.getAlign());
      let h2attrs = ' class="group-header';
      if (alignClass) {
        h2attrs += ' ' + alignClass;
      }
      h2attrs += '"';
      if (!alignClass && this.getAlign()) {
        h2attrs += ' style="text-align:' + this.getAlign() + '"';
      }

      let container = '<div class="clearfix group-body">';
      if (this.getName()) {
        container += '<h2' + h2attrs + '>' + this.getName() + '</h2>';
      }

      container += this.getChildrenDomString();
      container += '</div>';

      return '<div class="' + this.getClasses() + '" ' + this.getStyle() + '>' + container + '</div>';
    }
  },

  defer(statics) {
    cv.ui.structure.WidgetFactory.registerClass('group', statics);
  }
});
