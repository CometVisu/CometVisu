# CometVisu manual style

- Follow the neighboring reStructuredText pages in `doc/manual/en` and
  `doc/manual/de`. Keep the two languages aligned in structure, examples,
  configuration details, and defaults.
- Start configuration references with a short Description (Beschreibung) and
  a representative example. Use the existing headings Allowed attributes
  (Erlaubte Attribute) and Examples (Beispiele) where appropriate.
- Use neutral, feature-led prose. In German, prefer formulations such as
  “Mit … wird …” and avoid addressing the reader as “du”. Use the established
  terms Visu, Pure structure (Pure-Struktur), and Tile structure (Tile-Struktur).
- Use Sphinx's existing roles and directives. Generate attribute tables with
  `parameter-information` where the XML schema supplies the details. Use
  `code-block:: xml` with four spaces per nesting level, and centered figures
  with descriptive captions and alt text. Follow the URL parameter reference's
  individual headings and Default/Options blocks for new parameters.
- Regenerate the localized screen saver figures with
  `grunt screenshots-pw --source=doc/manual/_screenshots/ --files=screensavers --target=source --forced`
  after building the source target. The documentation screenshot workflow
  also fills in missing figures.
