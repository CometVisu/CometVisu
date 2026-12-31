Ocean
=====

Ocean ist ein maritimes Instrumenten-Design mit Tiefsee-Glasflächen,
cyanfarbenen Horizontlinien, bathymetrischen Konturen und einem warmen
Messing-Akzent.

Ocean ist für beide CometVisu-Strukturen unter demselben Design-Namen verfügbar.

.. spelling:word-list::

    Ocean
    cyanfarbenen
    bathymetrischen
    Inter
    Mono

Verwendung
----------

* Pure-Struktur: ``design="ocean"``
* Tile-Struktur: ``design="ocean"``
* Hell/Dunkel-Theme: folgt der System-Einstellung oder dem konfigurierten Theme;
  wenn nichts angegeben ist, wird das dunkle Theme verwendet

Demo-Konfigurationen: ``?config=demo&design=ocean`` und
``?config=demo-tile&design=ocean``.

.. figure:: _static/design-ocean-pure-light.webp
   :width: 45%
   :alt: Ocean in der Pure-Struktur, helles Theme

   Pure-Struktur, helles Theme.

.. figure:: _static/design-ocean-pure-dark.webp
   :width: 45%
   :alt: Ocean in der Pure-Struktur, dunkles Theme

   Pure-Struktur, dunkles Theme.

.. figure:: _static/design-ocean-tile-light.webp
   :width: 45%
   :alt: Ocean in der Tile-Struktur, helles Theme

   Tile-Struktur, helles Theme.

.. figure:: _static/design-ocean-tile-dark.webp
   :width: 45%
   :alt: Ocean in der Tile-Struktur, dunkles Theme

   Tile-Struktur, dunkles Theme.

Bildschirmschoner
-----------------

Die eingebauten Bildschirmschoner verwenden das
Ocean-Nachtwachen-Erscheinungsbild: Uhr und Messwerte nutzen die Schriften Inter
und JetBrains Mono auf einer dunklen Tiefsee-Fläche, der Feuerwerksgruß den
warmen Messing-Akzent. Das Erscheinungsbild wird über die Tokens
``--cv-screensaver-*`` im Design-CSS bereitgestellt. Die Konfiguration ist unter
:doc:`Bildschirmschoner <../screensavers>` beschrieben. Der Einbrennschutz ist
unabhängig vom Design und verschiebt nur den Inhalt zum Schutz der Anzeige.

Plugin- und Diagramm-Darstellung
--------------------------------

Das Design setzt die gemeinsamen Token für die Darstellung von Plugins und
Diagrammen (``--cv-plugin-*`` / ``--cv-chart-*``).
