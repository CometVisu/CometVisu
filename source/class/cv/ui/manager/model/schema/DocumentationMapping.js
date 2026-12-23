/* DocumentationMapping.js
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
 * Addresses of the pages in the online manual. The map is written by the build of the german manual, see
 * utils/docutils/directives/cometvisu.py.
 */
qx.Class.define('cv.ui.manager.model.schema.DocumentationMapping', {
  type: 'static',

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    /**
     * @param key {String} label in the manual
     * @param language {String} 'de' or 'en'
     * @return {String|null} URL of the page, null if there is none
     */
    getUrl(key, language) {
      return key !== '_base' && Object.prototype.hasOwnProperty.call(this.MAP, key)
        ? this.MAP._base + language + this.MAP[key]
        : null;
    },

    MAP: {
      '_base': 'https://www.cometvisu.org/docs/',
      'address': '/1.1/manual/config/address.html#address',
      'audio': '/1.1/manual/config/widgets/audio/index.html#audio',
      'bashrc': '/1.1/manual/tutorial/rpi_prequesites.html#bashrc',
      'break': '/1.1/manual/config/widgets/break/index.html#break',
      'burn-in-url': '/1.1/manual/config/url-params.html#burn-in-url',
      'clock': '/1.1/manual/config/widgets/plugins/clock/index.html#clock',
      'colorchooser': '/1.1/manual/config/widgets/colorchooser/index.html#colorchooser',
      'custom-css': '/1.1/manual/config/customizing.html#custom-css',
      'custom-cssrules': '/1.1/manual/config/customizing.html#custom-cssrules',
      'custom-plugins': '/1.1/manual/config/customizing.html#custom-plugins',
      'custom-screen-savers': '/1.1/manual/config/customizing.html#custom-screen-savers',
      'customizing': '/1.1/manual/config/customizing.html#customizing',
      'cv-installation-in-terminal': '/1.1/manual/tutorial/rpi_cometvisu.html#cv-installation-in-terminal',
      'designtoggle': '/1.1/manual/config/widgets/designtoggle/index.html#designtoggle',
      'diagram': '/1.1/manual/config/widgets/plugins/diagram/index.html#diagram',
      'diagram-influx': '/1.1/manual/config/widgets/plugins/diagram/index.html#diagram-influx',
      'diagram-info': '/1.1/manual/config/widgets/plugins/diagram_info/index.html#diagram-info',
      'diagram2': '/1.1/manual/config/widgets/plugins/diagram2/index.html#diagram2',
      'diagram2-info': '/1.1/manual/config/widgets/plugins/diagram2_info/index.html#diagram2-info',
      'diagram2-migration': '/1.1/manual/config/widgets/plugins/diagram2/migration.html#diagram2-migration',
      'docker': '/1.1/manual/install/docker.html#docker',
      'docker-openhab-installation': '/1.1/manual/install/docker_openhab.html#docker-openhab-installation',
      'dockerenvironment': '/1.1/manual/install/docker.html#dockerenvironment',
      'editor': '/1.1/manual/config/editor.html#editor',
      'enablecache': '/1.1/manual/config/url-params.html#enablecache',
      'fcgi': '/1.1/manual/install/backends/install-fcgi.html#fcgi',
      'flavour': '/1.1/manual/config/flavour.html#flavour',
      'format': '/1.1/manual/config/format.html#format',
      'gauge': '/1.1/manual/config/widgets/plugins/gauge/index.html#gauge',
      'group': '/1.1/manual/config/widgets/group/index.html#group',
      'hidden-config': '/1.1/manual/config/hidden-config.html#hidden-config',
      'image': '/1.1/manual/config/widgets/image/index.html#image',
      'imagetrigger': '/1.1/manual/config/widgets/imagetrigger/index.html#imagetrigger',
      'include': '/1.1/manual/config/widgets/include/index.html#include',
      'info': '/1.1/manual/config/widgets/info/index.html#info',
      'info-seite': '/1.1/manual/config/widgets/plugins/rsslog/index.html#info-seite',
      'infoaction': '/1.1/manual/config/widgets/infoaction/index.html#infoaction',
      'infotrigger': '/1.1/manual/config/widgets/infotrigger/index.html#infotrigger',
      'install-no-pakets': '/1.1/manual/install/install-dev.html#install-no-pakets',
      'layout': '/1.1/manual/config/layout.html#layout',
      'line': '/1.1/manual/config/widgets/line/index.html#line',
      'link': '/1.1/manual/config/widgets/plugins/link/index.html#link',
      'log': '/1.1/manual/config/url-params.html#log',
      'long-polling': '/1.1/manual/devel/transport/long-polling.html#long-polling',
      'manager': '/1.1/manual/config/manager.html#manager',
      'mapping': '/1.1/manual/config/mapping.html#mapping',
      'multitrigger': '/1.1/manual/config/widgets/multitrigger/index.html#multitrigger',
      'navbar': '/1.1/manual/config/widgets/navbar/index.html#navbar',
      'nodered-installation-in-terminal': '/1.1/manual/tutorial/rpi_nodered.html#nodered-installation-in-terminal',
      'notificationcenterbadge': '/1.1/manual/config/widgets/notificationcenterbadge/index.html#notificationcenterbadge',
      'notifications': '/1.1/manual/config/notifications.html#notifications',
      'openhab-plugin': '/1.1/manual/config/widgets/plugins/openhab/index.html#openhab-plugin',
      'openweathermap': '/1.1/manual/config/widgets/plugins/openweathermap/index.html#openweathermap',
      'page': '/1.1/manual/config/widgets/page/index.html#page',
      'pagejump': '/1.1/manual/config/widgets/pagejump/index.html#pagejump',
      'powerspectrum': '/1.1/manual/config/widgets/plugins/powerspectrum/index.html#powerspectrum',
      'pushbutton': '/1.1/manual/config/widgets/pushbutton/index.html#pushbutton',
      'refresh': '/1.1/manual/config/widgets/refresh/index.html#refresh',
      'reload': '/1.1/manual/config/widgets/reload/index.html#reload',
      'reporterrors': '/1.1/manual/config/url-params.html#reporterrors',
      'reporting': '/1.1/manual/config/url-params.html#reporting',
      'rgb': '/1.1/manual/config/widgets/rgb/index.html#rgb',
      'roundbar': '/1.1/manual/config/widgets/roundbar/index.html#roundbar',
      'rpi-tutorial-cometvisu-in-docker': '/1.1/manual/tutorial/rpi_cometvisu.html#rpi-tutorial-cometvisu-in-docker',
      'rrd-introduction': '/1.1/manual/config/rrd_examples.html#rrd-introduction',
      'rsslog': '/1.1/manual/config/widgets/plugins/rsslog/index.html#rsslog',
      'screensaver': '/1.1/manual/config/url-params.html#screensaver',
      'size-attributes': '/1.1/manual/config/size-attributes.html#size-attributes',
      'slide': '/1.1/manual/config/widgets/slide/index.html#slide',
      'speech': '/1.1/manual/config/widgets/plugins/speech/index.html#speech',
      'sse': '/1.1/manual/devel/transport/sse.html#sse',
      'strftime': '/1.1/manual/config/widgets/plugins/strftime/index.html#strftime',
      'styling': '/1.1/manual/config/styling.html#styling',
      'switch': '/1.1/manual/config/widgets/switch/index.html#switch',
      'system-voraussetzungen': '/1.1/manual/#system-voraussetzungen',
      'systemtrigger': '/1.1/manual/config/systemtrigger.html#systemtrigger',
      'text': '/1.1/manual/config/widgets/text/index.html#text',
      'themetoggle': '/1.1/manual/config/widgets/themetoggle/index.html#themetoggle',
      'tile-backend-system': '/1.1/manual/config/structure-tile/elements/backend.html#tile-backend-system',
      'tile-component-breadcrumbs': '/1.1/manual/config/structure-tile/components/breadcrumbs.html#tile-component-breadcrumbs',
      'tile-component-button': '/1.1/manual/config/structure-tile/components/button.html#tile-component-button',
      'tile-component-chart': '/1.1/manual/config/structure-tile/components/chart.html#tile-component-chart',
      'tile-component-color': '/1.1/manual/config/structure-tile/components/color.html#tile-component-color',
      'tile-component-energy-entity': '/1.1/manual/config/structure-tile/components/energy-entity.html#tile-component-energy-entity',
      'tile-component-group': '/1.1/manual/config/structure-tile/components/group.html#tile-component-group',
      'tile-component-icon': '/1.1/manual/config/structure-tile/components/icon.html#tile-component-icon',
      'tile-component-image': '/1.1/manual/config/structure-tile/components/image.html#tile-component-image',
      'tile-component-list': '/1.1/manual/config/structure-tile/components/list.html#tile-component-list',
      'tile-component-list-date-format': '/1.1/manual/config/structure-tile/components/list.html#tile-component-list-date-format',
      'tile-component-menu': '/1.1/manual/config/structure-tile/components/menu.html#tile-component-menu',
      'tile-component-page': '/1.1/manual/config/structure-tile/components/page.html#tile-component-page',
      'tile-component-plugin': '/1.1/manual/config/structure-tile/components/plugin.html#tile-component-plugin',
      'tile-component-popup': '/1.1/manual/config/structure-tile/components/popup.html#tile-component-popup',
      'tile-component-power-entity': '/1.1/manual/config/structure-tile/components/power-entity.html#tile-component-power-entity',
      'tile-component-select': '/1.1/manual/config/structure-tile/components/select.html#tile-component-select',
      'tile-component-slider': '/1.1/manual/config/structure-tile/components/slider.html#tile-component-slider',
      'tile-component-spinner': '/1.1/manual/config/structure-tile/components/spinner.html#tile-component-spinner',
      'tile-component-svg-round-value-entity': '/1.1/manual/config/structure-tile/components/svg-round-value.html#tile-component-svg-round-value-entity',
      'tile-component-svg-text-value-entity': '/1.1/manual/config/structure-tile/components/svg-text-value.html#tile-component-svg-text-value-entity',
      'tile-component-value': '/1.1/manual/config/structure-tile/components/value.html#tile-component-value',
      'tile-components': '/1.1/manual/config/structure-tile/index.html#tile-components',
      'tile-dimmer': '/1.1/manual/config/structure-tile/widgets/dimmer.html#tile-dimmer',
      'tile-dynamic': '/1.1/manual/config/structure-tile/widgets/dynamic.html#tile-dynamic',
      'tile-element-address': '/1.1/manual/config/structure-tile/elements/address.html#tile-element-address',
      'tile-element-address-group': '/1.1/manual/config/structure-tile/elements/address-group.html#tile-element-address-group',
      'tile-element-address-target': '/1.1/manual/config/structure-tile/elements/address.html#tile-element-address-target',
      'tile-element-backend': '/1.1/manual/config/structure-tile/elements/backend.html#tile-element-backend',
      'tile-element-loader': '/1.1/manual/config/structure-tile/elements/loader.html#tile-element-loader',
      'tile-element-mapping': '/1.1/manual/config/structure-tile/elements/mapping.html#tile-element-mapping',
      'tile-element-state-notification': '/1.1/manual/config/structure-tile/elements/state-notification.html#tile-element-state-notification',
      'tile-element-style': '/1.1/manual/config/structure-tile/elements/style.html#tile-element-style',
      'tile-element-styling': '/1.1/manual/config/structure-tile/elements/styling.html#tile-element-styling',
      'tile-energy': '/1.1/manual/config/structure-tile/widgets/energy.html#tile-energy',
      'tile-energy-flow': '/1.1/manual/config/structure-tile/widgets/energy.html#tile-energy-flow',
      'tile-info': '/1.1/manual/config/structure-tile/widgets/info.html#tile-info',
      'tile-item-menu': '/1.1/manual/config/structure-tile/components/menu.html#tile-item-menu',
      'tile-link': '/1.1/manual/config/structure-tile/widgets/link.html#tile-link',
      'tile-media-player': '/1.1/manual/config/structure-tile/widgets/media-player.html#tile-media-player',
      'tile-nav-menu': '/1.1/manual/config/structure-tile/components/menu.html#tile-nav-menu',
      'tile-rtc': '/1.1/manual/config/structure-tile/widgets/rtc.html#tile-rtc',
      'tile-shutter': '/1.1/manual/config/structure-tile/widgets/shutter.html#tile-shutter',
      'tile-small-status': '/1.1/manual/config/structure-tile/widgets/small-status.html#tile-small-status',
      'tile-status': '/1.1/manual/config/structure-tile/widgets/status.html#tile-status',
      'tile-status-chart': '/1.1/manual/config/structure-tile/widgets/status-chart.html#tile-status-chart',
      'tile-switch': '/1.1/manual/config/structure-tile/widgets/switch.html#tile-switch',
      'tile-web': '/1.1/manual/config/structure-tile/widgets/web.html#tile-web',
      'tile-widget-pair': '/1.1/manual/config/structure-tile/widgets/widget-pair.html#tile-widget-pair',
      'tile-widgets': '/1.1/manual/config/structure-tile/index.html#tile-widgets',
      'timberwolf': '/1.1/manual/install/timberwolf.html#timberwolf',
      'timberwolf-portainer': '/1.1/manual/install/timberwolf.html#timberwolf-portainer',
      'timeout': '/1.1/manual/config/widgets/plugins/timeout/index.html#timeout',
      'toggle': '/1.1/manual/config/widgets/toggle/index.html#toggle',
      'tr064': '/1.1/manual/config/widgets/plugins/tr064/index.html#tr064',
      'trigger': '/1.1/manual/config/widgets/trigger/index.html#trigger',
      'tutorials': '/1.1/manual/tutorial/index.html#tutorials',
      'urlclientid': '/1.1/manual/config/url-params.html#urlclientid',
      'urltrigger': '/1.1/manual/config/widgets/urltrigger/index.html#urltrigger',
      'video': '/1.1/manual/config/widgets/video/index.html#video',
      'visu-config-details': '/1.1/manual/config/index.html#visu-config-details',
      'visual-editor': '/1.1/manual/config/visual-editor.html#visual-editor',
      'visual-editor-operate': '/1.1/manual/config/visual-editor.html#visual-editor-operate',
      'visual-editor-settings': '/1.1/manual/config/visual-editor.html#visual-editor-settings',
      'visual-editor-source': '/1.1/manual/config/visual-editor.html#visual-editor-source',
      'web': '/1.1/manual/config/widgets/web/index.html#web',
      'wgplugin-info': '/1.1/manual/config/widgets/wgplugin_info/index.html#wgplugin-info',
      'widgets': '/1.1/manual/config/widgets/index.html#widgets',
      'worker': '/1.1/manual/config/url-params.html#worker',
      'xml-format': '/1.1/manual/config/xml-format.html#xml-format',
      'xml-format-burn-in': '/1.1/manual/config/screensavers.html#xml-format-burn-in',
      'xml-format-files': '/1.1/manual/config/xml-format.html#xml-format-files',
      'xml-format-header': '/1.1/manual/config/xml-format.html#xml-format-header',
      'xml-format-icons': '/1.1/manual/config/xml-format.html#xml-format-icons',
      'xml-format-mappings': '/1.1/manual/config/xml-format.html#xml-format-mappings',
      'xml-format-pages': '/1.1/manual/config/xml-format.html#xml-format-pages',
      'xml-format-plugins': '/1.1/manual/config/xml-format.html#xml-format-plugins',
      'xml-format-screensaver': '/1.1/manual/config/screensavers.html#xml-format-screensaver',
      'xml-format-statusbar': '/1.1/manual/config/xml-format.html#xml-format-statusbar',
      'xml-format-stylings': '/1.1/manual/config/xml-format.html#xml-format-stylings',
      'xml-format-templates': '/1.1/manual/config/xml-format.html#xml-format-templates'
    }
  }
});
