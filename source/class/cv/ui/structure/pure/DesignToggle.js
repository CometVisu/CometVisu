/* DesignToggle.js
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
 * Adds a button to toggle through the available designs
 * @widgetexample
 * <designtoggle>
 *   <layout colspan="6"/>
 *   <label>Change Design</label>
 * </designtoggle>
 *
 *
 *
 * @author Christian Mayer
 * @since 0.5.3 (2010)
 */
qx.Class.define('cv.ui.structure.pure.DesignToggle', {
  extend: cv.ui.structure.pure.AbstractWidget,
  include: [cv.ui.common.Operate, cv.ui.common.HasAnimatedButton],

  /*
   ******************************************************
     PROPERTIES
   ******************************************************
   */
  properties: {
    /**
     * When true the widget only toggles the light/dark mode of the current
     * design instead of cycling through the available designs.
     */
    modeOnly: {
      check: 'Boolean',
      init: false
    }
  },

  /*
   ******************************************************
   MEMBERS
   ******************************************************
   */
  members: {
    // overridden
    _getInnerDomString() {
      const value = this.getModeOnly() ? this.__getCurrentTheme() : cv.Config.getDesign();
      return '<div class="actor switchUnpressed"><div class="value">' + value + '</div></div>';
    },
    /**
     * Action performed when the widget got clicked
     *
     *
     * @param path {String} - Internal path of the widget
     * @param actor {Element} - DOMElement
     * @param isCanceled {Boolean} - If true the action does nothing
     */
    _action(path, actor, isCanceled) {
      if (isCanceled) {
        return;
      }

      if (this.getModeOnly()) {
        this.__toggleMode();
        return;
      }

      const designs = cv.Config.designStructureMap.pure;

      const oldDesign = this.getDomElement().querySelector('.value').textContent;
      const newDesign = designs[(designs.indexOf(oldDesign) + 1) % designs.length];

      const URL = cv.util.Location.getHref();
      const regexp = new RegExp('design=' + oldDesign);
      if (URL.search(regexp) !== -1) {
        // has URL-parameter design
        cv.util.Location.setHref(URL.replace(regexp, 'design=' + newDesign));
      } else {
        const parts = cv.util.Location.getHref().split('#');
        let req = qx.util.Uri.appendParamsToUrl(parts[0], {
          design: newDesign
        });

        if (parts.length > 1) {
          req += '#' + parts[1];
        }
        cv.util.Location.setHref(req);
      }
    },

    /**
     * Return the currently active light/dark mode.
     * @return {String} either "light" or "dark"
     */
    __getCurrentTheme() {
      return (
        cv.data.Model.getInstance().getState('theme', 'system') ||
        document.documentElement.getAttribute('data-theme') ||
        'dark'
      );
    },

    /**
     * Toggle the light/dark mode of the current design without reloading.
     */
    __toggleMode() {
      const next = this.__getCurrentTheme() === 'light' ? 'dark' : 'light';
      const system = cv.io.BackendConnections.getClient('system');
      if (system) {
        system.write('theme', next);
      } else {
        document.documentElement.setAttribute('data-theme', next);
        cv.data.Model.getInstance().onUpdate('theme', next, 'system');
        qx.event.message.Bus.dispatchByName('cv.design.modeChanged', next);
      }
      // Update the shown mode after the animated button has reset its state.
      new qx.util.DeferredCall(() => this.__updateModeLabel(next), this).schedule();
    },

    /**
     * Refresh the widget label to show the newly active mode.
     * @param theme {String} the active mode
     */
    __updateModeLabel(theme) {
      const value = this.getDomElement() && this.getDomElement().querySelector('.value');
      if (value) {
        value.textContent = theme;
      }
    }
  },

  defer(statics) {
    cv.ui.structure.WidgetFactory.registerClass('designtoggle', statics);
  }
});
