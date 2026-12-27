/* Appearance.js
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

qx.Theme.define('cv.theme.dark.Appearance', {
  extend: qx.theme.tangible.Appearance,

  appearances: {
    // tabs of the properties in the visual editor, marked like the selection in the preview
    'cv-visual-tab': 'tabview-page',
    'cv-visual-tab/button': {
      include: 'tabview-page/button',
      style(states) {
        return states.checked && states.barTop ? { decorator: 'cv-visual-tab-checked' } : {};
      }
    },

    // between the preview and the properties in the visual editor
    'visual-editor': 'widget',
    'visual-editor/body': 'splitpane',
    'visual-editor/body/splitter': {
      style() {
        return { width: 6, backgroundColor: 'primary' };
      }
    },
    'visual-editor/body/splitter/knob': {
      style() {
        return { width: 2, height: 40, backgroundColor: 'button-border' };
      }
    },
    'visual-editor/body/slider': {
      style() {
        return { backgroundColor: 'visual-selection', opacity: 0.6 };
      }
    },

    // explains a setting, less noticeable than the other buttons
    'cv-visual-help-button': {
      include: 'button',
      alias: 'button',
      style(states) {
        return {
          padding: 1,
          decorator: null,
          backgroundColor: 'transparent',
          opacity: states.hovered || states.focused ? 1 : 0.6
        };
      }
    },

    menubar: {
      style(states) {
        return {
          backgroundColor: 'primary',
          padding: [4, 2]
        };
      }
    },
    button: {
      /* qx.ui.form.Button */
      alias: 'material-button',
      include: 'material-button',
      style(states) {
        return { 
          center: true,
          padding: [6, 8]
        };
      }
    },
    'widget/scroll': 'scrollarea',
    'cv-filesystem': 'widget',
    'cv-filesystem/tree': 'virtual-tree',
    'cv-filesystem/tree/scrollbar-x': 'scrollbar',
    'cv-filesystem/tree/scrollbar-y': 'scrollbar',
    'cv-start': 'widget',
    'cv-start/scroll-container': 'scrollarea',
    'cv-start/configs-header': {
      style() {
        return {
          margin: [20, 10, 0, 10],
          decorator: 'cv-start-section-title'
        };
      }
    },

    'cv-start/configs-title': {
      style() {
        return {
          iconPosition: 'right',
          font: 'title',
          marginLeft: 10,
          allowGrowX: true
        };
      }
    },

    'cv-start/configs-toolbar': {
      style() {
        return {};
      }
    },

    'cv-start/misc-title': {
      style() {
        return {
          iconPosition: 'right',
          font: 'title',
          margin: [20, 10, 0, 10],
          paddingTop: 5,
          cursor: 'pointer',
          allowGrowX: true,
          decorator: 'cv-start-section-title'
        };
      }
    },

    'cv-start/demo-configs-title': 'cv-start/misc-title',
    'cv-start/media-title': 'cv-start/configs-title',
    'cv-start/media-toolbar': 'cv-start/configs-toolbar',
    'cv-start/media-header': 'cv-start/configs-header',

    'cv-file-item': {
      include: 'listitem',
      alias: 'listitem',

      style(states) {
        return {
          padding: 3,
          iconPosition: states.list ? 'left' : 'top',
          show: states.list ? 'label' : 'both',
          font: states.list ? 'default' : 'small',
          width: states.list ? 500 : 162,
          textColor: 'text-on-surface',
          backgroundColor: states.hovered ? 'rgba(255, 255, 255, 0.1)' : 'transparent'
        };
      }
    },

    'cv-file-item/atom/label': {
      include: 'atom/label',
      style() {
        return {
          alignY: 'middle',
          allowGrowY: true
        };
      }
    },

    'cv-file-item/atom/icon': {
      include: 'atom/icon',
      style() {
        return {
          width: 70,
          height: 70,
          scale: true
        };
      }
    },

    'cv-file-item/action-menu': 'menu',
    'cv-file-item/download-button': {
      include: 'button',
      alias: 'button',

      style() {
        return {
          height: 30,
          show: 'icon'
        };
      }
    },

    'cv-file-item/action-button': 'cv-file-item/download-button',
    'cv-file-item/open-button': 'cv-file-item/download-button',
    'cv-file-item/edit-button': 'cv-file-item/download-button',
    'cv-icon': 'cv-file-item',
    'cv-icon/icon': {
      include: 'atom/icon',
      style() {
        return {
          width: 70,
          height: 70
        };
      }
    },

    'cv-file-item-add-file': {
      include: 'cv-file-item',
      alias: 'cv-file-item',

      style(states) {
        return {
          decorator: 'cv-file-item-add-file',
          opacity: states.hovered ? 1.0 : 0.5,
          cursor: 'pointer'
        };
      }
    },

    'open-file-item': {
      alias: 'atom',

      style(states) {
        let padding = [2, 5, 2, 5];
        if (states.lead) {
          padding = [1, 4, 1, 4];
        }
        if (states.dragover) {
          padding[2] -= 1;
        }

        let backgroundColor = 'primary';
        if (states.selected) {
          backgroundColor += '-selected';
          if (states.disabled) {
            backgroundColor += '_disabled';
          }
        }
        return {
          backgroundColor: backgroundColor,
          textColor: 'text-on-primary',
          decorator: states.lead ? 'lead-item' : states.dragover ? 'dragover' : undefined,
          opacity: states.drag ? 0.5 : undefined,
          height: 26,
          padding: padding,
          margin: 0
        };
      }
    },

    'open-file-item/label': {
      include: 'listitem/label',

      style() {
        return {
          alignY: 'middle'
        };
      }
    },

    'open-file-item/icon': {
      alias: 'listitem/icon',
      style() {
        return {
          alignY: 'middle',
          padding: [0, 8]
        };
      }
    },

    'open-file-item/close': {
      style() {
        return {
          padding: 8,
          cursor: 'pointer',
          alignY: 'middle'
        };
      }
    },

    'open-with-button': {
      include: 'menu-button',
      alias: 'menu-button',

      style(states) {
        return {
          font: states.default ? 'bold' : 'default'
        };
      }
    },

    list: {
      include: 'scrollarea',
      alias: 'scrollarea',

      style() {
        return {
          decorator: null
        };
      }
    },

    'cv-editor-config': {
      style() {
        return {
          padding: 10
        };
      }
    },

    'cv-editor-config/list': 'list',

    'cv-editor-config-section': {
      style() {
        return {
          padding: 10,
          decorator: 'cv-editor-config-section',
          marginBottom: 10
        };
      }
    },

    'cv-editor-config-option': {
      style() {
        return {
          marginBottom: 10
        };
      }
    },

    'cv-config-textfield': {
      include: 'textfield',
      alias: 'textfield',

      style() {
        return {
          minWidth: 300
        };
      }
    },

    'cv-editor-config-section/section-title': {
      style() {
        return {
          font: 'title',
          marginRight: 20
        };
      }
    },

    'cv-editor-config-section/options-title': 'cv-editor-config-section/section-title',
    'cv-editor-config-section/name': 'cv-config-textfield',
    'cv-editor-config-section/list': {
      include: 'list',
      alias: 'list',

      style() {
        return {
          height: null
        };
      }
    },

    'cv-editor-config-option/value-title': {
      style() {
        return {
          allowGrowX: true,
          font: 'subtitle'
        };
      }
    },

    'cv-editor-config-option/key-title': 'cv-editor-config-option/value-title',

    // snackbar components
    'cv-snackbar': {
      style() {
        return {
          zIndex: 1000
        };
      }
    },

    'cv-snackbar/list': {
      style() {
        return {
          height: null,
          width: 400,
          minWidth: 300
        };
      }
    },

    'cv-snackbar-msg': {
      style() {
        return {
          marginTop: 10,
          padding: 10,
          textColor: 'text-on-primary',
          decorator: 'cv-snackbar-msg'
        };
      }
    },

    'cv-snackbar-msg/content': {
      style() {
        return {
          allowGrowX: true
        };
      }
    },

    'cv-snackbar-msg/close': {
      style() {
        return {
          cursor: 'pointer'
        };
      }
    },

    'cv-toolbar': 'toolbar',

    'cv-toolbar-button': 'toolbar-button',

    'image-viewer': {},
    'image-viewer/scroll': 'scrollarea',
    'image-viewer/image': {
      include: 'atom',
      alias: 'atom',

      style() {
        return {
          iconPosition: 'top',
          gap: 10,
          center: true
        };
      },
      'image-viewer/image/label': {
        style() {
          return {
            margin: 10
          };
        }
      }
    },

    'fs-tree-item': {
      include: 'virtual-tree-folder',
      alias: 'virtual-tree-folder',

      style(states) {
        return {
          font: states.temporary ? 'italic' : 'default'
        };
      }
    },

    'fs-tree-item/icon': {
      include: 'virtual-tree-folder/icon',
      alias: 'virtual-tree-folder/icon',

      style(states) {
        return {
          textColor: states.comment ? 'text-on-surface' : states.error ? 'invalid-color' : null
        };
      }
    },

    'element-tree-item': {
      include: 'fs-tree-item',
      alias: 'fs-tree-item',
      style(states) {
        return {
          indent: states.touch ? 24 : 19
        };
      }
    },

    'element-tree-item/label': {
      include: 'fs-tree-item/label',

      style(states) {
        return {
          textColor: states.comment ? 'text-on-surface' : null,
          allowGrowX: true,
          maxWidth: 250
        };
      }
    },

    'element-tree-item/open': {
      include: 'fs-tree-item/open',

      style(states) {
        return {
          // width must not be greater the the indentation
          width: states.touch ? 24 : 16,
          height: states.touch ? 32 : 16,
          scale: true
        };
      }
    },

    'cv-file-contextmenu': 'menu',
    'cv-file-contextmenu/open-with-button': 'menu-button',
    'cv-file-contextmenu/compare-with-button': 'menu-button',
    'open-files-tabs': {
      include: 'list',
      alias: 'list',
      style() {
        return {
          height: 34,
          padding: 0,
          marginBottom: 5,
          decorator: 'open-file-tabs'
        };
      }
    },

    helptext: {
      style() {
        return {
          font: 'small',
          textColor: 'text-on-secondary'
        };
      }
    },

    checkbox: {
      base: true,
      style(states) {
        // the color of the icon, the one of the base theme can hardly be seen
        return states.disabled || states.invalid ? {} : { textColor: 'text-on-primary' };
      }
    },

    radiobutton: {
      base: true,
      style(states) {
        return states.disabled || states.invalid ? {} : { textColor: 'text-on-primary' };
      }
    },

    'checkbox/label': {
      style(states) {
        return {
          textColor: states.undetermined ? 'text-on-secondary' : 'text-on-primary'
        };
      }
    },

    'toolbar-separator': {
      style() {
        return {
          backgroundColor: 'border-separator',
          margin: [7, 0],
          width: 1
        };
      }
    },

    iframe: {
      style() {
        return {
          backgroundColor: null,
          decorator: 'main-dark'
        };
      }
    },

    'state-option': {
      style(states) {
        return {
          textColor: states.error ? 'warning-color' : 'text-on-secondary',
          font: 'italic',
          height: 25
        };
      }
    },

    'error-option': {
      style() {
        return {
          textColor: 'warning-color',
          font: 'italic',
          height: 25
        };
      }
    },

    'selectbox/atom': {
      style(states) {
        let font = 'default';
        let textColor = 'text-on-primary';
        if (states.error || states.loading) {
          font = 'italic';
          textColor = states.error ? 'warning-color' : 'text-on-secondary';
        }
        return {
          textColor: textColor,
          font: font
        };
      }
    },

    optiongroup: {
      style() {
        return {
          textColor: 'text-on-secondary',
          height: 25
        };
      }
    },

    'optiongroup/label': {
      style() {
        return {
          allowGrowX: true,
          textAlign: 'center'
        };
      }
    },

    'round-button': {
      include: 'atom',
      alias: 'atom',
      style(states) {
        return {
          decorator: states.hovered ? 'round-button-hovered' : 'round-button',
          width: 48,
          height: 48,
          textColor: 'text-on-primary',
          show: 'icon',
          center: true
        };
      }
    },

    'round-button/icon': {
      include: 'atom/icon',
      alias: 'atom/icon',
      style(states) {
        return {
          width: 32,
          height: 32
        };
      }
    },

    'dragdrop-cursor': {
      style(states) {
        let icon = 'nodrop';

        if (states.copy) {
          icon = 'copy';
        } else if (states.move) {
          icon = 'move';
        } else if (states.alias) {
          icon = 'alias';
        }
        let leftOffset = 8;
        if (states.touch) {
          leftOffset = 44;
        }

        return {
          source: qx.theme.tangible.Image.URLS['cursor-' + icon],
          position: 'left-middle',
          offset: [2, leftOffset, 2, 6]
        };
      }
    },

    'element-tree-item/menu-button': {
      include: 'button',
      alias: 'button',
      style() {
        return {
          padding: [2, 4],
          icon: qx.theme.tangible.Image.URLS['arrow-down'],
          show: 'icon'
        };
      }
    },

    'tree-editor': 'widget',
    'tree-editor/preview-sync-hint': {
      include: 'atom',
      alias: 'atom',
      style() {
        return {
          padding: [4, 8],
          iconPosition: 'left',
          gap: 8,
          center: true
        };
      }
    },

    'tree-editor/preview-sync-hint/icon': {
      include: 'atom/icon',
      style(states) {
        let color = 'valid-color';
        if (states.error) {
          color = 'invalid-color';
        } else if (states.warning) {
          color = 'warning-color';
        }
        return {
          textColor: color
        };
      }
    }
  }
});
