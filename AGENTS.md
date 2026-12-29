# CometVisu AI Coding Instructions

CometVisu is a real-time web-based visualization for building automation (smart homes), using modern web technologies to communicate with backends like KNX or OpenHAB.

## Architecture Overview

### Core Framework
- Built on **Qooxdoo Framework** (v7+), a comprehensive JavaScript framework with OOP-style class system
- All classes use `qx.Class.define()` with namespaced names (e.g., `cv.ui.structure.pure.Switch`)
- Uses Qooxdoo's property system, data binding, and event bus (`qx.event.message.Bus`)

### Two UI Structures
1. **Pure Structure** (`source/class/cv/ui/structure/pure/`): Classic DOM-based widgets
   - XML configuration parsed by `cv.parser.pure.WidgetParser`
   - Widgets extend `cv.ui.structure.pure.AbstractWidget` or `cv.ui.structure.pure.AbstractBasicWidget`
   - Controller: `cv.ui.structure.pure.Controller`
   
2. **Tile Structure** (`source/class/cv/ui/structure/tile/`): Modern web component-based
   - Uses custom elements (e.g., `<cv-switch>`, `<cv-page>`)
   - Components defined with `customElements.define()`
   - Template-based grid layout (3x3 grid per tile)
   - Controller: `cv.ui.structure.tile.Controller`

### Backend Communication
- Multiple backend support: KNX (knxd), OpenHAB, MQTT
- `cv.io.BackendConnections` manages all backend clients
- Client classes implement `cv.io.IClient` interface
- Real-time data flow: Backend → `cv.data.Model` (singleton) → Widgets via listeners
- Address-based subscription model for state updates

### Configuration System
- XML-based configuration files (`visu_config.xml`, `visu_config_tile.xml`)
- Schema-validated against XSD files (`source/resource/visu_config.xsd`)
- Parser classes convert XML to widget instances

## Development Workflow

### Build System
```bash
# Initial setup
npm install
git submodule init && git submodule update

# Development (with auto-recompilation)
npx qx compile --watch

# Production build
npx qx compile --target=build

# Development with PHP server
npm run source
```

### Testing
**Test-driven development (TDD) is mandatory.** Write or extend the failing spec first,
then implement the change until it passes. Do not add or change behaviour without
specs. For a bug fix, add a spec that reproduces the bug first. Every new or changed
module needs its own specs; UI and manager code is tested with Karma (`source/test/karma/`),
the REST backend with tests in `source/rest/manager/tests/`.

Test framework: **Karma** with **Jasmine** needs a chrome browser installed.

Changes to test files require a recompile of the test sources:

```bash
# compile source code and test code
npx qx compile
``` 

```bash
# Run all tests (Karma + Jasmine)
grunt karma:ci

# Filter specific tests
grunt karma:ci --grep=<test-name>
```
Coverage reports in `coverage/`

Test files:
- Unit tests: `source/test/karma/**/*-spec.js`

### Screenshot Generation
Screenshot generation for documentation uses **Playwright**:

```bash
# Generate all screenshots
grunt screenshots-pw

# Generate screenshots for specific source directory
grunt screenshots-pw --source=cache/widget_examples/manual

# Generate specific screenshot file(s)
grunt screenshots-pw --source=cache/widget_examples/manual --files=de_config_widgets_switch_0.json

# Force regeneration (ignore cache)
grunt screenshots-pw --forced

# Verbose output
grunt screenshots-pw --verbose
```

Screenshot control files are JSON files in `cache/widget_examples/` that define:
- Widget configuration (XML)
- Screenshot name and target directory
- Fixtures for mocking backend data
- Hash for change detection (caching)

The screenshot system includes:
- **Pre-filtering**: Files with up-to-date screenshots are skipped before browser launch
- **Duplicate detection**: Fails if multiple files define the same screenshot
- **Hash-based caching**: Screenshots are only regenerated when source changes
- **Locale support**: Browser locale matches screenshot language (de, en, etc.)

### Environment
- Use `./create-distrobox` for containerized dev environment (includes webserver, all tools)
- Distrobox provides Apache server with configurable backend proxies
- Configuration via `.env` file (see `DEVELOPMENT.md` for examples)
- When running in the distrobox, you can test you local builds in http://localhost:8080/<build-target>/


## Code Conventions

### Class Structure Pattern
```javascript
qx.Class.define('cv.namespace.ClassName', {
  extend: BaseClass,
  include: [Mixin1, Mixin2],  // Mixins for shared behavior
  implement: IInterface,
  type: 'singleton' | 'static' | 'abstract',  // optional
  
  statics: { /* class-level constants/methods */ },
  properties: { /* Qooxdoo property definitions */ },
  members: { /* instance methods */ }
});
```

### Widget Implementation Pattern
1. Create widget class in `source/class/cv/ui/structure/{pure|tile}/`
2. Create parser class in `source/class/cv/parser/{pure}/widgets/` (Pure structure only)
3. Register parser: `cv.parser.pure.WidgetParser.addHandler('widgetname', ParserClass)`
4. Tile structure uses custom elements registered via `cv.ui.structure.tile.Controller.register()`

### File Headers
All files require GPL-3.0 license header with copyright notice:
```javascript
/* FileName.js
 * copyright (c) 2010-2022, Christian Mayer and the CometVisu contributors.
 * <GPL-3.0 license text>
 */
```

### Naming Conventions
- Classes: PascalCase (`AbstractWidget`, `ColorChooser`)
- Files: Match class name exactly (`ColorChooser.js`)
- Properties: camelCase with getters/setters auto-generated
- Private members: double underscore prefix (`__internalState`)
- Mixins: Prefix with `M` (`MVisibility`, `MRefresh`)

### Async Operations
- Use Qooxdoo Promises: `new qx.Promise()` or `qx.promise.Manager`
- Resource loading: `cv.util.ScriptLoader.includeScript()`
- Deferred initialization: `new qx.util.DeferredCall(callback).schedule()`

## Code Style

- The authoritative style is enforced by ESLint (`eslint.config.cjs` / `@qooxdoo/eslint-config-qx`). Run `npm run lint` before finishing and fix all reported problems.
- Match the surrounding code: 2-space indentation, single quotes, semicolons, no trailing whitespace, LF line endings, and a maximum line length of 120 characters.
- Do not use tab characters in source files, except where a global convention requires them (e.g. Makefiles).
- Use JSDoc comments for classes and non-obvious methods, and keep the GPL-3.0 license header on every source file.
- Prefer Qooxdoo idioms over plain JavaScript (properties, `qx.log.Logger`, etc.) and follow the naming conventions above.
- It is the AI's responsibility to follow the conventions where no automatic lint enforces them — e.g. documentation (reStructuredText).
- Keep edits minimal and scoped; do not reformat or restyle unrelated code.

## Key Patterns

### State Management
- Central state in `cv.data.Model` singleton
- Address-based listeners: `model.addUpdateListener(address, callback)`
- Widget data stored via `model.setWidgetData(path, data)`

### Plugin System
- Plugins in `source/class/cv/plugins/`
- Auto-loaded via parts system (lazy loading)
- External libraries in `source/resource/plugins/`

### Asset Declaration
Declare external assets in class header:
```javascript
/**
 * @asset(designs/*)
 * @asset(libs/d3.min.js)
 * @ignore(d3)  // Ignore undefined global
 */
```

### Resource Paths
- Use `qx.util.ResourceManager.getInstance().toUri('path/to/resource')`
- Resources in `source/resource/` directory

## Common Tasks

### Adding a New Widget (Pure Structure)
1. Create `source/class/cv/ui/structure/pure/WidgetName.js` extending `AbstractWidget`
2. Create `source/class/cv/parser/pure/widgets/WidgetName.js`
3. Implement `parse()` method in parser
4. Register in parser initialization

### Adding a New Component (Tile Structure)
1. Create `source/class/cv/ui/structure/tile/components/ComponentName.js`
2. Extend `AbstractComponent` or similar base class
3. Include relevant mixins (`MVisibility`, `MRefresh`, etc.)
4. Register custom element in component's static section

### Debugging
- Source maps enabled in development builds
- Use `qx.log.Logger.debug/info/warn/error(this, 'message')`
- Browser dev tools with `compiled/source/` served
- Test mode: Set `cv.Config.testMode = true` for simulated backend

## Repo-Specific Pitfalls

- openHAB REST late subscriptions do not get a retained current value from EventSource alone; when pages activate later and add new listeners, trigger a debounced refresh or re-subscribe for the expanded address list.
- Deferred tile initialization can let child `cv-address` elements replay cached values before the parent widget is fully attached; for widgets derived from child addresses, resync locally after `_init()` from child address elements instead of changing global address timing.
- Tile custom elements are not fully disposed by DOM removal in Karma tests; clean up timers/listeners explicitly in `_disconnected()` and `destruct()`, and do not rely on `qx.util.Function.debounce` for cancelable test cleanup.
- Tile screenshot definitions may contain hardcoded localized strings inside embedded XML `config`; changing those definitions also requires updating the screenshot `hash`. In Playwright screenshot flows, wait for the base selector to be attached first, then apply data/actions, then wait for the actual shot widget to be visible.

## External Dependencies
- D3.js for charts/visualizations
- Monaco Editor for code editing
- Sentry for error reporting (build only)
- External backend: eibd/knxd (KNX), OpenHAB REST API, MQTT brokers

## CometVisu manual style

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

## AI Contribution Attribution

- Mentioning AI involvement in commits or pull requests is allowed but optional — it does not have to be listed.
- Never name the specific AI model used: no advertising. If attribution is given, keep it generic (e.g. a neutral AI-assisted note) without a model name.
