.. _visual-editor:

Visual editor
=============

Description
-----------

The visual editor edits a configuration of the :doc:`tile structure <structure-tile/index>` directly in the preview of the visu.
Widgets, groups and pages are selected, moved, copied and deleted in the preview. The settings of the selected element
are shown in an area next to the preview. Knowledge of the :ref:`XML syntax <xml-format>` is not required.

The editor is opened in the :ref:`manager <manager>` with "Open with..." → "Visual editor" in the context menu of a
configuration file. With "Preferences" → "Use visual editor" it becomes the default editor for configuration files.
Configurations of the pure structure are edited with the :ref:`graphical editor <editor>` or the text editor, the
visual editor offers the button "Open with Xml-editor" for them.

In a running visu of the tile structure, :kbd:`Ctrl+E` opens its configuration. The editor then shows the page that has
just been displayed in the visu. :kbd:`Ctrl+E` or "File" → "Back to the visu" leads back to the visu, to the page that is
shown in the editor. If changes have been saved, the visu is loaded again. If there are changes that have not been saved
yet, the manager asks what to do with them first.

A new configuration is created with "File" → "New" → "New config file" or the button next to "Configurations" on the start
page of the manager. With the option "Tile" it already contains a menu and an empty page, and it is opened directly in the
visual editor.

.. figure:: _static/visual-editor.webp
    :alt: Visual editor with a selected switch and its settings
    :align: center

    The visual editor with a selected switch.

Overview
--------

Toolbar
    The page that is shown is selected on the left. Next to it are the "Pages" menu, the
    :ref:`settings of the visu <visual-editor-settings>`, the buttons to save, undo and redo, and the actions for the
    selected element. The name of the selected
    element follows. On the right, the mode is switched between "Test" and "Live", see :ref:`visual-editor-operate`, and
    the width of the preview is chosen. In narrow windows the buttons only show their icons.
    If the properties are closed, they are opened again with "Edit".

Preview
    The visu is shown as it looks in the browser. A click selects an element. Only the selected widget can be
    operated, see :ref:`visual-editor-operate`. A double click on the title of a group opens or closes it, a double click on a widget shows its settings.

Properties
    The title, icon and features of the selected element are set here. "Value" and the other features open a wizard
    that also asks for the address. Addresses without a wizard, e.g. the one for the brightness of a dimmer, are shown
    directly in the form. Settings that are needed less often are
    found under "Advanced", e.g. the size and the single fields of all other addresses. If the config defines backends, the backend of each address is chosen next
    to it. The list of data types only contains those of the backend the address belongs to. Every change is shown in the preview immediately. The tab "Source code" shows the XML of
    the element instead, see :ref:`visual-editor-source`.
    The width of the properties is changed by dragging the line between them and the preview, and is stored in the browser.

The form starts with a short explanation of the selected element. "More in the manual" opens the matching page of this
manual in a new tab. The question mark next to the name of a setting shows and hides its description.

.. figure:: _static/visual-editor-help.webp
    :alt: Settings of a dimmer with the description of the address for the brightness
    :align: center

    The description of an address.

If an error occurs in the preview, it is shown in a bar above the preview. It is possible to continue editing or to undo the
last change. "Show details" shows the whole message, and "Reload preview" only loads the preview again, changes that
have not been saved are kept.

Changes are written to the file with "Save" (:kbd:`Ctrl+S`). Until then they can be undone with :kbd:`Ctrl+Z` and
redone with :kbd:`Ctrl+Y`. While typing in a text field, :kbd:`Ctrl+Z` refers to the text that is being typed. :kbd:`Esc`
discards an input that has not been applied yet, another :kbd:`Esc` leads from the form back to the preview.

Adding elements
---------------

"Add" opens a list of templates that is ordered by their purpose. The list can be searched.

.. figure:: _static/visual-editor-templates.webp
    :alt: List of templates with switch, trigger, push button and more entries
    :align: center

    Templates that can be added.

A click adds the template after the selected element, or at the end of a selected group or page. Alternatively the
template is dragged with the mouse to the wanted place in the preview. A new group is added after the
selected group, not in it. To nest groups, it is dragged into the other group with the mouse. The templates already contain titles, icons and
the required addresses. Addresses that are not configured yet contain the placeholder ``-``. They are entered with the
feature "Value" or in the properties, or chosen from the list of the backend with the magnifier.
Addresses a widget does not work without are marked as required and cannot be removed.

If the configuration mostly uses openHAB items, new addresses get the data types of openHAB, otherwise those of KNX.

"For experts" → "Other element" offers all elements that the schema allows at this place.

Editing elements
----------------

Elements are dragged with the mouse to another place. The selected element has a handle for that in its upper left corner.
Elements that cannot be operated can also be dragged at any other position. A green line shows where the element is dropped. If
that place is not allowed, the mouse pointer shows it.

In a widget pair (``cv-widget-pair``) the first click selects the pair, a second click one of the two widgets in it.
:kbd:`Esc` selects the pair again. The two widgets can only be swapped with each other, but not deleted or copied on
their own, because a widget pair always contains exactly two widgets. "Replace..." exchanges a widget for another kind
of widget, e.g. a switch for a status display.

Dynamic content (:ref:`cv-dynamic <tile-dynamic>`) shows copies of other groups. A click on them selects the dynamic
content. Its properties define which group is shown for which value. "Edit the original" leads to the group that is
copied. If nothing is shown for the current value, the preview contains a placeholder.

Elements that are currently hidden by the value of an address are shown half transparent in the preview, so that they can
still be selected.

The size of a widget is changed with the handle at its lower right corner. While dragging, the widget snaps to the next
allowed size, e.g. ``2x1``. The same sizes can also be chosen in the properties under "Advanced". In a widget pair only sizes up to one
row high are allowed, because the two widgets are shown below each other.

The toolbar, the context menu (right mouse button) and the keyboard offer these actions:

Edit (:kbd:`Enter`)
    Shows the settings of the element and puts the cursor in the first field. The fastest way is the round button with the
    pencil at the upper right corner of the selected element.

Replace...
    Only for the widgets in a widget pair. Opens the list of the templates that are allowed at this place. The new
    widget gets the title of the old one, all other settings like addresses come from the template. The button is also
    shown next to each of the two widgets in the properties of the widget pair.

Duplicate (:kbd:`Ctrl+D`)
    Adds a copy after the element. IDs are made unique.

Delete (:kbd:`Del`)
    Deletes the element. The last page of a configuration cannot be deleted.

Cut, Copy, Paste (:kbd:`Ctrl+X`, :kbd:`Ctrl+C`, :kbd:`Ctrl+V`)
    A copied element can be pasted several times at the selected place.

.. _visual-editor-operate:

Operating widgets
-----------------

Shortly after it has been selected, a widget can be operated in the preview if it sends values or opens a popup. All other
widgets stay locked. The toolbar defines what happens with the values:

Test
    The values are not sent. Below the widget it is shown which value would be sent to which address, followed by the
    value in the form the backend receives in parentheses. As there is no answer of the backend, the displayed state of
    the widget does not change permanently. This mode is always active after a file has been opened.

Live
    The values are really sent to the backend and shown as well. The frame of the widget is orange in this mode.

.. figure:: _static/visual-editor-operate.webp
    :alt: Selected switch with the value that would be sent
    :align: center

    A switch in the test mode.

An open popup is closed with :kbd:`Esc` or a click next to it. Links are not opened in the editor.

.. _visual-editor-source:

Source code of an element
-------------------------

The tab "Source code" in the properties edits the XML of the selected element directly, e.g. for settings the form
does not offer. As soon as nothing is typed for a moment, the XML is checked against the schema of the configuration
and, if it is valid, applied and shown in the preview. Every applied change can be undone. Like in the text editor, :kbd:`Ctrl+Space`
suggests the elements, attributes and values that are allowed at this place.

.. figure:: _static/visual-editor-source.webp
    :alt: Tab source code with the XML of a selected shutter
    :align: center

    The source code of a shutter.

Invalid XML is not applied. The errors are marked in the source code and described below the editor. As long as they
are not fixed, neither the form can be shown nor another element can be selected. The name of the element cannot be
changed in the source code.

Errors the element already has are marked as soon as the source code is shown. They do not prevent leaving the source
code, but changes are only applied when they are fixed.

.. _visual-editor-settings:

Settings of the visu
--------------------

"Settings of the visu" in the toolbar shows everything that does not belong to a single widget and is found in the
section ``cv-meta`` or at the element ``config`` of the config file. A click on an entry opens its settings, the arrow next to the title leads back to
the list.

.. figure:: _static/visual-editor-settings.webp
    :alt: List of the settings with a backend, two mappings and a styling
    :align: center

    The settings of the visu.

Backends
    Connections to the smart home, see :ref:`tile-element-backend`. The form shows the settings the chosen type needs,
    all others are found under "Advanced".

Mappings
    Show a text or an icon instead of a value, see :ref:`tile-element-mapping`.

Stylings
    Change the color of a widget depending on its value, see :ref:`tile-element-styling`.

Look
    The color scheme of the visu.

More settings
    :ref:`Notifications <tile-element-state-notification>`, :doc:`screen savers and burn-in protection
    <screensavers>`, :ref:`CSS rules <tile-element-style>` and :ref:`additional files <tile-element-loader>`. An
    additional file is chosen from the media folder or uploaded to it. The list contains the files that fit to the
    selected type (``.css``, ``.js`` or ``.xml`` for templates).

Mappings and stylings are edited as a table. "Add" extends the table by a single value, a range of values, an entry for
"No value" or for "All other values". A range without an end applies to all values from its start on. In a mapping there
is a button next to each text that chooses an icon instead, in a styling there is the list of available colors. With
"Formula" the result is calculated with JavaScript.

.. figure:: _static/visual-editor-mapping.webp
    :alt: Mapping with a value, a range of values and an entry for all other values
    :align: center

    A mapping with a range of values.

Below the table is shown in how many places the entry is used. In a widget the mapping and styling are chosen in the
properties under "Advanced". "Create new..." in this selection creates a new mapping or styling and uses it in the widget
at once. The pencil next to it edits the selected one. In both cases the arrow next to the title leads back to the widget.
When a backend, a mapping or a styling gets another name, it is adapted everywhere it is
used. Entries that are still used are only deleted after a confirmation.

Title bars, popups and tiles
----------------------------

Elements inside of other elements are selected and edited in the preview, too:

Title bar of a group
    Buttons and values in the title bar (``summary``) are clicked directly, a click next to them selects the group. If the
    title bar of the group has no elements yet, the first one is added with "Add" → "Value in the title bar".

Popup
    A popup is opened by a click on the selected widget. "Edit the popup" above the popup makes its content editable.
    Alternatively the popup is selected with the pencil in the properties of the widget. It stays open as long as it is
    edited, and new elements are added to it. A click next to the popup closes it.

Custom widgets and tiles
    In a ``cv-widget`` the first click selects the whole widget, a second click the element in it that has been clicked,
    e.g. a button or a text.

Lists
    The first click selects the list, a second click the entry that has been clicked. It can then be operated, deleted and
    moved inside of the list with the mouse. This applies to entries that are defined with ``cv-data`` in the
    configuration, not to lists that get their data e.g. from a script or the backend.

Elements that are not visible on their own in the preview, e.g. the datasets of a chart, are
found in the properties of the element they belong to and are opened there with the pencil. "Add element" adds more of
them. The arrow next to the title or :kbd:`Esc` in the preview leads back to the surrounding element.

If there are several elements of the same kind, e.g. several datasets, their order is changed with the arrows next to
their name. The entries of a list are also shown directly in the properties of the list. If they are sorted automatically
(``sort-by``), the sorting is switched off with "Use own order" first.

For an entry of a list (``cv-data``) the form shows all values that are used in the template of the list or in other
entries, e.g. ``label`` for the placeholder ``${label}``. More values are added with their name, an emptied field removes
the value. Values the template uses as address are chosen from the list of the backend with the magnifier, like in
widgets.

Header, footer and menu
-----------------------

Everything the visu shows around the pages is edited like the content of a page: the header (``header``), the footer
(``footer``), sidebars (``aside``) and the widgets, groups and menus in them. A click on a free spot selects the whole
area.

An area that does not exist yet is added with "Add" → "Around the pages", e.g. with "Header", "Header with menu" or
"Footer with menu". "Menu" and "Path to the current page" are added to the header or footer, even if something else is
selected at that moment. Widgets in the header and footer are always part of a group, it is created
automatically for the first widget. The template "Small status display" needs little space. The properties of an area also
offer the templates with "Add".

A click on an entry of the menu shows the page and selects it, so that its name and icon can be changed. Another click on
the same entry selects the menu itself. Its properties contain e.g. the appearance and whether the names of the pages are
shown. If a menu has entries of its own instead of the pages, they are also listed in the properties of the menu.

Pages
-----

The "Pages" menu refers to the page that is currently shown:

New page, New sub page
    Adds an empty page after the current page or as its sub page. If the visu has no menu to open the pages yet, the
    properties of the page offer "Add menu".

Name and settings
    Shows the name, icon and further settings of the page.

Duplicate page
    Adds a copy of the page with all of its content.

Move up, Move down
    Changes the order of the pages in the menu of the visu. The first page is shown at start.

Make sub page of the previous page, Move one level up
    Moves the page in the hierarchy of the menu.

Delete page
    Deletes the page with all of its content after a confirmation.

Device widths
-------------

The three buttons on the very right of the toolbar show the preview in full width, in the width of a tablet or of a
mobile phone. The visu adapts its layout in the same way as on that device.

.. figure:: _static/visual-editor-mobile.webp
    :alt: Preview in the width of a mobile phone
    :align: center

    Preview in the width of a mobile phone.

Limitations
-----------

* Only the tile structure is supported.
* Custom widgets from ``cv-meta`` and custom tiles are shown, moved, copied and deleted, but their content is changed
  as XML with "Edit".
* Translations (``cv-translations``) are not shown in the settings of the visu.
* When the ID of a page is changed, references to this page have to be adapted manually.
* On touch devices new elements are added by tapping, dragging from the list of templates is not possible there.
