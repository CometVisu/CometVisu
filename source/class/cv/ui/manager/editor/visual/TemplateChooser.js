/* TemplateChooser.js
 *
 * copyright (c) 2026, Christian Mayer and the CometVisu contributors.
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
 * Shows everything that can be added to a page. The user can select something, or drag it to the wanted place.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.TemplateChooser', {
  extend: cv.ui.manager.editor.visual.AbstractChooser,

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this.set({ width: 400, height: 560, position: 'bottom-left' });
    this._createChildControl('hint');
    this.addListener('disappear', this._stopDrag, this);
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    /** The user starts to drag a template, data is a map with the keys item and pointerEvent */
    dragTemplate: 'qx.event.type.Data'
  },

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    /**
     * Decides if a template can be added, gets the template as parameter
     */
    validator: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Decides if a template can be dragged, gets the template as parameter
     */
    dragValidator: {
      check: 'Function',
      nullable: true,
      init: null
    },

    /**
     * Show the entry that lets experts choose from all elements, see {@link #OTHER}
     */
    showOther: {
      check: 'Boolean',
      init: true
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // value of the entry that lists all other elements
    OTHER: '#other',

    // the pointer must be moved that far (in px) to start dragging
    DRAG_THRESHOLD: 5,

    STYLE: `
      .cv-template-chooser h3 { margin: 10px 4px 4px; font-size: 12px; font-weight: normal; opacity: 0.7; }
      .cv-template-chooser h3:first-child { margin-top: 0; }
      .cv-template-chooser button { display: flex; align-items: center; gap: 12px; width: 100%; padding: 7px 8px;
        border: 0; border-radius: 4px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
      .cv-template-chooser button:hover, .cv-template-chooser button:focus { background: rgba(128, 128, 128, 0.35); }
      .cv-template-chooser button > i { flex: 0 0 28px; text-align: center; }
      .cv-template-chooser b { display: block; font-size: 14px; }
      .cv-template-chooser small { display: block; font-size: 12px; opacity: 0.75; }
    `
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __pointer: null,
    __onPointerMove: null,
    __onPointerUp: null,

    // overridden
    async _loadItems() {
      const { Templates, IconChooser } = cv.ui.manager.editor.visual;
      const [templates] = await Promise.all([
        Templates.getTemplates(),
        // loads the fonts, the list is also usable without icons
        IconChooser.getIcons().catch(e => this.error(e))
      ]);
      const validator = this.getValidator();
      const items = templates
        .filter(template => !validator || validator(template))
        .map(template => ({ value: template.id, template }));
      if (this.getShowOther()) {
        items.push({
          value: cv.ui.manager.editor.visual.TemplateChooser.OTHER,
          template: {
            category: this.tr('For experts').toString(),
            icon: 'ri-code-s-slash-line',
            name: this.tr('Other element').toString(),
            description: this.tr('Choose from all elements that are allowed here').toString()
          }
        });
      }
      return items.map(item => {
          const { name, description, category, element } = item.template;
          item.text = [name, description, category, element || ''].join(' ').toLowerCase();
          return item;
        });
    },

    // overridden
    _find(text) {
      // what is called like that is more important than something that is only described with it
      const start = (text || '').trim().toLowerCase();
      const found = super._find(text);
      const isMatch = item => item.template.name.toLowerCase().startsWith(start);
      return start ? found.filter(isMatch).concat(found.filter(item => !isMatch(item))) : found;
    },

    // overridden
    _showItems(items) {
      const escape = text => qx.bom.String.escape(text);
      const { IconChooser, TemplateChooser } = cv.ui.manager.editor.visual;
      const searching = !!this.getChildControl('search').getValue();
      let html = '';
      let lastCategory = null;
      for (const { value, template } of items) {
        // sorted by relevance while searching
        if (!searching && template.category !== lastCategory) {
          lastCategory = template.category;
          html += `<h3>${escape(lastCategory)}</h3>`;
        }
        html +=
          `<button type="button" data-template="${escape(value)}">${IconChooser.getHtml(template.icon, 26)}` +
          `<span><b>${escape(template.name)}</b><small>${escape(template.description)}</small></span></button>`;
      }
      const list = this.getChildControl('list');
      list.setHtml(`<style>${TemplateChooser.STYLE}</style><div class="cv-template-chooser">${html}</div>`);
      // the element cannot be scrolled before it is shown
      qx.ui.core.queue.Manager.flush();
      const element = list.getContentElement().getDomElement();
      if (element) {
        element.scrollTop = 0;
      }
    },

    _getItem(target) {
      const button = target && target.closest && target.closest('[data-template]');
      return button ? this._items.find(item => item.value === button.dataset.template) : null;
    },

    _onTap(ev) {
      this._select(this._getItem(ev.getOriginalTarget()));
    },

    _onPointerDown(ev) {
      this._stopDrag();
      const item = this._getItem(ev.getOriginalTarget());
      const validator = this.getDragValidator();
      // the list is scrolled with touch gestures
      if (
        item &&
        item.template.content &&
        ev.getPointerType() !== 'touch' &&
        ev.isLeftPressed() &&
        (!validator || validator(item.template))
      ) {
        this.__pointer = { item, x: ev.getViewportLeft(), y: ev.getViewportTop() };
        this.__onPointerMove = this.__onPointerMove || this._onPointerMove.bind(this);
        this.__onPointerUp = this.__onPointerUp || this._stopDrag.bind(this);
        window.addEventListener('pointermove', this.__onPointerMove, true);
        window.addEventListener('pointerup', this.__onPointerUp, true);
      }
    },

    _onPointerMove(ev) {
      const { item, x, y } = this.__pointer;
      if (Math.hypot(ev.clientX - x, ev.clientY - y) >= cv.ui.manager.editor.visual.TemplateChooser.DRAG_THRESHOLD) {
        this._stopDrag();
        this.hide();
        this.fireDataEvent('dragTemplate', { item, pointerEvent: ev });
      }
    },

    _stopDrag() {
      if (this.__pointer) {
        this.__pointer = null;
        window.removeEventListener('pointermove', this.__onPointerMove, true);
        window.removeEventListener('pointerup', this.__onPointerUp, true);
      }
    },

    // overridden
    _createChildControlImpl(id) {
      let control;
      switch (id) {
        case 'list':
          control = new qx.ui.embed.Html();
          control.set({ overflowY: 'auto', textColor: 'text-on-surface', selectable: false });
          control.addListener('tap', this._onTap, this);
          control.addListener('pointerdown', this._onPointerDown, this);
          this._add(control, { flex: 1 });
          break;

        case 'hint':
          control = new qx.ui.basic.Label(
            this.tr('Click to add it after the selection, or drag it to the wanted place.')
          );
          control.set({ rich: true, opacity: 0.75, paddingLeft: 4 });
          this._add(control);
          break;
      }
      return control || super._createChildControlImpl(id);
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this._stopDrag();
  }
});
