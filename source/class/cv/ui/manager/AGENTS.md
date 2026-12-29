# CometVisu manager: instructions for AI coding agents

Applies to `source/class/cv/ui/manager/` and everything that belongs to it. The general rules (build, code conventions,
file headers, manual style) are in the `AGENTS.md` in the root of the repository and are not repeated here.

## Where to find what

| Path (relative to this folder) | Content |
|---|---|
| `Main.js`, `MenuBar.js`, `ToolBar.js`, `Start.js` | The manager itself |
| `control/FileHandlerRegistry.js` | Registers all editors and viewers, and sets the default editor for configs from the preferences |
| `editor/Source.js` | Text editor (Monaco), validates in `editor/Worker.js` |
| `editor/AbstractXmlEditor.js` | Base of the tree and the visual editor: schema, forms, clipboard, undo/redo |
| `editor/Tree.js` | Tree editor, for the pure and the tile structure |
| `editor/Visual.js`, `editor/visual/` | Visual editor, only for the tile structure |
| `editor/completion/`, `editor/data/Provider.js` | Suggestions in the text editor, data from the backend (addresses etc.) |
| `model/XmlElement.js`, `model/ElementChange.js` | Elements of a config and their changes |
| `model/schema/` | Parser for the XSD files |

Outside of this folder:

- `source/resource/visu_config_tile.xsd`: schema, also the source of the help texts in the forms
- `source/resource/manager/`: `visual-templates.xml` (templates of the visual editor), `visual-wizards.xml` (features of
  the widgets and their wizards), `worker.js` (validation with xmllint), `slot-rules.js` (rules XSD 1.0 cannot express)
- `source/class/cv/util/PureToTileConverter.js`: conversion of a config from the pure to the tile structure. The result
  must be valid, and what cannot be converted is kept as a comment, nothing gets lost silently. The rules for diagrams
  are in `MPureToTileDiagram.js`. `getReport()` returns what the user has to know, shown by
  `dialog/ConversionReport.js`.
- `source/translation/de.po`: German texts of the user interface
- `source/test/karma/ui/manager/`: tests
- `doc/manual/{de,en}/config/visual-editor.rst`: manual, the figures are made by `utils/visual-editor.playwright.js`

## Decisions about the visual editor

- Pure and Tile are proper names in the CometVisu, never translate them (a single tile on a page is a "Kachel" in
  German).
- It is an editor of its own next to the text and the tree editor, not a mode of the tree editor.
- It is made for beginners. Features for experts are welcome as long as they do not make it harder to use, they belong
  below "Advanced" or into the tab "Source code". If in doubt, choose the simpler solution.
- Only the tile structure is supported. Actions stay disabled for configs of the pure structure.
- `cv-translations` is only used by the demo. It is not shown in the settings, and help texts must not mention
  translations.
- Everything that belongs to an address (backend, data type, mode) stays together with it. The backend is not an
  advanced setting. The data types are limited to those of the selected backend, and shown without its namespace. All of
  them are shown in sections if the backend is not known (`ElementFields.getTransformOptions`).
- The fields of the addresses that a wizard configures are below "Advanced" (`PropertyPanel._moveAddresses`). Addresses
  without a wizard, e.g. of `cv-shutter`, stay in the main part, otherwise beginners could not find them.
- An error in the preview must never force the user to reload the page. `ErrorBar` shows it above the preview, and the
  editor can still be used when the preview could not be loaded at all.
- An explanation is shown directly below its question mark. Fields are framed, addresses are marked additionally.
- `cv-small-status` has no selectable size.
- New configs are created with a choice between Tile (default, opened in the visual editor) and Pure. The
  templates are in `source/resource/demo/templates/`, see `Main.CONFIG_TEMPLATES`.
- A new group is added after the outermost group of the selected element, because groups in groups are rarely wanted.
  Nesting them is done by dragging.
- What is missing to use an element is shown as a hint with a button in its form (`Visual._getHint`), e.g. a menu for
  several pages. The areas around the pages have no settings for beginners, their hint opens the templates.
- Mappings and stylings are created and edited directly from the attribute that refers to them (`Visual.editReference`).
  Creating one and using it is one step in the history, and the arrow leads back to the widget (`PropertyPanel.origin`).
- Widgets that are added to an area without a group get one automatically (`Visual.addTemplate`).
- "Edit" is only shown in the toolbar if the form is closed, or if the element is edited in a dialog. The round button
  at the selected element is always shown, it leads to the first field of the form.
- The handle to move an element is shown for everything that can be moved, not only for widgets that are operated and
  need it. Users do not understand otherwise why it is missing.
- The source code always has something to show: the selected element, or the whole config if nothing (or `config`
  itself) is selected. A click into the preview always selects at least the page, so the arrow next to the title also
  leads from there to the whole config. A config that cannot be read is opened there as well, no other editor is needed
  to fix it.
- The title is always the first field. Every attribute has a readable name, also the advanced ones. Buttons that add
  something have the plus icon on the left.
- The properties have the same width for the form and the source code. Only the user changes it by dragging the splitter
  (`Preferences.visualEditorPropertiesWidth`), it is only limited while the window is too narrow.
- `Ctrl+E` switches between a running visu and its config in the visual editor (`Application.editConfig`,
  `Main.showVisu`). The current page is taken along in both directions. The visu is only loaded again if a file has been
  saved that it might use, and unsaved changes are never discarded without asking. The shortcut is not active for the
  pure structure.
- Rules about the config belong into the schema whenever it can express them, so that all editors and the validation use
  them. Do not add special cases to the editor for that.

## Architecture of the visual editor

The config document (`XmlElement` around DOM nodes) is the only source of truth, the preview is derived from it.

1. `SourceMap` creates a copy of the config, in which every element that can be selected has the attribute
   `data-cv-src`. The original document is never marked.
2. `Visual` writes this copy to `visu_config_previewtemp_visual.xml` on the server and loads it in an iframe.
3. `TileCanvas` owns the iframe and a transparent layer above it that gets all events. It never changes the config, it
   only fires events (`select`, `moveElement`, `insertElement`, `resizeElement`, `action`, ...). All nodes in its public
   methods and events are nodes of the config, not rendered ones.
4. `PropertyPanel` shows the form. It does not change anything either, it fires `change`, `remove`, `addAddress`,
   `moveChild` etc.
5. `Visual` applies the change, records it for undo and updates the preview.

| Class in `editor/visual/` | Responsible for |
|---|---|
| `SourceMap` | What is marked: `isEditable`, `isContainer`, `isComposed`, `isPair`, `isArea`, `isSummary`, `isEntry` |
| `TileCanvas` | Selection, dragging, resizing, operation, popups, painting the frames |
| `ElementFields` | Which fields the form of an element has, and how their values are written |
| `MetaFields` | The same for the settings of the visu (`cv-meta` and the attributes of `config`) |
| `ElementNames` | Readable names of the elements |
| `PropertyPanel`, `EntryList`, `SourceEditor` | Form, table of a mapping or styling, XML of one element or the whole config |
| `SplitPane` | Preview and properties side by side, tells when the user has changed the width |
| `Templates`, `TemplateChooser` | What can be added with one click |
| `Wizards`, `Features` | Features of the widgets as they are described in `visual-wizards.xml`, and how they are read from and written to the config |
| `FeatureWizard`, `WidgetPreview` | Dialog that configures a feature, with a preview of the single widget |
| `ReferenceEditor` | Selects, changes or creates a mapping or styling in a wizard |
| `AddressWatcher` | Current value of an address, also if the config does not use it yet |
| `MInputs` | Inputs that the form and the wizards share |
| `Definitions` | Loads the XML files of the templates and wizards |
| `ErrorBar` | Errors of the preview |
| `AddressChooser`, `IconChooser`, `MediaFiles` | Choosing addresses, icons and files |

### Errors of the preview

The layer of `TileCanvas` covers the whole visu, so its popups would not get any clicks. `_interceptMessages` replaces
`PopupHandler.handleMessage` of the preview and sends errors with the event `message` to the `ErrorBar`. All other
popups (`body > .popup_background`, e.g. a question) get a hole in the layer. The popup for errors of the manager itself
can be closed.

### Updating the preview

Use the cheapest update that is sufficient, `Visual._updatePreview` decides that:

- `canvas.sync(node)`: the element has been added, moved or removed
- `canvas.refresh(node)`: its content has changed, it is rendered again
- `_reloadPreview()`: reloads everything, needed for pages, menus, breadcrumbs and the settings of the visu

Elements that are not marked themselves (addresses, datasets, options) refresh the closest marked widget around them.

### Wizards for features

- `FeatureWizard` never changes the config. It writes the feature to a copy of the widget, and the editor applies the
  result (event `done`) as one step in the history.
- `WidgetPreview` is a second visu with a file of its own (`WIDGET_PREVIEW_CONFIG`). All its backends are simulated, so
  it cannot send anything, and the values are copied from the big preview. It needs a width of 720 px, the visu uses its
  mobile layout below that.
- The condition is not evaluated by the editor. A hidden `cv-address` in the small preview does that with the real data
  type and mapping (`test`, event `result`). The widget gets only the result by the address `RESULT_ADDRESS`, that is
  why the user can also look at the other result.
- If only a part of the shown widget is edited, e.g. a button in a tile, it is marked with
  `WidgetPreview.EDITED_ATTRIBUTE` in the copy and gets a blue frame. The frame is drawn around everything that belongs
  to the element (`WidgetPreview.getFrame`), because the label and the progress of a button are outside of its box. The
  big preview uses the same frame for parts of a tile (`TileCanvas._getFrame`), but the real box to find or operate an
  element. Only the label of a button also selects it (`_getButtonByLabel`), if nothing else is at this position.
- Charts get sample data in the small preview (`WidgetPreview.replaceSources`, a plugin for `cv.io.timeseries.Plugin`),
  their real data sources are never asked. The popup of the widget is opened there with `openPopup`.
- openHAB does not send the current state of an address that is subscribed later, `AddressWatcher` asks for it with
  `readState`.
- The feature `value` has no condition: the widget is shown with its real address and value. For any other value the
  address is replaced by `RESULT_ADDRESS` without a data type. After each change the widget is rendered again, because
  the same value would not be mapped again.
- Changed mappings and stylings are copies (`node` in a reference) until the editor writes them. If others use them too,
  the user decides whether they are changed for all (`scope: 'all'`) or only here, as a new one (`scope: 'new'`).
- `ReferenceEditor` applies texts while the user is typing. It must not update the list then, spaces would get lost.

### Selection levels

- The first click selects the outermost composed element (`cv-widget`, `cv-widget-pair`), the next one the element that
  has been clicked. In a list the second click selects the entry. `Esc` leads back to the surrounding element.
- The title bar (`summary`) stands for its group, only what is in it can be selected.
- Parts of a tile or title bar are dropped in the tile at this position, also in another one, everything else next to
  its widget (`TileCanvas._isForContentOf`). `Visual.move` removes their `row` and `column` when they leave the tile,
  the cell might already be used in the new one. `Visual._hasRoom` checks the total number of elements in a tile or row.
- A popup stays open as long as it or something in it is selected, and nothing outside of it can be hit.
- Entries of a list (`cv-data`) are not marked, the list creates them from its template. They are found with
  `data-row` and `$$model.index`. This is the position in the config, it differs from the shown one in sorted lists.
  Entries from a script, a file or the backend cannot be selected.
- A list with `sort-by` ignores the order of its entries, so they cannot be moved until the sorting is switched off.
- `cv-dynamic` has no box (`display: contents`). Use `TileCanvas._getRect` instead of `getBoundingClientRect` for
  elements that can be selected. The copies in it also have the marker of the original, `_findRendered` ignores them.
- Elements that are hidden by an address are shown half transparent (`TileCanvas._interceptVisibility`). Pages use the
  same property for something else.
- Elements that cannot be selected in the preview are opened from the form of their parent (`element:<n>` fields).

### Operating widgets

The selected widget can be operated after a short delay, the layer has a hole there. In the mode "Test" the values are
only shown, in "Live" they are sent to the backend. "Test" is always active after a file has been opened. Elements that
contain other selectable elements are never operable, otherwise a click could not reach their content.

## Recipes

**New widget or attribute of the tile structure.** Mostly only the schema has to be changed:

- Document it in English and German (`xsd:documentation`). The first sentence is for beginners: what it does and what it
  is good for. ``` ``x`` ``` is shown as code, and values with a label are replaced by that label.
- Mark addresses the widget needs with `<xsd:appinfo>use:required</xsd:appinfo>` or `use:at-least-one` at the value of
  the slot. This is used by the forms, the validation (`slot-rules.js`) and the check whether an element can be deleted.
- Add a readable name in `ElementNames`, labels in `ElementFields` (`LABELS`, `ATTRIBUTE_LABELS`, `VALUE_LABELS`) and,
  if new addresses need them, `ADDRESS_DEFAULTS`. Attributes are advanced settings unless they are listed in
  `GENERAL_ATTRIBUTES` or `ELEMENT_ATTRIBUTES`.
- Add a template to `visual-templates.xml` if beginners should find it. Addresses are set to `-`, `openhab` contains the
  data type for openHAB.

**New feature with a wizard.** Describe it in `visual-wizards.xml`, the format is explained there:

- A feature is only a view on elements the visu already knows. It never adds new elements or attributes to the config,
  and everything that is not part of it (e.g. `format`) stays unchanged.
- It is recognized by the slot and the target of its address. The schema tells which widgets have the slot, so custom
  widgets work too. List other elements in `without-slot` only if they really react to the target: that needs
  `AbstractComponent._init()`, which e.g. `cv-list`, `cv-color` and `cv-web` do not call for their own addresses.
- Simple conditions ("is on", "is off", "is equal to", "is not") are no mappings for the user. For data types with two
  values only "on" and "off" are offered. "Is not" is written as a small mapping of the type `boolean`, because any text
  including "0" is true. It is shared, and removed with its last use.
- The step `component` selects the child element that shows the value (text, icon, round gauge, bar). It is in the slot
  `value-component`, or it has the class `value` in `cv-value`. The step is left out if there is no choice, or if the
  widget already contains something the wizard does not know (`Features.getSteps`). Only the attributes that are listed
  as options are changed, all others are kept as long as the element is not replaced by another one.
- With `attribute` the steps `mapping` and `styling` belong to an attribute of the widget, options do with
  `on="widget"`. Steps and options are left out if the schema does not know the attribute for a widget
  (`Features.getSteps`).
- `target-config` is the part of a target behind the colon (`last-update:3600`, `styling:Name`). It is handled like an
  attribute, but only the target is written. `MetaFields.getReferences` also finds the stylings in there.
- `slot="address"` exists in widgets that ignore most targets, so use `only-for` there. Offer `styling` only for widgets
  without a styling of their own (`not-with`), their value would overwrite the color.
- If a widget has several addresses for a feature, the first one that can be read is used. Groups of addresses
  (`cv-address-group`) are not supported, the feature is not offered then.
- A feature can also be another element in a slot, e.g. `cv-popup` or `cv-chart` (`wizard.element` instead of
  `wizard.address`). Its value has no `address`, and a `source` if there is such a step. `on="dataset"` is an attribute
  of a child element, only the first one is changed. The widgets in `self` are such an element themselves, so the
  feature cannot be removed there (`Features.isRemovable`). A new popup is selected afterwards, so that it can be
  filled.
- A value with `default="true"` is written as a missing attribute. Values the wizard does not know are kept and offered.
- An unchanged condition is not written again, the user might have written it in another way.
- Apply changes with `Visual.changeFeature`, they are one step in the history then.

**New element with content that can be selected.** Extend `SourceMap` first, then check the hit test and
`_findDropTarget` in `TileCanvas`, and `_findPlace`, `canMove` and `canDrop` in `Visual`.

**New setting in `cv-meta`.** Add it to `DEFINITIONS` and `GROUPS` in `MetaFields`. If other elements refer to it by
name, renaming and the usage count have to know these references.

**New text in the user interface.** Use `this.tr()` in instances and `qx.locale.Manager.tr()` in statics, and add the
German text to `de.po`. There must be no empty `msgstr` and no duplicate `msgid`. Texts in statics have to be translated
again when they are used, because the language might have changed since then (`ElementFields.translate`).

## Rules and pitfalls

### Model and undo

- Change the config only with the methods of `XmlElement` and inside of `_groupChanges` (or `_changeProperties` in the
  visual editor), otherwise the change cannot be undone or the file is not marked as modified. One action of the user is
  one step in the history.
- `XmlElement` loads its children on demand, call `load()` before `getChildren()`.
- After undo and redo the nodes and their `XmlElement`s must be the same objects as before, because other changes and
  the source map refer to them.
- A config can contain comments and text nodes. An index in `getChildren()` is not an index in `node.children`.
- `config/custom_visu_config.xsd` is optional and ignored by git, `Schema.js` and `worker.js` use the default one of
  `resource` instead. Without it the schema cannot be compiled, and xmllint then finds no errors at all. Do not rely on
  your own file in tests.
- The schema classes only support what the CometVisu schemas need. Extended types inherit attributes, content, text and
  the bounds of their children (`getExtendedElement`), `xsd:anyAttribute` is available as `isAnyAttributeAllowed`.
- `-` (`NO_ADDRESS`) is the content of an address that is not configured yet, because it must not be empty. Show it as
  an empty field.

### Files and saving

- There is only one instance of an editor for all files that are opened with it. `getFile()` is already the new file
  while `_loadFile` runs, `_contentFile` of the tree and the visual editor is the one the content belongs to. Unsaved
  changes and the history of the others are kept in drafts (`AbstractXmlEditor._keepDraft`, the editors implement
  `_createDraft` and `_applyDraft`). A draft is dropped as soon as its file is not modified anymore or is closed.
- Loading is asynchronous. Check after every step if the file is still the selected one, or its content ends up in
  another file.
- Never assume that the file to save is the one that is shown, use `saveFile(file)` and `getFileContent(file)`.
- Paste a copy of the clipboard. The element that has been cut belongs to the history, maybe to the one of another file.
- The user can change something while a file is saved. Compare with the content that has been sent, not with the current
  one.
- XML that is not applied yet counts as an unsaved change (`hasPendingInput`), so that nothing closes the file without
  asking. Everything that saves has to wait for `applyPendingInput` first and for the result of `save` afterwards.
- Loading the file and writing the preview have a counter each. A new preview must not cancel what belongs to the file.

### Preview

- The preview is a window of its own. Use its constructors (`getWindow().MutationObserver`, `ResizeObserver`,
  `CustomEvent`) and never `instanceof` with classes of the manager.
- The element names are lower case in the config and `localName` is the reliable one in the rendered document
  (`nodeName` is upper case there).
- Moving a custom element in the DOM disconnects and connects it. Use `_withoutReconnect` to keep its state.
- Modal popups are moved to the `body` while they are open, and they close when the pointer is released outside of them.
  The layer stops that event.
- Widgets render parts of their content later (lists, charts, values). Frames have to be painted again then, and a
  rendered element might not exist yet or be replaced. Do not keep references to rendered elements, look them up with
  `_findRendered`.
- Elements without a value or content can have no size and cannot be clicked. `DOCUMENT_STYLE` gives them a placeholder.
- All visual editors share one file for the preview. The markers therefore have a prefix for each editor, and writes are
  done one after another.

### Form

- `PropertyPanel` only creates the fields again if its signature has changed, otherwise it updates the values and keeps
  the focus. Everything that changes the structure of the form has to be part of that signature.
- `PropertyPanel.flush` applies the texts the user is typing. It must not touch fields without input, because what is
  shown is not always exactly what is in the config, and the form has to be refreshed afterwards.
- A mapping can be used with parameters, e.g. `mapping="Scale(10)"`. Get its name with `MetaFields.getReferencedName`.
- IDs of fields are used by tests and choosers (`@name` for attributes, `cv-address:<slot>:<n>`, `element:<n>`,
  `entry:<n>`).
- `Ctrl+Z` and `Ctrl+Y` in a text field belong to the browser only as long as its text has not been applied, after that
  to the editor (`PropertyPanel._onFieldKey`). Set the text of a field with `_setText`, otherwise this cannot be
  decided.
- A hidden iframe keeps the focus, nothing else gets key events then. `Main._applyVisible` takes it back.
- Shortcuts of the manager do not work in the preview, they have to be added to `TileCanvas.CTRL_KEYS` as well.
- The simulated backend (demo configs) also fakes the requests of the manager, no file can be opened there from the
  running visu. Open the manager directly with `manager=1` instead.
- `XmlElement.setAttribute` removes an attribute that gets the default value of the schema. Only declare a `default`
  there if it really is the same as no value, and show it as "Default (…)" in a selection
  (`PropertyPanel._mergeDefaultOption`).
- Qooxdoo releases a captured pointer when the window gets the focus. Dragging in the manager has to call
  `window.focus()` first, because the iframe of the preview has the focus after a click in it (`SplitPane`).
- The toolbar must not need more space than the window, or it moves the form out of it. New buttons with a label have to
  be added to `Visual._updateToolbar`.
- The appearance of a child control is found by its path (`visual-editor/body/splitter`), the `appearance` of its own
  class is ignored. The splitter of the theme has no width, without its own appearance it cannot be dragged.
- The manager itself does not know the backends of the edited config when it was opened directly (`manager=1`) or with
  another config, it only has the default one of the server. Ask `TileCanvas.getClient`, it returns the client of the
  preview including URL and credentials, and waits while the preview is loading.
- While the source code of an element is invalid, nothing else can be selected. Wrap changes of the selection that are
  caused by the user in `_whenSourceApplied`. Actions wait until it is applied, only deleting the element is always
  possible.
- The source of an element must be free of errors to be applied, that of the whole config only must not get more errors
  than before (`_checkConfigSource`). Otherwise the errors of a config could not be fixed one by one. Errors with the
  key `existing` do not prevent the XML from being applied.
- Applying the source of the whole config replaces all nodes except the root element. Do not keep nodes or elements
  while waiting for it, use `_rememberPlace`. The change also contains the comments around the root element
  (`XmlElement.setSource`).
- `_unreadable` contains the text of a config that cannot be read, or whose schema is missing or not known. `_root` is
  null then, but there is a `_contentFile`, and its unsaved changes are kept in a draft without `root`.
- Compare formatted XML (`Prettifier`) to find out if a source has changed something. What the user has typed has
  another format.
- `ElementNames.getOwnTitle` is shortened and only for the user interface. Use `getOriginalTitle` for anything that is
  written to the config.

### Compiler

- The qx compiler does not know the variables of some nested destructurings, e.g. an object inside of an array pattern
  (`const [{ values }] = list`), and warns about an "unresolved use of symbol". Use two steps instead
  (`const { values } = list[0]`). Holes in array patterns (`([, { name }]) =>`) even break the compilation.
- Classes of the browser that the compiler does not know (e.g. `DOMRect`) need an `@ignore` in the comment of the class.
- `npx qx compile` must not show any warnings about classes in `cv.ui.manager`.

### Security of the user's data

- Never write markers, preview files or test values into the real config.
- In the mode "Test" nothing may reach the backend.
- Uploaded files are not removed by undo.

## Tests

Development is test-driven (TDD): add or change the spec in `source/test/karma/ui/manager/`
first and watch it fail, then implement until it passes. A change or new behaviour is only
finished with its specs. Tests need a compile first, they run on the compiled code:

```bash
npx qx compile
npx grunt karma:ci --grep="visual editor"     # also accepts a regular expression: --grep="/schema|tree/i"
```

`CHROME_BIN` has to point to a Chrome or Chromium, if none is installed in the system. The whole suite takes a while, it
can be split into several processes with different `--grep` expressions that run at the same time.

- `Visual-spec.js` tests the editor with a canvas that only records what is updated, `TileCanvas-spec.js` tests the
  canvas with a simple document in an iframe. A new feature in the preview usually needs a test in both.
- `ElementFields-spec.js`, `MetaFields-spec.js`, `Templates-spec.js` and `Wizards-spec.js` check the widgets, settings,
  templates and wizards as a whole. They fail if an explanation or the name of an attribute or a value is missing, or if
  a template is not valid.
- Dispose widgets, menus and popups in the tests. Call `flushDisposeQueue` (`source/test/karma/helper-spec.js`) before
  mocks like the application root are removed.

The tests do not cover the real rendering. Check changes of the preview in a browser as well, with the demo config
(`visu_config_demo-tile.xml`): it contains popups in the header, title bars, lists, own widgets and a menu in the
footer.

- Use a copy of the compiled application and a server of its own for that, not the one of the user.
- Only one browser at a time may use the visual editor on a server, because of the shared preview file.
- Wait for the canvas (`canvas._layer`), and give widgets half a second until they can be operated.
- Check at least: select, change, undo, `Esc`, dragging, and that the file is not modified after undoing everything.

After changing the schema, validate the demo and default configs against it, and check that invalid examples are still
rejected.

## Manual

- Describe every feature users can see in both languages, and update the section "Limitations" ("Einschränkungen").
- Regenerate the figures if the editor looks different, after `npx qx compile`. Do not commit figures that have not
  changed visibly:

```bash
npx grunt screenshots-pw --source=doc/manual/_screenshots/ --files=visual-editor --target=source --forced
```

- `model/schema/DocumentationMapping.js` is written by the build of the German manual, do not edit it.

## Known limitations of the visual editor

- The content of `template`, `custom` and widgets that are defined in `cv-meta` can only be edited as XML.
- Links are not opened in the preview, and sub menus cannot be expanded there.
- The order of pages is only changed with the menu "Pages".
- References to a page have to be adapted manually when its ID changes.
- In the mode "Test" a widget does not keep its new state, because the backend does not answer.
- Messages of the XML validation are only available in English.

## Keep this file up to date

Add decisions, pitfalls and conventions that cannot be seen in the code, and remove what is not true anymore.
