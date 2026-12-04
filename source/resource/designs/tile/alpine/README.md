# Alpine — tile structure

Alpine-lodge design for the CometVisu `tile` structure. It inherits the
existing tile layout and supplies travertine surfaces, editorial serif
headings, timber/copper accents and local fonts.

## Usage

- Structure: `tile`
- Default theme: dark
- Light theme: `data-theme="light"` / CometVisu theme control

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

## Known limitations

- The tile structure does not expose the `flavour` feature.
- The design inherits the structural layout from `designs/tile/tile/basic`.
