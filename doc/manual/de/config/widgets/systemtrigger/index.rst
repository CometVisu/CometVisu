.. _systemtrigger:

Das SystemTrigger Widget
========================

.. api-doc:: SystemTrigger

Beschreibung
------------

Unsichtbares Widget, das eine Backend-Adresse (z.B. eine KNX-Gruppenadresse)
mit einem System-Ziel verbindet. So kann eine Gruppenadresse das Design, den
Hell/Dunkel-Modus oder die aktuelle Seite umschalten:

* ``target="design"`` - Design wechseln
* ``target="theme"`` - zwischen Hell und Dunkel wechseln
* ``target="page"`` - zu einer Seite navigieren

Der eingehende Adresswert kann der reine Name (z.B. ``metal``) oder eine Zahl
sein. Ist ``select`` gesetzt, wird eine Zahl als Index in die komma-getrennte
Liste verwendet und ein Name als sein Index zurückgesendet. Damit lassen sich
numerische Gruppenadressen (z.B. ``DPT:5.010``) für Designs oder Seiten mit
sprechenden Namen nutzen. Änderungen des Ziels, die an anderer Stelle in der
Visu erfolgen, werden an die Adresse zurückgesendet.

Einstellungen
-------------

Erlaubte Attribute im SystemTrigger-Element
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

``target``
   Zu steuerndes System-Ziel: ``design`` (Standard), ``theme`` oder ``page``.

``select``
   Komma-getrennte Liste von Namen, z.B. ``pure,metal,discreet``. Numerische
   Adresswerte werden als Index in diese Liste verwendet (0: pure, 1: metal,
   2: discreet) und Namen werden als ihr Index zurückgesendet.

Erlaubte Kind-Elemente und deren Attribute
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

.. elements-information:: systemtrigger

Beispiele
---------

Design per numerischer Gruppenadresse wechseln:

.. code-block:: xml

    <systemtrigger target="design" select="pure,metal,discreet">
      <address transform="DPT:5.010" mode="readwrite">1/2/3</address>
    </systemtrigger>

Hell/Dunkel-Modus per numerischer Gruppenadresse wechseln:

.. code-block:: xml

    <systemtrigger target="theme" select="light,dark">
      <address transform="DPT:5.010" mode="readwrite">4/5/6</address>
    </systemtrigger>

Zu einer Seite per numerischer Gruppenadresse navigieren:

.. code-block:: xml

    <systemtrigger target="page" select="page1,page2">
      <address transform="DPT:5.010" mode="readwrite">7/8/9</address>
    </systemtrigger>
