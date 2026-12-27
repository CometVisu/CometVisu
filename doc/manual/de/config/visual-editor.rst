.. _visual-editor:

Visueller Editor
================

Beschreibung
------------

Mit dem visuellen Editor wird eine Konfiguration der :doc:`Tile-Struktur <structure-tile/index>` direkt in der Vorschau
der Visu bearbeitet. Widgets, Gruppen und Seiten werden in der Vorschau ausgewählt, verschoben, kopiert und gelöscht.
Die Einstellungen des ausgewählten Elements stehen in einem Bereich neben der Vorschau. Kenntnisse der
:ref:`XML-Syntax <xml-format>` sind dafür nicht nötig.

Der Editor wird im :ref:`Manager <manager>` über das Kontextmenü einer Konfigurationsdatei mit
„Öffnen mit...“ → „Visueller Editor“ geöffnet. Mit „Einstellungen“ → „Visuellen Editor benutzen“ wird er zum
Standard-Editor für Konfigurationsdateien. Konfigurationen der Pure-Struktur werden mit dem
:ref:`grafischen Editor <editor>` oder dem Texteditor bearbeitet, der visuelle Editor bietet dafür den Button
„Öffnen mit XML-Editor“ an.

In einer laufenden Visu der Tile-Struktur wird mit :kbd:`Strg+E` ihre Konfiguration geöffnet. Der Editor zeigt dann die
Seite, die gerade in der Visu angezeigt wurde. Mit :kbd:`Strg+E` oder „Datei“ → „Zurück zur Visu“ geht es auf der im
Editor angezeigten Seite zurück zur Visu. Wurden Änderungen gespeichert, wird sie dabei neu geladen. Gibt es noch nicht
gespeicherte Änderungen, wird vorher gefragt, was mit ihnen geschehen soll.

Eine neue Konfiguration wird mit „Datei“ → „Neu“ → „Neue Konfigurationsdatei“ oder dem Button neben „Konfigurationen“
auf der Startseite des Managers angelegt. Mit der Auswahl „Tile“ enthält sie bereits ein Menü und eine leere Seite und
wird direkt im visuellen Editor geöffnet.

.. figure:: _static/visual-editor.webp
    :alt: Visueller Editor mit einem ausgewählten Schalter und seinen Einstellungen
    :align: center

    Der visuelle Editor mit einem ausgewählten Schalter.

Aufbau
------

Werkzeugleiste
    Links wird die angezeigte Seite ausgewählt. Daneben stehen das Menü „Seiten“, die
    :ref:`Visu-Einstellungen <visual-editor-settings>`, die Buttons für Speichern, Rückgängig und Wiederholen und die
    Aktionen für das ausgewählte Element. Der Name des ausgewählten Elements steht rechts daneben. Rechts wird zwischen
    „Test“ und „Live“ gewechselt, siehe :ref:`visual-editor-operate`, und die Breite der Vorschau gewählt. In schmalen
    Fenstern zeigen die Buttons nur ihre Icons. Sind die Eigenschaften geschlossen, werden sie mit „Bearbeiten“ wieder
    geöffnet.

Vorschau
    Die Visu wird so angezeigt, wie sie im Browser aussieht. Ein Klick wählt ein Element aus. Nur das ausgewählte Widget
    kann bedient werden, siehe :ref:`visual-editor-operate`. Ein Doppelklick auf den Titel einer Gruppe öffnet oder
    schließt sie, ein Doppelklick auf ein Widget zeigt seine Einstellungen.

Eigenschaften
    Hier werden Titel, Icon und Funktionen des ausgewählten Elements eingestellt. Mit „Wert“ und den anderen Funktionen
    öffnet sich ein Assistent, der auch die zugehörige Adresse abfragt, siehe :ref:`visual-editor-features`. Adressen,
    für die es keinen Assistenten gibt, z.B. die für die Helligkeit eines Dimmers, stehen direkt im Formular. Seltener
    benötigte Einstellungen stehen unter „Erweitert“, z.B. die Größe und die einzelnen Felder aller übrigen Adressen.
    Sind in der Config Backends definiert, wird bei jeder Adresse ihr Backend ausgewählt. Die Liste der Datentypen
    enthält nur die des Backends, zu dem die Adresse gehört. Ist das Backend nicht bekannt, stehen dort alle Datentypen,
    nach Backends in Abschnitte unterteilt. Jede Änderung wird sofort in der Vorschau angezeigt. Über den Reiter
    „Quelltext“ wird stattdessen das XML des Elements oder der gesamten Konfiguration bearbeitet, siehe
    :ref:`visual-editor-source`. Die Breite der Eigenschaften wird durch Ziehen der Trennlinie zur Vorschau geändert und
    bleibt im Browser gespeichert.

Oben im Formular steht eine kurze Erklärung des ausgewählten Elements. „Mehr im Handbuch“ öffnet die passende Seite
dieses Handbuchs in einem neuen Tab. Das Fragezeichen neben dem Namen einer Einstellung blendet ihre Beschreibung ein
und wieder aus.

.. figure:: _static/visual-editor-help.webp
    :alt: Einstellungen eines Dimmers mit eingeblendeter Beschreibung der Adresse für die Helligkeit
    :align: center

    Die eingeblendete Beschreibung einer Adresse.

Tritt in der Vorschau ein Fehler auf, erscheint er in einer Leiste über der Vorschau. Die Bearbeitung kann fortgesetzt
oder die letzte Änderung rückgängig gemacht werden. „Details anzeigen“ zeigt die vollständige Meldung und „Vorschau
aktualisieren“ lädt nur die Vorschau neu, nicht gespeicherte Änderungen bleiben erhalten.

Änderungen werden erst mit „Speichern“ (:kbd:`Strg+S`) in die Datei geschrieben. Bis dahin können sie mit
:kbd:`Strg+Z` rückgängig gemacht und mit :kbd:`Strg+Y` wiederholt werden. Während der Eingabe in einem Textfeld bezieht
sich :kbd:`Strg+Z` auf den gerade getippten Text. Mit :kbd:`Esc` wird eine noch nicht übernommene Eingabe verworfen, ein
weiteres :kbd:`Esc` führt vom Formular zurück zur Vorschau.

Elemente hinzufügen
-------------------

„Hinzufügen“ öffnet eine Liste mit Vorlagen, geordnet nach ihrem Zweck. Die Liste kann durchsucht werden.

.. figure:: _static/visual-editor-templates.webp
    :alt: Liste der Vorlagen mit Schalter, Auslöser, Taster und weiteren Einträgen
    :align: center

    Vorlagen zum Hinzufügen.

Mit einem Klick wird die Vorlage nach dem ausgewählten Element eingefügt, in eine ausgewählte Gruppe oder Seite an deren
Ende. Alternativ wird die Vorlage mit der Maus an die gewünschte Stelle in der Vorschau gezogen. Eine neue Gruppe wird
nicht in, sondern nach der ausgewählten Gruppe eingefügt. Um Gruppen zu verschachteln, wird sie mit der Maus in die
andere Gruppe gezogen. Die Vorlagen enthalten bereits Titel, Icons und die benötigten Adressen. Nicht eingerichtete
Adressen enthalten den Platzhalter ``-`` und werden mit der Funktion „Wert“ oder in den Eigenschaften eingetragen oder
über die Lupe aus der Liste des Backends ausgewählt. Adressen, ohne die ein Widget nicht funktioniert, sind als
erforderlich gekennzeichnet und können nicht entfernt werden.

Werden in der Konfiguration überwiegend openHAB-Items verwendet, bekommen neue Adressen die Datentypen von openHAB,
sonst die von KNX.

Unter „Für Experten“ → „Anderes Element“ stehen alle Elemente zur Auswahl, die das Schema an dieser Stelle erlaubt.

Elemente bearbeiten
-------------------

Elemente werden mit der Maus an eine andere Stelle gezogen. Dafür hat das ausgewählte Element einen Anfasser an seiner
linken oberen Ecke. Elemente, die nicht bedient werden können, lassen sich auch an jeder anderen Stelle anfassen. Eine
grüne Linie zeigt, wo das Element abgelegt wird. Wenn das an dieser Stelle nicht erlaubt ist, wird das durch den
Mauszeiger angezeigt.

In einem Widget-Paar (``cv-widget-pair``) wählt der erste Klick das Paar aus, ein zweiter Klick eines der beiden
Widgets darin. Mit :kbd:`Esc` wird wieder das Paar ausgewählt. Die beiden Widgets können nur miteinander getauscht,
aber nicht einzeln gelöscht oder kopiert werden, da ein Widget-Paar immer genau zwei Widgets enthält. Mit „Ersetzen…“
wird ein Widget gegen eine andere Art von Widget ausgetauscht, z.B. ein Schalter gegen eine Statusanzeige.

Ein dynamischer Inhalt (:ref:`cv-dynamic <tile-dynamic>`) zeigt Kopien anderer Gruppen. Ein Klick darauf wählt den
dynamischen Inhalt aus. In seinen Eigenschaften wird festgelegt, welche Gruppe bei welchem Wert erscheint. Mit „Original
bearbeiten“ geht es zu der Gruppe, von der die Kopie stammt. Wird für den aktuellen Wert nichts angezeigt, steht in der
Vorschau ein Platzhalter.

Elemente, die durch den Wert einer Adresse gerade ausgeblendet sind, werden in der Vorschau halb durchsichtig angezeigt,
damit sie trotzdem ausgewählt werden können.

Die Größe eines Widgets wird mit dem Anfasser an seiner rechten unteren Ecke geändert. Beim Ziehen springt das Widget
auf die nächste erlaubte Größe, z.B. ``2x1``. Dieselben Größen stehen auch in den Eigenschaften unter „Erweitert“ zur
Auswahl. In einem Widget-Paar sind nur Größen bis zu einer Zeile Höhe erlaubt, da die beiden Widgets untereinander
stehen.

Über die Werkzeugleiste, das Kontextmenü (rechte Maustaste) und die Tastatur stehen folgende Aktionen bereit:

Bearbeiten (:kbd:`Enter`)
    Zeigt die Einstellungen des Elements und setzt den Cursor in das erste Feld. Am schnellsten geht das mit dem runden
    Button mit dem Stift, der an der rechten oberen Ecke des ausgewählten Elements steht.

Ersetzen…
    Nur für die Widgets in einem Widget-Paar. Öffnet die Liste der Vorlagen, die an dieser Stelle erlaubt sind. Das
    neue Widget übernimmt den Titel des alten, alle anderen Einstellungen wie Adressen kommen aus der Vorlage. Die
    Schaltfläche steht auch in den Eigenschaften des Widget-Paars neben jedem der beiden Widgets.

Duplizieren (:kbd:`Strg+D`)
    Fügt eine Kopie nach dem Element ein. IDs werden dabei eindeutig gemacht.

Löschen (:kbd:`Entf`)
    Löscht das Element. Die letzte Seite einer Konfiguration kann nicht gelöscht werden.

Ausschneiden, Kopieren, Einfügen (:kbd:`Strg+X`, :kbd:`Strg+C`, :kbd:`Strg+V`)
    Ein kopiertes Element kann mehrfach an der ausgewählten Stelle eingefügt werden.

.. _visual-editor-features:

Funktionen und Assistenten
--------------------------

Unter „Funktionen“ in den Eigenschaften steht, was das ausgewählte Widget kann: welchen Wert es anzeigt, wann es
sichtbar ist oder ob es ein Popup hat. Ein Klick auf eine Funktion öffnet ihren Assistenten. Mit „Funktion hinzufügen“
wird eine weitere Funktion eingerichtet, zur Auswahl stehen nur die Funktionen, die das Widget unterstützt. Der
Papierkorb entfernt eine Funktion wieder. Der Wert ist bei den meisten Widgets notwendig und kann nicht entfernt werden.

.. figure:: _static/visual-editor-features.webp
    :alt: Eigenschaften eines Schalters mit dem geöffneten Menü „Funktion hinzufügen“
    :align: center

    Die Funktionen, die ein Schalter zusätzlich haben kann.

Diese Funktionen gibt es:

Wert
    Der Wert, den das Widget anzeigt oder ändert, und wie er aussieht: Adresse, Darstellung als Text, Icon, runde
    Anzeige oder Balken, :ref:`Mapping <tile-element-mapping>`, :ref:`Styling <tile-element-styling>` und das Format,
    z.B. die Zahl der Nachkommastellen.

Sichtbarkeit
    Zeigt das Widget nur an, wenn eine Bedingung erfüllt ist, z.B. wenn ein Gerät online ist. Solange es ausgeblendet
    ist, rücken die anderen Widgets nach oder sein Platz bleibt leer.

Sperren
    Das Widget lässt sich nur bedienen, wenn eine Bedingung erfüllt ist.

Aktualität
    Markiert das Widget als veraltet, wenn sein Wert zu lange nicht aktualisiert wurde, z.B. weil ein Sensor ausgefallen
    ist. Dafür wird eine Adresse benötigt, die den Zeitpunkt der letzten Aktualisierung enthält.

Färbung
    Die Farbe des Wertes hängt von einer anderen Adresse ab, z.B. von einer Warnung. Diese Funktion wird nicht
    angeboten, wenn der Wert bereits ein eigenes Styling hat.

Fortschritt
    Zeigt einen weiteren Wert als Balken um den Button oder das Icon an, z.B. die Helligkeit oder den Ladestand.

Hintergrundbild
    Zeigt ein Bild hinter dem Inhalt an, z.B. das Cover des aktuellen Liedes. Die Adresse enthält die URL des Bildes.

Verlauf
    Zeigt als :ref:`Diagramm <tile-component-chart>`, wie sich der Wert im Laufe der Zeit verändert hat.

Popup
    Ein Klick auf das Widget öffnet ein :ref:`Popup <tile-component-popup>` mit weiteren Details.

Ablauf eines Assistenten
........................

.. figure:: _static/visual-editor-wizard.webp
    :alt: Assistent für den Wert eines Schalters im Schritt Mapping mit je einem Icon für die Werte 0 und 1
    :align: center

    Der Assistent für den Wert eines Schalters.

Oben zeigt eine Vorschau das Widget so, wie es mit den aktuellen Einstellungen aussieht. Gehört das bearbeitete Element
zu einem größeren Widget, z.B. ein Button in einer Kachel oder ein Widget in einem Widget-Paar, ist es blau umrahmt.
Darunter wird ausgewählt, in welchem Zustand es angezeigt wird: „wie es gerade ist“ verwendet den aktuellen Wert der
Adresse, die Buttons daneben zeigen das Widget mit anderen Werten. Unter „mit dem Wert“ kann ein beliebiger Wert
ausprobiert werden. An das Backend wird dabei nichts gesendet.

Die einzelnen Schritte werden mit „Weiter“ und „Zurück“ oder direkt über ihre Namen aufgerufen. Welche Schritte es gibt,
hängt von der Funktion und vom Widget ab:

Adresse
    Die Adresse wird eingetragen oder über die Lupe aus der Liste des Backends ausgewählt, dazu der Datentyp. Darunter
    steht der aktuelle Wert der Adresse, sobald er bekannt ist.

Darstellung
    Legt fest, wie der Wert angezeigt wird: als Text, als Icon, als runde Anzeige (``cv-round-progress``) oder als
    Balken (``meter``). Für die runde Anzeige werden Form, Minimum, Maximum und Farbe eingestellt, für den Balken
    Minimum und Maximum. Welches Icon zu welchem Wert gehört, legt das Mapping im nächsten Schritt fest. Diesen Schritt
    gibt es nur für Widgets, die ihren Wert auf verschiedene Arten anzeigen können, z.B. ``cv-info``,
    ``cv-status-chart`` und ``cv-value``.

Bedingung
    Legt fest, bei welchem Wert das Widget z.B. sichtbar ist, siehe :ref:`visual-editor-condition`.

Mapping
    Zeigt einen Text oder ein Icon anstelle des Wertes. Ein vorhandenes Mapping wird ausgewählt oder mit „Neu
    anlegen...“ ein neues erstellt. Die Einträge werden direkt im Assistenten bearbeitet.

Styling
    Legt fest, welche Farbe zu welchem Wert gehört. Die Bedienung ist dieselbe wie beim Mapping.

Optionen
    Weitere Einstellungen, z.B. das Format des Wertes. Zu vielen Einstellungen gibt es eine Liste mit Beispielen.

Wird ein Mapping oder Styling geändert, das auch an anderen Stellen benutzt wird, wird ausgewählt, ob die Änderung
überall gilt. Mit „Nur hier ändern“ entsteht eine Kopie, die nur dieses Widget verwendet.

„Fertig“ übernimmt alle Einstellungen in die Konfiguration, das ist auch vor dem letzten Schritt möglich. Mit
„Rückgängig“ werden sie zusammen wieder zurückgenommen. „Abbruch“ oder :kbd:`Esc` schließt den Assistenten, ohne etwas
zu ändern.

.. _visual-editor-condition:

Bedingungen
...........

.. figure:: _static/visual-editor-wizard-condition.webp
    :alt: Assistent für die Sichtbarkeit eines Dimmers mit der Bedingung, dass der Wert gleich 3 ist
    :align: center

    Der Dimmer ist nur sichtbar, wenn der Wert 3 ist.

Die Auswahl richtet sich nach dem Datentyp der Adresse. Für Adressen mit nur zwei Zuständen stehen diese zur Wahl, z.B.
„ist an“ und „ist aus“. Für alle anderen gibt es diese Möglichkeiten:

* Der Wert ist vorhanden und nicht 0.
* Der Wert ist 0.
* Der Wert ist gleich oder nicht gleich einem angegebenen Wert.
* Der Wert wird durch ein Mapping bewertet. Das wird für Wertebereiche und für mehrere Werte benötigt, z.B. „sichtbar
  ab 20“.

Neben dem aktuellen Wert steht, ob die Bedingung gerade erfüllt ist.

Verlauf
.......

.. figure:: _static/visual-editor-wizard-history.webp
    :alt: Assistent für den Verlauf einer Außentemperatur mit einer RRD-Datei als Datenquelle
    :align: center

    Der Verlauf einer Temperatur im Hintergrund des Widgets.

Im ersten Schritt wird die Quelle der aufgezeichneten Werte ausgewählt: openHAB, RRD, InfluxDB oder eine andere Quelle,
die als URL angegeben wird. Für openHAB und RRD zeigt die Lupe eine Liste zur Auswahl. Danach folgen der Zeitraum und
die Darstellung als Linie oder Balken. Die Vorschau im Assistenten zeigt Beispieldaten, die echten Daten erscheinen nach
„Fertig“ in der großen Vorschau.

Enthält ein Diagramm mehrere Datenreihen, bearbeitet der Assistent die erste. Alle anderen werden im Formular des
Diagramms eingestellt.

Popup
.....

Der Assistent fragt nach Titel und Größe des Popups, ob die Visu dahinter weiter bedient werden kann und ob es sich nach
einiger Zeit selbst schließt. Ein neues Popup ist nach „Fertig“ ausgewählt und noch leer. Mit „Hinzufügen“ in der
Werkzeugleiste bekommt es seinen Inhalt.

.. _visual-editor-operate:

Widgets bedienen
----------------

Kurz nach dem Auswählen kann ein Widget in der Vorschau bedient werden, wenn es Werte sendet oder ein Popup öffnet. Alle
anderen Widgets bleiben gesperrt. In der Werkzeugleiste wird festgelegt, was mit den Werten passiert:

Test
    Die Werte werden nicht gesendet. Unter dem Widget wird angezeigt, welcher Wert an welche Adresse gesendet würde, in
    Klammern steht der Wert in der Form, die das Backend erhält. Da das Backend nicht antwortet, ändert sich der
    angezeigte Zustand des Widgets nicht dauerhaft. Dieser Modus ist nach dem Öffnen einer Datei immer aktiv.

Live
    Die Werte werden wirklich an das Backend gesendet und zusätzlich angezeigt. Der Rahmen des Widgets ist in diesem
    Modus orange.

.. figure:: _static/visual-editor-operate.webp
    :alt: Ausgewählter Schalter mit der Anzeige des Werts, der gesendet würde
    :align: center

    Ein Schalter im Test-Modus.

Ein geöffnetes Popup wird mit :kbd:`Esc` oder einem Klick daneben geschlossen. Links werden im Editor nicht geöffnet.

.. _visual-editor-source:

Quelltext
---------

Mit dem Reiter „Quelltext“ in den Eigenschaften wird das XML des ausgewählten Elements direkt bearbeitet, z.B. für
Einstellungen, die das Formular nicht anbietet. Ist nichts ausgewählt, zeigt er die gesamte Konfiguration. Dorthin
führt der Pfeil neben dem Titel, von einem Widget über seine Gruppe und Seite, oder :kbd:`Esc` in der Vorschau. Sobald
einen Moment lang nichts getippt wird, wird das XML gegen das Schema der Konfiguration geprüft und, wenn es gültig
ist, übernommen und in der Vorschau angezeigt. Jede übernommene Änderung kann mit „Rückgängig“ zurückgenommen werden.
Wie im Texteditor schlägt :kbd:`Strg+Leertaste` die an dieser Stelle erlaubten Elemente, Attribute und Werte vor.

.. figure:: _static/visual-editor-source.webp
    :alt: Reiter Quelltext mit dem XML eines ausgewählten Rollladens
    :align: center

    Der Quelltext eines Rollladens.

Ungültiges XML wird nicht übernommen. Die Fehler werden im Quelltext markiert und unter dem Editor beschrieben.
Solange sie nicht behoben sind, kann weder zum Formular gewechselt noch ein anderes Element ausgewählt werden. Der Name
des Elements kann im Quelltext nicht geändert werden.

Fehler, die das Element bereits enthält, werden schon beim Öffnen des Quelltexts markiert. Sie verhindern nicht das
Verlassen des Quelltexts, Änderungen werden aber erst übernommen, wenn sie behoben sind.

Enthält die Konfiguration bereits Fehler, werden im Quelltext der gesamten Konfiguration alle markiert. „Nächster
Fehler“ springt von einem zum anderen. Sie lassen sich einzeln beheben: Änderungen werden hier übernommen, solange keine
weiteren Fehler hinzukommen.

Eine Konfiguration, die sich wegen eines Fehlers im XML oder einer falschen Schema-Angabe nicht lesen lässt, wird direkt
im Quelltext geöffnet. Sobald der markierte Fehler behoben ist, erscheint die Vorschau, und die Konfiguration kann wie
gewohnt bearbeitet werden.

.. _visual-editor-settings:

Visu-Einstellungen
------------------

„Visu-Einstellungen“ in der Werkzeugleiste zeigt alles, was nicht zu einem einzelnen Widget gehört und in der
Konfigurationsdatei im Abschnitt ``cv-meta`` oder am Element ``config`` steht. Ein Klick auf einen Eintrag öffnet seine
Einstellungen, der Pfeil neben dem Titel führt zurück zur Liste.

.. figure:: _static/visual-editor-settings.webp
    :alt: Liste der Visu-Einstellungen mit einem Backend, zwei Mappings und einem Styling
    :align: center

    Die Visu-Einstellungen.

Backends
    Verbindungen zum Smart Home, siehe :ref:`tile-element-backend`. Das Formular zeigt die Einstellungen, die der
    gewählte Typ benötigt, alle anderen stehen unter „Erweitert“.

Mappings
    Zeigen einen Text oder ein Icon statt eines Werts, siehe :ref:`tile-element-mapping`.

Stylings
    Ändern die Farbe eines Widgets abhängig von seinem Wert, siehe :ref:`tile-element-styling`.

Aussehen
    Das Farbschema der Visu.

Weitere Einstellungen
    :ref:`Benachrichtigungen <tile-element-state-notification>`,
    :doc:`Bildschirmschoner und Einbrennschutz     <screensavers>`, :ref:`CSS-Regeln <tile-element-style>` und
    :ref:`zusätzliche Dateien <tile-element-loader>`. Eine zusätzliche Datei wird aus dem Media-Ordner ausgewählt oder
    dorthin hochgeladen. Zur Auswahl stehen die Dateien, die zum eingestellten Typ passen (``.css``, ``.js`` oder
    ``.xml`` für Templates).

Mappings und Stylings werden als Tabelle bearbeitet. Mit „Hinzufügen“ wird die Tabelle um einen einzelnen Wert, einen
Wertebereich, einen Eintrag für „Kein Wert“ oder für „Alle anderen“ Werte ergänzt. Ein Wertebereich ohne Ende gilt für
alle Werte ab seinem Anfang. In einem Mapping steht neben jedem Text ein Button, mit dem stattdessen ein Icon ausgewählt
wird, in einem Styling die Liste der verfügbaren Farben. Mit „Formel“ wird das Ergebnis mit JavaScript berechnet.

.. figure:: _static/visual-editor-mapping.webp
    :alt: Mapping mit einem Wert, einem Wertebereich und einem Eintrag für alle anderen Werte
    :align: center

    Ein Mapping mit einem Wertebereich.

Unter der Tabelle steht, an wie vielen Stellen der Eintrag benutzt wird. In einem Widget werden Mapping und Styling in
den Eigenschaften unter „Erweitert“ oder im Assistenten für den Wert ausgewählt. „Neu anlegen...“ in dieser Auswahl
erstellt ein neues Mapping oder Styling und trägt es direkt im Widget ein. Mit dem Stift daneben wird das ausgewählte
bearbeitet. Der Pfeil neben dem Titel führt in beiden Fällen zurück zum Widget. Bekommt ein Backend, ein Mapping oder
ein Styling einen anderen Namen, wird dieser überall angepasst, wo es benutzt wird. Einträge, die noch benutzt werden,
werden erst nach einer Rückfrage gelöscht.

Titelzeilen, Popups und Kacheln
-------------------------------

Auch Elemente, die in anderen Elementen stecken, werden in der Vorschau ausgewählt und bearbeitet:

Titelzeile einer Gruppe
    Buttons und Werte in der Titelzeile (``summary``) werden direkt angeklickt, ein Klick daneben wählt die Gruppe aus.
    Hat die Gruppe noch keine Elemente in der Titelzeile, wird das erste mit „Hinzufügen“ → „Wert in der Titelzeile“
    ergänzt.

Popup
    Ein Popup wird geöffnet, indem das ausgewählte Widget angeklickt wird. „Popup bearbeiten“ über dem Popup macht
    seinen Inhalt bearbeitbar. Alternativ wird das Popup in den Eigenschaften des Widgets mit dem Stift ausgewählt.
    Solange es bearbeitet wird, bleibt es geöffnet, und neue Elemente werden darin eingefügt. Ein Klick neben das Popup
    schließt es.

Eigene Widgets und Kacheln
    In einem ``cv-widget`` wählt der erste Klick das ganze Widget aus, ein zweiter Klick das angeklickte Element darin,
    z.B. einen Button oder einen Text. Danach wird es mit der Maus an eine andere Stelle in der Kachel oder in eine
    andere Kachel gezogen. Das geht nur mit Kacheln, deren Inhalt in der Konfiguration steht, nicht mit fertigen Widgets
    wie ``cv-switch``. Eine Zeile (``cv-row``) enthält höchstens drei Elemente. In einer anderen Kachel gelten ``row``
    und ``column`` eines Elements nicht mehr, es bekommt dort die nächste freie Stelle.

Listen
    Der erste Klick wählt die Liste aus, ein zweiter Klick den angeklickten Eintrag. Er kann dann bedient, gelöscht und
    innerhalb der Liste mit der Maus verschoben werden. Das gilt für Einträge, die mit ``cv-data`` in der Konfiguration
    stehen, nicht für Listen, die ihre Daten z.B. aus einem Skript oder vom Backend bekommen.

Elemente, die in der Vorschau nicht einzeln zu sehen sind, z.B. die Datenreihen eines Diagramms, stehen in den
Eigenschaften des Elements, zu dem sie gehören, und werden dort mit dem Stift geöffnet. „Element hinzufügen“ ergänzt
weitere. Der Pfeil neben dem Titel oder :kbd:`Esc` in der Vorschau führt zum umgebenden Element zurück.

Gibt es mehrere gleiche Elemente, z.B. mehrere Datenreihen, wird ihre Reihenfolge mit den Pfeilen neben ihrem Namen
geändert. Die Einträge einer Liste stehen auch direkt in den Eigenschaften der Liste. Werden sie automatisch sortiert
(``sort-by``), wird die Sortierung zuerst mit „Eigene Reihenfolge verwenden“ abgeschaltet.

Für einen Eintrag einer Liste (``cv-data``) zeigt das Formular alle Werte, die in der Vorlage der Liste oder in anderen
Einträgen vorkommen, z.B. ``label`` für den Platzhalter ``${label}``. Weitere Werte werden mit ihrem Namen ergänzt, ein
geleertes Feld entfernt den Wert. Werte, die in der Vorlage als Adresse dienen, werden wie bei den Widgets über die Lupe
aus der Liste des Backends ausgewählt.

Kopfzeile, Fußzeile und Menü
----------------------------

Alles, was die Visu rund um die Seiten anzeigt, wird genauso bearbeitet wie der Inhalt einer Seite: Kopfzeile
(``header``), Fußzeile (``footer``), Seitenleisten (``aside``) und die Widgets, Gruppen und Menüs darin. Ein Klick auf
eine freie Stelle wählt den ganzen Bereich aus.

Fehlt ein Bereich noch, wird er über „Hinzufügen“ → „Rund um die Seiten“ ergänzt, z.B. mit „Kopfzeile“, „Kopfzeile mit
Menü“ oder „Fußzeile mit Menü“. „Menü“ und „Pfad zur aktuellen Seite“ werden in der Kopf- oder Fußzeile eingefügt, auch
wenn gerade etwas anderes ausgewählt ist. Widgets stehen in der Kopf- und Fußzeile immer in einer Gruppe, sie wird beim
ersten Widget automatisch angelegt. Für wenig Platz eignet sich die Vorlage „Kleine Statusanzeige“. Die Eigenschaften
eines Bereichs bieten mit „Hinzufügen“ ebenfalls die Vorlagen an.

Ein Klick auf einen Eintrag im Menü zeigt die Seite an und wählt sie aus, damit Name und Icon geändert werden können.
Ein weiterer Klick auf denselben Eintrag wählt das Menü selbst aus. In dessen Eigenschaften wird z.B. das Aussehen
eingestellt und ob die Namen der Seiten angezeigt werden. Enthält ein Menü eigene Einträge statt der Seiten, stehen
diese ebenfalls in den Eigenschaften des Menüs.

Seiten
------

Das Menü „Seiten“ bezieht sich auf die gerade angezeigte Seite:

Neue Seite, Neue Unterseite
    Fügt eine leere Seite nach der aktuellen Seite oder als ihre Unterseite ein. Fehlt der Visu noch ein Menü, mit dem
    die Seiten geöffnet werden, bieten die Eigenschaften der Seite „Menü hinzufügen“ an.

Name und Einstellungen
    Zeigt Name, Icon und weitere Einstellungen der Seite.

Seite duplizieren
    Fügt eine Kopie der Seite mit ihrem gesamten Inhalt ein.

Nach oben, Nach unten
    Ändert die Reihenfolge der Seiten im Menü der Visu. Die erste Seite wird beim Start angezeigt.

Als Unterseite der vorherigen Seite, Eine Ebene höher
    Verschiebt die Seite in der Hierarchie des Menüs.

Seite löschen
    Löscht die Seite mit ihrem gesamten Inhalt nach einer Rückfrage.

Gerätebreiten
-------------

Mit den drei Schaltflächen ganz rechts in der Werkzeugleiste wird die Vorschau in voller Breite, in der Breite eines
Tablets oder eines Handys angezeigt. Die Visu passt ihre Darstellung dabei genauso an wie auf dem jeweiligen Gerät.

.. figure:: _static/visual-editor-mobile.webp
    :alt: Vorschau in der Breite eines Handys
    :align: center

    Vorschau in der Breite eines Handys.

Einschränkungen
---------------

* Es wird nur die Tile-Struktur unterstützt.
* Eigene Widgets aus ``cv-meta`` und eigene Kacheln werden angezeigt, verschoben, kopiert und gelöscht, ihr Inhalt
  wird jedoch über „Bearbeiten“ als XML geändert.
* Übersetzungen (``cv-translations``) werden in den Visu-Einstellungen nicht angezeigt.
* Wird die ID einer Seite geändert, müssen Verweise auf diese Seite selbst angepasst werden.
* Neue Elemente werden auf Touch-Geräten angetippt, Ziehen aus der Liste der Vorlagen ist dort nicht möglich.
