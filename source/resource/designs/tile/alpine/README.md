# Alpine — tile structure

Alpine-lodge design for the CometVisu `tile` structure. It inherits the
existing tile layout and supplies travertine surfaces, editorial serif
headings, timber/copper accents and local fonts.

## Usage

- Structure: `tile`
- Light/dark theme: follows the system setting or the configured theme; dark when nothing is specified

```text
/?config=demo-tile&design=alpine
```

## Tokens

| Token                    | Purpose                  |
| ------------------------ | ------------------------ |
| `--appBackground`        | Application background   |
| `--headerBackground`     | Header/footer background |
| `--tileBackground`       | Tile surface             |
| `--buttonBackground`     | Button surface           |
| `--primaryColor`         | Brass accent             |
| `--secondaryColor`       | Secondary text           |
| `--borderColor`          | Tile border              |
| `--primaryText`          | Primary text             |
| `--secondaryText`        | Secondary text           |
| `--disabledText`         | Disabled text            |
| `--chart-grid-color`     | Chart grid               |
| `--pvColor`              | PV series                |
| `--gridInjectColor`      | Grid injection           |
| `--gridConsumeColor`     | Grid consumption         |
| `--batteryInjectColor`   | Battery charging         |
| `--batteryConsumeColor`  | Battery discharging      |
| `--powerConsumeColor`    | Power consumption        |
| `--powerProductionColor` | Power production         |
| `--alpine-stone`         | Stone surface            |
| `--alpine-line`          | Brass border             |
| `--alpine-copper`        | Copper/brass accent      |
| `--alpine-loden`         | Loden accent             |
| `--alpine-timber`        | Timber accent            |
| `--alpine-ember`         | Heating arc (ember)      |
| `--alpine-glacier`       | Cooling arc (glacier)    |
| `--alpine-radius`        | Tile radius              |

The `[data-theme='light']` block overrides the same tokens for the daylight
variant.

## Message centre

The notification centre, severity badges, toasts and popup notifications use
`--cv-msg-*` tokens derived from the lodge palette.

## Assets

- Display font: Cormorant Garamond (`../../shared/fonts/cormorant-garamond/CormorantGaramond-Variable.ttf`, OFL)
- Text font: Plus Jakarta Sans (`../../shared/fonts/plus-jakarta-sans/PlusJakartaSans-Variable.ttf`, OFL)
- Icons: Remix Icon (`../../shared/fonts/remixicon/remixicon.*`)
- No remote font or image URLs

## Plugin and chart tokens

The shared plugin/chart contract (`--cv-plugin-*`, `--cv-chart-*`) from
`designs/designglobals.css` is driven by these source tokens:

- surfaces/text: `--primaryText`, `--secondaryText`, `--buttonBackground`,
  `--tileBackground`, `--borderColor`, `--primaryColor`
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
`data-moving`) are propagated to the `<cv-tile>` host and styled in `basic.scss`.

## Design lifecycle

`design_setup.js` uses the documented `cv.ui.DesignLifecycle` hooks
(`onDesignInit`, `onResize`, `onPageChange`).

## Component value hooks

Numeric tile components publish their value as CSS custom properties
(`--cv-value`, `--cv-min`, `--cv-max`, `--cv-value-fraction`). Components with a
`css-value="<name>"` attribute also publish them on the enclosing `<cv-tile>` as
`--cv-value-<name>` (plus `-min`, `-max`, `-fraction`). The built-in `<cv-rtc>`
template uses `css-value="target"` and `css-value="measured"`, so the design
CSS can derive the compass dial and the heating/cooling arc from them.

## Known limitations

- The tile structure does not expose the `flavour` feature.
- The design inherits the structural layout from `designs/tile/tile/basic`.
