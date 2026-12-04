# Shared design resources

This folder contains assets that are used by more than one design, so they
only need to be shipped once instead of being copied into every design folder.

`shared` is **not** a selectable design: it has no `design_setup.js`, no
`basic.css`/`basic.scss`, has no structure folder and is not listed by the
design picker.

## Layout

Fonts get one directory per font family, containing the font files and their
license/OFL text. Small pieces such as button/dot images are design-specific
and intentionally stay inside the respective design (duplication is accepted
there).

```
designs/shared/
  fonts/
    cormorant-garamond/
    inter/
    jetbrains-mono/
    liberation-sans/
    plus-jakarta-sans/
    remixicon/       webfont: remixicon.css + eot/ttf/woff/woff2 + Apache-2.0 license
    roboto/
    tuffy/
```

## Referencing the assets

Design CSS/SCSS is compiled into `designs/<structure>/<design>/`, so references
from a design are made relative to that folder:

```css
@font-face {
  font-family: 'My Display Font';
  src: url('../../shared/fonts/<font-family>/<FontFile>.ttf') format('truetype');
}

@import url('../../shared/fonts/remixicon/remixicon.css');
```

The icon font CSS references its own binaries relatively, so the whole
`remixicon/` folder stays together.

When adding a font here, verify that it is actually used by at least two
designs and keep the corresponding license/OFL file next to the font files.
