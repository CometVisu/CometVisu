.. _styling:

Styling
=======

With the styling tag, elements can be assigned colors at respective
values. For example, OFF can be displayed in red and ON in green
(or vice versa).
Here are a list of possible colors that are included by
default in CometVisu:

.. raw:: html

    <table style="text-align:center; margin-bottom:20px" border="1" rules="all">
    <tbody><tr>
    <th style="width:150px" align="left"> grey
    </th>
    <td style="background:#808080; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> cyan
    </th>
    <td style="background:#00ffff; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> green
    </th>
    <td style="background:#008000; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> lime
    </th>
    <td style="background:#00ff00; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> red
    </th>
    <td style="background:#ff0000; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> blue
    </th>
    <td style="background:#0000ff; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> fuchsia
    </th>
    <td style="background:#ff00ff; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> black
    </th>
    <td style="background:#000000; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> maroon
    </th>
    <td style="background:#800000; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> olive
    </th>
    <td style="background:#808000; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> purple
    </th>
    <td style="background:#800080; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> silver
    </th>
    <td style="background:#c0c0c0; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> white
    </th>
    <td style="background:#ffffff; width:200px" align="center">
    </td></tr>
    <tr>
    <th style="width:150px" align="left"> yellow
    </th>
    <td style="background:#ffff00; width:200px" align="center">
    </td></tr></tbody></table>


.. CAUTION::

   The colors may vary depending on the design.

This styling shows 0 (often OFF) in green and 1 (often ON) in red.

.. code-block:: xml

     <styling name="GreenRed">
        <entry value="0">green</entry>
        <entry value="1">red</entry>
     </styling>

To render an element with the opposite colors, the following style
tag must be created. Now the element at a value of 0 has the color red.

.. code-block:: xml

     <styling name="Red_Green">
        <entry value="0">red</entry>
        <entry value="1">green</entry>
     </styling>

Of course, styling tags can also be created for slider. This sets
the value for the area in which the color is displayed.
In the following example as follows:

-  from -100 to 0: blau
-  the value 0: lila
-  values greater 0: rot

.. code-block:: xml

     <styling name="BluePurpleRed">
        <entry range_min="-100" range_max="0">blue</entry>
        <entry value="0">purple</entry>
        <entry range_min="0" range_max="100">red</entry>
     </styling>

.. IMPORTANT::

     How the colors are actually displayed in the design depends
     on the definition in the CSS for the respective designs.

**The colors can also be specified in the HTML code. For example:
#F33333**

Plugin design tokens
====================

Some plugins draw into a canvas, SVG or a chart library and therefore cannot
read CSS directly. They resolve the following custom properties through
``cv.util.DesignTokens`` so a design can theme them without patching the plugin
CSS. All tokens are defined on ``:root`` with neutral defaults; designs may
override them, also per color mode (``[data-theme="light|"]``).

.. list-table::
   :header-rows: 1

   * - Token
     - Used by / meaning
   * - ``--cv-chart-grid-color``
     - Grid and axis color of ``diagram``, ``diagram2`` and ``powerspectrum``
   * - ``--cv-chart-background``, ``--cv-chart-label``
     - Plot background and tick labels of the charts
   * - ``--cv-chart-series-1`` … ``--cv-chart-series-5``
     - Shared series palette of ``diagram``, ``diagram2`` and ``powerspectrum``
   * - ``--cv-chart-legend-*``, ``--cv-chart-tooltip-*``
     - Legend and tooltip colors of the charts
   * - ``--cv-plugin-text``, ``--cv-plugin-muted-text``
     - Text of RSS, RSS log and other list plugins
   * - ``--cv-plugin-border``
     - Borders of plugin cards and lists
   * - ``--cv-plugin-gauge-surface``, ``--cv-plugin-gauge-value``, ``--cv-plugin-gauge-pointer``
     - ``gauge`` surface and steelseries color names (e.g. ``RED``, ``BLUE``)

The ``--cv-chart-*`` tokens are the single place a design themes all chart
plugins: ``powerspectrum`` is a diagram as well and therefore reuses the same
tokens. The ``--cv-plugin-*`` tokens cover the general plugin surfaces and the
canvas gauge. When the design switches between light and dark mode, canvas and
chart plugins re-render automatically with the new token values.

Semantic plugin classes
-----------------------

To make plugins stylable without per-plugin CSS hacks, the plugins use the
following stable classes:

- ``rss``: wrapper, ``rss_inline``: the ``<ul>`` list (size via
  ``--rss-width`` / ``--rss-height``)
- ``rsslog``: size via ``--rsslog-width`` / ``--rsslog-height``; row colors via
  ``rsslogeven``, ``rsslogodd``, ``rsslog_separator``, ``rsslog_future*``
- ``upnpcontroller``: buttons are grouped by the ``upnpc-row`` class,
  centered values use ``upnpc-center``
- ``calllist`` / ``TR064_calllist``: the TR-064 call list is a semantic
  ``<ul>``/``<li>`` list with ``tr064-row`` and per-column ``column-*``
  classes instead of a table
- ``clock`` and ``clock-svg``: stable classes on the clock actor and SVG
- ``strftime`` and ``strftime_value``: stable classes on the rendered value
- ``openweathermap``: ``icon-set="design"`` adds ``owm-icon-set-design`` so a
  design can replace the weather icons

