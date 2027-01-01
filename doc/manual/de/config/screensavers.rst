.. _xml-format_screensaver:

Bildschirmschoner
=================

Beschreibung
------------

Bildschirmschoner werden im Meta-Bereich der Konfiguration eingerichtet.
In der Pure-Struktur stehen die ``<screensaver>``-Elemente in ``<meta>``,
in der Tile-Struktur stehen die ``<cv-screensaver>``-Elemente in ``<cv-meta>``.
Für jeden Eintrag können eine Wartezeit
und ein Zeitfenster festgelegt werden.

.. code-block:: xml

    <meta>
        <screensaver name="clock" priority="20" delay="30"/>
        <screensaver name="black" priority="10" delay="300"/>
        <screensaver name="fireworks" priority="0" delay="0"
                     from="01-01T00:00" to="01-01T00:05"
                     message="Frohes neues Jahr"/>
    </meta>

.. code-block:: xml

    <cv-meta>
        <cv-screensaver name="clock" priority="20" delay="30"/>
        <cv-screensaver name="black" priority="10" delay="300"/>
        <cv-screensaver name="fireworks" priority="0" delay="0"
                     from="01-01T00:00" to="01-01T00:05"
                     message="Frohes neues Jahr"/>
    </cv-meta>

In diesem Beispiel erscheint nach 30 Sekunden ohne Eingabe die Uhr. Nach
insgesamt fünf Minuten wechselt die Anzeige zum schwarzen Bildschirm. In
der Silvesternacht startet das Feuerwerk um Mitternacht sofort und kann bis
00:05 Uhr angezeigt werden. Sind die Bedingungen für mehrere
Bildschirmschoner erfüllt, erscheint der Eintrag mit dem niedrigsten ``priority``-Wert.
Eine Berührung, ein Mausklick oder ein Tastendruck beendet den
Bildschirmschoner.

Erlaubte Attribute
------------------

.. parameter-information:: screensaver

Die Zeitangaben beziehen sich auf die Ortszeit des Clients. Ein Zeitfenster
wird als ``MM-DDTHH:mm`` (jährlich), ``YYYY-MM-DDTHH:mm`` (ein bestimmtes
Datum) oder ``HH:mm`` (täglich) angegeben. Die Zeit ``from`` startet den
Eintrag einmal; solange das Zeitfenster offen ist, bestimmt ``delay``, wann er
nach dem Schließen erneut erscheint. Ein ``delay`` von ``0`` (Standard bei
Einträgen mit Zeitfenster) zeigt den Eintrag, sobald er zulässig ist; nach dem
Schließen gelten die üblichen 45 Sekunden Wartezeit. Ohne Zeitfenster zeigt
``delay="0"`` den Eintrag sofort und nach dem Schließen gelten ebenfalls
diese 45 Sekunden.

``whitelist`` und ``blacklist`` beschränken einen Eintrag auf bestimmte
Clients. Die Listen enthalten durch Kommas getrennte Client-IDs oder Muster
mit ``*`` und ``?``. Bei einer Whitelist muss die ID zu einem Eintrag passen.
Ein Treffer in der Blacklist schließt den Client aus. Die ID wird über
:ref:`clientID <urlClientID>` festgelegt.

Das Attribut ``darken`` dunkelt bei jedem Bildschirmschoner die gesamte
Anzeige ab. Der Wert ist ein Prozentwert von ``0`` bis ``100``:
``darken=50`` legt eine schwarze Ebene mit 50 Prozent über die Anzeige, die
damit mit halber Helligkeit erscheint. Mit ``0`` bleibt die Anzeige unverändert.

Das Attribut ``countdown`` zählt vor dem Öffnen eines Zeitfensters herunter,
bei Einträgen mit ``from``/``to``. ``countdown="true"`` zählt zehn Sekunden
herunter; eine Zahl wie ``countdown="15"`` legt die Dauer in Sekunden fest.
Der Bildschirmschoner erscheint genau beim Öffnen des Zeitfensters. Bei
Wartezeit, manuellem Start und Start über die Schaltfläche startet er sofort
ohne Countdown.

.. code-block:: xml

    <screensaver name="fireworks" priority="0" delay="0" button="true"
                 from="01-01T00:00" to="01-01T00:05" countdown="true"/>

Verfügbare Bildschirmschoner
----------------------------

Das Erscheinungsbild der Bildschirmschoner (Farben, Schriften, Abstände) stammt
vom aktiven Design. Design-spezifische Details sind auf der Design-Seite
beschrieben, zum Beispiel unter :doc:`Ocean <designs/ocean>` oder
:doc:`Alpine <designs/alpine>`.

Schwarzer Bildschirm (``black``)
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Die Anzeige bleibt bis zur nächsten Eingabe vollständig schwarz.

.. figure:: _static/screensaver-black.png
    :align: center
    :alt: Vollständig schwarze Anzeige

Uhr (``clock``)
^^^^^^^^^^^^^^^

Wenn die Visu eine Weile unbenutzt bleibt, wandern Uhrzeit und Datum
langsam über die Anzeige. Mit ``values`` lassen sich aktuelle Werte wie
die Außentemperatur ergänzen.

.. figure:: _static/screensaver-clock.png
    :align: center
    :alt: Uhrzeit und Datum auf dunklem Hintergrund

Das folgende Beispiel zeigt zwei KNX-Temperaturen unter der Uhr an.
Die Platzhalter in ``values`` übernehmen die Werte der benannten
Adressen. ``transform="DPT:9.001"`` dekodiert die Temperaturen,
``°C`` ergänzt die Einheit und ``&#10;`` beginnt eine neue Zeile.

In der Pure-Struktur wird der Name mit ``variant`` vergeben.

.. code-block:: xml

    <screensaver name="clock" delay="30" values="Außen: ${outside} °C&#10;Innen: ${inside} °C">
        <address variant="outside" transform="DPT:9.001" mode="read">1/2/3</address>
        <address variant="inside" transform="DPT:9.001" mode="read">1/2/4</address>
    </screensaver>

In der Tile-Struktur wird der Name mit ``target`` vergeben.

.. code-block:: xml

    <cv-screensaver name="clock" delay="30" values="Außen: ${outside} °C&#10;Innen: ${inside} °C">
        <cv-address target="outside" transform="DPT:9.001" mode="read">1/2/3</cv-address>
        <cv-address target="inside" transform="DPT:9.001" mode="read">1/2/4</cv-address>
    </cv-screensaver>

Ohne ``values`` werden die Werte mit ihren Namen angezeigt. Bis ein
Wert empfangen wird, bleibt seine Stelle leer. Mit ``backend`` kann
für jede Adresse ein anderes Backend angegeben werden.

Die Uhr übernimmt Datum, Uhrzeit und Zeitzone vom Gerät, auf dem die Visu
läuft. Die Sprache des Browsers bestimmt die Darstellung, etwa
``20:15`` und „Donnerstag, 31. Dezember 2026“ bei Deutsch. Die Uhr zeigt
Stunden und Minuten sowie das Datum mit Wochentag. Für ein abweichendes
Format oder zum Ausblenden des Datums gibt es keine XML-Option.

Feuerwerk (``fireworks``)
^^^^^^^^^^^^^^^^^^^^^^^^^

Raketen steigen auf und tauchen die Visu für einen Moment in buntes
Licht. Ein eigener Gruß passt zu Silvester ebenso wie zu einem Geburtstag.

.. figure:: _static/screensaver-fireworks.png
    :align: center
    :alt: Buntes Feuerwerk über der Visu mit einem Neujahrsgruß

Der Text aus ``message`` erscheint mit Beginn des Feuerwerks. Die Darstellung
des Grußes kann über das Design angepasst werden. Zum Herunterzählen bis zu
einem Zeitfenster vor dem Start des Feuerwerks dient das oben beschriebene
Attribut ``countdown``.

.. code-block:: xml

    <screensaver name="fireworks" message="Frohes neues Jahr!"/>

Gewitter (``scary``)
^^^^^^^^^^^^^^^^^^^^

Über der Visu bricht die Nacht herein und Blitze zucken über die Anzeige.
Für Halloween kommen auf Wunsch leuchtende Kürbisse und eine Spinne dazu,
die ihr Netz spinnt.

.. figure:: _static/screensaver-scary.png
    :align: center
    :alt: Blitze über der dunklen Visu mit leuchtenden Kürbissen und einem Spinnennetz

Mit ``jack-o-lantern=true`` in ``options`` werden die Kürbisse eingeblendet,
mit ``spider=true`` die Spinne. Beide Optionen können einzeln oder gemeinsam
verwendet werden.

Diashow (``slideshow``)
^^^^^^^^^^^^^^^^^^^^^^^

Die Visu wird zum Bilderrahmen für Lieblingsfotos. Die Bilder können
sanft überblenden oder direkt wechseln.

.. code-block:: xml

    <screensaver name="slideshow" delay="60"
        options="images=https://picsum.photos/{width}/{height};interval=15"/>

.. figure:: _static/screensaver-slideshow.png
    :align: center
    :alt: Blick ins Yosemite-Tal in der Diashow

    Foto von Ted Wakabayashi (`Wikimedia Commons <https://commons.wikimedia.org/wiki/File:Tunnel_view,_Yosemite.jpg>`_).

Bildquellen
"""""""""""

Im Attribut ``options`` des Bildschirmschoners wird eine Bildquelle angegeben.

- ``images`` enthält Bild-URLs, getrennt durch Kommas oder Leerzeichen.
  Bei einer einzigen URL und einem positiven Wert für ``interval`` ruft die
  Visu die URL in jedem Intervall erneut auf.
- ``directorySource`` wählt einen benannten Ordner aus der
  :doc:`hidden-config` des Managers einschließlich der Bilder in seinen
  Unterordnern.
- ``listUrl`` verweist auf eine Textliste mit einer Bild-URL pro Zeile
  oder auf eine JSON-Liste mit einem Array von Bild-URLs.

Für eine Ordnerquelle wird in der versteckten Konfiguration mit ``path``
ein absoluter Serverpfad angegeben. Mit dem relativen Pfad ``subdirectory``
lässt sich ein Teil des Ordners auswählen. Mit ``{clientID}`` wird die
:ref:`Client-ID <urlClientID>` eingesetzt. In diesem Beispiel verwendet
die mit ``?clientID=kitchen`` geöffnete Visu den Ordner
``/srv/slides/rooms/kitchen``.

.. code-block:: json

    {
        "slideshow.directories": {
            "roomPhotos": {
                "path": "/srv/slides",
                "subdirectory": "rooms/{clientID}"
            }
        }
    }

.. code-block:: xml

    <screensaver name="slideshow" options="directorySource=roomPhotos;shuffle=false"/>

Ordnerquellen unterstützen JPEG, JPEG XL, PNG, GIF, WebP, BMP und AVIF
(ab PHP 8.2 für AVIF). Der Browser muss das Bildformat unterstützen.
Die Ordner sollten nur Bilder enthalten, die alle Visu-Clients sehen
dürfen. Ein Client kann seine ID selbst wählen.

URL-Quellen
"""""""""""

Mit ``listUrl`` wird die URL einer Text- oder JSON-Liste angegeben.
Leerzeilen in Textlisten werden übersprungen. Eine JSON-Liste kann ein
Array oder ein Objekt mit einem ``images``-Array sein. Relative Bild-URLs
beziehen sich auf die URL der Liste. Für eine vorhandene ``slides.json``
wird deren URL in ``listUrl`` eingetragen.

Administratoren können ein PHP-Skript mit dem Manager hochladen und
dessen URL als Quelle verwenden. Eine Quelle auf einem anderen Origin
muss Cross-Origin-Anfragen (CORS) erlauben.

Alle Diashow-URLs, auch die Einträge in Text- und JSON-Listen, können
``{width}`` und ``{height}`` für die Größe des Browser-Ansichtsbereichs in
CSS-Pixeln sowie ``{clientID}`` für die :ref:`Client-ID <urlClientID>`
enthalten. Ohne Client-ID wird ``{clientID}`` durch eine leere Zeichenfolge
ersetzt.

.. code-block:: xml

    <screensaver name="slideshow"
        options="listUrl=resource/config/slides.php?clientID={clientID};paginate=true;shuffle=false"/>

Mit ``paginate=true`` ruft die Visu dieselbe ``listUrl`` erneut auf,
sobald alle Bilder der aktuellen Liste angezeigt wurden. Die Quelle
kann bei jedem Aufruf eine andere Liste liefern. Mit ``paginate=false``
(Standardeinstellung) lädt die Visu die Liste einmal pro Aktivierung
und wiederholt sie.

Für eine URL, die bei jeder Anfrage ein anderes Bild liefern kann,
wird diese URL in ``images`` und das Intervall in ``interval`` angegeben.

.. code-block:: xml

    <screensaver name="slideshow"
        options="images=resource/config/next-slide.php?w={width}&amp;h={height}&amp;clientID={clientID};interval=15"/>

Anzeigeoptionen
"""""""""""""""

- ``interval`` gibt für alle Bildquellen die Zeit zwischen Bildwechseln in
  Sekunden an. Standard ist ``10``. Das Attribut ``delay`` legt fest, wann
  der Bildschirmschoner erscheint. ``delay`` in ``options`` ist ein Alias für
  ``interval``.
- ``transition`` legt den Übergang fest. ``soft`` blendet über und ist die
  Standardeinstellung. ``hard`` wechselt direkt zum nächsten Bild.
- ``shuffle`` ist standardmäßig ``true`` und mischt jede Liste oder Seite
  einzeln. Mit ``false`` bleibt die von der Quelle gelieferte Reihenfolge
  erhalten.

Schneefall (``snowfall``)
^^^^^^^^^^^^^^^^^^^^^^^^^

Schneeflocken treiben über die Visu. Nach und nach legt sich eine weiße
Schicht auf Kacheln und Widgets.

.. figure:: _static/screensaver-snowfall.png
    :align: center
    :alt: Fallende Flocken und Schnee auf den Kachelkanten

Video (``video``)
^^^^^^^^^^^^^^^^^

Die Visu spielt einen Livestream oder ein Video ab, solange der
Bildschirmschoner aktiv ist. Mit ``url`` in ``options`` wird ein
einbettbares YouTube-Video oder die direkte URL eines vom Browser
unterstützten Videos oder Streams angegeben. Die Wiedergabe startet
stumm und endet beim Schließen des Bildschirmschoners.

.. code-block:: xml

    <screensaver name="video" delay="60"
        options="url=https://www.youtube.com/watch?v=zY-ep8L9KGQ"/>

Als direkte Quelle eignet sich beispielsweise
``options="url=resource/config/media/video.mp4"``. Direkt abgespielte
Videos werden wiederholt. Eine HLS-URL mit der Endung ``.m3u8`` benötigt
einen Browser mit nativer HLS-Wiedergabe.

Ist auf dem Gerät die Bedienungshilfe zum Reduzieren von Bewegung aktiv,
können Bildschirmschoner vereinfacht oder als Standbild erscheinen.

Zusätzliche Bildschirmschoner lassen sich durch ein eigenständiges Plugin
ergänzen. Siehe :ref:`eigene Bildschirmschoner <custom_screen_savers>`.

Start über die Kopfzeile
------------------------

Mit ``button="true"`` erscheint rechts neben der Brotkrumennavigation
eine Schaltfläche zum Starten des Bildschirmschoners. Sie wird angezeigt,
wenn der Eintrag unter den durch Zeitfenster, Client-Listen und Busfreigabe
zugelassenen Einträgen den niedrigsten ``priority``-Wert hat. Beim Start über die
Schaltfläche entfällt die Wartezeit.
Hat die Tile-Struktur keine Brotkrumennavigation, erscheint die Schaltfläche
rechts in der Kopfzeile, sofern eine vorhanden ist.

Im folgenden Beispiel ist die Schaltfläche an Halloween sichtbar,
sofern der Eintrag den niedrigsten ``priority``-Wert hat.

.. code-block:: xml

    <screensaver name="scary" priority="0" delay="60" button="true"
                 from="10-31T00:00" to="11-01T00:00"
                 options="jack-o-lantern=true;spider=true"/>

Bussteuerung
------------

Eine Adresse für ``enable`` gibt den Eintrag bei ``EIN`` frei und sperrt
ihn bei ``AUS``. Bei ``AUS`` wird auch ein laufender Bildschirmschoner beendet. Bis ein EIN-Wert
bekannt ist, bleibt der Eintrag gesperrt.
So kann eine Logik auf dem Bus den Schneefall nur bei niedrigen
Außentemperaturen freigeben. Eine Adresse für ``trigger`` startet den
Bildschirmschoner bei einem EIN-Telegramm ohne Wartezeit. Zeitfenster,
Client-Listen und Busfreigabe gelten weiterhin.

Für beide Funktionen werden lesbare :ref:`Adressen <address>` verwendet.
CometVisu dekodiert den Buswert anhand von ``transform`` und wertet
``1``, ``true`` und ``ON`` als EIN. Ohne Angabe von ``backend`` gilt das Standard-Backend.

In der Pure-Struktur wird die Funktion in ``<address>`` mit ``variant`` angegeben.

.. code-block:: xml

    <screensaver name="snowfall" delay="60" button="true">
        <address variant="enable" transform="DPT:1.001" mode="read">1/2/3</address>
        <address variant="trigger" transform="DPT:1.001" mode="read">1/2/4</address>
    </screensaver>

In der Tile-Struktur wird die Funktion in ``<cv-address>`` mit ``target`` angegeben.

.. code-block:: xml

    <cv-screensaver name="snowfall" delay="60" button="true">
        <cv-address target="enable" transform="DPT:1.001" mode="read">1/2/3</cv-address>
        <cv-address target="trigger" transform="DPT:1.001" mode="read">1/2/4</cv-address>
    </cv-screensaver>

Zum Testen können alle konfigurierten Bildschirmschoner über den
:ref:`URL-Parameter screensaver <screensaver>` ein- oder ausgeschaltet werden.
``screensave_time``, ``screensave_page`` und das Timeout-Plugin sind
separate Einstellungen.

.. _xml-format_burn-in:

Einbrennschutz
--------------

Ein eigener Eintrag für den Einbrennschutz im selben Metabereich schaltet
die Pixelverschiebung ein. Wenn der Eintrag vorhanden ist, gilt für ``enabled``
standardmäßig ``true``. Nach jedem ``interval`` verschiebt sich der Bereich um
einen CSS-Pixel. Die Voreinstellung beträgt 300 Sekunden. Der ``radius``
beträgt standardmäßig 4 Pixel und bestimmt die Randbreite auf jeder Seite
sowie den maximalen Versatz. Mit ``target="body"`` bewegen sich Kopfzeile,
Fußzeile und Scrollbereiche gemeinsam. Ein anderer CSS-Selektor verschiebt
das ausgewählte Element bei gleicher Größe des sichtbaren Bereichs.
Für ``respect-reduced-motion`` gilt standardmäßig ``true``. Solange ein
Bildschirmschoner sichtbar ist, setzt die Pixelverschiebung aus.

Bei der Standardeinstellung bleibt ein schwarzer Rand um die Visu frei.
Wenn im Betriebssystem die Bedienungshilfe zum Reduzieren von Bewegung
aktiviert ist und der Browser diese Einstellung an die Visu weitergibt
(``prefers-reduced-motion``), entfällt die Pixelverschiebung. Der Versatz
wird auf null gesetzt und der schwarze Rand entfällt. Unter macOS heißt
diese Einstellung „Bewegung reduzieren“. Sie befindet sich in den
`Bedienungshilfen <https://support.apple.com/de-de/guide/mac-help/mchlc03f57a1/mac>`_.

Der Einbrennschutz wird in der Pure-Struktur mit ``<burn-in>`` in ``<meta>``
und in der Tile-Struktur mit ``<cv-burn-in>`` in ``<cv-meta>`` konfiguriert.

.. code-block:: xml

    <meta>
        <burn-in interval="300" radius="4" whitelist="panel-*"/>
    </meta>

.. code-block:: xml

    <cv-meta>
        <cv-burn-in interval="300" radius="4" whitelist="panel-*"/>
    </cv-meta>

Für den Einbrennschutz gelten dieselben Client-Listen wie für
Bildschirmschoner. Mit ``whitelist="panel-*"`` kann der Einbrennschutz
beispielsweise auf Clients mit einer ID beschränkt werden, die mit
``panel-`` beginnt. Zum Testen steht der
:ref:`URL-Parameter burn_in <burn-in-url>` zur Verfügung.
