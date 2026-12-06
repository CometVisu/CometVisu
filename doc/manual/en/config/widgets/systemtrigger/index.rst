.. _systemtrigger:

The SystemTrigger widget
========================

.. api-doc:: SystemTrigger

Description
-----------

Invisible widget that connects a backend address (e.g. a KNX group address) to
a system target, so a group address can switch the design, the light/dark theme
or the current page:

* ``target="design"`` - switch the design
* ``target="theme"`` - switch between light and dark mode
* ``target="page"`` - navigate to a page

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
