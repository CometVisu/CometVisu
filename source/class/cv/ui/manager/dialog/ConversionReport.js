/* ConversionReport.js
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
 * Tells the user that the result of a conversion to the tile structure is only a starting point, and shows what has not
 * been converted and what has to be checked
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.dialog.ConversionReport', {
  extend: qx.ui.window.Window,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  /**
   * @param report {Map[]} see {@link cv.util.PureToTileConverter#getReport}
   */
  construct(report) {
    super(qx.locale.Manager.tr('Convert to tile structure'));
    this.set({
      layout: new qx.ui.layout.VBox(12),
      modal: true,
      showMinimize: false,
      showMaximize: false,
      allowMinimize: false,
      allowMaximize: false,
      contentPadding: 16,
      width: 600,
      centerOnAppear: true
    });
    const { height } = qx.core.Init.getApplication().getRoot().getInnerSize() || {};
    this.setMaxHeight(height || null);
    this.getChildControl('captionbar').setPadding(8, 8, 8, 16);
    this.getChildControl('close-button').set({ icon: cv.theme.dark.Images.getIcon('close', 18), padding: 4 });
    this.addListener('resize', () => this.isVisible() && this.center());
    this.__sections = cv.ui.manager.dialog.ConversionReport.getSections(report);
    this._createChildControl('hint');
    if (this.__sections.length > 0) {
      this._createChildControl('scroll');
    }
    this._createChildControl('close');
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // more places of the same problem are only counted
    MAX_PLACES: 5,

    /**
     * Group the entries of the report by the problem
     * @param report {Map[]} see {@link cv.util.PureToTileConverter#getReport}
     * @return {Map[]} sections with a title, a description and entries. Each entry has a title, a count, and the places
     *   where the problem occurs.
     */
    getSections(report) {
      const getEntries = (entries, getTitle) => {
        const groups = new Map();
        entries.forEach(entry => {
          const title = getTitle(entry);
          if (!groups.has(title)) {
            groups.set(title, { title, count: 0, places: [] });
          }
          const group = groups.get(title);
          const place = [entry.page, entry.label].filter(text => !!text).join(': ');
          group.count++;
          if (place && !group.places.includes(place)) {
            group.places.push(place);
          }
        });
        return Array.from(groups.values());
      };
      return [
        {
          title: qx.locale.Manager.tr('Not converted'),
          description: qx.locale.Manager.tr(
            'These elements are only comments in the new file. You can find them in the tab "Source code".'
          ),
          entries: getEntries(
            report.filter(({ message }) => message === null),
            ({ type }) => type
          ).sort((a, b) => b.count - a.count)
        },
        {
          title: qx.locale.Manager.tr('Please check'),
          description: qx.locale.Manager.tr('This works in another way than before.'),
          entries: getEntries(
            report.filter(({ message }) => message !== null),
            ({ message }) => message
          )
        }
      ].filter(({ entries }) => entries.length > 0);
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __sections: null,

    // overridden
    _createChildControlImpl(id) {
      let control;
      switch (id) {
        case 'hint':
          control = new qx.ui.basic.Label(
            [
              qx.locale.Manager.tr(
                'A conversion can never be complete, because Pure and Tile follow different concepts.'
              ),
              qx.locale.Manager.tr('The new file is only meant as a starting point for your own configuration.')
            ].join(' ')
          );
          // only rich labels wrap their text
          control.setRich(true);
          this.add(control);
          break;

        case 'content':
          control = this._createContent();
          // the height of texts with several lines is only known after they have been rendered
          control.addListener('resize', ev => this.getChildControl('scroll').setHeight(ev.getData().height));
          break;

        case 'scroll':
          control = new qx.ui.container.Scroll(this.getChildControl('content'));
          this.add(control, { flex: 1 });
          break;

        case 'close':
          control = new qx.ui.form.Button(qx.locale.Manager.tr('Close'));
          control.setAlignX('right');
          control.setAllowGrowX(false);
          control.addListener('execute', () => this.close());
          this.add(control);
          break;
      }
      return control || super._createChildControlImpl(id);
    },

    _createContent() {
      const { MAX_PLACES } = cv.ui.manager.dialog.ConversionReport;
      const content = new qx.ui.container.Composite(new qx.ui.layout.VBox(6));
      const addText = (text, properties) => {
        const label = new qx.ui.basic.Label(qx.bom.String.escape('' + text));
        // only rich labels wrap their text
        label.set({ rich: true, ...properties });
        content.add(label);
      };
      this.__sections.forEach(({ title, description, entries }, index) => {
        addText(title, { font: 'title', marginTop: index > 0 ? 16 : 0 });
        addText(description);
        entries.forEach(entry => {
          addText(entry.count > 1 ? `${entry.title} (${entry.count})` : entry.title, { font: 'bold', marginTop: 6 });
          entry.places.slice(0, MAX_PLACES).forEach(place => addText(place, { marginLeft: 12 }));
          if (entry.places.length > MAX_PLACES) {
            addText(qx.locale.Manager.tr('and %1 more', entry.places.length - MAX_PLACES), { marginLeft: 12 });
          }
        });
      });
      return content;
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this.__sections = null;
  }
});
