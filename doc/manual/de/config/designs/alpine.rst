Alpine
======

Alpine ist ein mattes Alpenstein-Design mit Travertin-Oberflächen, editoriellen
Serifen-Überschriften, Holz- und Kupfer-Akzenten und einem weichen Kamin-Schein.

Alpine ist für beide CometVisu-Strukturen unter demselben Design-Namen verfügbar.

.. spelling:word-list::

    editoriellen
    Cormorant
    Garamond
    Inter
    Mono

Verwendung
----------

* Pure-Struktur: ``design="alpine"``
* Tile-Struktur: ``design="alpine"``
* Hell/Dunkel-Theme: folgt der System-Einstellung oder dem konfigurierten Theme;
  wenn nichts angegeben ist, wird das dunkle Theme verwendet

Demo-Konfigurationen: ``?config=demo&design=alpine`` und
``?config=demo-tile&design=alpine``.

.. figure:: _static/design-alpine-pure-light.webp
   :width: 45%
   :alt: Alpine in der Pure-Struktur, helles Theme

   Pure-Struktur, helles Theme.

.. figure:: _static/design-alpine-pure-dark.webp
   :width: 45%
   :alt: Alpine in der Pure-Struktur, dunkles Theme

   Pure-Struktur, dunkles Theme.

.. figure:: _static/design-alpine-tile-light.webp
   :width: 45%
   :alt: Alpine in der Tile-Struktur, helles Theme

   Tile-Struktur, helles Theme.

.. figure:: _static/design-alpine-tile-dark.webp
   :width: 45%
   :alt: Alpine in der Tile-Struktur, dunkles Theme

   Tile-Struktur, dunkles Theme.

Bildschirmschoner
-----------------

Die eingebauten Bildschirmschoner verwenden das Alpine-Kamin-Erscheinungsbild:
Cormorant-Garamond-Ziffern auf einer matten Lärchenholz-Fläche, warmer
Kreide-Text und bernsteinfarbenes Feuerwerk. Das Erscheinungsbild wird über die
Tokens ``--cv-screensaver-*`` im Design-CSS bereitgestellt. Die Konfiguration ist
unter :doc:`Bildschirmschoner <../screensavers>` beschrieben. Der Einbrennschutz
ist unabhängig vom Design und verschiebt nur den Inhalt zum Schutz der Anzeige.

Plugin- und Diagramm-Darstellung
--------------------------------

Das Design setzt die gemeinsamen Token für die Darstellung von Plugins und
Diagrammen (``--cv-plugin-*`` / ``--cv-chart-*``).
