.. _themetoggle:

Das ThemeToggle Widget
======================

.. api-doc:: ThemeToggle

Beschreibung
------------

Fügt einen Button hinzu, der den Hell/Dunkel-Modus des aktuellen Designs **ohne
Neuladen der Seite** umschaltet. Die Auswahl wird pro Gerät gespeichert.

Der Modus folgt dieser Reihenfolge: eine gespeicherte manuelle Auswahl hat Vorrang
vor einem Wert aus einer Adresse, der wiederum Vorrang vor der
Betriebssystem-Einstellung (``prefers-color-scheme``) hat.

Ein Design aktiviert den Hell/Dunkel-Modus, indem es die CSS-Custom-Property
``--cv-default-theme`` (z.B. ``light`` oder ``dark``) definiert. Ist sie im
aktuellen Design nicht definiert, wird das Widget deaktiviert.

Einstellungen
-------------

Erlaubte Attribute im ThemeToggle-Element
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Keine

Erlaubte Kind-Elemente und deren Attribute
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

.. elements-information:: themetoggle

Beispiele
---------

.. code-block:: xml

    <themetoggle>
      <layout colspan="3"/>
      <label>Theme</label>
    </themetoggle>
