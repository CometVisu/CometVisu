/* ElementFields.js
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
 * Describes everything that can be changed in a page, group or widget as a simple list of fields. That includes the
 * child elements a widget is filled with (texts, icon and addresses), so that the user does not have to know them.
 *
 * The fields are derived from the XML schema. All of them are maps with the keys:
 * <ul>
 *   <li>id {String} unique and still the same after other fields have been changed</li>
 *   <li>type {String} one of 'attribute', 'text', 'icon', 'address' or 'element'</li>
 *   <li>section {String} one of 'general', 'addresses' or 'advanced'. The form also moves addresses to
 *     'advanced-addresses'</li>
 *   <li>label {String}</li>
 *   <li>help {String} explains the field, HTML, might be empty</li>
 *   <li>value {String|Map} what is currently configured, empty if there is nothing</li>
 *   <li>element {cv.ui.manager.model.XmlElement} the page, group or widget</li>
 *   <li>child {cv.ui.manager.model.XmlElement|null} the child element, null if it does not exist yet</li>
 *   <li>removable {Boolean} true if the child element can be removed</li>
 *   <li>required {Boolean} only for addresses, true if the widget does not work without it</li>
 * </ul>
 *
 * The settings of the visu are described by {@link cv.ui.manager.editor.visual.MetaFields}.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.ElementFields', {
  type: 'static',

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // content of an address, that is not configured yet. It must not be empty.
    NO_ADDRESS: '-',

    TRANSLATION: /^tr\('([^']+)'\)$/,

    TEXT_ELEMENTS: ['span', 'label'],

    // everything else is shown as advanced setting
    GENERAL_ATTRIBUTES: ['name', 'title', 'icon', 'href', 'src', 'open'],

    // the same for elements whose most important attributes are not in that list
    ELEMENT_ATTRIBUTES: {
      'cv-menu': ['model', 'appearance', 'show-labels', 'depth'],
      'cv-menu-item': ['name', 'icon', 'action'],
      'cv-ref': ['when', 'selector']
    },

    // the slot is set by the editor, and translations are only used by the demo config
    HIDDEN_ATTRIBUTES: ['slot', 'tr'],

    // prefix of the transforms of each backend type
    TRANSFORM_PREFIXES: {
      knxd: 'DPT',
      openhab: 'OH',
      mqtt: 'MQTT',
      iobroker: 'IOB'
    },

    // names of the sections in the list of transforms
    TRANSFORM_SECTIONS: {
      DPT: 'KNX',
      OH: 'openHAB',
      MQTT: 'MQTT',
      IOB: 'ioBroker'
    },

    // labels in the manual are one of these prefixes followed by the name of the element
    MANUAL_PREFIXES: ['tile-', 'tile-element-', 'tile-component-', 'xml-format-'],

    // slots that are not listed in the schema
    SLOTS: {
      'cv-link': { span: ['label'] }
    },

    // slots that most users do not need
    ADVANCED_SLOTS: ['tileAddress', 'popup-title'],

    // attributes a new address needs to work as expected
    ADDRESS_DEFAULTS: {
      downAddress: { mode: 'write', value: '1' },
      stopAddress: { mode: 'write', value: '1' },
      upAddress: { mode: 'write', value: '0' },
      positionAddress: { mode: 'read' },
      titleAddress: { mode: 'read' },
      subtitleAddress: { mode: 'read' },
      previousAddress: { mode: 'write', value: '0' },
      nextAddress: { mode: 'write', value: '1' },
      playTimeAddress: { mode: 'read', target: 'progress' },
      durationAddress: { mode: 'read', target: 'store:duration' },
      measuredTemperatureAddress: { mode: 'read' },
      liveUpdateAddress: { mode: 'read' },
      tileAddress: { mode: 'read' }
    },

    // widgets that only show the value of their address
    READ_ONLY_WIDGETS: [
      'cv-info',
      'cv-status',
      'cv-small-status',
      'cv-status-chart',
      'cv-energy',
      'cv-state-notification',
      'cv-screensaver'
    ],

    LABELS: {
      // slots
      primaryLabel: qx.locale.Manager.tr('Title'),
      secondaryLabel: qx.locale.Manager.tr('Subtitle'),
      label: qx.locale.Manager.tr('Title'),
      title: qx.locale.Manager.tr('Title'),
      'popup-title': qx.locale.Manager.tr('Title of the popup'),
      unit: qx.locale.Manager.tr('Unit'),
      value: qx.locale.Manager.tr('Icon for the value'),
      icon: qx.locale.Manager.tr('Icon'),
      'value-component': qx.locale.Manager.tr('Icon'),
      address: qx.locale.Manager.tr('Address'),
      tileAddress: qx.locale.Manager.tr('Address for the whole tile'),
      switchAddress: qx.locale.Manager.tr('On/Off'),
      brightnessAddress: qx.locale.Manager.tr('Brightness'),
      downAddress: qx.locale.Manager.tr('Down'),
      stopAddress: qx.locale.Manager.tr('Stop'),
      upAddress: qx.locale.Manager.tr('Up'),
      positionAddress: qx.locale.Manager.tr('Position'),
      hvacAddress: qx.locale.Manager.tr('Operating mode'),
      temperatureAddress: qx.locale.Manager.tr('Target temperature'),
      measuredTemperatureAddress: qx.locale.Manager.tr('Measured temperature'),
      liveUpdateAddress: qx.locale.Manager.tr('Live update of the chart'),
      titleAddress: qx.locale.Manager.tr('Title of the song'),
      subtitleAddress: qx.locale.Manager.tr('Album / Artist'),
      previousAddress: qx.locale.Manager.tr('Previous'),
      playPauseAddress: qx.locale.Manager.tr('Play / Pause'),
      playTimeAddress: qx.locale.Manager.tr('Play time'),
      durationAddress: qx.locale.Manager.tr('Duration'),
      nextAddress: qx.locale.Manager.tr('Next'),
      volumeAddress: qx.locale.Manager.tr('Volume'),
      'pv-power': qx.locale.Manager.tr('Power of the PV system'),
      'grid-power': qx.locale.Manager.tr('Power of the grid'),
      'battery-power': qx.locale.Manager.tr('Power of the battery'),
      'battery-other': qx.locale.Manager.tr('Other value of the battery'),
      'charger-power': qx.locale.Manager.tr('Power of the charger'),
      'heatpump-power': qx.locale.Manager.tr('Power of the heat pump'),
      'consumer-power': qx.locale.Manager.tr('Power of other consumers'),
      'house-power': qx.locale.Manager.tr('Power of the house')
    },

    ATTRIBUTE_LABELS: {
      name: qx.locale.Manager.tr('Name'),
      title: qx.locale.Manager.tr('Title'),
      icon: qx.locale.Manager.tr('Icon'),
      href: qx.locale.Manager.tr('Link'),
      src: qx.locale.Manager.tr('Source'),
      open: qx.locale.Manager.tr('Show content'),
      size: qx.locale.Manager.tr('Size'),
      mapping: qx.locale.Manager.tr('Mapping'),
      styling: qx.locale.Manager.tr('Styling'),
      model: qx.locale.Manager.tr('Content'),
      appearance: qx.locale.Manager.tr('Appearance'),
      'show-labels': qx.locale.Manager.tr('Show the names'),
      depth: qx.locale.Manager.tr('Levels'),
      action: qx.locale.Manager.tr('Action'),
      'hide-on-scroll': qx.locale.Manager.tr('Hide while scrolling'),
      design: qx.locale.Manager.tr('Design'),
      version: qx.locale.Manager.tr('Version'),
      theme: qx.locale.Manager.tr('Theme'),
      'visible-on': qx.locale.Manager.tr('Visible on'),
      class: qx.locale.Manager.tr('CSS class'),
      style: qx.locale.Manager.tr('CSS rules'),
      id: qx.locale.Manager.tr('ID'),
      modal: qx.locale.Manager.tr('Block the background'),
      fullscreen: qx.locale.Manager.tr('Fill the screen'),
      closeable: qx.locale.Manager.tr('Show close button'),
      'auto-close-timeout': qx.locale.Manager.tr('Close automatically after (seconds)'),
      wrap: qx.locale.Manager.tr('Break lines'),
      'progress-mapping': qx.locale.Manager.tr('Mapping of the progress'),
      format: qx.locale.Manager.tr('Format of the value'),
      'value-format': qx.locale.Manager.tr('Format of the upper value'),
      'whole-tile': qx.locale.Manager.tr('React on the whole tile'),
      'doc-link': qx.locale.Manager.tr('Link to the manual'),
      'on-value': qx.locale.Manager.tr('Value for on'),
      'off-value': qx.locale.Manager.tr('Value for off'),
      row: qx.locale.Manager.tr('Row'),
      column: qx.locale.Manager.tr('Column'),
      rowspan: qx.locale.Manager.tr('Number of occupied rows'),
      colspan: qx.locale.Manager.tr('Number of occupied columns'),
      transform: qx.locale.Manager.tr('Data type'),
      mode: qx.locale.Manager.tr('Usage of the address'),
      value: qx.locale.Manager.tr('Value'),
      on: qx.locale.Manager.tr('Send on'),
      target: qx.locale.Manager.tr('Target'),
      'format-pos': qx.locale.Manager.tr('Position of the format'),
      qos: qx.locale.Manager.tr('MQTT: quality of service'),
      retain: qx.locale.Manager.tr('MQTT: retain the value'),
      'ignore-error': qx.locale.Manager.tr('MQTT: ignore errors'),
      selector: qx.locale.Manager.tr('MQTT: JSON selector'),
      backend: qx.locale.Manager.tr('Backend'),
      delay: qx.locale.Manager.tr('Delay (milliseconds)'),
      'send-mode': qx.locale.Manager.tr('Notify the element'),
      variant: qx.locale.Manager.tr('Encoding of the color'),
      color: qx.locale.Manager.tr('Color'),
      'value-size': qx.locale.Manager.tr('Font size of the value'),
      operator: qx.locale.Manager.tr('Operator'),
      round: qx.locale.Manager.tr('Round the result'),
      factor: qx.locale.Manager.tr('Factor'),
      min: qx.locale.Manager.tr('Minimum'),
      max: qx.locale.Manager.tr('Maximum'),
      radius: qx.locale.Manager.tr('Radius'),
      stroke: qx.locale.Manager.tr('Width of the border'),
      type: qx.locale.Manager.tr('Type'),
      'foreground-color': qx.locale.Manager.tr('Color of the bar'),
      'background-color': qx.locale.Manager.tr('Background color'),
      'no-background': qx.locale.Manager.tr('Hide the background bar'),
      show: qx.locale.Manager.tr('Displayed content'),
      key: qx.locale.Manager.tr('Key'),
      'step-width': qx.locale.Manager.tr('Step width'),
      'throttle-interval': qx.locale.Manager.tr('Interval while sliding (milliseconds)'),
      send_on_finish: qx.locale.Manager.tr('Only send on release'),
      'hide-value': qx.locale.Manager.tr('Hide the value'),
      refresh: qx.locale.Manager.tr('Refresh interval (seconds)'),
      proxy: qx.locale.Manager.tr('Load via the server'),
      'auth-type': qx.locale.Manager.tr('Type of authentication'),
      'config-section': qx.locale.Manager.tr('Section of the hidden configuration'),
      username: qx.locale.Manager.tr('User name'),
      password: qx.locale.Manager.tr('Password'),
      'self-signed': qx.locale.Manager.tr('Allow self-signed certificates'),
      series: qx.locale.Manager.tr('Time range'),
      selection: qx.locale.Manager.tr('Selectable time ranges'),
      'allow-fullscreen': qx.locale.Manager.tr('Allow fullscreen'),
      'show-grid': qx.locale.Manager.tr('Grid lines'),
      background: qx.locale.Manager.tr('Show in the background'),
      'dataset-opacity': qx.locale.Manager.tr('Opacity of the data (%)'),
      'tooltip-time-format': qx.locale.Manager.tr('Time format of the tooltips'),
      'chart-type': qx.locale.Manager.tr('Type of the chart'),
      curve: qx.locale.Manager.tr('Shape of the line'),
      'show-area': qx.locale.Manager.tr('Fill the area'),
      gradient: qx.locale.Manager.tr('Color gradient'),
      'aggregation-interval': qx.locale.Manager.tr('Combine data (minutes)'),
      'show-value': qx.locale.Manager.tr('Show the value'),
      'value-color': qx.locale.Manager.tr('Color of the value'),
      hide: qx.locale.Manager.tr('Hide the axis'),
      'show-line': qx.locale.Manager.tr('Show the axis line'),
      'tick-size': qx.locale.Manager.tr('Size of the ticks'),
      when: qx.locale.Manager.tr('Condition'),
      limit: qx.locale.Manager.tr('Maximum number of entries'),
      'sort-by': qx.locale.Manager.tr('Sort by'),
      'sort-mode': qx.locale.Manager.tr('Sort order'),
      filter: qx.locale.Manager.tr('Filter'),
      parameters: qx.locale.Manager.tr('Parameters'),
      controls: qx.locale.Manager.tr('Controls'),
      'y-format': qx.locale.Manager.tr('Format of the values'),
      'x-format': qx.locale.Manager.tr('Format of date and time'),
      'popup-title': qx.locale.Manager.tr('Title of the popup'),
      pagination: qx.locale.Manager.tr('Page through at the border'),
      'mobile-size': qx.locale.Manager.tr('Size on mobile devices'),
      'view-box': qx.locale.Manager.tr('Visible section'),
      'mobile-view-box': qx.locale.Manager.tr('Visible section on mobile devices'),
      'fullscreen-view-box': qx.locale.Manager.tr('Visible section in fullscreen'),
      pan: qx.locale.Manager.tr('Section can be moved'),
      rows: qx.locale.Manager.tr('Number of rows'),
      columns: qx.locale.Manager.tr('Number of columns'),
      'cell-width': qx.locale.Manager.tr('Width of a cell'),
      'cell-height': qx.locale.Manager.tr('Height of a cell'),
      'outer-padding': qx.locale.Manager.tr('Outer distance'),
      spacing: qx.locale.Manager.tr('Distance between the cells'),
      x: qx.locale.Manager.tr('Horizontal position'),
      y: qx.locale.Manager.tr('Vertical position'),
      'connect-to': qx.locale.Manager.tr('Connection to'),
      'connect-from': qx.locale.Manager.tr('Connection from'),
      'connection-points': qx.locale.Manager.tr('Connection points'),
      direction: qx.locale.Manager.tr('Direction'),
      lang: qx.locale.Manager.tr('Language'),
      appid: qx.locale.Manager.tr('Access key'),
      description: qx.locale.Manager.tr('Description'),
      detailItems: qx.locale.Manager.tr('Show details'),
      forecast24hItems: qx.locale.Manager.tr('Entries of the 24-hour forecast'),
      forecastDailyItems: qx.locale.Manager.tr('Entries of the daily forecast'),
      showSunrise: qx.locale.Manager.tr('Show sunrise and sunset'),
      owID: qx.locale.Manager.tr('ID of the city'),
      q: qx.locale.Manager.tr('City and country'),
      lat: qx.locale.Manager.tr('Latitude'),
      lon: qx.locale.Manager.tr('Longitude'),
      'data-src': qx.locale.Manager.tr('Source (loaded later)'),
      'modify-selector': qx.locale.Manager.tr('Element to change (CSS selector)'),
      'modify-attribute': qx.locale.Manager.tr('New value of an attribute'),
      'button-size': qx.locale.Manager.tr('Size of the button'),
      header: qx.locale.Manager.tr('Show the title bar'),
      'mobile-header': qx.locale.Manager.tr('Show the title bar on mobile devices'),
      'background-image': qx.locale.Manager.tr('Background image'),
      'allow-column-layout': qx.locale.Manager.tr('Next to each other on small screens'),
      'house-row': qx.locale.Manager.tr('Row of the house'),
      'house-column': qx.locale.Manager.tr('Column of the house'),
      'center-x': qx.locale.Manager.tr('Center horizontally'),
      'center-y': qx.locale.Manager.tr('Center vertically'),
      menu: qx.locale.Manager.tr('Show in the menu'),
      mobile: qx.locale.Manager.tr('Show on small screens'),
      r_x: qx.locale.Manager.tr('Red: x coordinate'),
      r_y: qx.locale.Manager.tr('Red: y coordinate'),
      r_wavelength: qx.locale.Manager.tr('Red: wavelength (nm)'),
      r_strength: qx.locale.Manager.tr('Red: maximum strength'),
      r_curve: qx.locale.Manager.tr('Red: dimming curve'),
      r_scale: qx.locale.Manager.tr('Red: scale of the dimming curve'),
      g_x: qx.locale.Manager.tr('Green: x coordinate'),
      g_y: qx.locale.Manager.tr('Green: y coordinate'),
      g_wavelength: qx.locale.Manager.tr('Green: wavelength (nm)'),
      g_strength: qx.locale.Manager.tr('Green: maximum strength'),
      g_curve: qx.locale.Manager.tr('Green: dimming curve'),
      g_scale: qx.locale.Manager.tr('Green: scale of the dimming curve'),
      b_x: qx.locale.Manager.tr('Blue: x coordinate'),
      b_y: qx.locale.Manager.tr('Blue: y coordinate'),
      b_wavelength: qx.locale.Manager.tr('Blue: wavelength (nm)'),
      b_strength: qx.locale.Manager.tr('Blue: maximum strength'),
      b_curve: qx.locale.Manager.tr('Blue: dimming curve'),
      b_scale: qx.locale.Manager.tr('Blue: scale of the dimming curve'),
      w_x: qx.locale.Manager.tr('White: x coordinate'),
      w_y: qx.locale.Manager.tr('White: y coordinate'),
      w_strength: qx.locale.Manager.tr('White: maximum strength'),
      w_curve: qx.locale.Manager.tr('White: dimming curve'),
      w_scale: qx.locale.Manager.tr('White: scale of the dimming curve')
    },

    // names that fit better for some elements
    ELEMENT_ATTRIBUTE_LABELS: {
      'cv-web': {
        src: qx.locale.Manager.tr('Web address')
      },
      'cv-ref': {
        when: qx.locale.Manager.tr('Shown for the value'),
        selector: qx.locale.Manager.tr('What is shown'),
        'modify-attribute': qx.locale.Manager.tr('Change an attribute of the copy'),
        'modify-selector': qx.locale.Manager.tr('Element in the copy that is changed')
      }
    },

    // names of several addresses of a widget that are used for different events, see the attribute "on"
    EVENT_LABELS: {
      down: qx.locale.Manager.tr('Address when pressing'),
      up: qx.locale.Manager.tr('Address when releasing')
    },

    // names of the values that can be selected, all others are shown like they are in the config. Values with the same
    // name mean the same for all elements that have this attribute.
    VALUE_LABELS: {
      action: {
        popup: qx.locale.Manager.tr('Open the popup'),
        toggleState: qx.locale.Manager.tr('Switch on and off')
      },
      align: {
        left: qx.locale.Manager.tr('Left'),
        right: qx.locale.Manager.tr('Right'),
        center: qx.locale.Manager.tr('Centered')
      },
      appearance: {
        text: qx.locale.Manager.tr('Text'),
        icons: qx.locale.Manager.tr('Icons'),
        dock: qx.locale.Manager.tr('Floating bar')
      },
      'button-size': {
        button: qx.locale.Manager.tr('Button'),
        small: qx.locale.Manager.tr('Small'),
        medium: qx.locale.Manager.tr('Medium'),
        normal: qx.locale.Manager.tr('Normal'),
        large: qx.locale.Manager.tr('Large'),
        'x-large': qx.locale.Manager.tr('Very large'),
        'xx-large': qx.locale.Manager.tr('Extra large'),
        'xxx-large': qx.locale.Manager.tr('Huge')
      },
      'chart-type': {
        line: qx.locale.Manager.tr('Line'),
        bar: qx.locale.Manager.tr('Bars'),
        'stacked-bar': qx.locale.Manager.tr('Stacked bars')
      },
      column: {
        first: qx.locale.Manager.tr('First'),
        middle: qx.locale.Manager.tr('Middle'),
        last: qx.locale.Manager.tr('Last')
      },
      curve: {
        linear: qx.locale.Manager.tr('Straight'),
        step: qx.locale.Manager.tr('Steps'),
        natural: qx.locale.Manager.tr('Rounded')
      },
      direction: {
        none: qx.locale.Manager.tr('No direction'),
        incoming: qx.locale.Manager.tr('Incoming'),
        outgoing: qx.locale.Manager.tr('Outgoing')
      },
      header: {
        'auto-hide': qx.locale.Manager.tr('Only when needed'),
        visible: qx.locale.Manager.tr('Always')
      },
      lang: {
        en: qx.locale.Manager.tr('English'),
        de: qx.locale.Manager.tr('German'),
        fr: qx.locale.Manager.tr('French')
      },
      'mobile-header': {
        'auto-hide': qx.locale.Manager.tr('Only when needed'),
        visible: qx.locale.Manager.tr('Always')
      },
      'mobile-size': {
        button: qx.locale.Manager.tr('Button')
      },
      mode: {
        disable: qx.locale.Manager.tr('Not used'),
        read: qx.locale.Manager.tr('Only read'),
        write: qx.locale.Manager.tr('Only write'),
        readwrite: qx.locale.Manager.tr('Read and write')
      },
      model: {
        pages: qx.locale.Manager.tr('Pages of the visu'),
        menuItems: qx.locale.Manager.tr('Entries of its own')
      },
      on: {
        click: qx.locale.Manager.tr('Click'),
        down: qx.locale.Manager.tr('Press'),
        up: qx.locale.Manager.tr('Release')
      },
      orientation: {
        horizontal: qx.locale.Manager.tr('Horizontal'),
        vertical: qx.locale.Manager.tr('Vertical')
      },
      pagination: {
        none: qx.locale.Manager.tr('Off'),
        horizontal: qx.locale.Manager.tr('Horizontal'),
        vertical: qx.locale.Manager.tr('Vertical'),
        both: qx.locale.Manager.tr('Horizontal and vertical')
      },
      row: {
        first: qx.locale.Manager.tr('First'),
        middle: qx.locale.Manager.tr('Middle'),
        last: qx.locale.Manager.tr('Last')
      },
      'send-mode': {
        'on-change': qx.locale.Manager.tr('When the value changes'),
        always: qx.locale.Manager.tr('Always'),
        release: qx.locale.Manager.tr('Only send on release'),
        throttle: qx.locale.Manager.tr('While dragging')
      },
      series: {
        hour: qx.locale.Manager.tr('Hour'),
        day: qx.locale.Manager.tr('Day'),
        week: qx.locale.Manager.tr('Week'),
        month: qx.locale.Manager.tr('Month'),
        year: qx.locale.Manager.tr('Year')
      },
      show: {
        both: qx.locale.Manager.tr('Icon and text'),
        icon: qx.locale.Manager.tr('Only the icon'),
        label: qx.locale.Manager.tr('Only the text')
      },
      'show-grid': {
        xy: qx.locale.Manager.tr('Horizontal and vertical'),
        x: qx.locale.Manager.tr('Vertical lines'),
        y: qx.locale.Manager.tr('Horizontal lines'),
        false: qx.locale.Manager.tr('Off')
      },
      size: {
        button: qx.locale.Manager.tr('Button'),
        small: qx.locale.Manager.tr('Small'),
        medium: qx.locale.Manager.tr('Medium'),
        normal: qx.locale.Manager.tr('Normal'),
        large: qx.locale.Manager.tr('Large'),
        'x-large': qx.locale.Manager.tr('Very large'),
        'xx-large': qx.locale.Manager.tr('Extra large'),
        'xxx-large': qx.locale.Manager.tr('Huge')
      },
      'sort-mode': {
        asc: qx.locale.Manager.tr('Ascending'),
        desc: qx.locale.Manager.tr('Descending')
      },
      target: {
        _blank: qx.locale.Manager.tr('New tab'),
        _self: qx.locale.Manager.tr('Instead of the visu'),
        parent: qx.locale.Manager.tr('Parent element')
      },
      type: {
        circle: qx.locale.Manager.tr('Circle'),
        semiCircle: qx.locale.Manager.tr('Semicircle'),
        pv: qx.locale.Manager.tr('PV system'),
        battery: qx.locale.Manager.tr('Battery'),
        grid: qx.locale.Manager.tr('Power grid'),
        consumer: qx.locale.Manager.tr('Consumer'),
        charger: qx.locale.Manager.tr('Charger'),
        heatpump: qx.locale.Manager.tr('Heat pump'),
        house: qx.locale.Manager.tr('House'),
        string: qx.locale.Manager.tr('Text'),
        integer: qx.locale.Manager.tr('Whole number'),
        float: qx.locale.Manager.tr('Decimal number'),
        boolean: qx.locale.Manager.tr('Yes or no')
      },
      value: {
        avg: qx.locale.Manager.tr('Average'),
        min: qx.locale.Manager.tr('Minimum'),
        max: qx.locale.Manager.tr('Maximum')
      },
      'value-size': {
        button: qx.locale.Manager.tr('Button'),
        small: qx.locale.Manager.tr('Small'),
        medium: qx.locale.Manager.tr('Medium'),
        normal: qx.locale.Manager.tr('Normal'),
        large: qx.locale.Manager.tr('Large'),
        'x-large': qx.locale.Manager.tr('Very large'),
        'xx-large': qx.locale.Manager.tr('Extra large'),
        'xxx-large': qx.locale.Manager.tr('Huge')
      },
      'visible-on': {
        mobile: qx.locale.Manager.tr('Small screens'),
        desktop: qx.locale.Manager.tr('Large screens')
      },
      when: {
        empty: qx.locale.Manager.tr('List is empty')
      }
    },

    /**
     * @param name {String} name of an attribute
     * @param value {String} one of its values
     * @return {String} name that can be shown to the user
     */
    getValueLabel(name, value) {
      const labels = Object.prototype.hasOwnProperty.call(this.VALUE_LABELS, name) ? this.VALUE_LABELS[name] : {};
      if (Object.prototype.hasOwnProperty.call(labels, value)) {
        return this.translate(labels[value]);
      }
      switch (value) {
        case 'true':
          return '' + qx.locale.Manager.tr('Yes');
        case 'false':
          return '' + qx.locale.Manager.tr('No');
      }
      return value;
    },

    /**
     * Use the same names for the values as in the list the user can choose from
     * @param help {String} HTML that explains an attribute
     * @param getLabel {Function} gets the value as parameter and returns its name
     * @return {String} HTML
     */
    nameValues(help, getLabel) {
      return (
        help
          .replace(/<code>([^<]+)<\/code>/g, (match, value) => {
            const label = getLabel(value);
            return label === value ? match : `<i>${qx.bom.String.escape(label)}</i>`;
          })
          // the explanation of a value might be nothing else than its name
          .replace(/<i>([^<]+)<\/i> = \1(?=[,.;)])/g, '<i>$1</i>')
      );
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement} page, group or widget
     * @return {Map[]} the fields in the order they should be shown
     */
    getFields(element) {
      if (this.__isMeta(element)) {
        return cv.ui.manager.editor.visual.MetaFields.getFields(element);
      }
      element.load();
      const fields = [];
      const isContainer = cv.ui.manager.editor.visual.SourceMap.isContainer(element.getNode());
      const isPair = cv.ui.manager.editor.visual.SourceMap.isPair(element.getNode());
      const children = element
        .getChildren()
        .toArray()
        .filter(child => child.isElement());
      const handled = new Set();

      if (!isContainer) {
        fields.push(...this.__getOwnText(element, children));
        for (const name of this.TEXT_ELEMENTS) {
          fields.push(...this.__getSlotFields('text', element, name, children, handled));
        }
        fields.push(...this.__getSlotFields('icon', element, 'cv-icon', children, handled));
        fields.push(...this.getAddressFields(element, children, handled));
      }
      fields.push(...this.getAttributeFields(element, this.ELEMENT_ATTRIBUTES[element.getName()]));
      if (element.getSchemaElement().isAnyAttributeAllowed()) {
        if (element.getName() === 'cv-data') {
          fields.push(...this.__getSorting(element.getParent()));
        }
        fields.push(...this.__getFreeFields(element));
      }
      if (isContainer) {
        // everything else can be selected in the preview
        const hidden = children.filter(child => ['cv-popup', 'summary'].includes(child.getName()));
        children.filter(child => !hidden.includes(child)).forEach(child => handled.add(child));
        const addresses = children.filter(child => child.getName() === 'cv-address');
        if (addresses.length > 0) {
          fields.push(...this.getAddressFields(element, addresses, new Set()));
        }
      }
      if (children.length > 0) {
        const { ElementNames } = cv.ui.manager.editor.visual;
        fields.push(...this.__getSorting(element));
        // e.g. the content of a tile, or everything inside of a chart
        children
          .filter(child => !handled.has(child))
          .forEach((child, index) => {
            const field = this.__getElementField(element, child, 'element:' + index);
            if (isPair && child.getName() !== 'cv-address') {
              // the widgets of a widget pair, they are selected to edit them
              Object.assign(field, {
                section: 'general',
                label: ElementNames.getTypeName(child.getName()),
                help: qx.locale.Manager.tr(
                  'This widget is edited on its own. It can also be selected with a second click in the preview.'
                ).toString(),
                value: ElementNames.getOwnTitle(child.getNode()),
                removable: false,
                replaceable: true
              });
            }
            fields.push(field);
            if (element.getName() === 'cv-list' && child.getName() === 'model') {
              // that is what the user sees of a list
              child.load();
              const entries = child.getChildren().toArray().filter(entry => entry.getName() === 'cv-data');
              fields.push(
                ...this.__getSorting(child),
                ...entries.map((entry, i) => this.__getElementField(child, entry, 'entry:' + i))
              );
            }
          });
      }
      return fields;
    },

    __getElementField(element, child, id) {
      const { ElementNames, SourceMap } = cv.ui.manager.editor.visual;
      const displayName = child.getDisplayName().replace(/ \*$/, '');
      const node = child.getNode();
      // everything that can be selected in the preview is also moved there
      const canMove = child.getName() === 'cv-data' ? !this.__isSorted(element) : !SourceMap.isEditable(node);
      return {
        id,
        type: 'element',
        // what is in a slot is an addition to a widget, everything else is its actual content
        section: child.getAttribute('slot') && child.getName() !== 'cv-popup' ? 'advanced' : 'general',
        label: ElementNames.getTypeName(child.getName()),
        help: this.getDocumentation(child.getSchemaElement()),
        value: ElementNames.getOwnTitle(node) || (displayName === child.getName() ? '' : displayName),
        element,
        child,
        removable: child.isDeletable(),
        previous: canMove ? this.getSibling(node, -1) : null,
        next: canMove ? this.getSibling(node, 1) : null
      };
    },

    /**
     * @param node {Element}
     * @param offset {Number} -1 for the previous, 1 for the next one
     * @return {Element|null} the closest sibling with the same name
     */
    getSibling(node, offset) {
      if (!node.parentNode) {
        // has just been replaced by a change of the source code
        return null;
      }
      const siblings = Array.from(node.parentNode.children).filter(child => child.nodeName === node.nodeName);
      return siblings[siblings.indexOf(node) + offset] || null;
    },

    // a list ignores the order of its entries then
    __isSorted(model) {
      return model.getName() === 'model' && !!model.getAttribute('sort-by');
    },

    __getSorting(model) {
      if (!this.__isSorted(model) || !model.getNode().querySelector(':scope > cv-data')) {
        return [];
      }
      const name = 'sort-by';
      return [
        {
          id: 'sorting',
          type: 'sorting',
          section: 'general',
          value: model.getAttribute(name),
          element: model,
          name,
          attribute: model.getSchemaElement().getAllowedAttributes()[name]
        }
      ];
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement} widget
     * @return {String[]} slots another address can be added to
     */
    getAddableAddresses(element) {
      const { MetaFields } = cv.ui.manager.editor.visual;
      if (this.__isMeta(element)) {
        const container = MetaFields.getAddressContainer(element);
        const hasAddress =
          !!container &&
          container
            .getChildren()
            .toArray()
            .some(child => child.getName() === 'cv-address');
        // the first one already has a field
        return hasAddress && element.isEditable() && this.isAddable(container, 'cv-address') ? [null] : [];
      }
      if (!element.isEditable() || !this.isAddable(element, 'cv-address')) {
        return [];
      }
      if (cv.ui.manager.editor.visual.SourceMap.isContainer(element.getNode())) {
        return [null];
      }
      return this.getSlots(element, 'cv-address');
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {String[]} names of the elements that can be added to it, without those that already have a field and
     *   those that are added in the preview
     */
    getAddableElements(element) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      const node = element.getNode();
      if (this.__isMeta(element) || !element.isEditable() || SourceMap.isContainer(node) || SourceMap.isPair(node)) {
        return [];
      }
      const hasField = name =>
        name === 'cv-address' ||
        ([...this.TEXT_ELEMENTS, 'cv-icon'].includes(name) && this.getSlots(element, name).length > 0);
      return element
        .getAddableChildren()
        .filter(name => !/^[#*]/.test(name) && !hasField(name) && this.isAddable(element, name));
    },

    /**
     * @param slot {String}
     * @return {String} name that can be shown to the user
     */
    getSlotLabel(slot) {
      return this.LABELS[slot] ? this.translate(this.LABELS[slot]) : slot;
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {String} HTML that explains what this element is used for, might be empty
     */
    getExplanation(element) {
      return this.getDocumentation(element.getSchemaElement());
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {String|null} URL of the page in the online manual that describes this element
     */
    getManualUrl(element) {
      const { DocumentationMapping } = cv.ui.manager.model.schema;
      const language = qx.locale.Manager.getInstance().getLanguage() === 'de' ? 'de' : 'en';
      const name = element.getName().replace(/^cv-/, '');
      for (const prefix of this.MANUAL_PREFIXES) {
        const url =
          DocumentationMapping.getUrl(prefix + name, language) ||
          // some components have this suffix in the manual
          DocumentationMapping.getUrl(prefix + name + '-entity', language);
        if (url) {
          return url;
        }
      }
      return null;
    },

    /**
     * @param schema {cv.ui.manager.model.schema.Element|cv.ui.manager.model.schema.Attribute}
     * @return {String} HTML
     */
    getDocumentation(schema) {
      return schema.getDocumentation().join('<br/>');
    },

    // what a slot of the element is used for
    __getSlotHelp(element, name, slot) {
      const child = element.getSchemaElement().getSchemaElementForElementName(name);
      const attribute = child && child.getAllowedAttributes().slot;
      const texts = attribute ? attribute.getEnumerationDocumentation(slot) : [];
      // the first one is the most specific, the others describe its type
      return (texts.length > 0 ? texts : child ? child.getDocumentation().slice(0, 1) : []).join('<br/>');
    },

    // explains also the inputs for the data type and the mode, they are part of the address
    __getAddressHelp(element, child, slot) {
      const schemaElement =
        child === element
          ? element.getSchemaElement()
          : element.getSchemaElement().getSchemaElementForElementName('cv-address');
      const help = [];
      const text = child !== element && this.__getSlotHelp(element, 'cv-address', slot);
      if (text) {
        help.push(text);
      }
      if (child) {
        const { transform } = schemaElement.getAllowedAttributes();
        const add = (label, content) => help.push(`<b>${label}:</b> ${content}`);
        if (transform) {
          add(qx.locale.Manager.tr('Data type'), this.getDocumentation(transform));
        }
        add(
          qx.locale.Manager.tr('Access'),
          qx.locale.Manager.tr(
            '"Only read" shows the value of the address, "Only write" sends values to it, "Read and write" does both.'
          )
        );
      }
      return help.join('<br/>');
    },

    __isMeta(element) {
      return cv.ui.manager.editor.visual.MetaFields.isSupported(element.getName());
    },

    /**
     * @param text {String} the language might not have been known yet when it was translated for the first time
     * @return {String}
     */
    translate(text) {
      return text.translate().toString();
    },

    /**
     * Apply the value of a field to the config
     * @param field {Map}
     * @param value {String|Map} addresses have a map with some of the keys address, transform and mode
     */
    setValue(field, value) {
      if (field.attribute || field.free) {
        const translate = field.translated && this.__isTranslationKey(field.element, value);
        field.element.setAttributes({ [field.name]: translate ? `tr('${value}')` : value });
        return;
      }
      switch (field.type) {
        case 'entries':
          cv.ui.manager.editor.visual.MetaFields.setEntry(field, value);
          break;
        case 'text':
        case 'code':
          this.__setText(field, value);
          break;
        case 'icon':
          this.__setIcon(field, value);
          break;
        case 'address':
          this.__setAddress(field, value);
          break;
      }
    },

    /**
     * @param field {Map}
     * @param value {String|Map} see {@link #setValue}
     * @return {Boolean} true if the schema allows this value
     */
    isValid(field, value) {
      if (field.attribute) {
        return field.attribute.isValueValid(value);
      }
      if (field.type === 'address') {
        const schemaElement = field.child
          ? field.child.getSchemaElement()
          : field.element.getSchemaElement().getSchemaElementForElementName('cv-address');
        return !value.address || schemaElement.isValueValid(value.address);
      }
      return field.type !== 'icon' || !/\s/.test(value);
    },

    /**
     * Remove the child element of a field
     * @param field {Map}
     */
    remove(field) {
      if (field.child && field.child.isDeletable()) {
        field.child.remove();
      }
    },

    /**
     * Add another address that is not configured yet
     * @param element {cv.ui.manager.model.XmlElement} widget
     * @param slot {String|null}
     * @return {cv.ui.manager.model.XmlElement|null}
     */
    addAddress(element, slot) {
      const container = this.__isMeta(element)
        ? cv.ui.manager.editor.visual.MetaFields.getAddressContainer(element, true)
        : element;
      return this.createChild(
        container,
        'cv-address',
        Object.assign({ slot }, this.getAddressDefaults(element, slot)),
        this.NO_ADDRESS
      );
    },

    getAddressDefaults(element, slot) {
      const defaults = this.ADDRESS_DEFAULTS[slot];
      if (defaults) {
        return defaults;
      }
      if (element.getName() === 'cv-group') {
        // shown in the title bar
        return { mode: 'read', target: 'summary' };
      }
      if (element.getName() === 'cv-popup') {
        return { mode: 'read', target: 'open' };
      }
      return this.READ_ONLY_WIDGETS.includes(element.getName()) ? { mode: 'read' } : {};
    },

    /**
     * Set all required attributes that have a fixed list of values, e.g. the slot of an address. New elements would be
     * invalid without them.
     * @param node {Element} new element
     * @param schemaElement {cv.ui.manager.model.schema.Element}
     */
    initRequiredAttributes(node, schemaElement) {
      for (const [name, attribute] of Object.entries(schemaElement.getAllowedAttributes())) {
        if (!attribute.isOptional() && !node.hasAttribute(name)) {
          const values = attribute.getEnumeration();
          const isRequired = value => attribute.getEnumerationAppinfo(value).includes('use:required');
          const value = values.find(isRequired) || values[0];
          if (value) {
            node.setAttribute(name, value);
          }
        }
      }
      for (const child of node.children) {
        const childSchema = schemaElement.getSchemaElementForElementName(child.nodeName);
        if (childSchema) {
          this.initRequiredAttributes(child, childSchema);
        }
      }
    },

    /*
    ***********************************************
      READ
    ***********************************************
    */

    // Texts, headings and icons have their content directly inside of the element
    __getOwnText(element, children) {
      if (element.getName() === 'cv-address') {
        return [this.__getAddressField(element, element, null, this.getSlotLabel('address'), 0)];
      }
      const isIcon = element.getName() === 'cv-icon';
      if (!isIcon && (!element.getSchemaElement().isTextContentAllowed() || children.length > 0)) {
        return [];
      }
      return [
        {
          id: isIcon ? 'icon' : 'text',
          type: isIcon ? 'icon' : 'text',
          section: 'general',
          label: isIcon ? this.getSlotLabel('icon') : '' + qx.locale.Manager.tr('Text'),
          help: '',
          value: isIcon ? this.__getIcon(element) : element.getNode().textContent.trim(),
          translated: element.getAttribute('tr') === 'true',
          element,
          child: element,
          removable: false
        }
      ];
    },

    // One field for every slot, no matter if it is filled
    __getSlotFields(type, element, name, children, handled) {
      const fields = [];
      const existing = children.filter(child => child.getName() === name);
      const slots = this.getSlots(element, name);
      // the title is the first field of all widgets
      const sortedSlots = slots.includes('title') ? ['title', ...slots.filter(slot => slot !== 'title')] : slots;
      for (const slot of sortedSlots) {
        if (type === 'text' && slot === 'value') {
          // it is filled with the value of the address
          continue;
        }
        const child = existing.find(child => (child.getAttribute('slot') || slots[0]) === slot);
        if (!child) {
          if (!this.isAddable(element, name) || this.__isSlotUsed(children, slot)) {
            continue;
          }
        } else if (type === 'text' && child.getNode().firstElementChild) {
          // contains more than a simple text
          continue;
        }
        handled.add(child);
        const translated = !!child && child.getAttribute('tr') === 'true';
        fields.push({
          id: name + ':' + slot,
          type,
          section: this.ADVANCED_SLOTS.includes(slot) ? 'advanced' : 'general',
          // the label is the title of most widgets, but not when there is another one for it
          label:
            slot === 'label' && slots.includes('title')
              ? '' + qx.locale.Manager.tr('Caption')
              : this.getSlotLabel(slot),
          help: this.__getSlotHelp(element, name, slot),
          value: child ? (type === 'icon' ? this.__getIcon(child) : child.getNode().textContent.trim()) : '',
          translated,
          element,
          child: child || null,
          name,
          slot,
          removable: !!child && child.isDeletable()
        });
      }
      return fields;
    },

    /**
     * The backends that are defined in the config, named like the visu does it
     * @param doc {XMLDocument} config
     * @return {Map[]} with the keys name, type and isDefault
     */
    getBackends(doc) {
      const backends = [];
      for (const node of doc.querySelectorAll(':root > cv-meta > cv-backend[type]')) {
        const type = node.getAttribute('type');
        let name = node.getAttribute('name');
        if (!name) {
          if (backends.some(backend => backend.name === 'main')) {
            // the visu ignores it
            continue;
          }
          name = 'main';
        }
        backends.push({ name, type, isDefault: node.getAttribute('default') === 'true' });
      }
      if (backends.length > 0 && !backends.some(backend => backend.isDefault)) {
        const main = backends.find(backend => backend.name === 'main');
        if (main) {
          main.isDefault = true;
        }
      }
      return backends;
    },

    /**
     * @param doc {XMLDocument} config
     * @param name {String} name of the backend, empty for the default one
     * @param backends {Map[]?} see {@link #getBackends}
     * @return {String|null} its type, e.g. knxd, or null if that is not known
     */
    getBackendType(doc, name, backends) {
      backends = backends || this.getBackends(doc);
      const backend = backends.find(entry => (name ? entry.name === name : entry.isDefault));
      if (backend) {
        return backend.type;
      }
      if (name) {
        return null;
      }
      // e.g. the backend is set in the URL, the data types that are already used tell which one it is
      const counts = new Map();
      for (const address of doc.querySelectorAll('cv-address[transform]')) {
        const prefix = address.getAttribute('transform').split(':')[0];
        counts.set(prefix, (counts.get(prefix) || 0) + 1);
      }
      let best = null;
      for (const [prefix, count] of counts) {
        if (!best || count > counts.get(best)) {
          best = prefix;
        }
      }
      const type = Object.keys(this.TRANSFORM_PREFIXES).find(key => this.TRANSFORM_PREFIXES[key] === best);
      return type || null;
    },

    /**
     * @param prefix {String|null} only the data types of this backend, null for all in sections
     * @return {Map[]} options for the data type of an address, with the keys label, value and group. The names do not
     *   contain the backend, because the others are not in the list or it is the name of the section.
     */
    getTransformOptions(prefix) {
      const { TRANSFORM_SECTIONS } = this;
      const sections = Object.keys(TRANSFORM_SECTIONS);
      const getSection = value => sections.indexOf(value.split(':')[0]);
      const simplify = text => text.toLowerCase().replace(/[^a-z0-9]/g, '');
      const options = Object.entries(cv.Transform.registry)
        .filter(([value]) => value.includes(':') && (!prefix || value.startsWith(prefix + ':')))
        .sort(([a], [b]) => getSection(a) - getSection(b) || a.localeCompare(b, 'en', { numeric: true }))
        .map(([value, transform]) => {
          const [namespace, id] = value.split(':');
          const name = transform.name.replace(namespace + '_', '');
          // the selected option is also shown without its section
          const shownId = prefix ? id : value;
          return {
            label: simplify(name) === simplify(shownId) ? name : `${name} [${shownId}]`,
            value,
            group: prefix ? null : TRANSFORM_SECTIONS[namespace] || namespace
          };
        });
      const group = prefix ? null : '' + qx.locale.Manager.tr('All backends');
      return [{ label: '' + qx.locale.Manager.tr('No data type'), value: '', group }, ...options];
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement} parent of the addresses
     * @param children {cv.ui.manager.model.XmlElement[]} its child elements
     * @param handled {Set} the addresses are added to it, those it already contains are ignored
     * @return {Map[]}
     */
    getAddressFields(element, children, handled) {
      const fields = [];
      const existing = children.filter(child => child.getName() === 'cv-address');
      const slots = this.getSlots(element, 'cv-address');
      if (slots.length === 0) {
        if (existing.length === 0 && !this.isAddable(element, 'cv-address')) {
          return fields;
        }
        // the address is not used for a slot
        slots.push(null);
      }
      for (const slot of slots) {
        const addresses = existing.filter(
          child => !handled.has(child) && (!slot || child.getAttribute('slot') === slot)
        );
        if (addresses.length === 0) {
          if (this.ADVANCED_SLOTS.includes(slot) || !this.isAddable(element, 'cv-address')) {
            // it still can be added, but most users do not need it
            continue;
          }
          addresses.push(null);
        }
        const eventLabels = slot ? null : this.__getEventLabels(addresses);
        addresses.forEach((child, index) => {
          handled.add(child);
          let label = this.getSlotLabel(slot || 'address');
          if (eventLabels) {
            label = eventLabels[index];
          } else if (addresses.length > 1) {
            label += ' ' + (index + 1);
          }
          fields.push(this.__getAddressField(element, child, slot, label, index));
        });
      }
      return fields;
    },

    /**
     * @param addresses {cv.ui.manager.model.XmlElement[]} addresses of the same widget
     * @return {String[]|null} what they are used for, null if that is not clear for all of them
     */
    __getEventLabels(addresses) {
      if (addresses.length < 2) {
        return null;
      }
      const labels = addresses.map(address => {
        const event = this.EVENT_LABELS[address.getAttribute('on')];
        if (event) {
          return this.translate(event);
        }
        return address.getAttribute('mode') === 'read' ? '' + qx.locale.Manager.tr('Address for the state') : null;
      });
      const hasEvent = addresses.some(address => this.EVENT_LABELS[address.getAttribute('on')]);
      return hasEvent && !labels.includes(null) && new Set(labels).size === labels.length ? labels : null;
    },

    __getAddressField(element, child, slot, label, index) {
      const address = child ? child.getNode().textContent.trim() : '';
      const backend = (child && child.getAttribute('backend')) || '';
      const doc = element.getNode().ownerDocument;
      const backends = this.getBackends(doc);
      return {
        id: 'cv-address:' + (slot || '') + ':' + index,
        type: 'address',
        section: 'addresses',
        label,
        help: this.__getAddressHelp(element, child, slot),
        value: {
          address: address === this.NO_ADDRESS ? '' : address,
          transform: (child && child.getAttribute('transform')) || '',
          mode: (child && child.getAttribute('mode')) || 'readwrite',
          backend
        },
        backends,
        // the data types that fit to the backend, null if that is not known
        transformPrefix: this.TRANSFORM_PREFIXES[this.getBackendType(doc, backend, backends)] || null,
        element,
        child,
        slot,
        removable: !!child && child !== element && child.isDeletable(),
        required: !!slot && element.getSchemaElement().getSlotRules().required.includes(slot)
      };
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @param generalNames {String[]?} attributes that are not shown as advanced setting, in this order
     * @param labels {Map?} names of the attributes, in addition to the ones all elements use
     * @return {Map[]}
     */
    getAttributeFields(element, generalNames, labels) {
      const allLabels = Object.assign(
        {},
        this.ATTRIBUTE_LABELS,
        this.ELEMENT_ATTRIBUTE_LABELS[element.getName()],
        labels
      );
      const attributes = element.getSchemaElement().getAllowedAttributes();
      const names = Object.keys(attributes).filter(name => !this.HIDDEN_ATTRIBUTES.includes(name));
      const general = (generalNames || this.GENERAL_ATTRIBUTES).filter(name => names.includes(name));
      return general.concat(names.filter(name => !general.includes(name))).map(name => {
        let value = element.getAttribute(name) || '';
        const translation = general.includes(name) && value.match(this.TRANSLATION);
        if (translation) {
          value = translation[1];
        } else if (name === 'open') {
          // a group is also open with the value "false"
          value = element.getNode().hasAttribute(name) ? 'true' : '';
        }
        const isReference = element.getName() === 'cv-ref' && name === 'selector';
        return {
          id: '@' + name,
          options: isReference ? this._getReferenceOptions(element.getNode()) : undefined,
          type: name === 'icon' ? 'icon' : 'attribute',
          section: general.includes(name) ? 'general' : 'advanced',
          label: allLabels[name] ? this.translate(allLabels[name]) : name,
          help: this.nameValues(this.getDocumentation(attributes[name]), value =>
            attributes[name].getEnumeration().includes(value) ? this.getValueLabel(name, value) : value
          ),
          value,
          translated: !!translation,
          element,
          name,
          attribute: attributes[name]
        };
      });
    },

    /**
     * @param node {Element} a cv-ref in the config
     * @return {Element|null} the group it shows, null if it shows anything else
     */
    getReferencedGroup(node) {
      const main = node.closest('main');
      const selector = node.getAttribute('selector');
      if (!main || !selector) {
        return null;
      }
      try {
        const found = Array.from(node.ownerDocument.querySelectorAll(selector)).filter(element =>
          main.contains(element)
        );
        return found.length === 1 && found[0].nodeName === 'cv-group' ? found[0] : null;
      } catch (e) {
        // not a valid selector
        return null;
      }
    },

    /**
     * @param node {Element} group in the config
     * @return {String} its name and the names of the page and the groups around it
     */
    getPathTitle(node) {
      const { ElementNames } = cv.ui.manager.editor.visual;
      const path = [];
      for (let next = node; next && ['cv-group', 'cv-page'].includes(next.nodeName); next = next.parentNode) {
        path.unshift(ElementNames.getOwnTitle(next) || ElementNames.getTypeName(next.nodeName));
        if (next.nodeName === 'cv-page') {
          break;
        }
      }
      return path.join(' › ');
    },

    /**
     * @param node {Element} page or group in the config
     * @return {String} CSS selector that only finds this element
     */
    getSelector(node) {
      const quote = value => `"${value.replace(/["\\]/g, '\\$&')}"`;
      const id = node.getAttribute('id');
      if (id) {
        return /^[a-z][\w-]*$/i.test(id) ? '#' + id : `[id=${quote(id)}]`;
      }
      if (node.nodeName === 'main') {
        return 'main';
      }
      const parent = node.parentNode;
      const siblings = Array.from(parent.children).filter(child => child.nodeName === node.nodeName);
      const name = node.getAttribute('name');
      // the name of a translated element is another one in the visu
      const isUnique =
        name && !/tr\(/.test(name) && siblings.filter(child => child.getAttribute('name') === name).length === 1;
      return `${this.getSelector(parent)} > ${node.nodeName}${
        isUnique ? `[name=${quote(name)}]` : `:nth-of-type(${siblings.indexOf(node) + 1})`
      }`;
    },

    // All groups that can be shown, a selector that is already used for one of them is kept
    _getReferenceOptions(node) {
      const { SourceMap } = cv.ui.manager.editor.visual;
      const current = this.getReferencedGroup(node);
      const selector = node.getAttribute('selector') || '';
      const main = node.closest('main');
      const options = Array.from(main ? main.querySelectorAll('cv-group') : [])
        // it cannot show itself
        .filter(group => !group.contains(node) && !group.closest(SourceMap.UNKNOWN_CONTENT))
        .map(group => ({
          value: group === current ? selector : this.getSelector(group),
          label: this.getPathTitle(group)
        }));
      return selector
        ? options
        : [{ value: '', label: '' + qx.locale.Manager.tr('Not configured yet') }].concat(options);
    },

    /**
     * Fields for the attributes the schema does not know, e.g. the values of an entry in a list. Besides those the
     * element already has, these are the ones that are used by the template of the list and by the other entries.
     * @param element {cv.ui.manager.model.XmlElement}
     * @return {Map[]}
     */
    __getFreeFields(element) {
      const node = element.getNode();
      const list = node.closest('cv-list');
      const used = this.getTemplateNames(list);
      const addresses = this.getTemplateAddresses(list);
      const siblings = Array.from(node.parentNode.children).filter(child => child.nodeName === node.nodeName);
      const names = new Set([...used, ...siblings.flatMap(child => child.getAttributeNames())]);
      const known = Object.keys(element.getSchemaElement().getAllowedAttributes());
      return Array.from(names)
        .filter(name => !known.includes(name))
        .map(name => {
          const value = element.getAttribute(name) || '';
          const translation = value.match(this.TRANSLATION);
          const transforms = addresses.get(name);
          let help = used.includes(name)
            ? qx.locale.Manager.tr(
                'This value is shown where the template of the list contains %1.',
                '<code>${' + name + '}</code>'
              ).toString()
            : qx.locale.Manager.tr('The template of the list does not use this value.').toString();
          if (transforms) {
            help = qx.locale.Manager.tr('The template of the list uses this value as address.').toString();
            if (transforms.length > 0) {
              // that cannot be changed by the entry
              help +=
                ' ' +
                qx.locale.Manager.tr(
                  'It must have the data type %1.',
                  transforms.map(transform => `<code>${qx.bom.String.escape(transform)}</code>`).join(', ')
                ).toString();
            }
          }
          return {
            id: '@' + name,
            type: transforms ? 'address-value' : 'text',
            section: 'general',
            label: name,
            help,
            value: translation ? translation[1] : value,
            translated: !!translation,
            element,
            name,
            free: true
          };
        });
    },

    /**
     * @param list {Element|null} a cv-list
     * @return {String[]} names of the values that are used in the template of its entries
     */
    getTemplateNames(list) {
      const serializer = new XMLSerializer();
      return this.__getPlaceholders(this.__getTemplates(list).map(node => serializer.serializeToString(node)).join(''));
    },

    /**
     * @param list {Element|null} a cv-list
     * @return {Map<String, String[]>} names of the values that are used as address in the template of its entries, with
     *   the data types of these addresses
     */
    getTemplateAddresses(list) {
      const addresses = new Map();
      for (const address of this.__getTemplates(list).flatMap(node =>
        Array.from(node.querySelectorAll('cv-address'))
      )) {
        const transform = address.getAttribute('transform');
        for (const name of this.__getPlaceholders(address.textContent)) {
          const transforms = addresses.get(name) || [];
          if (transform && !transform.includes('${') && !transforms.includes(transform)) {
            transforms.push(transform);
          }
          addresses.set(name, transforms);
        }
      }
      return addresses;
    },

    // the templates for the entries of a list
    __getTemplates(list) {
      return Array.from(list ? list.children : []).filter(
        child => child.nodeName === 'template' && child.getAttribute('when') !== 'empty'
      );
    },

    __getPlaceholders(text) {
      const names = new Set();
      for (const [, content] of text.matchAll(/\${([^}]+)}/g)) {
        // several names of which the first one with a value is used, or one with a format, an index or a property
        const parts = content.includes('||') ? content.split('||') : [content.split(/[|.]/, 1)[0]];
        parts.map(name => name.trim().replace(/\[.*$/, '')).forEach(name => names.add(name));
      }
      return Array.from(names).filter(name => this.isValidName(name));
    },

    /**
     * @param name {String}
     * @return {Boolean} true if an attribute can have this name, and a template can use it
     */
    isValidName(name) {
      return /^[\p{L}_][\p{L}\p{N}_-]*$/u.test(name) && !/^xml/i.test(name) && name !== 'index';
    },

    /**
     * Add a value with any name, e.g. to the entry of a list
     * @param element {cv.ui.manager.model.XmlElement}
     * @param name {String}
     */
    addValue(element, name) {
      // the same placeholder that is used for everything that has not been configured yet
      element.setAttributes({ [name]: '-' });
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @param name {String} name of a child element
     * @return {String[]} slots this child element can be used for
     */
    getSlots(element, name) {
      const schemaElement = element.getSchemaElement();
      const child = schemaElement.isChildElementAllowed(name) && schemaElement.getSchemaElementForElementName(name);
      if (!child) {
        return [];
      }
      const { slot } = child.getAllowedAttributes();
      const slots = slot ? slot.getEnumeration() : [];
      return slots.length > 0 ? slots.slice() : ((this.SLOTS[element.getName()] || {})[name] || []).slice();
    },

    __isSlotUsed(children, slot) {
      return children.some(child => child.getAttribute('slot') === slot);
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @param name {String}
     * @return {Boolean} true if another child with this name can be added
     */
    isAddable(element, name) {
      if (!element.getAddableChildren().includes(name)) {
        return false;
      }
      // it might be an alternative to another element that already exists
      const alternatives = element.getSchemaElement().getAlternatives(name);
      return !Array.from(element.getNode().children).some(node => alternatives.includes(node.nodeName));
    },

    __getIcon(element) {
      const node = element.getNode();
      return (
        node.textContent.trim() ||
        Array.from(node.classList).find(name => /^(ri|knxuf)-/.test(name)) ||
        ''
      );
    },

    /*
    ***********************************************
      WRITE
    ***********************************************
    */

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @param name {String} name of the new child element
     * @param attributes {Map}
     * @param text {String?} content of the new element
     * @param index {Number?} position, default is any that is allowed
     * @return {cv.ui.manager.model.XmlElement|null} the new child element, null if it is not allowed
     */
    createChild(element, name, attributes, text, index = -1) {
      const document = element.getNode().ownerDocument;
      const node = document.createElement(name);
      for (const [key, value] of Object.entries(attributes)) {
        if (value) {
          node.setAttribute(key, value);
        }
      }
      if (text) {
        node.appendChild(document.createTextNode(text));
      }
      return this.__insert(element, node, index);
    },

    /**
     * @param element {cv.ui.manager.model.XmlElement}
     * @param node {Element} new child element with all its content
     * @return {cv.ui.manager.model.XmlElement|null} the new child element, null if it is not allowed
     */
    insertNode(element, node) {
      const schemaElement = element.getSchemaElement().getSchemaElementForElementName(node.nodeName);
      if (schemaElement) {
        this.initRequiredAttributes(node, schemaElement);
      }
      return this.__insert(element, node, -1);
    },

    __insert(element, node, index) {
      const schemaElement = element.getSchemaElement().getSchemaElementForElementName(node.nodeName);
      const child = new cv.ui.manager.model.XmlElement(node, schemaElement, element.getEditor(), element);
      child.load();
      return element.insertChild(child, index, false, 'added') ? child : null;
    },

    __setText(field, value) {
      const { element, child } = field;
      if (!child) {
        if (value) {
          this.createChild(element, field.name, { slot: field.slot }, value);
        }
      } else if (!value && field.removable) {
        child.remove();
      } else {
        this.setContent(child, value);
        if (field.translated && !this.__isTranslationKey(element, value)) {
          child.setAttributes({ tr: '' });
        }
      }
    },

    __setIcon(field, value) {
      const { element, child } = field;
      if (!child) {
        if (value) {
          this.createChild(element, 'cv-icon', { slot: field.slot }, value);
        }
      } else if (!value && field.removable) {
        child.remove();
      } else {
        const classes = Array.from(child.getNode().classList);
        const others = classes.filter(name => !/^(ri|knxuf)-/.test(name));
        if (others.length !== classes.length) {
          // the content is used from now on
          child.setAttributes({ class: others.join(' ') });
        }
        this.setContent(child, value);
      }
    },

    __setAddress(field, value) {
      let child = field.child;
      const { address, transform, mode, backend } = value;
      if (!child) {
        if (!address) {
          return;
        }
        child = this.addAddress(field.element, field.slot);
        if (!child) {
          return;
        }
      }
      const attributes = {};
      if (transform !== undefined) {
        attributes.transform = transform;
      }
      if (mode !== undefined) {
        attributes.mode = mode;
      }
      if (backend !== undefined) {
        attributes.backend = backend;
      }
      if (Object.keys(attributes).length > 0) {
        child.setAttributes(attributes);
      }
      if (address !== undefined) {
        this.setContent(child, address || this.NO_ADDRESS);
      }
    },

    /**
     * Replace the text of an element that has no other child elements
     * @param element {cv.ui.manager.model.XmlElement}
     * @param value {String}
     */
    setContent(element, value) {
      element.load();
      const texts = element
        .getChildren()
        .toArray()
        .filter(child => child.isTextNode());
      const [first] = texts.splice(0, 1);
      texts.forEach(text => text.remove());
      if (first) {
        if (value) {
          first.load();
          first.setAttributes({ [first.getName()]: value });
        } else {
          first.remove();
        }
      } else if (value) {
        const text = new cv.ui.manager.model.XmlElement(
          element.getNode().ownerDocument.createTextNode(value),
          element.getSchemaElement(),
          element.getEditor(),
          element
        );
        text.load();
        element.insertChild(text, element.getChildren().length, false, 'added');
      }
    },

    // returns true if this config contains a translation for that key
    __isTranslationKey(element, key) {
      const translations = element.getNode().ownerDocument.querySelectorAll('cv-translations tr');
      return Array.from(translations).some(node => node.getAttribute('key') === key);
    }
  }
});
