.. _xml-format_screensaver:

Screen savers
=============

Description
-----------

Screen savers are configured in the meta section. The ``<screensaver>``
elements go in ``<meta>`` in the Pure structure. In the Tile structure,
use ``<cv-screensaver>`` in ``<cv-meta>``. Each screen saver can have its own
idle delay and time window.

.. code-block:: xml

    <meta>
        <screensaver name="clock" priority="20" delay="30"/>
        <screensaver name="black" priority="10" delay="300"/>
        <screensaver name="fireworks" priority="0" delay="0"
                     from="01-01T00:00" to="01-01T00:05"
                     message="Happy New Year"/>
    </meta>

.. code-block:: xml

    <cv-meta>
        <cv-screensaver name="clock" priority="20" delay="30"/>
        <cv-screensaver name="black" priority="10" delay="300"/>
        <cv-screensaver name="fireworks" priority="0" delay="0"
                     from="01-01T00:00" to="01-01T00:05"
                     message="Happy New Year"/>
    </cv-meta>

In this example, the clock appears after 30 seconds of inactivity. After
five minutes, the black screen takes over. At midnight on New Year's Eve,
the fireworks start immediately for up to five minutes. CometVisu displays
the eligible entry with the lowest ``priority`` number. A tap, click, or key press dismisses
the screen saver.

Allowed attributes
------------------

.. parameter-information:: screensaver

Time windows use the client's local time. A window is written as
``MM-DDTHH:mm`` (yearly), ``YYYY-MM-DDTHH:mm`` (a specific date), or
``HH:mm`` (daily). The ``from`` time starts the entry once; while the window
is open, the ``delay`` controls when it reappears after it was dismissed.
A ``delay`` of ``0`` (the default for an entry with a time window) shows the
entry as soon as it is eligible; after a dismissal the default idle time of
45 seconds applies. Without a time window, ``delay="0"`` shows the entry
immediately and the same idle time applies after a dismissal.

The ``whitelist`` and ``blacklist`` attributes restrict an entry to particular
clients. The lists contain comma-separated client IDs or patterns with ``*``
and ``?``. If a whitelist is present, the ID must match an entry in it.
A match in the blacklist excludes the client. The ID is set with
:ref:`clientID <urlClientID>`.

The ``darken`` attribute dims the whole screen for every screen saver. Its
value is a percentage from ``0`` to ``100``: ``darken=50`` overlays black at
50 percent, so the display shows at half brightness. ``0`` disables it.

The ``countdown`` attribute starts a countdown before a time window opens, for
entries with ``from``/``to``. ``countdown="true"`` counts down ten seconds; a
number such as ``countdown="15"`` sets the length in seconds. The screen saver
appears exactly when the window opens. Idle, manual, and button activation
start the screen saver immediately without a countdown.

.. code-block:: xml

    <screensaver name="fireworks" priority="0" delay="0" button="true"
                 from="01-01T00:00" to="01-01T00:05" countdown="true"/>

Available screen savers
-----------------------

The appearance of the screen savers (colours, fonts, spacing) comes from the
active design. Design-specific details are documented on the design page, for
example :doc:`Ocean <designs/ocean>` or :doc:`Alpine <designs/alpine>`.

Black screen (``black``)
^^^^^^^^^^^^^^^^^^^^^^^^

The display goes completely black until the next interaction.

.. figure:: _static/screensaver-black.png
    :align: center
    :alt: Completely black display

Clock (``clock``)
^^^^^^^^^^^^^^^^^

A clock keeps the time in view while the Visu is idle. The time and date
drift slowly across the screen. Live readings such as the outside temperature can be
added with ``values``.

.. figure:: _static/screensaver-clock.png
    :align: center
    :alt: Time and date on a dark background

The following example shows two KNX temperature readings below the clock.
The placeholders in ``values`` are replaced by readings from the named
addresses. ``transform="DPT:9.001"`` decodes the temperatures, ``°C`` supplies
the unit, and ``&#10;`` starts a new line.

In the Pure structure, ``variant`` names each reading.

.. code-block:: xml

    <screensaver name="clock" delay="30" values="Outside: ${outside} °C&#10;Inside: ${inside} °C">
        <address variant="outside" transform="DPT:9.001" mode="read">1/2/3</address>
        <address variant="inside" transform="DPT:9.001" mode="read">1/2/4</address>
    </screensaver>

In the Tile structure, ``target`` names each reading.

.. code-block:: xml

    <cv-screensaver name="clock" delay="30" values="Outside: ${outside} °C&#10;Inside: ${inside} °C">
        <cv-address target="outside" transform="DPT:9.001" mode="read">1/2/3</cv-address>
        <cv-address target="inside" transform="DPT:9.001" mode="read">1/2/4</cv-address>
    </cv-screensaver>

If ``values`` is omitted, the readings appear with their names. A reading
stays blank until its first update. Use ``backend`` on an address to select
a different backend.

The clock uses the date, time and time zone of the device running the Visu.
The browser language controls the format. For example, US English displays
``08:15 PM`` and “Thursday, December 31, 2026”. The clock displays hours
and minutes and includes the weekday in the date. XML offers no option
to change the format or hide the date.

Fireworks (``fireworks``)
^^^^^^^^^^^^^^^^^^^^^^^^^

Rockets rise and bursts of colour briefly light up the Visu. A greeting can
mark the occasion, from New Year’s Eve to a birthday.

.. figure:: _static/screensaver-fireworks.png
    :align: center
    :alt: Colourful fireworks over the Visu with a New Year greeting

The text from ``message`` appears when the fireworks begin. Its appearance
can be customized in the design. To count down to a time window before the
fireworks start, use the ``countdown`` attribute described above.

.. code-block:: xml

    <screensaver name="fireworks" message="Happy New Year!"/>

Storm (``scary``)
^^^^^^^^^^^^^^^^^

Night falls across the Visu and lightning flashes across the screen.
For Halloween, glowing pumpkins and a spider at work in its web can join
the scene.

.. figure:: _static/screensaver-scary.png
    :align: center
    :alt: Lightning over the darkened Visu with glowing pumpkins and a spider web

In ``options``, ``jack-o-lantern=true`` adds the pumpkins and
``spider=true`` adds the spider. Either option can be used on its own.

Slideshow (``slideshow``)
^^^^^^^^^^^^^^^^^^^^^^^^^

The Visu becomes a picture frame for favorite photos. The images can
fade gently into one another or change at once.

.. code-block:: xml

    <screensaver name="slideshow" delay="60"
        options="images=https://picsum.photos/{width}/{height};interval=15"/>

.. figure:: _static/screensaver-slideshow.png
    :align: center
    :alt: Yosemite Valley displayed in the slideshow

    Photo by Ted Wakabayashi (`Wikimedia Commons <https://commons.wikimedia.org/wiki/File:Tunnel_view,_Yosemite.jpg>`_).

Image sources
"""""""""""""

Use one of these source options in the screensaver's ``options`` attribute.

- ``images`` lists image URLs separated by commas or spaces. With one URL
  and a positive ``interval``, the Visu requests that URL again at each interval.
- ``directorySource`` selects a named folder from the Manager's
  :doc:`hidden-config`, including images in its subfolders.
- ``listUrl`` points to a text list with one image URL per line or a JSON list
  with an array of image URLs.

For a folder source, set ``path`` to an absolute server path in the hidden
configuration. Set ``subdirectory`` to a relative path to use only part of
that folder. Use ``{clientID}`` to insert the :ref:`client ID <urlClientID>`.
In this example, a Visu opened with ``?clientID=kitchen`` uses
``/srv/slides/rooms/kitchen``.

.. code-block:: json

    {
        "slideshow.directories": {
            "roomPhotos": {
                "path": "/srv/slides",
                "subdirectory": "rooms/{clientID}"
            }
        }
    }

.. code-block:: xml

    <screensaver name="slideshow" options="directorySource=roomPhotos;shuffle=false"/>

Folder sources accept JPEG, JPEG XL, PNG, GIF, WebP, BMP and AVIF
(PHP 8.2 or newer for AVIF). The browser must support the image format.
Use folders whose contents may be viewed by any Visu client. A client
can choose its own ID.

URL sources
"""""""""""

Set ``listUrl`` to the URL of a text or JSON list. Blank lines in a text
list are skipped. A JSON list can be an array or an object with an
``images`` array. Relative image URLs resolve against the list URL.
To use an existing ``slides.json``, set ``listUrl`` to that file's URL.

An administrator can upload a PHP script using the Manager and use its URL
as the source. A source on another origin must allow cross-origin requests
(CORS).

All slideshow URLs, including entries in text and JSON lists, can use
``{width}`` and ``{height}`` for the browser viewport size in CSS pixels
and ``{clientID}`` for the :ref:`client ID <urlClientID>`. When no client ID
is set, ``{clientID}`` becomes an empty string.

.. code-block:: xml

    <screensaver name="slideshow"
        options="listUrl=resource/config/slides.php?clientID={clientID};paginate=true;shuffle=false"/>

With ``paginate=true``, the Visu requests the list again from the same
``listUrl`` after showing every image in the current list. The source can
return a different list each time. With ``paginate=false`` (the default),
the Visu loads the list once per activation and repeats it.

For a URL that returns an image and can serve a different image on each
request, set ``images`` to that URL and specify an ``interval``.

.. code-block:: xml

    <screensaver name="slideshow"
        options="images=resource/config/next-slide.php?w={width}&amp;h={height}&amp;clientID={clientID};interval=15"/>

Display options
"""""""""""""""

- ``interval`` sets the time in seconds between slide changes for all
  sources. The default is ``10``. The screensaver's ``delay`` attribute sets
  the time until it appears. ``delay`` inside ``options`` is an alias for
  ``interval``.
- ``transition`` controls the transition. ``soft`` fades between images
  (default), while ``hard`` switches directly to the next image.
- ``shuffle`` defaults to ``true`` and shuffles each list or page separately.
  Set it to ``false`` to display images in the order supplied by the source.

Snowfall (``snowfall``)
^^^^^^^^^^^^^^^^^^^^^^^

Snowflakes drift across the Visu. As the snow falls, a soft layer gathers
on the tiles and widgets.

.. figure:: _static/screensaver-snowfall.png
    :align: center
    :alt: Falling snow and a layer of snow along the tile edges

Video (``video``)
^^^^^^^^^^^^^^^^^

The Visu plays a live stream or video while the screensaver is active.
Set ``url`` in ``options`` to an embeddable YouTube video or a direct URL
for a video or stream the browser supports. Playback starts muted, and
the usual screensaver dismissal stops the video.

.. code-block:: xml

    <screensaver name="video" delay="60"
        options="url=https://www.youtube.com/watch?v=zY-ep8L9KGQ"/>

For a direct source, use a URL such as
``options="url=resource/config/media/video.mp4"``. Direct videos loop.
An HLS URL ending in ``.m3u8`` requires a browser with native HLS playback.

If the device is set to reduce motion in its accessibility settings,
some screen savers use less motion or show a still scene.

Additional screen savers can be added by extending CometVisu with a
standalone plugin. See :ref:`custom screen savers <custom_screen_savers>`.

Start button
------------

With ``button="true"``, a start button appears on the right of the breadcrumb
bar if this entry has the lowest ``priority`` number among entries allowed by their
time window, client filters, and bus enable state. The button skips the idle delay.
In Tile layouts without breadcrumbs, the button appears on the right of
the header if one is present.

For example, the following entry makes the button available on Halloween
when ``scary`` has the lowest ``priority`` number among eligible entries. The dates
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

    <cv-screensaver name="snowfall" delay="60" button="true">
        <cv-address target="enable" transform="DPT:1.001" mode="read">1/2/3</cv-address>
        <cv-address target="trigger" transform="DPT:1.001" mode="read">1/2/4</cv-address>
    </cv-screensaver>

The :ref:`screensaver URL parameter <screensaver>` can be used to turn all
configured screen savers on or off for testing. The ``screensave_time`` and
``screensave_page`` options and the timeout plugin are separate settings.

.. _xml-format_burn-in:

Burn-in protection
------------------

Add a burn-in protection entry in the same meta section to enable pixel
shifting. ``enabled`` defaults to ``true`` when the entry is present.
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

Use ``<burn-in>`` in ``<meta>`` in the Pure structure and ``<cv-burn-in>``
in ``<cv-meta>`` in the Tile structure.

.. code-block:: xml

    <meta>
        <burn-in interval="300" radius="4" whitelist="panel-*"/>
    </meta>

.. code-block:: xml

    <cv-meta>
        <cv-burn-in interval="300" radius="4" whitelist="panel-*"/>
    </cv-meta>

The same client lists apply to burn-in protection. For example,
``whitelist="panel-*"`` restricts it to clients whose IDs begin with
``panel-``. The :ref:`burn_in URL parameter <burn-in-url>` can be used for testing.
