.. replaces:: CometVisu/0.8.x/widgets/designtoggle/de/

.. _designtoggle:

Das DesignToggle Widget
=======================

.. api-doc:: DesignToggle

Beschreibung
------------

Es wird der Visu ein Button zum Durchschalten des Designs zugefügt. Es können keine weiteren Parameter eingestellt werden.

Hell/Dunkel-Modus
-----------------

Standardmäßig schaltet das Widget durch die verfügbaren Designs. Mit
``mode-only="true"`` schaltet es stattdessen den Hell/Dunkel-Modus des aktuellen
Designs um, **ohne die Seite neu zu laden**:

.. code-block:: xml

    <designtoggle mode-only="true">
      <label>Hell/Dunkel</label>
    </designtoggle>

Der Modus folgt dieser Reihenfolge: eine gespeicherte manuelle Auswahl hat Vorrang
vor einem Wert aus einer Adresse, der wiederum Vorrang vor der
Betriebssystem-Einstellung (``prefers-color-scheme``) hat. Zusätzlich steht ein
eigenes :ref:`themetoggle`-Widget zur Verfügung, und die System-Backend-Ziele
``theme`` (Hell/Dunkel) und ``design`` (Design-Name) können über eine Adresse
gesteuert werden.