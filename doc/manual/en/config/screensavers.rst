.. _xml-format_screensaver:

Screen savers
=============

Description
-----------

Screen savers are configured in the meta section. The ``<screensaver>``
elements are placed in ``<meta>`` in the Pure structure and in
``<cv-meta>`` in the Tile structure. Each screen saver can have its own
idle delay and time window.

.. code-block:: xml

    <meta>
        <screensaver name="clock" priority="20" delay="30"/>
        <screensaver name="black" priority="10" delay="300"/>
        <screensaver name="fireworks" priority="0" delay="0"
                     from="01-01T00:00" to="01-01T00:05"
                     message="Happy New Year"/>
    </meta>

In this example, the clock appears after 30 seconds of inactivity. After
five minutes, the black screen takes over. At midnight on New Year's Eve,
the fireworks start immediately for up to five minutes. CometVisu displays
the eligible entry with the lowest ``priority`` number. A tap, click, or key press dismisses
the screen saver.

Allowed attributes
------------------

.. parameter-information:: screensaver

Time windows use the client's local time. With ``delay="0"``, a screen saver
can start as soon as its time window opens.

The ``whitelist`` and ``blacklist`` attributes restrict an entry to particular
clients. The lists contain comma-separated client IDs or patterns with ``*``
and ``?``. If a whitelist is present, the ID must match an entry in it.
A match in the blacklist excludes the client. The ID is set with
:ref:`clientID <urlClientID>`.

Available screen savers
-----------------------

Clock (``clock``)
^^^^^^^^^^^^^^^^^

Clock, date and the addresses from ``values``. The display drifts slowly
around the screen and stays centered when the browser requests reduced motion.

Black screen (``black``)
^^^^^^^^^^^^^^^^^^^^^^^^

A plain black screen.

Slideshow (``slideshow``)
^^^^^^^^^^^^^^^^^^^^^^^^^

The slideshow displays images from a directory or a list of files. The
following keys are supported in ``options``.

- ``directory`` specifies the image directory.
- ``manifest`` specifies the file listing the images. The default is ``slides.json``.
- ``images`` specifies the image files directly instead of using a directory.
  The entries are separated by commas or spaces.
- ``delay`` sets the display time per image in seconds. The default is ``10``.
- ``transition`` controls the transition. ``soft`` crossfades (default), while
  ``hard`` switches directly to the next image.
- ``shuffle`` sets the order. The default ``true`` shuffles the images.
  With ``false``, the original order is used.

Snowfall (``snowfall``)
^^^^^^^^^^^^^^^^^^^^^^^

Snow falls over the dimmed visu and settles on visible ledges, such as
the tops of tiles and widgets. Some flakes drift past a ledge and reach
lower surfaces. Snow builds up gradually, with deeper drifts at corners. Full drifts
occasionally shed a clump, with at least 12 seconds between spontaneous
releases. Each clump settles whole or sweeps away the snow directly
in its path and keeps falling. When the browser requests
reduced motion, CometVisu shows settled snow without falling flakes. Designs can set
``--cv-screensaver-snowfall-tint`` to change the dimming.

.. figure:: _static/screensaver-snowfall.png
    :align: center
    :alt: The live visu with falling snow and drifts on top of tiles

    Snowfall with snow accumulating on the tile edges.

Fireworks (``fireworks``)
^^^^^^^^^^^^^^^^^^^^^^^^^

Rockets launch over the dimmed visu. Each burst briefly lights up the
content behind it. Use ``countdown=true`` for a 10-second countdown or set
a duration in seconds, for example ``countdown=5``. The countdown starts
when the screen saver opens. Omit it to launch immediately. An optional
``message`` appears when the fireworks begin.

For example, ``message="Happy Birthday John" options="countdown=true"``
shows the greeting after the countdown. Designs can style
``.cv-screensaver-fireworks-message`` directly or set the CSS variables
``--cv-screensaver-fireworks-font``, ``--cv-screensaver-fireworks-size``,
``--cv-screensaver-fireworks-color`` and ``--cv-screensaver-fireworks-weight``.
When the browser requests reduced motion, CometVisu shows the dimmed visu
and the configured text with a static background.

Storm (``scary``)
^^^^^^^^^^^^^^^^^

A nighttime storm over the live visu. Forked lightning often appears near
the sides and sometimes hits a widget. Strong strikes make widgets look
as though they break and fall. They reappear after the storm moves on,
or as soon as the screen saver closes.

Set ``jack-o-lantern=true`` in ``options`` to place small, lit pumpkins on
visible widgets and other ledges. Each lantern casts a warm, flickering
light on the visu around it. Set ``spider=true`` for a foreground
spider. It chooses an upper corner at random, anchors its web to both
screen edges, and weaves inward between the spokes. It then walks the
web, rests, and occasionally descends on a silk thread. The two options
work independently. When the browser
requests reduced motion, the scene is static.

Start button
------------

With ``button="true"``, a start button appears on the right of the breadcrumb
bar if this entry has the highest priority among entries allowed by their
time window, client filters, and bus enable state. The button skips the idle delay.
In Tile layouts without breadcrumbs, the button appears on the right of
the header if one is present.

For example, the following entry makes the button available on Halloween
when ``scary`` has the highest priority among eligible entries. The dates
use the client's local time.

.. code-block:: xml

    <screensaver name="scary" priority="0" delay="60" button="true"
                 from="10-31T00:00" to="11-01T00:00"
                 options="jack-o-lantern=true;spider=true"/>

Bus control
-----------

An ``enable`` address makes the entry eligible while the bus value is ON.
Until an ON value is known, the entry is disabled. An OFF update also
stops that entry if it is running. For example, bus logic can enable
Snowfall only when it is cold outside. A ``trigger`` address starts the
entry immediately on an ON update. The trigger skips the idle delay.
The time window, client filters, and bus enable state still apply.

Both functions require readable :ref:`addresses <address>`. CometVisu
decodes the value with ``transform`` and accepts ``1``, ``true``, and ``ON``
as ON. The address uses the default backend unless you set ``backend``.

In the Pure structure, the ``variant`` attribute of ``<address>`` selects the function.

.. code-block:: xml

    <screensaver name="snowfall" delay="60" button="true">
        <address variant="enable" transform="DPT:1.001" mode="read">1/2/3</address>
        <address variant="trigger" transform="DPT:1.001" mode="read">1/2/4</address>
    </screensaver>

In the Tile structure, the ``target`` attribute of ``<cv-address>`` selects the function.

.. code-block:: xml

    <screensaver name="snowfall" delay="60" button="true">
        <cv-address target="enable" transform="DPT:1.001" mode="read">1/2/3</cv-address>
        <cv-address target="trigger" transform="DPT:1.001" mode="read">1/2/4</cv-address>
    </screensaver>

Blending and design adjustments
-------------------------------

Screen savers fade in by default. Designs can use the ``.cv-screensaver-*``
classes and the ``data-screensaver="<name>"`` attribute in the light DOM. For the clock, for example, a design can set the font with
``--cv-screensaver-time-font`` / ``--cv-screensaver-font-family`` and the size
with ``--cv-screensaver-time-size``. The blend duration is controlled by
``--cv-screensaver-blend-duration``. Designs can register additional screen
savers through ``cv.ui.screensaver.Manager.getInstance().registerScreenSaver()``.

The :ref:`screensaver URL parameter <screensaver>` can be used to turn all
configured screen savers on or off for testing. The ``screensave_time`` and
``screensave_page`` options and the timeout plugin are separate settings.

.. _xml-format_burn-in:

Burn-in protection
------------------

Add a separate ``<burn-in>`` entry in the same meta section to enable
pixel shifting. ``enabled`` defaults to ``true`` when the entry is present.
The ``interval`` defaults to 300 seconds, and each step moves one CSS pixel.
The ``radius`` defaults to 4 pixels and sets both the border width on each
side and the maximum offset. With the default ``target="body"``, the
header, footer, and scroll areas move together. A custom CSS selector
shifts only the selected element and leaves the viewport size unchanged.
``respect-reduced-motion`` defaults to ``true``. Pixel shifting is suspended
while a screen saver is visible.

With the default target, a black border provides room for the Visu to move.
If the operating system's accessibility setting to reduce motion is enabled
and the browser reports it to the Visu through ``prefers-reduced-motion``,
the offset returns to zero and the black border is removed. On macOS, the
setting is called Reduce motion in
`Accessibility settings <https://support.apple.com/guide/mac-help/mchlc03f57a1/mac>`_.

Burn-in protection is configured in ``<meta>`` in the Pure structure and
in ``<cv-meta>`` in the Tile structure.

.. code-block:: xml

    <meta>
        <burn-in interval="300" radius="4" whitelist="panel-*"/>
    </meta>

The same client lists apply to burn-in protection. For example,
``whitelist="panel-*"`` restricts it to clients whose IDs begin with
``panel-``. The :ref:`burn_in URL parameter <burn-in-url>` can be used for testing.
