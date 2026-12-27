/* Rss.js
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
 * This plugins displays RSS-Feeds in the CometVisu.
 *
 * <pre class="sunlight-highlight-xml">
 *   &lt;rss src=&quot;/visu/plugins/rss/rsslog.php&quot; refresh=&quot;300&quot; link=&quot;false&quot; title=&quot;false&quot;&gt;&lt;/rss&gt;
 *   &lt;rss src=&quot;http://www.tagesschau.de/xml/rss2&quot; refresh=&quot;300&quot;&gt;Test API&lt;/rss&gt;
 *   &lt;rss src=&quot;/visu/plugins/rss/tagesschau-rss2.xml&quot; refresh=&quot;300&quot; header=&quot;true&quot; date=&quot;true&quot;&gt;&lt;/rss&gt;
 * </pre>
 *
 * @author Michael Markstaller
 * @since 2011
 * @ignore(RSSParser)
 * @asset(plugins/rss/rss-parser.min.js)
 * @asset(plugins/rss/rss.css)
 */
qx.Class.define('cv.plugins.Rss', {
  extend: cv.ui.structure.pure.AbstractWidget,
  include: [cv.ui.common.Refresh],

  /*
  ******************************************************
    STATICS
  ******************************************************
  */
  statics: {
    /**
     * Parses the widgets XML configuration and extracts the given information
     * to a simple key/value map.
     *
     * @param xml {Element} XML-Element
     * @param path {String} internal path of the widget
     * @param flavour {String} Flavour of the widget
     * @param pageType {String} Page type (2d, 3d, ...)
     * @return {Map} extracted data from config element as key/value map
     */
    parse(xml, path, flavour, pageType) {
      const data = cv.parser.pure.WidgetParser.parseElement(
        this,
        xml,
        path,
        flavour,
        pageType,
        this.getAttributeToPropertyMappings()
      );

      cv.parser.pure.WidgetParser.parseRefresh(xml, path);
      return data;
    },

    getAttributeToPropertyMappings() {
      const bool = {
        default: 'true',
        transform: value => value === 'true' || value === '1'
      };
      return {
        src: {},
        width: { default: '' },
        height: { default: '' },
        limit: { default: 10, transform: value => parseInt(value, 10) || 0 },
        header: bool,
        date: bool,
        content: bool,
        snippet: bool,
        showerror: bool,
        ssl: { ...bool, default: 'false' },
        linktarget: { default: '_new' },
        link: bool,
        title: bool
      };
    }
  },

  /*
  ******************************************************
    PROPERTIES
  ******************************************************
  */
  properties: {
    src: { check: 'String', init: '' },
    width: { init: '' },
    height: { init: '' },
    limit: { init: 10 },
    header: { init: true },
    date: { init: true },
    content: { init: true },
    snippet: { init: true },
    showerror: { init: true },
    ssl: { init: false },
    linktarget: { init: '_new' },
    link: { init: true },
    title: { init: true }
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    _parser: null,

    _getInnerDomString() {
      // #1539: the size is passed as CSS custom properties instead of inline
      // width/height styles, so a design can style the RSS list.
      const style = [];
      if (this.getWidth()) {
        style.push('--rss-width:' + this.getWidth());
      }
      if (this.getHeight()) {
        style.push('--rss-height:' + this.getHeight());
      }
      return (
        '<div class="actor rss"><ul class="rss_inline"' +
        (style.length ? ' style="' + style.join(';') + '"' : '') +
        '></ul></div>'
      );
    },

    _onDomReady() {
      super._onDomReady();
      this._parser = new RSSParser();
      this.refreshRSS();
    },

    _setupRefreshAction() {
      this._timer = new qx.event.Timer(this.getRefresh());
      this._timer.addListener('interval', () => {
        this.refreshRSS();
      });
      this._timer.start();
    },

    refreshRSS() {
      this._parser.parseURL(this.getSrc(), (err, feed) => {
        if (this.isDisposed()) {
          return;
        }
        const actor = this.getActor();
        const target = actor.querySelector('.rss_inline');
        if (err) {
          this.error(err);
          if (this.getShowerror()) {
            target.textContent = 'ERROR: ' + err;
          }
          return;
        }
        if (this.getHeader()) {
          let headline = actor.querySelector(':scope > h3');
          if (!headline) {
            headline = document.createElement('h3');
            actor.insertBefore(headline, actor.firstElementChild);
          }
          headline.textContent = feed.title;
        }

        const limit = this.getLimit();
        const items = limit > 0 ? feed.items.slice(0, limit) : feed.items;
        target.replaceChildren(...items.map((entry, i) => this.__createRow(entry, i)));
      });
    },

    /**
     * @param entry {Map} entry of the feed
     * @param index {Number} position in the list
     * @return {Element}
     */
    __createRow(entry, index) {
      const row = document.createElement('li');
      row.setAttribute('data-row', '' + index);
      if (this.getLink()) {
        const link = document.createElement('a');
        link.setAttribute('target', this.getLinktarget());
        link.setAttribute('href', entry.link);
        link.textContent = entry.title;
        row.appendChild(link);
      } else {
        row.textContent = entry.title;
      }
      if (this.getContent()) {
        const content = document.createElement('p');
        content.classList.add('content');
        if (this.getSnippet()) {
          // the snippet is plain text
          content.textContent = entry.contentSnippet || '';
        } else {
          content.innerHTML = entry.content || '';
        }
        row.appendChild(content);
      }
      if (this.getDate()) {
        const date = document.createElement('p');
        date.classList.add('date');
        date.textContent = entry.isoDate ? new Date(entry.isoDate).toLocaleString() : '';
        row.appendChild(date);
      }
      return row;
    }
  },

  destruct() {
    this._parser = null;
  },

  defer(statics) {
    const loader = cv.util.ScriptLoader.getInstance();
    loader.addScripts('plugins/rss/rss-parser.min.js');
    loader.addStyles('plugins/rss/rss.css');
    cv.parser.pure.WidgetParser.addHandler('rss', cv.plugins.Rss);
    cv.ui.structure.WidgetFactory.registerClass('rss', statics);
  }
});
