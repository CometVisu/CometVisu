/* ThemeToggle.js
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
 * Toggles the UI theme between light and dark via the system backend.
 *
 * The theme is persisted by the system backend and applied to the
 * documentElement as the `data-theme` attribute.
 *
 * @widgetexample
 * <themetoggle>
 *   <layout colspan="3"/>
 *   <label>Theme</label>
 * </themetoggle>
 */
qx.Class.define('cv.ui.structure.pure.ThemeToggle', {
  extend: cv.ui.structure.pure.AbstractWidget,
  include: [cv.ui.common.Operate, cv.ui.common.HasAnimatedButton],

  /*
   ******************************************************
     MEMBERS
   ******************************************************
   */
  members: {
    // overridden
    _getInnerDomString() {
      return '<div class="actor switchUnpressed"><div class="value">-</div></div>';
    },

    // overridden
    _onDomReady() {
      if (this.$$domReady) {
        // do not add the listeners twice
        return;
      }
      super._onDomReady();
      if (!this._supportsThemeMode()) {
        this.__setDisabled();
        return;
      }
      const model = cv.data.Model.getInstance();
      model.addUpdateListener('theme', this.__onThemeUpdate, this, 'system');

      // The system backend may not have subscribed before this widget was
      // created, so apply the persisted choice ourselves.
      const stored = qx.core.Environment.get('html.storage.local') ? window.localStorage.getItem('system:theme') : null;
      if (stored === 'light' || stored === 'dark') {
        const system = cv.io.BackendConnections.getClient('system');
        if (system) {
          system.write('theme', stored);
        } else {
          document.documentElement.setAttribute('data-theme', stored);
          model.onUpdate('theme', stored, 'system');
        }
        this._updateTheme(stored);
      } else {
        this._updateTheme(this.__getCurrentTheme());
      }
    },

    /**
     * A design enables light/dark mode support by defining the CSS custom
     * property <code>--cv-default-theme</code>.
     * @return {Boolean} true if the current design supports light/dark modes
     */
    _supportsThemeMode() {
      return getComputedStyle(document.documentElement).getPropertyValue('--cv-default-theme').trim() !== '';
    },

    /**
     * Mark the widget as disabled because the current design has no
     * light/dark mode.
     */
    __setDisabled() {
      const message = 'This design does not support light/dark mode';
      const actor = this.getActor();
      if (actor) {
        actor.classList.add('disabled');
        actor.setAttribute('aria-disabled', 'true');
        actor.setAttribute('aria-label', message);
        actor.setAttribute('title', message);
      }
      const value = this.getValueElement();
      if (value) {
        value.textContent = '-';
      }
    },

    __getCurrentTheme() {
      return (
        cv.data.Model.getInstance().getState('theme', 'system') ||
        document.documentElement.getAttribute('data-theme') ||
        getComputedStyle(document.documentElement).getPropertyValue('--cv-default-theme').trim() ||
        'dark'
      );
    },

    /**
     * Action performed when the widget got clicked.
     */
    _action() {
      if (!this._supportsThemeMode()) {
        return;
      }
      const model = cv.data.Model.getInstance();
      const next = this.__getCurrentTheme() === 'light' ? 'dark' : 'light';
      const system = cv.io.BackendConnections.getClient('system');
      if (system) {
        system.write('theme', next);
      } else {
        document.documentElement.setAttribute('data-theme', next);
        model.onUpdate('theme', next, 'system');
      }
      // The animated button resets the pressed state on pointerup. Re-apply
      // the theme state after that event handler has finished.
      new qx.util.DeferredCall(() => this._updateTheme(next), this).schedule();
    },

    __onThemeUpdate(address, theme) {
      this._updateTheme(theme);
    },

    _updateTheme(theme) {
      const isLight = theme === 'light';
      const actor = this.getActor();
      if (actor) {
        actor.classList.toggle('switchPressed', isLight);
        actor.classList.toggle('switchUnpressed', !isLight);
        const label = isLight ? 'Switch to dark theme' : 'Switch to light theme';
        actor.setAttribute('aria-label', label);
        actor.setAttribute('title', label);
      }
      const value = this.getValueElement();
      if (value) {
        // Show the current mode explicitly, not just one of the two names,
        // so a screenshot (or a first-time user) can tell what is active.
        value.textContent = isLight ? 'Light → Dark' : 'Dark → Light';
      }
    }
  },

  /*
  ******************************************************
    DESTRUCTOR
  ******************************************************
  */
  destruct() {
    cv.data.Model.getInstance().removeUpdateListener('theme', this.__onThemeUpdate, this, 'system');
  },

  defer(statics) {
    cv.ui.structure.WidgetFactory.registerClass('themetoggle', statics);
  }
});
