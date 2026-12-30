.. _tile-element-style:

CSS-Style
=========

Description
-----------

The style element allows the direct embedding of CSS rules.
This makes it easy to manipulate the UI with just a few lines to suit personal needs.

.. code:: xml

    <cv-meta>
        <style>
            :root {
                --primaryColor: #4869aa;
            }
        </style>
    </cv-meta>

The ``<style>`` element is a standard `HTML style element <https://developer.mozilla.org/en-US/docs/Web/HTML/Element/style>`_.
To see which variables the tile design uses and what effects it has when you change them, it is recommended to open
the browser's developer tools and play with the values there.

Components that show a number provide their current value as CSS custom properties on the component element:
``--cv-value`` (the number), ``--cv-min`` and ``--cv-max`` (the value range, when the component has one) and
``--cv-value-fraction`` (the value scaled to ``0`` to ``1`` inside the range).
With these properties the styles of a component can depend on its current value.

.. code:: xml

    <cv-meta>
        <style>
            /* Let a spinner become more opaque the further its value is inside its range */
            cv-spinner {
                opacity: calc(0.4 + var(--cv-value-fraction, 0) * 0.6);
            }
        </style>
    </cv-meta>
