# Ocean — pure structure

Marine-instrument design for the CometVisu `pure` structure: deep-water
surfaces, cyan horizon lines, bathymetric contours and a warm brass accent.

## Usage

- Structure: `pure`
- Default theme: dark
- Light theme: `themetoggle` widget or `data-theme="light"`

```text
/?config=demo&design=ocean
```

## Tokens

| Token                      | Purpose                 |
| -------------------------- | ----------------------- |
| `--ocean-ink`            | Primary text            |
| `--ocean-muted`          | Secondary text          |
| `--ocean-dim`            | Disabled / subdued text |
| `--ocean-deep`           | Deep background         |
| `--ocean-water`          | Raised background       |
| `--ocean-surface`        | Glass card surface      |
| `--ocean-surface-strong` | Opaque card surface     |
| `--ocean-line`           | Default border          |
| `--ocean-line-strong`    | Emphasised border       |
| `--ocean-accent`         | Cyan accent             |
| `--ocean-accent-soft`    | Cyan tint               |
| `--ocean-brass`          | Warm brass accent       |
| `--ocean-danger`         | Error / urgent state    |
| `--ocean-radius`         | Card radius             |
| `--ocean-shadow`         | Card shadow             |

The `[data-theme='light']` block overrides the same tokens for daylight.

## Flavours

Classic flavours are mapped to the marine palette:

| Class               | Accent       |
| ------------------- | ------------ |
| `flavour_antimony`  | Lagoon cyan  |
| `flavour_boron`     | Reef green   |
| `flavour_lithium`   | Coral        |
| `flavour_potassium` | Orchid       |
| `flavour_sodium`    | Beacon brass |
| `flavour_black`     | Abyss        |
| `flavour_white`     | Foam         |

Design-specific names are also available:

`flavour_abyss`, `flavour_foam`, `flavour_lagoon`, `flavour_reef`,
`flavour_coral`, `flavour_orchid`, `flavour_beacon`.

## Predefined colours

The 18 predefined CometVisu colours (`.red`, `.white`, `.cyan`, …) are mapped
to the Ocean palette through `--cv-color`, with matching pressed fills and
contrast text.

## Assets

- Fonts: Inter (`../../shared/fonts/inter/`) and JetBrains Mono (`../../shared/fonts/jetbrains-mono/`)
- Icons: KNX-UF from the `pure` base design
- No remote font or image URLs

## Known limitations

- Pure flavour support is class-based; tile designs do not expose flavours.
- The light theme is applied by the `themetoggle` widget and stored in
  `localStorage`.
