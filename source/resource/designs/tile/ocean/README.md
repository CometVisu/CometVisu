# Ocean — tile structure

Marine-instrument design for the CometVisu `tile` structure. It inherits the
existing tile layout and supplies marine glass surfaces, cyan borders, brass
accents and local fonts.

## Usage

- Structure: `tile`
- Light/dark theme: follows the system setting or the configured theme; dark when nothing is specified

```text
/?config=demo-tile&design=ocean
```

## Tokens

| Token                    | Purpose                  |
| ------------------------ | ------------------------ |
| `--appBackground`        | Application background   |
| `--headerBackground`     | Header/footer background |
| `--tileBackground`       | Tile surface             |
| `--buttonBackground`     | Button surface           |
| `--primaryColor`         | Cyan accent              |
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
| `--ocean-glass`        | Glass surface            |
| `--ocean-line`         | Cyan border              |
| `--ocean-accent`       | Cyan accent              |
| `--ocean-brass`        | Brass accent             |
| `--ocean-radius`       | Tile radius              |

The `[data-theme='light']` block overrides the same tokens for daylight.

## Message centre

The notification centre, severity badges, toasts and popup notifications use
`--cv-msg-*` tokens derived from the marine palette.

## Assets

- Fonts: Inter (`../../shared/fonts/inter/`) and JetBrains Mono (`../../shared/fonts/jetbrains-mono/`)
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

## Known limitations

- The tile structure does not expose the `flavour` feature.
- The design inherits the structural layout from `designs/tile/tile/basic`.
