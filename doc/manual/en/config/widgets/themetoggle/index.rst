.. _themetoggle:

The ThemeToggle widget
======================

.. api-doc:: ThemeToggle

Description
-----------

Adds a button that toggles the light/dark mode of the current design **without
reloading the page**. The choice is persisted per device.

The mode follows this cascade: a persisted manual choice wins over a value coming
from an address or the configuration (``theme`` attribute), which in turn wins
over the operating system preference (``prefers-color-scheme``). If nothing
specifies a theme, the dark theme is used.

A design opts into light/dark mode by defining the CSS custom property
``--cv-default-theme`` (e.g. ``light`` or ``dark``). If the current design does
not define it, the widget is disabled.

Settings
--------

For a general understanding of how the configuration files are structured and
what elements and attributes are it is recommended to read this section first:
:ref:`visu-config-details`.

Allowed attributes in the ThemeToggle-element
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

None

Allowed child-elements and their attributes
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

.. elements-information:: themetoggle

Examples
--------

.. code-block:: xml

    <themetoggle>
      <layout colspan="3"/>
      <label>Theme</label>
    </themetoggle>
