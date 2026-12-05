# Ocean — tile structure

Marine-instrument design for the CometVisu `tile` structure. It inherits the
existing tile layout and supplies marine glass surfaces, cyan borders, brass
accents and local fonts.

## Usage

- Structure: `tile`
- Default theme: dark
- Light theme: `data-theme="light"` / CometVisu theme control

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

## Known limitations

- The tile structure does not expose the `flavour` feature.
- The design inherits the structural layout from `designs/tile/tile/basic`.
