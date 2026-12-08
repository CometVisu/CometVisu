:orphan:

.. warning::

   This page is temporary. It only exists to develop and debug the Ocean and
   Alpine designs and to provide the images for the automated screenshot
   generation. It will be removed before the design pull request is merged.

Ocean and Alpine designs
==========================

.. spelling:word-list::

    bathymetric
    Bento
    Flavours
    flavours
    Roboto

Ocean and Alpine are available for both CometVisu structures. Each structure
uses its own design folder because the rendering engines differ. Each design is
documented completely in its own chapter below.

Ocean
-------

Marine-instrument design with deep-water glass surfaces, cyan horizon lines,
bathymetric contours and a warm brass accent.

Usage
^^^^^

* Pure structure: ``design="ocean"``
* Tile structure: ``design="ocean"``
* Default theme: dark
* Light theme: ``themetoggle`` (pure) or the CometVisu theme control (tile)

Demo configurations:

* ``?config=demo&design=ocean``
* ``?config=demo-tile&design=ocean``

.. figure:: designs/_static/design-ocean-pure-light.webp
   :width: 100%
   :alt: Ocean design in the pure structure, light theme

   Ocean in the pure structure, light theme.

.. figure:: designs/_static/design-ocean-pure-dark.webp
   :width: 100%
   :alt: Ocean design in the pure structure, dark theme

   Ocean in the pure structure, dark theme.

.. figure:: designs/_static/design-ocean-tile-light.webp
   :width: 100%
   :alt: Ocean design in the tile structure, light theme

   Ocean in the tile structure, light theme.

.. figure:: designs/_static/design-ocean-tile-dark.webp
   :width: 100%
   :alt: Ocean design in the tile structure, dark theme

   Ocean in the tile structure, dark theme.

Device formats
^^^^^^^^^^^^^^

Ocean is laid out for wall panels (1920×1080 and 1280×800), tablets and
smartphones. On wall panels the pure structure uses a multi-column Bento grid
that fits without scrolling; the tile structure arranges its groups in two
columns.

.. figure:: designs/_static/design-ocean-pure-light-wall-1920.webp
   :width: 100%
   :alt: Ocean pure on a 1920×1080 wall panel, light theme

   Wall panel 1920×1080, light theme.

.. figure:: designs/_static/design-ocean-pure-dark-wall-1920.webp
   :width: 100%
   :alt: Ocean pure on a 1920×1080 wall panel, dark theme

   Wall panel 1920×1080, dark theme.

.. figure:: designs/_static/design-ocean-pure-light-wall-1280.webp
   :width: 100%
   :alt: Ocean pure on a 1280×800 wall panel, light theme

   Wall panel 1280×800, light theme.

.. figure:: designs/_static/design-ocean-pure-light-tablet.webp
   :width: 100%
   :alt: Ocean pure on a tablet, light theme

   Tablet, light theme.

.. figure:: designs/_static/design-ocean-pure-light-mobile.webp
   :width: 60%
   :alt: Ocean pure on a smartphone, light theme

   Smartphone, light theme.

.. figure:: designs/_static/design-ocean-tile-light-wall-1920.webp
   :width: 100%
   :alt: Ocean tile on a 1920×1080 wall panel, light theme

   Tile wall panel 1920×1080, light theme.

.. figure:: designs/_static/design-ocean-tile-light-wall-1280.webp
   :width: 100%
   :alt: Ocean tile on a 1280×800 wall panel, light theme

   Tile wall panel 1280×800, light theme.

Flavours
^^^^^^^^

The pure design supports the existing ``flavour`` attribute. Classic flavour
names are mapped to the Ocean palette, and design-specific names are
available as well.

Ocean flavours:

``flavour_abyss``, ``flavour_foam``, ``flavour_lagoon``, ``flavour_reef``,
``flavour_coral``, ``flavour_orchid``, ``flavour_beacon``

The demo configuration contains a ``Flavour Test`` page with all classic and
design-specific flavour examples.

Predefined colours
^^^^^^^^^^^^^^^^^^

The Ocean design maps the 18 predefined CometVisu colours (for example
``red``, ``cyan``, ``orange``) to its marine palette, including pressed states
and contrast text.

Assets
^^^^^^

* Fonts: Inter (``../../shared/fonts/inter/``) and JetBrains Mono (``../../shared/fonts/jetbrains-mono/``)
* Icons: KNX-UF from the pure base design
* No external font or image URLs

Limitations
^^^^^^^^^^^

* Flavours are only available in the pure structure.
* The tile structure inherits its layout from ``designs/tile/tile/basic``.

Alpine
------

Alpine-lodge design with travertine surfaces, editorial serif headings,
timber/copper accents and a soft hearth glow.

Usage
^^^^^

* Pure structure: ``design="alpine"``
* Tile structure: ``design="alpine"``
* Default theme: light in the pure structure, dark in the tile structure
* Dark/light switching: ``themetoggle`` (pure) or the CometVisu theme control (tile)

Demo configurations:

* ``?config=demo&design=alpine``
* ``?config=demo-tile&design=alpine``

.. figure:: designs/_static/design-alpine-pure-light.webp
   :width: 100%
   :alt: Alpine design in the pure structure, light theme

   Alpine in the pure structure, light theme.

.. figure:: designs/_static/design-alpine-pure-dark.webp
   :width: 100%
   :alt: Alpine design in the pure structure, dark theme

   Alpine in the pure structure, dark theme.

.. figure:: designs/_static/design-alpine-tile-light.webp
   :width: 100%
   :alt: Alpine design in the tile structure, light theme

   Alpine in the tile structure, light theme.

.. figure:: designs/_static/design-alpine-tile-dark.webp
   :width: 100%
   :alt: Alpine design in the tile structure, dark theme

   Alpine in the tile structure, dark theme.

Device formats
^^^^^^^^^^^^^^

Alpine is also laid out for wall panels (1920×1080 and 1280×800), tablets and
smartphones. The compact wall-panel Bento grid fits without scrolling.

.. figure:: designs/_static/design-alpine-pure-light-wall-1920.webp
   :width: 100%
   :alt: Alpine pure on a 1920×1080 wall panel, light theme

   Wall panel 1920×1080, light theme.

.. figure:: designs/_static/design-alpine-pure-dark-wall-1920.webp
   :width: 100%
   :alt: Alpine pure on a 1920×1080 wall panel, dark theme

   Wall panel 1920×1080, dark theme.

.. figure:: designs/_static/design-alpine-pure-light-wall-1280.webp
   :width: 100%
   :alt: Alpine pure on a 1280×800 wall panel, light theme

   Wall panel 1280×800, light theme.

.. figure:: designs/_static/design-alpine-pure-light-tablet.webp
   :width: 100%
   :alt: Alpine pure on a tablet, light theme

   Tablet, light theme.

.. figure:: designs/_static/design-alpine-pure-light-mobile.webp
   :width: 60%
   :alt: Alpine pure on a smartphone, light theme

   Smartphone, light theme.

.. figure:: designs/_static/design-alpine-tile-light-wall-1920.webp
   :width: 100%
   :alt: Alpine tile on a 1920×1080 wall panel, light theme

   Tile wall panel 1920×1080, light theme.

.. figure:: designs/_static/design-alpine-tile-light-wall-1280.webp
   :width: 100%
   :alt: Alpine tile on a 1280×800 wall panel, light theme

   Tile wall panel 1280×800, light theme.

Technical notes
^^^^^^^^^^^^^^^

The tile widgets are light-DOM custom elements. There is no Shadow DOM
encapsulation and no ``::part()`` limitation; every visible part can be styled
through the design CSS. Value-driven special renders (for example a pointer
dial in ``cv-rtc`` or a position-dependent shutter fill in ``cv-shutter``) only
need an additional CSS variable in the existing widget – no new widget is
required.

Flavours
^^^^^^^^

The pure design supports the existing ``flavour`` attribute. Classic flavour
names are mapped to the Alpine palette, and design-specific names are
available as well.

Alpine flavours:

``flavour_spruce``, ``flavour_snow``, ``flavour_slate``, ``flavour_loden``,
``flavour_ember``, ``flavour_burgundy``, ``flavour_brass``

The demo configuration contains a ``Flavour Test`` page with all classic and
design-specific flavour examples.

Predefined colours
^^^^^^^^^^^^^^^^^^

The Alpine design maps the 18 predefined CometVisu colours (for example
``red``, ``cyan``, ``orange``) to its lodge palette, including pressed states
and contrast text.

Assets
^^^^^^

* Display font: Cormorant Garamond (``../../shared/fonts/cormorant-garamond/CormorantGaramond-Variable.ttf``, OFL)
* Text font: Plus Jakarta Sans (``../../shared/fonts/plus-jakarta-sans/PlusJakartaSans-Variable.ttf``, OFL)
* Icons: KNX-UF in the pure structure, Remix Icon in the tile structure
* No external font or image URLs

Limitations
^^^^^^^^^^^

* Flavours are only available in the pure structure.
* The tile structure inherits its layout from ``designs/tile/tile/basic``.

Maintainer note
---------------

New designs must be registered in ``cv.Config.designStructureMap`` so that the
correct structure is loaded. Tokens, assets and known limitations are documented
in the README files of the design folders.