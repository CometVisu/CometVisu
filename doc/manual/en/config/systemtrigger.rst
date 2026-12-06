.. _systemtrigger:

The systemtrigger element
=========================

.. api-doc:: SystemTrigger

Description
-----------

Invisible element inside the ``<meta>`` section that connects a backend address
(e.g. a KNX group address) to a system target, so a group address can switch the
design, the light/dark theme or the current page:

* ``target="design"`` - switch the design
* ``target="theme"`` - switch between light and dark mode
* ``target="page"`` - navigate to a page

It is not displayed and not part of a page. Place it inside the ``<meta>``
element; it is then active on all pages, independent of the currently shown
page.

The incoming address value can be the plain name (e.g. ``metal``) or a number.
When ``select`` is set, a number is used as index into the comma separated list
and a name is sent back as its index. This makes it possible to use a numeric
group address (e.g. ``DPT:5.010``) for designs or pages with speaking names.
Changes of the target made elsewhere in the UI are sent back to the address.

Settings
--------

Allowed attributes in the SystemTrigger-element
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

``target``
   System target to control: ``design`` (default), ``theme`` or ``page``.

``select``
   Comma separated list of names, e.g. ``pure,metal,discreet``. Numeric address
   values are used as index into this list (0: pure, 1: metal, 2: discreet) and
   names are sent back as their index. With a two entry list a binary address
   (e.g. ``DPT:1.001``) works as well: ``true`` is treated as ``1`` and
   ``false`` as ``0``. With a single entry the address content is ignored -
   every real bus message triggers that entry. The value restored from the
   cache on startup is ignored then; only real bus events trigger the action.

``value``
   When set, the action is only performed when the decoded address value equals
   this value (``true``/``false`` are treated as ``1``/``0``). Use it to react
   only to e.g. a ``1`` and ignore a ``0``.

``whitelist``
   Comma separated list of client ID patterns. When set, the element only acts
   on clients whose ID matches one of the patterns.

``blacklist``
   Comma separated list of client ID patterns that never act, regardless of the
   whitelist.

Patterns support ``*`` (any number of characters) and ``?`` (exactly one
character). For example ``visu-*`` matches ``visu-floor`` and ``visu-kitchen``;
``visu-?`` matches ``visu-a`` but not ``visu-ab``. Without a whitelist the
element acts on all clients, and a blacklisted client never acts. Both may be
combined: a client must match the whitelist and must not match the blacklist.

Allowed child-elements and their attributes
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

.. elements-information:: systemtrigger

Examples
--------

Switch the design by a numeric group address:

.. code-block:: xml

    <systemtrigger target="design" select="pure,metal,discreet">
      <address transform="DPT:5.010" mode="readwrite">1/2/3</address>
    </systemtrigger>

Switch the light/dark theme by a binary group address:

.. code-block:: xml

    <systemtrigger target="theme" select="light,dark">
      <address transform="DPT:1.001" mode="readwrite">4/5/6</address>
    </systemtrigger>

Navigate to a page by a numeric group address:

.. code-block:: xml

    <systemtrigger target="page" select="page1,page2">
      <address transform="DPT:5.010" mode="readwrite">7/8/9</address>
    </systemtrigger>

Trigger an action on every bus message (single entry, content ignored):

.. code-block:: xml

    <systemtrigger target="page" select="home">
      <address transform="DPT:1.001" mode="readwrite">10/11/12</address>
    </systemtrigger>

Restrict to certain clients (whitelist) but never act on an excluded one
(blacklist):

.. code-block:: xml

    <systemtrigger target="design" select="pure,metal"
                   whitelist="visu-*" blacklist="visu-kitchen-old">
      <address transform="DPT:5.010" mode="readwrite">1/2/3</address>
    </systemtrigger>

Show the building status when leaving
-------------------------------------

A typical use case: the visualization next to the front door should show all
open doors and windows as soon as the door is opened, so you can quickly check
the building before leaving. Use a single entry in ``select`` (the id of the
page that lists the open doors and windows), ``value="1"`` to react only when
the door is opened (a ``1`` is sent) and a whitelist so only the door panel
reacts:

.. code-block:: xml

    <!-- group address 1/2/3 fires when the front door is opened -->
    <systemtrigger target="page" select="house_status" value="1" whitelist="visu-door">
      <address transform="DPT:1.001" mode="readwrite">1/2/3</address>
    </systemtrigger>
