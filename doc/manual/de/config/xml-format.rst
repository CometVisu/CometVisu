.. replaces:: CometVisu/XML-Elemente
    XML-Elemente

.. _xml-format:

XML-Struktur
============

Eine XML-Datei besteht aus verschiedenen "Elementen", die insgesamt
einen Baum darstellen. Ein Element kann weitere Elemente einschließen.
Über "Attribute" kann ein Element Werte annehmen. Einige dieser
Attribute müssen zwingend vergeben werden.

.. _xml-format_header:

Der Header der visu_config.xml
------------------------------

Die Konfigurationsdatei beginnt immer mit folgenden beiden Zeilen:

.. code-block:: xml

    <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <pages xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" design="pure" xsi:noNamespaceSchemaLocation="visu_config.xsd">

In der zweiten Zeile sind folgende Einstellungen relevant:

+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| Option                     | Beschreibung                                                                                                 | Werte                                                                      | Zwingend   |
+============================+==============================================================================================================+============================================================================+============+
| ``design="pure"``          | Mit dieser Option wird das Standard-Design festgelegt, dass auf die Visualisierung angewendet werden soll    | pure, metal, discreet, discreet_sand, discreet_slim, alaska, alaska_slim   | JA         |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| ``screensave_time="60"``   | Mit dieser Option kann festgelegt werden, nach welcher Zeit auf eine bestimmte Seite zurückgekehrt wird      | beliebige Angabe in Sekunden                                               | NEIN       |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| ``screensave_page="main"`` | Mit dieser Option kann festgelegt werden, auf welche Seite nach Ablauf von ``sceensave_time`` angezeigt wird | Angabe der Seite-ID zB. "id_1" bzw. Seitenname zB. "Main"                  | NEIN       |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| ``backend="mqtt"``         | Mit dieser Option kann das Backend festgelegt werden und die vom Server gesendete Information übersteuern    | ``knxd``, ``openhab``, ``mqtt``, ``iobroker``                              | NEIN       |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| ``backend-knxd-url=""``    | URL für die knxd Login-Ressource                                                                             |                                                                            | NEIN       |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| ``backend-mqtt-url=""``    | URL für die MQTT Login-Ressource                                                                             |                                                                            | NEIN       |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| ``backend-openhab-url=""`` | Pfad zur REST-API für openHAB                                                                                | Üblicher Weise ``/rest/``                                                  | NEIN       |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| ``backend-iobroker-url=""``| URL für die ioBroker Login-Ressource                                                                         |                                                                            | NEIN       |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| ``backend-url="/rest/"``   | Veraltet: URL für die openHAB Verbindung                                                                     |                                                                            | NEIN       |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| ``username="user"``        | Veraltet, nur für openHAB: Benutzername                                                                      |                                                                            | NEIN       |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| ``password="secret"``      | Veraltet, nur für openHAB: Passwort                                                                          |                                                                            | NEIN       |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+
| ``lib_version="9"``        | Version der CometVisu-library. Dieser Wert ist nur für die korrekte Funktion des Upgrade-Scripts notwendig.  | In der CometVisu Version 0.12.0 muss der Wert ``9`` sein                   | JA         |
+----------------------------+--------------------------------------------------------------------------------------------------------------+----------------------------------------------------------------------------+------------+


.. _xml-format_screensaver:

Bildschirmschoner
~~~~~~~~~~~~~~~~~

Mit ``delay`` legst du die Wartezeit für jeden Bildschirmschoner einzeln
fest. Mit einem Zeitfenster kannst du den Start auf bestimmte Zeiten
beschränken. Der OLED-Einbrennschutz verschiebt
den sichtbaren Bereich der Visu. Meldet der Browser über
``prefers-reduced-motion`` den Wert ``reduce``, schaltet CometVisu die
Pixelverschiebung standardmäßig ganz ab.

Da der Bildschirmschoner nicht zu den Seiten gehört, wird er im meta-Bereich
konfiguriert. Dazu dient ein ``<screensaver>``-Element in ``<meta>``
(pure-Struktur) bzw. ``<cv-meta>`` (Tile-Struktur):

.. code-block:: xml

    <meta>
      <screensaver name="clock" priority="20" delay="30"/>
      <screensaver name="black" priority="10" delay="300"/>
      <screensaver name="fireworks" priority="0" delay="0"
                   from="01-01T00:00" to="01-01T00:05"
                   message="Frohes neues Jahr"/>

      <!-- unabhängiger OLED-Einbrennschutz (nur auf OLED-Panels) -->
      <burn-in enabled="true" interval="300" radius="4" whitelist="panel-*"/>
    </meta>

In diesem Beispiel erscheint nach 30 Sekunden ohne Eingabe die Uhr. Nach
insgesamt fünf Minuten wechselt die Anzeige zum schwarzen Bildschirm. In
der Silvesternacht startet das Feuerwerk um Mitternacht sofort und kann bis
00:05 Uhr angezeigt werden. Sind die Bedingungen für mehrere
Bildschirmschoner erfüllt, erscheint der mit der niedrigsten ``priority``-Zahl.

``name="clock"``
    Zu verwendender Bildschirmschoner: ``clock``, ``black``, ``slideshow``,
    ``snowfall``, ``fireworks`` oder ``scary``.

``priority="0"``
    Niedrigere Werte gewinnen, wenn mehrere Einträge zutreffen (Standard ``0``).

``from`` / ``to``
    Optionales Zeitfenster, jährlich (``MM-DDTHH:mm``) oder absolut
    (``YYYY-MM-DDTHH:mm``), jeweils in der Ortszeit des Clients. Der
    Bildschirmschoner kann innerhalb dieses Fensters erscheinen, sobald
    seine Wartezeit abgelaufen ist.

``values="1/2/3:Außen,1/2/4:Innen"``
    Adressen, die der Bildschirmschoner ``clock`` live anzeigt.

``delay="30"``
    Wartezeit für diesen Bildschirmschoner in Sekunden seit der letzten
    Eingabe. Mit ``delay="0"`` kann ein Bildschirmschoner sofort zu Beginn
    seines Zeitfensters erscheinen. Ohne Angabe gelten 45 Sekunden für
    Einträge ohne Zeitfenster und 0 Sekunden für Einträge mit Zeitfenster.

``message="Frohes neues Jahr"``
    Text für Bildschirmschoner, die eine Nachricht anzeigen können, etwa
    ``fireworks``.

``options="directory=media/slides;delay=10;transition=soft"``
    Bildschirmschoner-spezifische Optionen als semikolon-getrennte
    ``key=value``-Paare. Die unterstützten Schlüssel hängen vom gewählten
    Bildschirmschoner ab (siehe unten).

``whitelist`` / ``blacklist``
    Optionale komma-getrennte Client-ID-Muster (mit ``*`` und ``?``), die einen
    ``<screensaver>``-Eintrag (oder das ``<burn-in>``-Element) auf bestimmte
    Clients beschränken. Es gelten dieselben Regeln wie beim
    ``systemtrigger``-Widget: Eine Blacklist gewinnt immer, und wenn eine
    Whitelist gesetzt ist, sind nur passende Clients erlaubt (unbekannte
    Client-IDs sind dann ausgeschlossen). So kann z. B. der Einbrennschutz nur
    auf OLED-Panels aktiv sein und ein Bildschirmschoner nur auf Touch-Panels.

Der Einbrennschutz wird vollständig getrennt von den Bildschirmschonern über
ein eigenes ``<burn-in>``-Element konfiguriert (``enabled``, ``interval`` in
Sekunden, ``radius`` in Pixeln, ``respect-reduced-motion`` und ein optionaler
``target``-CSS-Selektor). Standardmäßig wird ``body`` verschoben. Kopf- und
Fußzeile und Scrollbereiche bewegen sich gemeinsam.
Der Radius gibt die Breite des schwarzen Rands auf jeder Seite und den maximalen
Versatz in beide Richtungen an. Pro Intervall bewegt sich der Bereich um
einen CSS-Pixel. Ein anderes Ziel als ``body`` verschiebt nur das ausgewählte
Element. Die Größe des sichtbaren Bereichs bleibt dabei erhalten. Solange
ein Bildschirmschoner angezeigt wird, setzt die Pixelverschiebung aus.

Verfügbare Bildschirmschoner
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

``clock``
    Uhrzeit, Datum und die Adressen aus ``values``. Die Anzeige wandert langsam
    über den Bildschirm. Meldet der Browser ``prefers-reduced-motion: reduce``,
    bleibt die Anzeige zentriert.

``black``
    Ein einfacher schwarzer Bildschirm.

``slideshow``
    Zeigt Bilder aus einem Verzeichnis in zufälliger Reihenfolge. Optionen:
    ``directory`` (Bildverzeichnis), ``manifest`` (Datei mit der Bildliste,
    Standard ``slides.json``), ``images`` (explizite komma-/leerzeichengetrennte
    Liste statt Verzeichnis), ``delay`` (Sekunden zwischen den Bildern, Standard
    10), ``transition`` (``soft`` = Überblenden, Standard, oder ``hard``) und
    ``shuffle`` (``true``/``false``).

``snowfall``
    Über der leicht abgedunkelten Visu fällt Schnee. Er bleibt auf
    sichtbaren waagerechten Kanten liegen, etwa auf Kacheln und Widgets.
    Ein Teil der Flocken rieselt weiter nach unten. Der Schnee sammelt sich
    nach und nach und türmt sich an den Ecken höher auf. An vollen Stellen
    rutschen gelegentlich Klumpen ab.
    Zwischen solchen Abgängen liegen mindestens zwölf Sekunden. Ein
    Klumpen bleibt entweder ganz liegen oder reißt den Schnee direkt in
    seiner Fallbahn mit nach unten. Meldet der
    Browser ``prefers-reduced-motion: reduce``, zeigt CometVisu nur den Schnee auf
    den Kanten. Designs können die Abdunklung mit der CSS-Variablen
    ``--cv-screensaver-snowfall-tint`` anpassen.

``fireworks``
    Raketen steigen vor der abgedunkelten Visu auf. Beim Zerplatzen hellen
    sie den Bereich um die Funken kurz auf. Mit ``countdown=true`` zählt
    CometVisu ab dem Start des Bildschirmschoners zehn Sekunden herunter.
    Mit ``countdown=5`` sind es fünf Sekunden. Ohne Angabe startet das
    Feuerwerk sofort. Wenn ein Grußtext über ``message`` eingerichtet ist,
    erscheint er mit Beginn des Feuerwerks.

    ``message="Alles Gute zum Geburtstag, John!" options="countdown=true"``
    zeigt den Gruß nach dem Countdown. Designs können
    ``.cv-screensaver-fireworks-message`` direkt gestalten oder die
    CSS-Variablen ``--cv-screensaver-fireworks-font``,
    ``--cv-screensaver-fireworks-size``, ``--cv-screensaver-fireworks-color``
    und ``--cv-screensaver-fireworks-weight`` verwenden. Meldet der Browser
    für ``prefers-reduced-motion`` den Wert ``reduce``, bleibt der abgedunkelte
    Hintergrund statisch und CometVisu zeigt die eingerichteten Texte.

``scary``
    Ein nächtliches Gewitter über der Visu. Verzweigte Blitze erscheinen
    häufig am Rand und treffen gelegentlich ein Widget. Bei einem starken
    Einschlag sieht es aus, als würde das Widget zerbrechen und
    herunterfallen. Es erscheint nach einer Weile wieder, spätestens wenn
    der Bildschirmschoner endet.

    Mit ``jack-o-lantern=true`` in ``options`` sitzen kleine leuchtende
    Kürbisse auf sichtbaren Widgets und anderen Kanten. Ihr flackerndes
    Licht hellt die Visu in der Umgebung auf. Mit ``spider=true``
    verankert eine Spinne im Vordergrund ihr Netz an beiden Rändern einer
    zufällig gewählten oberen Ecke und spinnt zwischen den Speichen nach
    innen. Danach läuft sie über das Netz, legt Pausen ein und seilt
    sich gelegentlich ab. Beide Optionen lassen sich einzeln verwenden.
    Meldet der Browser ``prefers-reduced-motion: reduce``, bleibt die Szene
    statisch.

    .. code-block:: xml

        <screensaver name="scary" delay="60"
                     options="jack-o-lantern=true;spider=true"/>

Einblenden und Design-Anpassungen
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Standardmäßig blendet die Überlagerung (fade-in) ein; ein Bildschirmschoner kann
dies abwählen. Die Überlagerung liegt im Light-DOM und stellt stabile
``.cv-screensaver-*``-Klassen sowie ein ``data-screensaver="<Name>"``-Attribut
bereit, sodass Designs jeden Bildschirmschoner anpassen können. Für die Uhr kann
ein Design z. B. die Schrift über ``--cv-screensaver-time-font`` /
``--cv-screensaver-font-family`` und die Größe über
``--cv-screensaver-time-size`` setzen. Die Einblenddauer steuert
``--cv-screensaver-blend-duration``; Designs können zusätzlich über
``cv.ui.screensaver.Manager.getInstance().registerScreenSaver()`` eigene
Bildschirmschoner registrieren.

Zum Testen lassen sich alle eingerichteten Bildschirmschoner und der
Einbrennschutz über :ref:`URL-Schalter <screensaver>` für den aktuellen Aufruf
ein- oder ausschalten.
``screensave_time``, ``screensave_page`` und das Timeout-Plugin sind
separate Einstellungen.

.. note::

    Die Bildschirmschoner-Konfiguration ist darauf vorbereitet, später über eine
    Gruppenadresse geändert zu werden (siehe PR #1574 ``systemtrigger``). Der
    Manager stellt dafür die stabile API ``trigger(name)`` /
    ``setActiveScreenSaver(name)`` bereit.

Als nächstes kommen in der visu_config.xml innerhalb des meta-tags alle Definitionen für
Plugins, Mappings, Stylings, Icons und die Statusleiste. Die richtige Reihenfolge ist dabei
einzuhalten!


Nachstehend wird werden der Reihe nach ein Überblick über die Optionen im meta-tag gegeben.

.. _xml-format_files:

Zusätzliche Dateien einbinden
-----------------------------

| **Verfügbar seit Version**: 0.11.0


===========================  ============================================   =================================  ===============
Option                       Beschreibung                                   Werte                              Zwingend
===========================  ============================================   =================================  ===============
``<file type=" "></file>``   Mit dieser Option können zusätzliche Dateien   Pfad zur Datei                     NEIN
                             (CSS oder Javascript) geladen werden
===========================  ============================================   =================================  ===============

.. code-block:: xml

    <meta>
        <files>
            <file type="css">resource/config/media/style.css</file>
            <file type="js" content="plugin">resource/config/media/MyCustomWidget.js</file>
        </files>
        ...
    </meta>

Siehe auch :ref:`custom_css` und :ref:`custom_plugins`.

.. _xml-format_plugins:

Plugins
-------

+--------------------------+------------------------------------------------------------------------------------------------------------------------------------------------------+----------------------------------+------------+
| Option                   | Beschreibung                                                                                                                                         | Werte                            | Zwingend   |
+==========================+======================================================================================================================================================+==================================+============+
| ``<plugin name=" "/>``   | Mit dieser Option werden die Plugins eingebunden. Hier wird der Name des Plugins eingetragen. Pro Plugin muss ein solcher Eintrag angelegt werden.   | z.B. clock oder diagram          | NEIN       |
+--------------------------+------------------------------------------------------------------------------------------------------------------------------------------------------+----------------------------------+------------+

.. code-block:: xml

    <meta>
        <plugins>
            <plugin name="clock"/>
        </plugins>
        ...
    </meta>


.. _xml-format_mappings:

Mappings
--------

+--------------------------------------------+--------------------------------------------------------------------------------------------------------------------------------+-------------+------------+
| Option                                     | Beschreibung                                                                                                                   | Werte       | Zwingend   |
+============================================+================================================================================================================================+=============+============+
| ``<mapping name=" ">``                     | Mit dieser Option wird der Name des Mappings definiert. Dieser wird auch im Web-Editor bei entsprechenden Widgets angezeigt.   | z.B.        | JA         |
+--------------------------------------------+--------------------------------------------------------------------------------------------------------------------------------+-------------+------------+
| ``<entry value="WERT">NAME</entry>``       | Mit dieser Option wird einem Wert ein Namen zugewiesen. Für jeden möglichen Wert muss ein solcher Eintrag angelegt werden.     | z.B. Stop   | JA         |
+--------------------------------------------+--------------------------------------------------------------------------------------------------------------------------------+-------------+------------+

.. code-block:: xml

    <meta>
        ...
        <mappings>
            <mapping name="Start/Stop">
                <entry value="0">Stop</entry>
                <entry value="1">Start</entry>
            </mapping>
        </mappings>
        ...
    </meta>

.. _xml-format_stylings:

Stylings
--------

+---------------------------------------------+--------------------------------------------------------------------------------------------------------------------------------+------------+------------+
| Option                                      | Beschreibung                                                                                                                   | Werte      | Zwingend   |
+=============================================+================================================================================================================================+============+============+
| ``<styling name=" ">``                      | Mit dieser Option wird der Name des Stylings definiert. Dieser wird auch im Web-Editor bei entsprechenden Widgets angezeigt.   | z.B.       | JA         |
+---------------------------------------------+--------------------------------------------------------------------------------------------------------------------------------+------------+------------+
| ``<entry value="WERT">FARBE</entry>``       | Mit dieser Option wird einem Wert eine Farbe zugewiesen.                                                                       | z.B. red   | JA         |
+---------------------------------------------+--------------------------------------------------------------------------------------------------------------------------------+------------+------------+

.. code-block:: xml

    <meta>
        ...
        <stylings>
            <styling name="RedGreen">
                <entry value="0">red</entry>
                <entry value="1">green</entry>
            </styling>
        </stylings>
        ...
    </meta>

.. _xml-format_icons:

Icons
-----

+-----------------------------------------------+-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+---------+------------+
| Option                                        | Beschreibung                                                                                                                                                                                                                                                                                                                                                                            | Werte   | Zwingend   |
+===============================================+=========================================================================================================================================================================================================================================================================================================================================================================================+=========+============+
| ``<icon-definition name=" " uri="WERT">``     | Mit dieser Option wird der Name des Icons definiert, welches sich unter dem in uri angegebenen Verzeichnis befindet. Auf die so definierten Icons kann dann im weiteren Verlauf über den einfacher zu merkenden Namen zugegriffen werden. Die Verzeichnisangabe ist im Beispiel relativ zur CV installation. Hier wurden vorher die Icons in einem eigenen Unterverzeichnis abgelegt.   | z.B.    | NEIN       |
+-----------------------------------------------+-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+---------+------------+

.. code-block:: xml

    <meta>
        ...
        <icons>
            <icon-definition name="Icon1" uri="./icon/unterverzeichnis/icon1.png"/>
        </icons>
        ...
    </meta>

.. HINT::

    Wenn die Icons über den :doc:`Manager <manager>` hochgeladen wurden, befinden sie sich im Pfad
    ``resource/config/media/``. Ein hochgeladenes Icon mit dem Dateiname ``logo.svg`` kann demnach mit folgender
    Zeile eingebunden werden: ``<icon-definition name="Logo" uri="resource/config/media/logo.svg"`.
    Der Pfad ``resource/config/media/`` gilt für CometVisu Versionen >=0.11.x. Für Versionen <=0.10.x gilt der Pfad
    ``config/media/``.

.. _xml-format_statusbar:

Statusbar
---------

Der Statusbar befindet sich am unteren Bildschirmrand und erlaubt z.B. das Anzeigen von externen Links (über URL). 

.. code-block:: xml

    <meta>
        ...
        <statusbar>
            <status type="html"><![CDATA[
                <img src="resource/icons/comet_64_ff8000.png" alt="CometVisu" /> by <a href="http://www.cometvisu.org/">CometVisu.org</a>
                - <a href=".?forceReload=true">Reload</a>
                - <a href="?config=demo">Widget Demo</a>
                ]]></status>
            <status type="html" condition="!edit" hrefextend="config"><![CDATA[
                - <a href="edit_config.html">Edit</a>
                ]]></status>
            <status type="html" condition="edit" hrefextend="all"><![CDATA[
                - <a href=".">normal Mode</a>
                ]]></status>
            <status type="html"><![CDATA[
                - <a href="check_config.php">Check Config</a>
                <div style="float:right;padding-right:0.5em">Version: SVN</div>
                ]]></status>
        </statusbar>
    </meta>

.. _xml-format_templates:

Templates
---------

| **Verfügbar seit Version**: 0.11.0
|

Im Metabereich können Templates für oft verwendete Konfigurationsausschnitte erstellt werden. In der Regel möchte man z.B.
seine Heizungs in jeden Raum auf die gleiche Weise darstellen. Diese kann aber aus mehrere Widgets bestehen, z.B. einem
Slider zur Darstellung und Bedienung der Ventilstellung, einem Info-Widget zur Anzeige der aktuellen Ist-Temperatur
und einem InfoTrigger-Widget für die aktuelle Soll-Temperatur. Diese Struktur ist in jedem Raum gleich, lediglich
die benutzen Adresse ändern sich. Mit einem Template muss man diese Struktur nur einmal schreiben und kann sie in
jedem Raum wiederverwenden.

In der Template-Definition werden Platzhalter für Variablen verwendet, welche dann beim benutzen des Templates durch
die entsprechenden Werte ersetzt werden. Das folgende Beispiel zeigt, wie man ein Template definiert und benutzt.

.. code-block:: xml
    :caption: Beispiel eines Templates für eine Heizung und dessen Verwendung in verschiedenen Räumen

    <pages>
        <meta>
            <templates>
                <template name="Heizung">
                    <group name="Heizung">
                      {{{ additional_content }}}
                      <slide min="0" max="100" format="%d%%">
                        <label>
                          <icon name="sani_heating" />
                          Heizung
                        </label>
                        <address transform="OH:dimmer" variant="">{{ control_address }}</address>
                      </slide>
                      <info format="%.1f °C">
                        <label>
                          <icon name="temp_temperature" />
                          Ist
                        </label>
                        <address transform="OH:number" variant="">{{ currenttemp_address }}</address>
                      </info>
                      <infotrigger uplabel="+" upvalue="0.5" downlabel="-"
                                   downvalue="-0.5" styling="BluePurpleRedTemp"
                                   infoposition="middle" format="%.1f °C" change="absolute" min="15" max="25">
                        <label>
                          <icon name="temp_control" />
                          Soll
                        </label>
                        <address transform="OH:number" variant="">{{ targettemp_address }}</address>
                      </infotrigger>
                    </group>
                </template>
            </templates>
        </meta>
        <page>
            <page name="Wohnzimmer">
                ...
                <template name="Heizung">
                  <value name="control_address">Heating_FF_Living</value>
                  <value name="currenttemp_address">Temperature_FF_Living</value>
                  <value name="targettemp_address">Temperature_FF_Living_Target</value>
                </template>
                ...
            </page>
            <page name="Küche">
                ...
                <template name="Heizung">
                  <value name="control_address">Heating_FF_Kitchen</value>
                  <value name="currenttemp_address">Temperature_FF_Kitchen</value>
                  <value name="targettemp_address">Temperature_FF_Kitchen_Target</value>
                  <value name="additional_content">
                    <text><label>Heizung Küche</label></text>
                  </value>
                </template>
                ...
            </page>
        </page>
    </pages>

.. HINT::
    Für die Templates wird `mustache.js <https://github.com/janl/mustache.js>`_ benutzt. Für weitere Informationen
    kann die mustache.js Dokumentation zu Rate gezogen werden.

Alternativ zum obigen Beispiel, kann der Inhalt des Templates auch in eine externe Datei ausgelagert werden.

.. code-block:: xml
    :caption: Beispiel einer Template-Definition aus einer externen Datei


    <pages>
        <meta>
            <templates>
                <template name="Heizung" ref="resource/config/media/heizung.template.xml"/>
            </templates>
        </meta>
        <page>
            <page name="Wohnzimmer">
                ...
                <template name="Heizung">
                  <value name="control_address">Heating_FF_Living</value>
                  <value name="currenttemp_address">Temperature_FF_Living</value>
                  <value name="targettemp_address">Temperature_FF_Living_Target</value>
                </template>
                ...
            </page>
            <page name="Küche">
                ...
                <template name="Heizung">
                  <value name="control_address">Heating_FF_Kitchen</value>
                  <value name="currenttemp_address">Temperature_FF_Kitchen</value>
                  <value name="targettemp_address">Temperature_FF_Kitchen_Target</value>
                  <value name="additional_content">
                    <text><label>Heizung Küche</label></text>
                  </value>
                </template>
                ...
            </page>
        </page>
    </pages>

.. code-block:: xml
    :caption: Inhalt der externen Datei ``resource/config/media/heizung.template.xml``

    <group name="Heizung">
      {{{ additional_content }}}
      <slide min="0" max="100" format="%d%%">
        <label>
          <icon name="sani_heating" />
          Heizung
        </label>
        <address transform="OH:dimmer" variant="">{{ control_address }}</address>
      </slide>
      <info format="%.1f °C">
        <label>
          <icon name="temp_temperature" />
          Ist
        </label>
        <address transform="OH:number" variant="">{{ currenttemp_address }}</address>
      </info>
      <infotrigger uplabel="+" upvalue="0.5" downlabel="-"
                               downvalue="-0.5" styling="BluePurpleRedTemp"
                               infoposition="middle" format="%.1f °C" change="absolute" min="15" max="25">
        <label>
          <icon name="temp_control" />
          Soll
        </label>
        <address transform="OH:number" variant="">{{ targettemp_address }}</address>
      </infotrigger>
    </group>

.. _xml-format_pages:

Aufbau der Visu-Seiten
----------------------

Als erstes muss eine Seite als Startseite angelegt werden. Dies
geschieht mit dem obersten Container. Alle weiteren Widgets und Seiten
befinden sich innerhalb dieser Hauptseite. Die Position der Elemente
wird von oben nach unten verarbeitet. Das sieht schematisch so aus:

.. widget-example::

    <settings selector=".page.activePage">
        <screenshot name="structure_main_page">
            <caption>Startseite mit Link zur Unterseite</caption>
        </screenshot>
        <screenshot name="structure_sub_page" clickpath=".widget.pagelink .actor" waitfor="#id_0_">
            <caption>Unterseite</caption>
            <data address="1/0/5">0</data>
        </screenshot>
    </settings>
    <meta>
        <plugins>
         <plugin name="clock"/>
        </plugins>
    </meta>
    <page name="Startseite">
       <page name="Seite1">
           <switch on_value="1" off_value="0">
              <label>Spot Fernseher</label>
              <address transform="DPT:1.001" mode="readwrite" variant="">1/0/5</address>
           </switch>
       </page>
       <colorchooser>
          <label>RGB Küche</label>
          <address transform="DPT:5.001" mode="readwrite" variant="r">1/2/59</address>
          <address transform="DPT:5.001" mode="readwrite" variant="g">1/2/60</address>
          <address transform="DPT:5.001" mode="readwrite" variant="b">1/2/61</address>
       </colorchooser>
    </page>

Dieses kleine Beispiel erstellt eine Hauptseite mit dem Namen
**Startseite**. Auf dieser Startseite wird zu oberst ein Link zu einer
Unterseite mit dem Namen **Seite1** angelegt. Auf dieser Unterseite wird
zu oberst eine Schaltfläche mit dem Namen **Spot Fernseher** eingefügt.
Als nächstes wird auf der Hauptseite der Colorchooser mit dem Namen
**RGB Küche** eingefügt.

Mit dieser Struktur können beliebig komplexe Seitenstrukturen angelegt
werden. Eine Beschreibung der einzelnen Widgets mit den zugehörigen XML
Codes finden Sie in der :doc:`Widgetübersicht <widgets/index>`

In der letzten Zeile der Config muss noch der Tag geschlossen werden.
Dafür muss also noch folgender Eintrag am Ende der Datei eingefügt
werden:

.. code-block:: xml

    </pages>

Damit ist die visu_config.xml vollständig und kann auf den Server
übertragen werden.
