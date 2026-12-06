.. _systemtrigger:

Das systemtrigger-Element
=========================

.. api-doc:: SystemTrigger

Beschreibung
------------

Unsichtbares Element im ``<meta>``-Bereich, das eine Backend-Adresse (z.B. eine
KNX-Gruppenadresse) mit einem System-Ziel verbindet. So kann eine
Gruppenadresse das Design, den Hell/Dunkel-Modus oder die aktuelle Seite
umschalten:

* ``target="design"`` - Design wechseln
* ``target="theme"`` - zwischen Hell und Dunkel wechseln
* ``target="page"`` - zu einer Seite navigieren

Es wird nicht angezeigt und gehört zu keiner Seite. Es wird im
``<meta>``-Element platziert, damit es auf allen Seiten aktiv ist - unabhängig
von der gerade angezeigten Seite.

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
   2: discreet) und Namen werden als ihr Index zurückgesendet. Mit zwei
   Einträgen funktioniert auch eine binäre Adresse (z.B. ``DPT:1.001``):
   ``true`` wird als ``1`` und ``false`` als ``0`` behandelt. Bei nur einem
   Eintrag wird der Adressinhalt ignoriert - jede echte Bus-Nachricht löst
   diesen Eintrag aus. Der beim Start aus dem Cache geladene Wert wird dann
   ignoriert; nur echte Bus-Ereignisse lösen die Aktion aus.

``value``
   Wenn gesetzt, wird die Aktion nur ausgeführt, wenn der dekodierte Adresswert
   diesem Wert entspricht (``true``/``false`` werden als ``1``/``0`` behandelt).
   Damit kann z.B. nur auf eine ``1`` reagiert und eine ``0`` ignoriert werden.

``whitelist``
   Komma-getrennte Liste von Client-ID-Mustern. Wenn gesetzt, reagiert das
   Element nur auf Clients, deren ID einem der Muster entspricht.

``blacklist``
   Komma-getrennte Liste von Client-ID-Mustern, die nie reagieren - unabhängig
   von der Whitelist.

Muster unterstützen ``*`` (beliebig viele Zeichen) und ``?`` (genau ein
Zeichen). Zum Beispiel passt ``visu-*`` auf ``visu-floor`` und ``visu-kitchen``;
``visu-?`` passt auf ``visu-a``, aber nicht auf ``visu-ab``. Ohne Whitelist
reagiert das Element auf alle Clients, ein Client aus der Blacklist nie. Beides
kann kombiniert werden: Ein Client muss zur Whitelist passen und darf nicht in
der Blacklist stehen.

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

Hell/Dunkel-Modus per binärer Gruppenadresse wechseln:

.. code-block:: xml

    <systemtrigger target="theme" select="light,dark">
      <address transform="DPT:1.001" mode="readwrite">4/5/6</address>
    </systemtrigger>

Zu einer Seite per numerischer Gruppenadresse navigieren:

.. code-block:: xml

    <systemtrigger target="page" select="page1,page2">
      <address transform="DPT:5.010" mode="readwrite">7/8/9</address>
    </systemtrigger>

Aktion bei jeder Bus-Nachricht auslösen (ein Eintrag, Inhalt ignoriert):

.. code-block:: xml

    <systemtrigger target="page" select="home">
      <address transform="DPT:1.001" mode="readwrite">10/11/12</address>
    </systemtrigger>

Auf bestimmte Clients beschränken (Whitelist), aber nie auf einen
ausgeschlossenen reagieren (Blacklist):

.. code-block:: xml

    <systemtrigger target="design" select="pure,metal"
                   whitelist="visu-*" blacklist="visu-kitchen-old">
      <address transform="DPT:5.010" mode="readwrite">1/2/3</address>
    </systemtrigger>

Gebäudestatus beim Verlassen anzeigen
-------------------------------------

Ein typischer Anwendungsfall: Die Visualisierung neben der Haustür soll beim
Öffnen der Tür automatisch alle offenen Türen und Fenster anzeigen, damit man
vor dem Verlassen schnell den Gebäudestatus prüfen kann. Dazu wird ein einzelner
Eintrag in ``select`` verwendet (die ID der Seite mit den offenen Türen und
Fenstern), ``value="1"`` damit nur beim Öffnen (Senden einer ``1``) reagiert
wird, und eine Whitelist, damit nur das Tür-Panel reagiert:

.. code-block:: xml

    <!-- Gruppenadresse 1/2/3 wird beim Öffnen der Haustür gesendet -->
    <systemtrigger target="page" select="house_status" value="1" whitelist="visu-door">
      <address transform="DPT:1.001" mode="readwrite">1/2/3</address>
    </systemtrigger>
