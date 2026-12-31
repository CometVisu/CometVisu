.. _tile-element-style:

.. spelling:word-list::

    Komponentenelement

CSS-Style
=========

Beschreibung
------------

Das Style-Element ermöglicht die direkte Einbettung von CSS-Regeln.
So lassen sich auf einfache Weise z.B. die über CSS-Variable definierten
Farben manipulieren und die UI mit nur wenigen Zeilen auf die persönlichen
Bedürfnisse anzupassen.

.. code:: xml

    <cv-meta>
        <style>
            :root {
                --primaryColor: #4869aa;
            }
        </style>
    </cv-meta>


Das ``<style>``-Element ist ein Standard `HTML-Style Element <https://developer.mozilla.org/en-US/docs/Web/HTML/Element/style>`_.
Um zu sehen welche Variablen das Tile-Design benutzt und welche Auswirkungen es hat, wenn man diese ändert, empfiehlt
es sich die Entwicklertools des Browsers zu öffnen und dort mit den Werte zu spielen.

Komponenten, die eine Zahl anzeigen, stellen ihren aktuellen Wert als CSS-Custom-Properties am Komponentenelement bereit:
``--cv-value`` (die Zahl), ``--cv-min`` und ``--cv-max`` (der Wertebereich, sofern die Komponente einen hat) sowie
``--cv-value-fraction`` (der auf ``0`` bis ``1`` normierte Wert innerhalb des Bereichs).
Damit kann das Styling einer Komponente von ihrem aktuellen Wert abhängen.

.. code:: xml

    <cv-meta>
        <style>
            /* Einen Spinner umso undurchsichtiger darstellen, je weiter sein Wert im Wertebereich liegt */
            cv-spinner {
                opacity: calc(0.4 + var(--cv-value-fraction, 0) * 0.6);
            }
        </style>
    </cv-meta>
