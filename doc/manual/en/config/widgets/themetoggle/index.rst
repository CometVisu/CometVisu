.. _themetoggle:

The ThemeToggle widget
======================

.. api-doc:: ThemeToggle

Description
-----------

Adds a button that toggles the light/dark mode of the current design **without
reloading the page**. The choice is persisted per device.

The mode follows this cascade: a persisted manual choice wins over a value coming
from an address, which in turn wins over the operating system preference
(``prefers-color-scheme``).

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
