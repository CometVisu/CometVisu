.. _manager:

The CometVisu Manager
=====================

The manager uses a simple graphical interface to manage (create,
edit, replace, delete) various configuration files.
In addition you can manage the :ref:`hidden configurations <hidden-config>`
as well as media files (for example backdrops).

.. hint::
    The manager can be opened by pressing the keys "Ctrl+M" together in a running CometVisu
    or by adding the url parameter ``manager=1`` to the CometVisu URL.
    In a visu of the tile structure, "Ctrl+E" directly opens its configuration in the
    :ref:`visual editor <visual-editor>`.

.. figure:: _static/manager.webp

The available functions are accessible via menus, toolbars or buttons. The main page of the manager
is composed of the following components (from top to bottom):

* Menubar for general functions.
* Tab-bar to show the currently opened files.
* Tab-bar to change the view between a table-based and an preview-based display of the available files.
* A list of configuration files with an own tab-bar for special functions.
* A list of demo configuration files (has to be expanded by clicking on the title).
* A list of media files (if available)
* Special functions, like the hidden-configuration of an overview of all icons.


Available CometVisu Configurations
----------------------------------

Shows all available configurations files, split into the editable "normal" configurations files and
the non-editable demo configurations. Below every configuration there is a list of buttons that provide
a quick access to the most commonly used functions. You can download, view or edit the file with these buttons.
Additional functions are accessible by a contextmenu that can be opened with a click on the right mouse button
or a click on the 2nd button below each file.

.. figure:: _static/manager_context.webp

Clone file
  Creates a copy of that file with a different name.

Convert to tile structure
  Creates a new configuration for the :doc:`Tile structure <structure-tile/index>` from one of the Pure structure, the
  existing file is not changed. Pages, groups, mappings, stylings, backends, templates and the widgets ``switch``,
  ``toggle``, ``trigger``, ``multitrigger``, ``pushbutton``, ``slide``, ``info``, ``infotrigger``, ``infoaction``,
  ``text``, ``pagejump``, ``image``, ``web``, ``colorchooser``, ``diagram``, ``diagram_info``, ``gauge``, ``rsslog``,
  ``openweathermap`` and ``link`` are converted. The arrangement of the widgets is not kept. Everything else, e.g.
  ``navbar``, is kept as a comment in the new file and has to be converted manually. After the conversion a list shows
  what has not been converted and what should be checked. A conversion can never be complete, because Pure and Tile
  follow different concepts. The new file is only meant as a starting point. The entry is not available for
  configurations that already use the Tile structure.

Open
  Opens the file in the pre-configured editor (this can be configured in the "Preferences"-menu on the very top)

Open with
  Config files can be opened or edited in 3 different editors: in the text editor, in the
  :ref:`graphical editor <editor>` and, for the tile structure, in the :ref:`visual editor <visual-editor>`.

Compare with
  If available when a configuration file has already been edited. You can compare the current version
  with al older to see what has been changed.

Rename
  Change the filename.

Delete
  Delete the file.

Download
  Download of the configuration so that it can be modified or to get a backup on the
  local machine.

Replace
  Upload of a configuration to replace an existing one.

Check
  Checks the validity of the configuration, i.e. whether the syntax of the
  :ref:`XML file <xml-format>` is valid.


Available media files
---------------------

Your own configuration can be extended by additional files. Typical examples
are backdrop images or custom CSS rules to modify an existing design. Text-based files like
CSS- or Javascript files can be edited directly with the build-in text editor, other files, like images, can be
uploaded, replaced or deleted.

.. figure:: _static/manager_media.webp

Depending on the type of file there are different options available. Images a shown as thumbnail and can be opened
in a large viewer or downloaded. Special text-based image formats like SVG can be edited in the text editor.

Hidden configuration
--------------------

Some plugins require addition configuration settings that shouldn't be
transmitted to the browser. This is described in more detail at the
:ref:`hidden configuration <hidden-config>` section of the manual.


CometVisu-Icons
---------------

Shows a list of all available icons that can be filtered by the icon name.

.. figure:: _static/manager_icons.webp
