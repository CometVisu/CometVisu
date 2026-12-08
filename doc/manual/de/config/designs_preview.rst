:orphan:

.. warning::

   Diese Seite ist temporär. Sie dient ausschließlich der Entwicklung und dem
   Debuggen der Ocean- und Alpine-Designs sowie als Grundlage für die
   automatische Screenshot-Erzeugung. Sie wird entfernt, bevor der Design-Pull-
   Request zusammengeführt wird.

Ocean- und Alpine-Designs
===========================

.. spelling:word-list::

    Ocean
    Rendering
    cyanfarbenen
    bathymetrischen
    Bento
    Flavours
    Assets
    Roboto
    Regular
    Bold
    Lodge
    editoriellen
    Cormorant
    Garamond
    Dial
    Inter
    Mono
    Sans
    Raffstore
    Shadow
    Wandpanel
    Wandpanels
    layoutet
    wertgetriebene

Ocean und Alpine sind für beide CometVisu-Strukturen verfügbar. Jede Struktur
verwendet einen eigenen Design-Ordner, da sich die Rendering-Engines
unterscheiden. Jedes Design wird im Folgenden vollständig beschrieben.

Ocean
-------

Maritimes Instrumenten-Design mit Tiefsee-Glasflächen, cyanfarbenen
Horizontlinien, bathymetrischen Konturen und einem warmen Messing-Akzent.

Verwendung
^^^^^^^^^^

* Pure-Struktur: ``design="ocean"``
* Tile-Struktur: ``design="ocean"``
* Standard-Theme: dunkel
* Helles Theme: ``themetoggle`` (Pure) oder die CometVisu-Theme-Steuerung (Tile)

Demo-Konfigurationen:

* ``?config=demo&design=ocean``
* ``?config=demo-tile&design=ocean``

.. figure:: designs/_static/design-ocean-pure-light.webp
   :width: 100%
   :alt: Ocean-Design in der Pure-Struktur, helles Theme

   Ocean in der Pure-Struktur, helles Theme.

.. figure:: designs/_static/design-ocean-pure-dark.webp
   :width: 100%
   :alt: Ocean-Design in der Pure-Struktur, dunkles Theme

   Ocean in der Pure-Struktur, dunkles Theme.

.. figure:: designs/_static/design-ocean-tile-light.webp
   :width: 100%
   :alt: Ocean-Design in der Tile-Struktur, helles Theme

   Ocean in der Tile-Struktur, helles Theme.

.. figure:: designs/_static/design-ocean-tile-dark.webp
   :width: 100%
   :alt: Ocean-Design in der Tile-Struktur, dunkles Theme

   Ocean in der Tile-Struktur, dunkles Theme.

Geräteformate
^^^^^^^^^^^^^

Ocean ist für Wandpanels (1920×1080 und 1280×800), Tablets und Smartphones
layoutet. Auf Wandpanels verwendet die Pure-Struktur eine mehrspaltige
Bento-Anordnung, die ohne Scrollen auskommt; die Tile-Struktur ordnet die
Gruppen in zwei Spalten an.

.. figure:: designs/_static/design-ocean-pure-light-wall-1920.webp
   :width: 100%
   :alt: Ocean Pure auf einem 1920×1080-Wandpanel, helles Theme

   Wandpanel 1920×1080, helles Theme.

.. figure:: designs/_static/design-ocean-pure-dark-wall-1920.webp
   :width: 100%
   :alt: Ocean Pure auf einem 1920×1080-Wandpanel, dunkles Theme

   Wandpanel 1920×1080, dunkles Theme.

.. figure:: designs/_static/design-ocean-pure-light-wall-1280.webp
   :width: 100%
   :alt: Ocean Pure auf einem 1280×800-Wandpanel, helles Theme

   Wandpanel 1280×800, helles Theme.

.. figure:: designs/_static/design-ocean-pure-light-tablet.webp
   :width: 100%
   :alt: Ocean Pure auf einem Tablet, helles Theme

   Tablet, helles Theme.

.. figure:: designs/_static/design-ocean-pure-light-mobile.webp
   :width: 60%
   :alt: Ocean Pure auf einem Smartphone, helles Theme

   Smartphone, helles Theme.

.. figure:: designs/_static/design-ocean-tile-light-wall-1920.webp
   :width: 100%
   :alt: Ocean Tile auf einem 1920×1080-Wandpanel, helles Theme

   Tile-Wandpanel 1920×1080, helles Theme.

.. figure:: designs/_static/design-ocean-tile-light-wall-1280.webp
   :width: 100%
   :alt: Ocean Tile auf einem 1280×800-Wandpanel, helles Theme

   Tile-Wandpanel 1280×800, helles Theme.

Flavours
^^^^^^^^

Das Pure-Design unterstützt das bestehende ``flavour``-Attribut. Klassische
Flavour-Namen werden auf die Ocean-Palette abgebildet; zusätzlich stehen
design-spezifische Namen zur Verfügung.

Ocean-Flavours:

``flavour_abyss``, ``flavour_foam``, ``flavour_lagoon``, ``flavour_reef``,
``flavour_coral``, ``flavour_orchid``, ``flavour_beacon``

Die Demo-Konfiguration enthält eine Seite ``Flavour Test`` mit allen klassischen
und design-spezifischen Flavour-Beispielen.

Vordefinierte Farben
^^^^^^^^^^^^^^^^^^^^

Das Ocean-Design bildet die 18 vordefinierten CometVisu-Farben (zum Beispiel
``red``, ``cyan``, ``orange``) auf seine Marine-Palette ab, inklusive
gedrückter Zustände und kontrastierender Textfarbe.

Assets
^^^^^^

* Schriften: Inter (``../../shared/fonts/inter/``) und JetBrains Mono (``../../shared/fonts/jetbrains-mono/``)
* Icons: KNX-UF aus dem Pure-Basis-Design
* Keine externen Schrift- oder Bild-URLs

Einschränkungen
^^^^^^^^^^^^^^^

* Flavours stehen nur in der Pure-Struktur zur Verfügung.
* Die Tile-Struktur erbt das Layout aus ``designs/tile/tile/basic``.

Alpine
------

Alpine-Lodge-Design mit Travertin-Oberflächen, editoriellen Serifen-Überschriften,
Holz-/Kupfer-Akzenten und einem weichen Kamin-Schein.

Verwendung
^^^^^^^^^^

* Pure-Struktur: ``design="alpine"``
* Tile-Struktur: ``design="alpine"``
* Standard-Theme: hell in der Pure-Struktur, dunkel in der Tile-Struktur
* Dunkel/Hell-Umschaltung: ``themetoggle`` (Pure) oder die CometVisu-Theme-Steuerung (Tile)

Demo-Konfigurationen:

* ``?config=demo&design=alpine``
* ``?config=demo-tile&design=alpine``

.. figure:: designs/_static/design-alpine-pure-light.webp
   :width: 100%
   :alt: Alpine-Design in der Pure-Struktur, helles Theme

   Alpine in der Pure-Struktur, helles Theme.

.. figure:: designs/_static/design-alpine-pure-dark.webp
   :width: 100%
   :alt: Alpine-Design in der Pure-Struktur, dunkles Theme

   Alpine in der Pure-Struktur, dunkles Theme.

.. figure:: designs/_static/design-alpine-tile-light.webp
   :width: 100%
   :alt: Alpine-Design in der Tile-Struktur, helles Theme

   Alpine in der Tile-Struktur, helles Theme.

.. figure:: designs/_static/design-alpine-tile-dark.webp
   :width: 100%
   :alt: Alpine-Design in der Tile-Struktur, dunkles Theme

   Alpine in der Tile-Struktur, dunkles Theme.

Geräteformate
^^^^^^^^^^^^^

Alpine ist ebenfalls für Wandpanels (1920×1080 und 1280×800), Tablets und
Smartphones layoutet. Die kompakte Bento-Anordnung der Wandpanels kommt ohne
Scrollen aus.

.. figure:: designs/_static/design-alpine-pure-light-wall-1920.webp
   :width: 100%
   :alt: Alpine Pure auf einem 1920×1080-Wandpanel, helles Theme

   Wandpanel 1920×1080, helles Theme.

.. figure:: designs/_static/design-alpine-pure-dark-wall-1920.webp
   :width: 100%
   :alt: Alpine Pure auf einem 1920×1080-Wandpanel, dunkles Theme

   Wandpanel 1920×1080, dunkles Theme.

.. figure:: designs/_static/design-alpine-pure-light-wall-1280.webp
   :width: 100%
   :alt: Alpine Pure auf einem 1280×800-Wandpanel, helles Theme

   Wandpanel 1280×800, helles Theme.

.. figure:: designs/_static/design-alpine-pure-light-tablet.webp
   :width: 100%
   :alt: Alpine Pure auf einem Tablet, helles Theme

   Tablet, helles Theme.

.. figure:: designs/_static/design-alpine-pure-light-mobile.webp
   :width: 60%
   :alt: Alpine Pure auf einem Smartphone, helles Theme

   Smartphone, helles Theme.

.. figure:: designs/_static/design-alpine-tile-light-wall-1920.webp
   :width: 100%
   :alt: Alpine Tile auf einem 1920×1080-Wandpanel, helles Theme

   Tile-Wandpanel 1920×1080, helles Theme.

.. figure:: designs/_static/design-alpine-tile-light-wall-1280.webp
   :width: 100%
   :alt: Alpine Tile auf einem 1280×800-Wandpanel, helles Theme

   Tile-Wandpanel 1280×800, helles Theme.

Technische Hinweise
^^^^^^^^^^^^^^^^^^^

Die Tile-Widgets sind Light-DOM-Custom-Elements. Es gibt keine
Shadow-DOM-Kapselung und keine ``::part()``-Hürde; alle sichtbaren Teile lassen
sich über das Design-CSS gestalten. Für wertgetriebene Sonderdarstellungen
(beispielsweise einen Zeiger-Dial in ``cv-rtc`` oder eine positionsabhängige
Raffstore-Füllung in ``cv-shutter``) genügt eine zusätzliche CSS-Variable im
jeweiligen Widget – ein neues Widget ist dafür nicht erforderlich.

Flavours
^^^^^^^^

Das Pure-Design unterstützt das bestehende ``flavour``-Attribut. Klassische
Flavour-Namen werden auf die Alpine-Palette abgebildet; zusätzlich stehen
design-spezifische Namen zur Verfügung.

Alpine-Flavours:

``flavour_spruce``, ``flavour_snow``, ``flavour_slate``, ``flavour_loden``,
``flavour_ember``, ``flavour_burgundy``, ``flavour_brass``

Die Demo-Konfiguration enthält eine Seite ``Flavour Test`` mit allen klassischen
und design-spezifischen Flavour-Beispielen.

Vordefinierte Farben
^^^^^^^^^^^^^^^^^^^^

Das Alpine-Design bildet die 18 vordefinierten CometVisu-Farben (zum Beispiel
``red``, ``cyan``, ``orange``) auf seine Lodge-Palette ab, inklusive
gedrückter Zustände und kontrastierender Textfarbe.

Assets
^^^^^^

* Display-Schrift: Cormorant Garamond (``../../shared/fonts/cormorant-garamond/CormorantGaramond-Variable.ttf``, OFL)
* Textschrift: Plus Jakarta Sans (``../../shared/fonts/plus-jakarta-sans/PlusJakartaSans-Variable.ttf``, OFL)
* Icons: KNX-UF in der Pure-Struktur, Remix Icon in der Tile-Struktur
* Keine externen Schrift- oder Bild-URLs

Einschränkungen
^^^^^^^^^^^^^^^

* Flavours stehen nur in der Pure-Struktur zur Verfügung.
* Die Tile-Struktur erbt das Layout aus ``designs/tile/tile/basic``.

Hinweis für Maintainer
-----------------------

Neue Designs müssen in ``cv.Config.designStructureMap`` registriert werden,
damit die richtige Struktur geladen wird. Tokens, Assets und bekannte
Einschränkungen sind in den README-Dateien der Design-Ordner dokumentiert.