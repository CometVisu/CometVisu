.. replaces:: CometVisu/styling_(Deutsch)
     CometVisu/0.8.x/styling/de

.. _styling:

Styling
=======

Mit dem styling Tag können Elementen bei jeweiligen Werten Farben
zugewiesen werden.

Zum Beispiel kann AUS in rot und AN in grün dargestellt werden (oder
umgekehrt)

Hier eine Liste der möglichen Farben die standardmäßig in der CometVisu
enthalten sind:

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

    Die Farben können je nach Design abweichen.

Mit diesem styling wird 0 (oft AUS) in grün und 1 (oft AN) in rot dargestellt.

.. code-block:: xml

     <styling name="GreenRed">
        <entry value="0">green</entry>
        <entry value="1">red</entry>
     </styling>

Um ein Element mit den entgegen gesetzten Farben darzustellen, muss der
folgende style tag erstellt werden. Jetzt hat das Element bei einem Wert
von 0 die Farbe rot.

.. code-block:: xml

     <styling name="Red_Green">
        <entry value="0">red</entry>
        <entry value="1">green</entry>
     </styling>

Styling tags lassen sich natürlich auch für slider erstellen. Hier wird
der Wert für den Bereich festgelegt, in dem die Farbe dargestellt wird.
Im folgenden Beispiel wie folgt:

-  von -100 bis 0: blau
-  der Wert 0: lila
-  Werte größer 0: rot

.. code-block:: xml

     <styling name="BluePurpleRed">
        <entry range_min="-100" range_max="0">blue</entry>
        <entry value="0">purple</entry>
        <entry range_min="0" range_max="100">red</entry>
     </styling>

.. IMPORTANT::

    Wie die Farben dann im Design tatsächlich dargestellt
    werden kommt auf die Definition in der CSS für's jeweilige Designs an.

**Die Farben können auch im HTML-Code angegeben werden. Zum Beispiel:
#F33333**

Plugin-Design-Tokens
====================

Einige Plugins zeichnen in ein Canvas, SVG oder eine Diagramm-Bibliothek und
können CSS daher nicht direkt lesen. Sie lesen die folgenden Custom Properties
über ``cv.util.DesignTokens``, sodass ein Design sie gestalten kann, ohne das
Plugin-CSS zu ändern. Alle Tokens sind auf ``:root`` mit neutralen
Standardwerten definiert; Designs können sie überschreiben, auch pro Farbmodus
(``[data-theme="light|"]``).

.. list-table::
   :header-rows: 1

   * - Token
     - Verwendung / Bedeutung
   * - ``--cv-chart-grid-color``
     - Gitter- und Achsenfarbe von ``diagram``, ``diagram2`` und ``powerspectrum``
   * - ``--cv-chart-background``, ``--cv-chart-label``
     - Hintergrund und Achsenbeschriftung der Diagramme
   * - ``--cv-chart-series-1`` … ``--cv-chart-series-5``
     - Gemeinsame Serienfarben von ``diagram``, ``diagram2`` und ``powerspectrum``
   * - ``--cv-chart-legend-*``, ``--cv-chart-tooltip-*``
     - Legenden- und Tooltip-Farben der Diagramme
   * - ``--cv-plugin-text``, ``--cv-plugin-muted-text``
     - Text von RSS, RSS-Log und anderen Listen-Plugins
   * - ``--cv-plugin-border``
     - Rahmen von Plugin-Karten und -Listen
   * - ``--cv-plugin-gauge-surface``, ``--cv-plugin-gauge-value``, ``--cv-plugin-gauge-pointer``
     - ``gauge``-Oberfläche und steelseries-Farbnamen (z. B. ``RED``, ``BLUE``)

Die ``--cv-chart-*``-Tokens sind die einzige Stelle, an der ein Design alle
Diagramm-Plugins gestaltet: ``powerspectrum`` ist ebenfalls ein Diagramm und
verwendet daher dieselben Tokens. Die ``--cv-plugin-*``-Tokens decken die
allgemeinen Plugin-Oberflächen und das Canvas-Gauge ab. Wechselt das Design
zwischen Hell- und Dunkelmodus, rendern Canvas- und Diagramm-Plugins automatisch
mit den neuen Token-Werten neu.

Semantische Plugin-Klassen
--------------------------

Damit Plugins ohne CSS-Hacks pro Plugin gestaltet werden können, verwenden sie
die folgenden stabilen Klassen:

- ``rss``: Wrapper, ``rss_inline``: die ``<ul>``-Liste (Größe über
  ``--rss-width`` / ``--rss-height``)
- ``rsslog``: Größe über ``--rsslog-width`` / ``--rsslog-height``; Zeilenfarben
  über ``rsslogeven``, ``rsslogodd``, ``rsslog_separator``, ``rsslog_future*``
- ``upnpcontroller``: Schaltflächen sind über ``upnpc-row`` gruppiert,
  zentrierte Werte nutzen ``upnpc-center``
- ``calllist`` / ``TR064_calllist``: die TR-064-Anrufliste ist eine semantische
  ``<ul>``/``<li>``-Liste mit ``tr064-row`` und ``column-*``-Klassen statt einer
  Tabelle
- ``clock`` und ``clock-svg``: stabile Klassen am Clock-Actor und -SVG
- ``strftime`` und ``strftime_value``: stabile Klassen am gerenderten Wert
- ``openweathermap``: ``icon-set="design"`` fügt ``owm-icon-set-design``
  hinzu, sodass ein Design die Wettersymbole ersetzen kann

