# Alpine — pure structure

Alpine-lodge design for the CometVisu `pure` structure: matte travertine,
editorial serif headings, timber/copper accents and a soft hearth glow.

## Usage

- Structure: `pure`
- Light/dark theme: follows the system setting or the configured theme; dark when nothing is specified

```text
/?config=demo&design=alpine
```

## Tokens

| Token                     | Purpose                  |
| ------------------------- | ------------------------ |
| `--alpine-paper`          | Main background          |
| `--alpine-paper-deep`     | Lower background         |
| `--alpine-ivory`          | Card surface             |
| `--alpine-ink`            | Primary text             |
| `--alpine-muted`          | Secondary text           |
| `--alpine-dim`            | Disabled / subdued text  |
| `--alpine-surface`        | Translucent card surface |
| `--alpine-surface-strong` | Opaque card surface      |
| `--alpine-line`           | Default border           |
| `--alpine-line-strong`    | Emphasised border        |
| `--alpine-copper`         | Copper accent            |
| `--alpine-ember`          | Error / urgent state     |
| `--alpine-forest`         | Forest green             |
| `--alpine-loden`          | Loden green              |
| `--alpine-moss`           | Muted moss               |
| `--alpine-brass`          | Brass accent             |
| `--alpine-timber`         | Timber accent            |
| `--alpine-radius`         | Card radius              |
| `--alpine-shadow`         | Card shadow              |

The `[data-theme='dark']` block overrides the same tokens for the forest-night
variant.

## Flavours

Classic flavours are mapped to the Alpine palette:

| Class               | Accent   |
| ------------------- | -------- |
| `flavour_antimony`  | Slate    |
| `flavour_boron`     | Loden    |
| `flavour_lithium`   | Ember    |
| `flavour_potassium` | Burgundy |
| `flavour_sodium`    | Brass    |
| `flavour_black`     | Spruce   |
| `flavour_white`     | Snow     |

Design-specific names are also available:

`flavour_spruce`, `flavour_snow`, `flavour_slate`, `flavour_loden`,
`flavour_ember`, `flavour_burgundy`, `flavour_brass`.

## Predefined colours

The 18 predefined CometVisu colours (`.red`, `.white`, `.cyan`, …) are mapped
to the Alpine palette through `--cv-color`, with matching pressed fills and
contrast text.

## Assets

- Display font: Cormorant Garamond (`../../shared/fonts/cormorant-garamond/CormorantGaramond-Variable.ttf`, OFL)
- Text font: Plus Jakarta Sans (`../../shared/fonts/plus-jakarta-sans/PlusJakartaSans-Variable.ttf`, OFL)
- Icons: KNX-UF from the `pure` base design
- No remote font or image URLs

## Plugin and chart tokens

The shared plugin/chart contract (`--cv-plugin-*`, `--cv-chart-*`) from
`designs/designglobals.css` is driven by these source tokens:

- surfaces/text aliases: `--primaryText`, `--secondaryText`, `--buttonBackground`,
  `--tileBackground`, `--borderColor`, `--primaryColor` (mapped to the `--cv-*` tokens)
- series: `--chart-series-1` … `--chart-series-5`
- chart surfaces: `--chart-grid-color`, `--chart-background`, `--chart-label-color`,
  `--chart-legend-background`, `--chart-legend-border`, `--tooltip-background`,
  `--tooltip-border`, `--tooltip-text`
- gauge: `--gaugeSurface`, `--gaugeValueColor`, `--gaugePointerColor`

## Screen savers and ambient standby

The built-in screen savers (`clock`, `black`, `slideshow`, `video`, `snowfall`,
`fireworks`, `scary`) are themed through the `--cv-screensaver-*` tokens
(documented on the design manual page). Burn-in protection is design-agnostic
(configured via `<burn-in>` / `<cv-burn-in>`). The optimistic state hooks (`data-pending`, `data-error`,
`data-moving`) and the `data-input`/`data-kiosk` device hooks are styled in
`basic.css`.

## Design lifecycle

`design_setup.js` uses the documented `cv.ui.DesignLifecycle` hooks
(`onDesignInit`, `onResize`, `onPageChange`).

## Known limitations

- Pure flavour support is class-based; tile designs do not expose flavours.
- The dark theme is applied by the `themetoggle` widget and stored in
  `localStorage`.
