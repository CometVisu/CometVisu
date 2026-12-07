.. _xml-format_screensaver:

Bildschirmschoner
=================

Beschreibung
------------

Bildschirmschoner werden im Meta-Bereich der Konfiguration eingerichtet.
In der Pure-Struktur stehen die ``<screensaver>``-Elemente in ``<meta>``,
in der Tile-Struktur in ``<cv-meta>``. Für jeden Eintrag können eine Wartezeit
und ein Zeitfenster festgelegt werden.

.. code-block:: xml

    <meta>
        <screensaver name="clock" priority="20" delay="30"/>
        <screensaver name="black" priority="10" delay="300"/>
        <screensaver name="fireworks" priority="0" delay="0"
                     from="01-01T00:00" to="01-01T00:05"
                     message="Frohes neues Jahr"/>
    </meta>

In diesem Beispiel erscheint nach 30 Sekunden ohne Eingabe die Uhr. Nach
insgesamt fünf Minuten wechselt die Anzeige zum schwarzen Bildschirm. In
der Silvesternacht startet das Feuerwerk um Mitternacht sofort und kann bis
00:05 Uhr angezeigt werden. Sind die Bedingungen für mehrere
Bildschirmschoner erfüllt, erscheint der mit der niedrigsten ``priority``-Wert.
Eine Berührung, ein Mausklick oder ein Tastendruck beendet den
Bildschirmschoner.

Erlaubte Attribute
------------------

.. parameter-information:: screensaver

Die Zeitangaben beziehen sich auf die Ortszeit des Clients. Mit
``delay="0"`` kann ein Bildschirmschoner sofort zu Beginn seines
Zeitfensters erscheinen.

``whitelist`` und ``blacklist`` beschränken einen Eintrag auf bestimmte
Clients. Die Listen enthalten durch Kommas getrennte Client-IDs oder Muster
mit ``*`` und ``?``. Bei einer Whitelist muss die ID zu einem Eintrag passen.
Ein Treffer in der Blacklist schließt den Client aus. Die ID wird über
:ref:`clientID <urlClientID>` festgelegt.

Verfügbare Bildschirmschoner
----------------------------

Uhr (``clock``)
^^^^^^^^^^^^^^^

Uhrzeit, Datum und die Adressen aus ``values``. Die Anzeige wandert langsam
über den Bildschirm. Meldet der Browser ``prefers-reduced-motion: reduce``,
bleibt die Anzeige zentriert.

Schwarzer Bildschirm (``black``)
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Ein einfacher schwarzer Bildschirm.

Diashow (``slideshow``)
^^^^^^^^^^^^^^^^^^^^^^^

Die Diashow zeigt Bilder aus einem Verzeichnis oder einer vorgegebenen
Liste. Die Einstellungen stehen in ``options``.

- ``directory`` gibt das Bildverzeichnis an.
- ``manifest`` gibt die Datei mit der Bildliste an. Standard ist ``slides.json``.
- ``images`` gibt statt eines Verzeichnisses die Bilddateien an. Die Einträge
  werden durch Kommas oder Leerzeichen getrennt.
- ``delay`` gibt die Anzeigedauer pro Bild in Sekunden an. Standard ist ``10``.
- ``transition`` legt den Übergang fest. ``soft`` blendet über und ist die
  Standardeinstellung. ``hard`` wechselt direkt zum nächsten Bild.
- ``shuffle`` bestimmt die Reihenfolge. Mit ``true`` (Standard) werden die
  Bilder gemischt, mit ``false`` bleibt die ursprüngliche Reihenfolge erhalten.

Schneefall (``snowfall``)
^^^^^^^^^^^^^^^^^^^^^^^^^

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

.. figure:: _static/screensaver-snowfall.png
    :align: center
    :alt: Visu mit fallenden Schneeflocken und Schnee auf den Kacheln

    Schneefall auf der Visu mit Schneeansammlungen auf den Kacheln.

Feuerwerk (``fireworks``)
^^^^^^^^^^^^^^^^^^^^^^^^^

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

Gewitter (``scary``)
^^^^^^^^^^^^^^^^^^^^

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

Start über die Kopfzeile
------------------------

Mit ``button="true"`` erscheint rechts neben der Brotkrumennavigation
eine Schaltfläche zum Starten des Bildschirmschoners. Sie wird angezeigt,
wenn der Eintrag unter den durch Zeitfenster, Client-Listen und Busfreigabe
zugelassenen Einträgen die höchste Priorität hat. Beim Start über die
Schaltfläche entfällt die Wartezeit.
Hat die Tile-Struktur keine Brotkrumennavigation, erscheint die Schaltfläche
rechts in der Kopfzeile, sofern eine vorhanden ist.

Im folgenden Beispiel ist die Schaltfläche an Halloween sichtbar,
sofern der Eintrag die höchste Priorität hat.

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

    <screensaver name="snowfall" delay="60" button="true">
        <cv-address target="enable" transform="DPT:1.001" mode="read">1/2/3</cv-address>
        <cv-address target="trigger" transform="DPT:1.001" mode="read">1/2/4</cv-address>
    </screensaver>

Einblenden und Design-Anpassungen
---------------------------------

Bildschirmschoner werden standardmäßig eingeblendet. Zur Gestaltung stehen
im Light DOM die Klassen ``.cv-screensaver-*`` und das Attribut
``data-screensaver="<Name>"`` zur Verfügung. Für die Uhr kann
ein Design z. B. die Schrift über ``--cv-screensaver-time-font`` /
``--cv-screensaver-font-family`` und die Größe über
``--cv-screensaver-time-size`` setzen. Die Einblenddauer steuert
``--cv-screensaver-blend-duration``. Designs können über
``cv.ui.screensaver.Manager.getInstance().registerScreenSaver()`` eigene
Bildschirmschoner registrieren.

Zum Testen können alle konfigurierten Bildschirmschoner über den
:ref:`URL-Parameter screensaver <screensaver>` ein- oder ausgeschaltet werden.
``screensave_time``, ``screensave_page`` und das Timeout-Plugin sind
separate Einstellungen.

.. _xml-format_burn-in:

Einbrennschutz
--------------

Ein eigener ``<burn-in>``-Eintrag im selben Metabereich schaltet die
Pixelverschiebung ein. Wenn der Eintrag vorhanden ist, gilt für ``enabled``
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

Der Einbrennschutz wird in der Pure-Struktur in ``<meta>`` und in der
Tile-Struktur in ``<cv-meta>`` konfiguriert.

.. code-block:: xml

    <meta>
        <burn-in interval="300" radius="4" whitelist="panel-*"/>
    </meta>

Für den Einbrennschutz gelten dieselben Client-Listen wie für
Bildschirmschoner. Mit ``whitelist="panel-*"`` kann der Einbrennschutz
beispielsweise auf Clients mit einer ID beschränkt werden, die mit
``panel-`` beginnt. Zum Testen steht der
:ref:`URL-Parameter burn_in <burn-in-url>` zur Verfügung.
