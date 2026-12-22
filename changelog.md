# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.17.8] - 2026-12-22

### Added

- `abandonUpload(control)` supersedes the `df-file` / `df-image` upload running into a bound `control`, also one whose
  component has unmounted, as a value set on the control does: the identifier the upload returns is deleted through
  `comms.delete` and the control stops being pending. The control's value is not changed. Without an upload running
  into the control it does nothing.

## [0.17.7] - 2026-12-17

### Added

- `df-select`: `fetchChoices` may answer a `SelectChoicesPage` (`{ choices, total, totalCapped? }`) in place of a list.
  While the page holds fewer choices than `total`, the menu ends with a notice, "Showing {shown} of {total} matches,
  refine the search." (translatable `ChoicesShown`; with `totalCapped` "… of more than {total} …", translatable
  `ChoicesShownCapped`). The notice is a disabled option that a click, Enter, Tab and the arrow keys never pick.
- `df-file` and `df-image` keep the bound `control` pending with vue-forms' `keepPending()` until the identifier is
  written into the field or the upload fails. The form is `pending` meanwhile, so `settled()` waits for the upload and
  a `SubmitAction` sends the uploaded identifier instead of the value the field held before the upload. The upload
  does not disable the save button: a click or Enter during the upload starts the submit, which waits for it.

### Changed

- Peer dependency `@dynamicforms/vue-forms` `^3.0.0-alpha.8`, the first version with `keepPending()`.

### Fixed

- `df-select`: with `fetchChoices`, the menu shows the choices answered for the search text as the function matched
  them; chosen choices the answer did not return are left out of the menu. The select filtered the answer by the search
  text, dropping choices the function matched otherwise, e.g. by words in another order.
- An upload that runs when `df-file` or `df-image` unmounts without a bound `control` (`v-model` only) is superseded:
  its identifier is deleted through `comms.delete`, as for an upload superseded by a clear. The identifier was left on
  the backend without a field holding it. With a bound `control` the upload continues, keeps the control pending and
  writes its identifier into the control unless a value is set on the control first.
- A value set on the field in the same task in which the upload's answer arrives supersedes the upload, as a value set
  earlier does. The upload's identifier overwrote the value.
- An upload that runs while another `control` is bound to the input writes nothing into either control and its
  identifier is deleted. The identifier was written into the new control.

## [0.17.6] - 2026-12-03

### Changed

- The package is published from GitHub Actions through trusted publishing. The npm package carries a provenance
  statement linking it to this repository's workflow run and commit.

## [0.17.5] - 2026-12-02

### Fixed

- An autofocused field (`passthroughAttrs: { autofocus: true }`) no longer takes the focus back from a field the user
  or a password manager moved to just after it appeared.

## [0.17.4] - 2026-12-01

### Fixed

- `df-select`: keys pressed while the menu opens (arrow keys, Home, End, Tab, Enter) act as they do once it has opened;
  the focus no longer jumps back to the chosen option after two quick arrow keys.

## [0.17.3] - 2026-12-01

### Fixed

- `df-image`: the paste button uploads no image into a field disabled or made read-only while the browser reads the
  clipboard (the read waits for the browser's paste prompt); the image the clipboard returned replaced the value of the
  disabled field.
- `df-rtf-editor`: an image file pasted into the editor is not inserted when the field is made read-only, disabled or
  destroyed before the browser has read the file.

## [0.17.2] - 2026-12-01

### Fixed

- `df-select` with `fetchChoices`: a picked option shows its text. A `fetchChoices` that answered the emptied search
  text before the select wrote the pick (an already resolved promise, e.g. no choices for a short query) left the
  picked choice out of the loaded choices, and the field showed its id.
- `df-select` with `fetchChoices`, `multiple` and without `allowNull`: the kept last choice shows its text after its
  option is clicked in the menu while `minQueryLength` is not reached; the field showed its id.

## [0.17.1] - 2026-12-01

### Fixed

- A field whose focus moves from its clear button back to its input (Shift+Tab in Firefox, `focus()` from a script in
  any browser) stays focused: typing into a `df-select` opens its menu filtered by the typed text.
- A Tab or Shift+Tab that closes the menu of a `df-select` leaves the focus where the browser moves it; in Firefox
  the input took it back, so Shift+Tab from an open menu needed a second press to reach a chip's close button.
- `df-datetime`: text a value sets into the focused date or time part (the time a typed date gives the time part
  reached with Tab) is selected, so typing replaces it; in Firefox the typed time was appended to it.
- `df-select`: the empty search input of a single select stays beside the chosen option in a narrow field; with a
  font whose digits are wide it wrapped to a line of its own and made the field taller.
- `df-file`: a download from a `blob:` or `data:` URL is named after the last path segment of the file identifier; the
  browser saved it under a generated name. An identifier that is a URL (it has a scheme or starts with `/`) loses its
  query and fragment and is percent-decoded, any other is used as is. Any other download URL is named by the browser:
  from the response's Content-Disposition header, otherwise from the URL.
- `df-select` with `fetchChoices`: opening the menu calls `fetchChoices` for the search text, so the menu lists the
  choices without typing. A select whose setup call loaded only the choices of its value listed just those, and a
  reopened menu kept the choices of the last call.
- `df-select` with `fetchChoices` and `multiple`: the setup call for an empty value passes `null` as idValue, as
  documented; it passed the empty array, for which a lookup by ids (such as fastapi-viewsets' `lookupChoices`) returns
  no choices, and the menu showed `noDataText`.
- `df-select` with `fetchChoices`: the menu lists the choices a call returns in their order, the value's choices the
  call did not return first; a list loaded again while the menu is open no longer moves the option the user is about
  to pick.

## [0.17.0] - 2026-11-30

### Changed

- **Breaking:** the peer dependency is `vuetify` `^4.3.5`; Vuetify 3 is not supported.
- **Breaking:** the peer dependency `@mdi/font` is removed. The components' own icons go through `cached-icon`; the
  RTF toolbar's heading, style and image upload buttons draw theirs with `cached-icon` instead of the MDI font.
  The aliases `$delete` and `$clear` resolve through the application's Vuetify icon set.
- **Breaking:** the library's styles are in the cascade layer `vuetify-overrides.dynamicforms-vuetify-inputs`, and the
  stylesheet declares Vuetify's layer order (`vuetify-core, vuetify-components, vuetify-overrides, vuetify-utilities,
  vuetify-final`). The library's rules override Vuetify's component styles; Vuetify's utility classes and the
  application's unlayered styles override the library's rules, also on df components. The rules carry no `!important`
  except those of `.df-sr-only` and `--v-textarea-control-height`.
- **Breaking:** the single-chip offset of a select and the label rules of a file input apply only to df components;
  an application's own `v-autocomplete` and `v-file-input` are not styled by the library.
- **Breaking:** the peer dependency `vue-cached-icon` is `^3.3.0`. The library sizes icons only inside df components:
  it sets `--cached-icon-size: 1.5em` and `--cached-icon-descent: .1667em` on the class `df-component`, which every
  component's root element and the content of the menus the components open carry. The application's own
  `cached-icon`s outside df components render at 1em. `useInputBase()`'s `densityClass` includes `df-component`.
- **Breaking:** `DfInput` with `input-type="number"`: a bound value outside `min` and `max`, or with more decimals than
  `precision`, is kept until the user leaves the field; on blur `v-number-input` writes it set to the nearest bound and
  rounded to `precision`. Entering the field does not write a correction; a step control writes the stepped value,
  limited to `min` and `max`.
- **Breaking:** `DfDateTime` with `input-type="date"` reads a bound value by its date part as written, in every
  browser zone and with any `timeZone`: `2026-07-15T23:30:00+02:00` shows 15 July also where that instant falls on
  16 July. A bound value whose date is not `YYYY-MM-DD` or names a day that does not exist is not read (see Fixed).
  The value written is `YYYY-MM-DD`.
- `DfActions`: the breakpoint of the responsive render options is Vuetify 4's display breakpoint (with the default
  thresholds `sm` 600 px, `md` 840 px, `lg` 1145 px, `xl` 1545 px); `xxl` renders the `xl` options.
- Buttons follow Material Design 3: their labels are not uppercase.
- `DfSelect`: the text of a single select's chip has the class `text-body-large`.
- `DfSelect`: keys while the menu is open. The highlighted option is the option focused with the arrow keys or, while
  text is typed, the first match; it is outlined in the theme's primary colour, apart from the chosen options. While the
  input has the focus and the menu renders the highlighted option, the input's `aria-activedescendant` names it. Tab
  picks the highlighted option (a multiple select adds it and never removes it) and closes the menu; the browser moves
  the focus from the input, past the clear button, which is out of the tab order while the menu is open. Inside a
  dialog, Tab on the last field moves the focus to the dialog's first element. Without a highlighted option, Tab picks
  nothing. Enter picks the highlighted option and closes the menu of a single select; in a
  multiple select it toggles the option and the menu stays open. A key that confirms an option clears the typed text.
  Shift+Tab closes the menu without a pick and moves the focus back. After Tab, Shift+Tab, Enter or Escape closes the
  menu, choices that arrive later do not open it again; typing, a click, ArrowDown, ArrowUp or Enter does. Keys of an
  IME composition (`isComposing`, or keyCode 229 right after the composition ends) are left to the input.
- `DfFile`: the field is highlighted only while files are dragged over it, and the highlight clears when the drag
  leaves the field. A disabled or read-only field shows no highlight and takes no dropped file.
- `DfRtfEditor`: the editor sets the spacing of its content: headings, paragraphs, lists, block quotes, code blocks,
  horizontal rules and tables have their own margins, lists are indented inside the editing area, a block quote has a
  left border and the last block has no bottom margin. The browser's default margins do not apply.
- Markdown messages (labels, hints, errors): block elements have no margins and lists are indented by 1.5em.
- `DfFile`, `DfImage`: drag and overlay backgrounds mix the theme colour with `color-mix()`, so they also work with a
  theme colour that has an alpha channel.

### Added

- `DfFile`: a file pasted into the focused field is uploaded.
- `dateInZone(value, timeZone?)`: the date (`YYYY-MM-DD`) of an ISO 8601 instant in an IANA zone or the browser's
  zone; with `'wall'` and for a value without an offset, the date part as written.

### Fixed

- `DfRtfEditor` does not style the page's `body` when printing.
- `DfRtfEditor` writes the value only when the user edits the content. A click into the editor, also a disabled one,
  wrote the value with an empty paragraph (`<p></p>`) added after a document that ends with a list or another block
  that is not a paragraph.
- `DfRtfEditor`: the toolbar's buttons are disabled while the field is read-only, all but Select all, which selects the
  content for copying; while the field is disabled, the whole toolbar is disabled and dimmed. The buttons stayed
  enabled, and a toolbar button operated with the keyboard edited the value of a disabled field. A read-only or
  disabled editor shows no selection popup, whose buttons edited the value.
- `DfRtfEditor`: a click on the floating field label moves the focus into the editor.
- `DfDateTime`: a bound value that is not a date, or names a day or a time that does not exist (`2026-02-30`,
  `25:00`), is not read, in every mode and zone: it is reported with `console.error` once per value, naming the
  field, the value and the reason; the field holds the error `vuetify-inputs.invalid_date` or
  `vuetify-inputs.invalid_time`, so a bound control is invalid at once; and the field shows the value as written. The
  value is unchanged until the user edits it. Such a value is not shown as a following day, and datetime mode in the
  browser's zone does not throw. In the browser's zone a datetime value is read in the same form as in the other
  zones (`YYYY-MM-DD`, then `T` or a space and a time from `HH:mm`); `20260715` is not read.
- `DfDateTime`: the errors `vuetify-inputs.invalid_date` and `vuetify-inputs.invalid_time` move to a control that
  replaces the bound one, and typing the shown date or time again after text that is not read removes that text's
  error.
- `DfFile`: the download button shows no native button border or background, and shows a focus outline.
- `DfSelect` without `allowNull`: Backspace and Delete in the search input do not empty the selection, also with
  keyCode 229 (a virtual keyboard or an IME). A single select keeps its choice; a multiple select removes chips down
  to the last one, which stays. Backspace and Delete still edit the typed text.
- `DfSelect` with `multiple` and without `allowNull`: a click, Enter or Space on the menu option of the last chosen
  choice keeps the choice; the value and the chip stay.
- `DfSelect`: the menu closes without a transition, and opens with a fade and a grow; while it fades in, a click on it
  does nothing and does not reach the page under it. The clear button or a chip's
  close button that Shift+Tab reaches right after the menu closes keeps the focus; it moved back to the input once the
  close transition ended.

## [0.16.6] - 2026-11-28

### Added

- `DfSelect`: slot `clear`, which replaces the clear button. It takes Vuetify's `clear` slot props, with `props` holding
  `aria-label` (`Clear {label}`), `onClick`, `onKeydown` (Enter and Space clear) and `onFocus` / `onBlur`: bound on a
  `<button>`, they make it a clear button in the tab order. It is rendered where the clear button is.
- Translatable string `ClearField` (`Clear {label}`): the accessible name of a field's clear button.
- `DfDateTime`: prop `timeZone` and setting `timeZone` (default: the browser's zone) for datetime mode. An IANA name
  shows and edits the value's wall-clock date and time in that zone and writes it with that zone's offset at that time
  (a skipped time moves forward by the gap, a repeated time takes its first occurrence); a bound value with an offset is
  converted to that zone. `'wall'` reads and writes the value without an offset (`YYYY-MM-DDTHH:mm:ss`) and without
  conversion, also where the browser's zone skips or repeats that time; a bound value's offset is ignored. An unknown
  name is reported with `console.warn` and the browser's zone is used.

### Fixed

- The clear button of `DfSelect`, `DfColor`, `DfDateTime`, `DfFile`, `DfImage` and `DfRtfEditor` is a native
  button in the tab order, named `Clear <label>`, shown while the field holds a value and accepts input. A click,
  Enter or Space clears the value (a held Space clears once) and focus moves to the field's input; Enter does not open
  the menu of a `DfSelect`.
- `DfRtfEditor`: the clear button empties the text.
- `DfSelect`: the input is described by the text of the chips of the chosen choices, which an input that shows chips
  does not hold as its own text, followed by the field's message row and the application's `aria-describedby`. An
  `aria-describedby` the application passes no longer replaces the message row.
- `DfDateTime`: time mode no longer shifts the time on a day the browser's zone changes its offset.
- `DfDateTime`, `DfColor`: the input that opens the picker carries its popup semantics: `role="combobox"`,
  `aria-haspopup="dialog"`, `aria-expanded` and, while the picker is shown, `aria-controls`; the picker's menu has
  `role="dialog"` and the field's name. The field's `div.v-field` no longer carries `aria-haspopup`, `aria-expanded`,
  `aria-controls` and `aria-owns` (axe `aria-allowed-attr`). A read-only field carries none of them.

## [0.16.5] - 2026-11-27

### Added

- `DfSelect`: a choice's `text` takes `RenderContent` - plain text, `MdString`, `HtmlString`, a component, or a function
  answering one, read on every render, so that it can follow the locale. The option and the chip render the content;
  the search filter, the text field rendered before hydration and the chip close button's label take its text
  (`renderContentText`, of an `MdString` once rendered as markdown). An option with rendered content is named by its
  text, a line break read as a space. Other values are shown as `String(value)`.
- `DfSelect`: prop `noDataText` (`RenderContent`, default the translatable `NoChoices`, "No choices"), shown in the menu
  when there are no choices to show; while choices are being fetched the menu shows the translatable `Loading`.
- `DfSelect` with `fetchChoices`: props `minQueryLength` (default `0`) and `minQueryText` (default the translatable
  `MinQuery`, "Type at least {count} characters"). A search text shorter than `minQueryLength` is not fetched, the
  loaded choices are reduced to the chosen ones and the menu shows `minQueryText`.
- `DfSelect` with `fetchChoices`: prop `fetchDebounce` (milliseconds, default `0`). A search text is fetched once it
  has not changed for that long; an empty search text and loading the choices for the value's ids are not delayed.
- Peer dependency `markdown-it` (`^14.1.0 || ^15.0.0`) in place of `vue-markdown-render`: `MessagesWidget` renders an
  `MdString` with it into a `<div>`, with the string's `options` and `plugins`, as before.
- `MessagesWidget`: prop `itemAttrs`, attributes for the element of every rendered item, or a function
  `(item, index)` that gives them per item. They merge with the item's own bindings as Vue merges props: classes,
  styles and listeners add up, any other attribute replaces the item's own.
- `DfInputHint` and `DfLabel` inside an input (a component that calls `useInputBase()`) take the input's shown errors,
  hint and label where their `errors`, `hint` and `label` props are not given; `DfLabel`'s `label` prop is optional.
- `useInputBase()` returns `cssClass`: the `cssClass` prop, then the control's `extra.cssClass`.

### Fixed

- `DfSelect`: the list of a menu without options (role `list`) carries no `aria-multiselectable`.
- `DfFile`, `DfImage`, `DfDateTime` and `DfRtfEditor` take the `cssClass` of the bound control's `extra` when the
  `cssClass` prop is not given.

## [0.16.4] - 2026-11-26

### Added

- `DfInput` with `input-type="number"`: prop `anyDecimalSeparator` and plugin option of the same name (default off).
  `.` and `,` both act as the decimal separator: a typed one inserts the decimal separator `v-number-input` uses, a
  second one is ignored. In pasted text, a separator repeated with no other one is a thousands separator
  (`1.000.000` gives 1000000); otherwise the last `.` or `,` is the decimal separator and the earlier ones are dropped
  as thousands separators (`1.234,56` and `1,234.56` give 1234.56).

## [0.16.3] - 2026-11-26

### Fixed

- `DfInput` with `input-type="number"`: typed text replaces a value with trailing zeros also when the field is
  focused while a render is pending, e.g. right after another field is left (`0.00` + `2` gave `02`).

## [0.16.2] - 2026-11-26

### Fixed

- `DfInput` with `input-type="number"`: a value with trailing zeros (`1.00`) is replaced by the typed text when the
  whole text is selected on focus (keyboard focus, Playwright `fill`). `v-number-input` trims the zeros on focus and
  the replaced text lost the selection, so the typed text was appended (`1.00` + `7` → `17`).

## [0.16.1] - 2026-11-19

### Changed

- The package is ESM-only. The `require` condition, the `main` field and the UMD artifact
  (`dynamicforms-vuetify-inputs.umd.cjs` and its map) are gone; `exports` resolves one build. A CommonJS consumer
  reaches the library through `require()` of an ES module, which Node supports from 20.19 and 22.12. `exports` also
  publishes `./package.json`.

## [0.16.0] - 2026-11-14

### Added

- `df-actions` prop `simple`: each action renders as one native `<button>` instead of a `v-btn`, for the smallest DOM
  and the fastest render where many actions show at once (an action column in a grid). The button has no background
  or border and takes the surrounding text colour and font. Icon, label, accessible name, `passthroughAttrs`, disabling,
  `aria-busy` during a run, visibility and execution follow the same rules; a run shows no spinner.

### Removed

- `helpText` (prop and `Extras` property): no component rendered it; the field description is `hint`.

### Fixed

- `df-actions` names a button that does not show its label: the label's plain text is its `aria-label` and `title`,
  also where a breakpoint hides the label. `passthroughAttrs` override both. `ResolvedActionRenderOptions` has the
  text in `accessibleLabel`.
- The icon-only buttons of the `df-rtf-editor` toolbar that render through `df-actions` have an `aria-label`.
- `df-select`: Enter and Space on a chip's close button remove the chip instead of opening the menu, and focus moves
  to the next chip's close button or to the input.
- `df-select`: a chip's close button is labelled with the chip's text (`Remove {choice}`, key `RemoveChoice`).
- `df-select`: choice icons in chips and options are hidden from assistive technology.
- `df-select`: an id of the value that no choice covers and that is blank (such as `''`) no longer adds an option and a
  chip without text; a multiple select keeps it in the value through the user's edits.
- `df-select`, `df-file`, `df-image`: the progress bar has an accessible label (`Loading`, `Uploading`).
- `InputBase` gives its `v-field` the `v-input`'s id: the field label of `df-date-time`, `df-file`, `df-image` and
  `df-rtf-editor` names the control the user operates, and the control's `aria-describedby` references the hint and
  error row. The default slot's `props` carry `aria-labelledby`, `aria-label`, `aria-describedby` and `aria-invalid`
  (`InputBaseControlProps`).
- `df-date-time`: the date and the time input are named by the field label followed by `Date` or `Time` (new
  translation keys `Date` and `Time`), and carry a `name` only where the field has one.
- `df-file`: the field label names the file input, and the stored file's name describes it.
- `df-rtf-editor`: the editable element carries the field label, the hint and error row, `aria-multiline`, and
  `aria-readonly` while the field accepts no input; it is the element the field label's `for` names, and a click on
  the field label focuses it.
- `df-select` keeps Vuetify's link from the input to the hint and error row.
- Every input sets `aria-invalid="true"` while errors are shown.
- While errors are shown, the hint stays in the message row, visually hidden, so assistive technology reads it with
  the errors (`DfInputHint` prop `hint`).
- `df-checkbox` no longer passes `variant`, `bg-color`, `placeholder` and `persistent-placeholder` to the native
  checkbox.

## [0.15.6] - 2026-11-11

### Added

- `df-input-group`: one field's frame, label and message row around several inputs, e.g. a set of checkboxes. Its
  children render without frames of their own; a bound `Group` or `List` shows the errors of all its elements.
- `selectShownErrorsDeep(element, settings)`: the shown errors of an element and of every element it contains.
- Variant `inverted`: `solo-inverted` with the colours inverted always, not only while focused.

### Fixed

- Fields on one row keep their controls level when a neighbour is taller because of a hint or an error: the extra
  height of a stretched field goes below its message row instead of into its control.
- `df-color` keeps its colour swatch visible while focused in the `solo-inverted` variant.

## [0.15.5] - 2026-11-03

### Added

- `df-color` has a `picker-prepend` slot: content in the menu above the picker. Its props are the pending color
  (`color`), `select(color)`, which makes a color the pending one, and `save()`, which writes it to the field.
- `df-color` with `picker="none"` shows only the `picker-prepend` slot in the menu, with OK and Cancel.

## [0.15.4] - 2026-10-31

### Added

- `df-image` pastes an image from the clipboard: with a paste button at the top right corner, and with Ctrl+V while
  focus is in the field.

## [0.15.3] - 2026-10-26

### Fixed

- `df-checkbox` with the `plain` or `underlined` variant has the height of a field of the same density, and its label
  is on the line of the field's text.

## [0.15.2] - 2026-10-24

### Fixed

- `df-select` no longer writes into the value when it is set up, mounted or enabled, when choices load, or when the
  value is set from outside; it writes only when the user edits the selection. A form with a select no longer starts
  out changed.
- `df-select` with `multiple` keeps an empty array as an empty array instead of turning it into `null`. Closing the
  last chip leaves an empty array; the clear button sets `null`.
- `df-select` with `allowNull: false` no longer selects the first choice by itself; an empty value stays empty until
  the user selects a choice.
- `df-select` keeps ids that no choice covers in the value and shows them with a choice whose text is the id, until
  choices that cover them are loaded or given.
- `df-input` with `inputType: 'number'` no longer writes the value `v-number-input` corrects to `min`, `max` or
  `precision` on mount; the corrected value is written when the user enters the field.

## [0.15.1] - 2026-10-21

### Added

- `df-color` prop `alpha` (default `true`). `false` runs the picker in `hex` mode without the alpha slider and the alpha
  modes, and the component's format check accepts only `#rgb` and `#rrggbb`; any other value gets an error of code
  `vuetify-inputs.invalid_opaque_hex_color`.
- `df-color` prop `normalize: (value: string) => string`, applied to a valid color: the swatch, the color confirmed in
  the picker, a typed color when the field loses focus or Enter is pressed, and `preview` events carry the normalized
  color. The picker's own model keeps the color as picked.
- `df-color` event `preview: string | null`: the pending color while the picker is open, emitted when it opens and on
  every change in the picker; `null` when it closes.
- `df-color` hexagon palette, selected with `picker: 'hexagon'` (default `'generic'`, Vuetify's color picker): cells
  of OKLCH colors around a grey centre, the outer ring at the largest chroma each hue has inside sRGB. Props
  `hexagonRings` (default 5, 61 cells) and `lightnessLevels`: `undefined` (default) for any lightness from 0 to 1 on
  a slider, an integer `n` for `n` levels evenly spaced from 0 to 1, or an array of levels; 2 to 15 levels are
  selected with a row of square buttons, 16 or more with a segmented bar. Library strings `ColorPalette`, `Lightness` and
  `LightnessRange`.

### Fixed

- `df-color` picker menu is as wide as the picker instead of the field, with the actions under the picker.

## [0.15.0] - 2026-10-20

### Added

- `ERROR_NAMESPACE`, exported from the package root: `'vuetify-inputs'`, the namespace of every error code the
  library raises.

### Changed

- Every error code the library raises is `<namespace>.<code>` in the namespace `vuetify-inputs`:

  | 0.14.2 | 0.15.0 |
  | --- | --- |
  | `invalid_hex_color` | `vuetify-inputs.invalid_hex_color` |
  | `invalid_date` | `vuetify-inputs.invalid_date` |
  | `invalid_time` | `vuetify-inputs.invalid_time` |
  | `file_gone` | `vuetify-inputs.file_gone` |

  An empty code still means an error whose `detail` is text in the user's language. A code the application gives an
  error is used as given.
- Requires `@dynamicforms/vue-forms` 3.0.0-alpha.3, whose error codes carry the namespace `vue-forms`
  (`peerDependencies` `^3.0.0-alpha.3`).

## [0.14.2] - 2026-10-15

### Added

- `df-date-time` keyboard navigation in an open picker: left and right move the date by a day and the time by an hour,
  up and down move the date by a week and the time by a minute. Right on the last column of the calendar goes to the
  same row of the next month and left on the first column to the same row of the previous month. Enter writes the
  choice and Escape closes the picker.
- `df-date-time` selects the text of the date or the time when it receives focus, so typing replaces it.
- `df-date-time` reads short forms of a typed date and time, such as `1206` for 12 June and `1843` for 18:43. A date is
  read in the order of day, month and year of the display format in the component's locale.

### Changed

- Requires `@dynamicforms/vue-forms` 3.0.0-alpha.2 (`peerDependencies` `^3.0.0-alpha.2`).
- `df-date-time` reads typed text when the field loses focus or on Enter and leaves it as typed until then. Text it
  cannot read stays in the field, the value is left as it is, and the field holds an error of code `invalid_date` or
  `invalid_time` until the text is read or the value changes.
- `df-date-time` closes its picker when text is typed into the field and when the field loses focus. A click in the
  picker leaves the focus in the text field. Space opens the picker only while the field's text shows the value; in
  edited text it types a space.

### Removed

- `useFileTouchKeepAlive`, the keep-alive `df-file` and `df-image` use internally. `setFileGoneError` is still
  exported.

### Fixed

- `df-date-time` with `inputType: 'time'` writes a time chosen in the picker as `HH:mm:ss`, as it writes a typed time.
- `df-file` and `df-image` write only the latest upload into the field. An upload superseded by another upload, a
  clear or a value set on the field while it runs writes nothing, and its identifier is deleted.
- A touch that reports a file gone clears `df-file` and `df-image` only while the field still holds that file.
- `df-image` shows the image of a value set on the field after an upload instead of the uploaded one, and `df-file`
  shows its identifier.
- `clearable: false` hides the clear button of `df-file` and `df-image`.
- `df-file` and `df-image` touch and delete only a temporary upload: the identifier the component's last upload
  returned, while the field holds it and, where a `control` is bound, it is not the control's `originalValue`.
  Clearing any other identifier sets the value to `null` without calling `comms.delete`; a value the field is given is
  not touched. An upload that replaces a temporary upload deletes the replaced one.
- `df-select` with `allowTags` keeps a value set from outside that is not among its choices.
- `df-select` with `multiple` and `allowNull: false` offers no close button on its last chip.
- `df-select` lays its chips out again when the field's width changes: chips that fit on one row again take the clear
  button and the menu arrow back beside them.
- `df-date-time` reads a typed `12:xx AM` as `00:xx` and `12:xx PM` as `12:xx`.

## [0.14.1] - 2026-10-13

### Changed

- An input bound to an element whose `effectiveAccess` is `'readonly'` is drawn read-only instead of disabled: it is
  not greyed out and its text can be selected. `'disabled'` and `'disabled-null'` are drawn disabled as before.
- A read-only input shows no clear button, `df-color` and `df-date-time` open no picker menu, and `df-file` uploads
  no file dropped on it.

### Fixed

- `<df-actions>` disables a button while its action's `executable` is `false`: also while an `ExecuteAction`
  handler returns `false` from `canExecute()`, as a `SubmitAction` does while its target is invalid or a validation
  is running.

## [0.14.0] - 2026-10-13

### Removed

- `Action.closeAction()`, `Action.yesAction()` and `Action.noAction()`, and the translation keys `Yes`, `No` and
  `Close`. An application builds these actions with `new Action()`.

## [0.13.0] - 2026-10-12

### Added

- `MessagesWidget`, `MdString`, `RenderableValue`, `SimpleComponentDef`, `ClassType`, `ClassTypes`, the
  `RenderContent` types, `isSimpleComponentDef` and `isCallableFunction`, which `@dynamicforms/vue-forms` 3.0 no
  longer exports. `RenderableValue` takes `(content, classes?)`, and `kind` names the form of its content.
  `MessagesWidget` renders markdown with `vue-markdown-render` without a global registration.
- The `errorText` setting and its type `ErrorText`: the content an error renders as, plain text, an `MdString`, an
  `HtmlString` or a `SimpleComponentDef`. An error renders as its `detail` where the setting is not given or returns
  `undefined`. `errorText(error, settings)` returns what a component renders for an error.
- `translate(key, params?)`, the current translation of one of the library's strings.
- `useInputBase()` takes the errors a component finds in the value itself, reported where no `control` is bound.
- `HtmlString`: content rendered as the inner HTML of a `div`, not sanitized.
- `ErrorInput` (`RenderContentNonCallable | Partial<ErrorDescription>`) and `toErrorDescription(error)`. The `errors`
  prop of every input, `<df-input-hint>`'s `errors` and `MessagesWidget`'s `message` take content in any of the four
  forms (a string, an `MdString`, an `HtmlString` or a `SimpleComponentDef`), which renders as it is, and error
  descriptions with members missing; a missing `code` is `''`, `params` `{}`, `detail` `''` and `origin`
  `'application'`.
- A label - the `label` prop and an element's `extra.label` - is content in any of the four forms. Vuetify is given
  its text.
- `isRenderContent(value)` and `renderContentText(content)`.
- `SimpleComponentDef.children`: content in any of the four forms, or an array of it, rendered as an element's
  children or a component's default slot. A string child renders as text. `RenderableValue.componentChildren` returns
  them as an array.
- `InputBaseSlotProps`, the props of `InputBase`'s default slot.
- Server-side rendering: `df-select` renders a read-only text field with the chosen choices' text, `df-date-time`
  and `df-color` render without their pickers, and `df-rtf-editor` renders the value's text without the toolbar, on
  the server and, with Vuetify created with `ssr: true`, until mounted. The [Server-side rendering](/guide/ssr) guide.
- The `translate`, `translateNamespace` and `dateTimeLocale` settings: per app, in place of `translateStrings` and
  `DateTimeLocaleConfig`, which are per process. `translate()` called while a component renders uses its app's.
- `ResolvedActionRenderOptions`, what `getRenderOptionsForBreakpoint()` returns: `ActionRenderOptions` with the
  label read.
- A double-click on a day in `<df-date-time>`'s date picker, on its clock, or on the color area of `<df-color>`'s
  picker selects the choice and confirms it. For 600 ms after a picker changes what it shows - its view, or the
  month of the date picker - a double-click does not confirm.

### Changed

- **Breaking:** requires `@dynamicforms/vue-forms` 3.0 (`peerDependencies` `^3.0.0-alpha.1`).
- **Breaking:** requires `@dynamicforms/translatable` 0.3 (`peerDependencies` `^0.3.0`). `translateStrings(t,
  namespace?)` takes the application's translation function in place of a callback, and the strings follow the
  reactive state `t` reads, such as vue-i18n's locale.
- **Breaking:** `<df-color>` without a `control` reports a value that is not a hex color as a `ValidationError` of
  code `invalid_hex_color`, shown once the field is touched, in place of a Vuetify rule message.
- An error of the `errors` prop is selected as the `ValidationError` of its `toErrorDescription()` and renders as it
  was given. An error without a code renders as its `detail`, without a call to `errorText`. `setFileGoneError()`
  sets an error with the code `file_gone` and the origin `'server'`.
- `Action.defaultConfirm` and `defaultReject` are vue-forms' getters and answer `false` where the value states
  nothing.
- `Action.closeAction()`, `yesAction()` and `noAction()` label the action with `() => translate(key)`, so an action
  that exists follows a locale switch. `Action.label` returns the string the label gives now.
- **Breaking:** `<df-color>` writes a color chosen in its picker when OK or a double-click confirms it, as
  `<df-date-time>` does; Cancel and closing the menu leave the field as it was.
- **Breaking:** requires `vue-cached-icon` 3.2 (`peerDependencies` `^3.2.0`), which fetches no icon on the server.
- **Breaking:** in the pickers of `<df-date-time>` and `<df-color>`, Cancel is enabled before a change and closes the
  picker; OK is enabled once the choice differs from the value. Their labels are the library's strings `Cancel` and
  `Ok`, translated as the other strings are, in place of Vuetify's `$vuetify.confirmEdit.cancel` and
  `$vuetify.confirmEdit.ok`.
- **Breaking:** `SimpleComponentDef` has no `componentVHtml`, and an `innerHTML` in its `componentProps` is dropped.
  HTML content is an `HtmlString`.
- **Breaking:** `<df-input-hint>`'s `message` takes `RenderContentRef | RenderableValue[]`: a string, an `MdString`,
  an `HtmlString`, a `SimpleComponentDef`, a function or a ref, or an array of `RenderableValue`s. An error goes in
  `errors`.
- **Breaking:** `useInputBase()`'s `shownErrors` is `ComputedRef<ErrorInput[]>`: an error of the `errors` prop is
  shown as it was given. `DfLabelProps.data.label` is a string; `<df-label>` renders `label.text`, and `data.label`
  where `label.text` is empty.
- **Breaking:** `Label.text` is `RenderContentNonCallable`. Code that reads it as a string reads
  `renderContentText(label.text)`.
- **Breaking:** `ActionRenderOptions.label` is `MaybeRefOrGetter<string>`: a string, a ref or a function, read while
  the action renders. `getRenderOptionsForBreakpoint()` returns `ResolvedActionRenderOptions`, whose `label` is a
  string.
- `<df-file>` and `<df-image>` mark the field touched when an upload returns and when the field is cleared,
  `<df-date-time>` when a value picked in its menu is saved and when the field is cleared, and `<df-color>` when a
  color picked in its menu is saved. vue-forms' default `ErrorPolicy` removes an error of origin `'server'` when the
  field is marked touched with a changed value.

### Fixed

- A single `df-select` keeps the search input beside its chip while it has focus; the input took a minimum width of
  64px and wrapped under a long chip before anything was typed. The input's minimum width is the text typed into it,
  up to the width of the field: it wraps to a line of its own when the text does not fit beside the chip.
- `<df-rtf-editor>` writes nothing into the field when it mounts or when it is disabled or enabled. It wrote its own
  serialization of the value (`<b>` as `<strong>`), which marked a field the user had not edited as changed.
- `df-select` calls `fetchChoices` in the browser only; a rejected call is logged with `console.error` in place of
  an unhandled rejection, which ended a server process.
- `<df-input>` with `input-type="number"` marks its control touched on blur, so its validators' errors are shown.
- `vitepress-plugin-crosslinks` is a dev dependency of the documentation, not a peer dependency of the package.
- The emitted declarations import no type from a path a consumer cannot resolve: `InputBase`'s slots are typed by
  `InputBaseSlotProps`, `DfLabelProps.data` is `{ label?: string; props?: Record<string, unknown> }`, and
  `<df-rtf-editor>` exposes no template ref of its toolbar or editor.
- `registerVuetifyComponents` registers every Vuetify component the library renders: `VBtnGroup`, `VBtnToggle`,
  `VCard`, `VCardActions`, `VDivider`, `VList` and `VListItemTitle` are added.

### Removed

- **Breaking:** `translatableStrings`, replaced by `translate()`.
- **Breaking:** the `InvalidHexColor` string, replaced by the error code `invalid_hex_color`.

## [0.12.1] - 2026-10-01

0.12.0 was withdrawn from npm; what changed relative to 0.11.7 is listed here.

### Added

- Every component shows `shownErrors`: an error whose origin is `'server'` at once, every other once the field is
  touched, and nothing for a field that is sent nowhere. The `shownErrors` setting replaces the rule with a condition
  of the application's own, asked for each error with the default answer; `useShownErrors(element)` shows a
  template's own errors - a group's - by the same rule, and `selectShownErrors()` is the rule itself.

### Changed

- **Breaking:** requires `@dynamicforms/vue-forms` 2.0.2 (`peerDependencies` `^2.0.2`). Its `access` decides what an
  input sends, whether it is validated and, through `effectiveEnabled`, whether it accepts typing; `visibility` is
  presentation alone. See the vue-forms migration guide.
- **Breaking:** `useInputBase()` returns `shownErrors` in place of `showErrors`, an empty array rather than `undefined`
  while nothing is to be shown.
- **Breaking:** the `visibility` prop takes `'full'`, `'invisible'`, `'hidden'` or `'suppress'`; a `DisplayMode`
  constant, a number or an upper-case name throws.
- **Breaking:** `ActionDisplayStyle` is the string type `'button' | 'text'` rather than an enum, and `renderAs` takes
  one of the two; `ActionDisplayStyle.BUTTON`/`.TEXT`, numbers and upper-case names are gone, and an unknown
  `renderAs` throws where it was drawn as a button. `isActionDisplayStyle()` and `actionDisplayStyles` are exported.
- `<df-datetime>` writes into the field only when the user edits the date or the time. A bound value is shown in the
  user's local time and stays in the field as it was given, so displaying a record no longer rewrites it into the
  local offset or marks the field as changed.
- `<df-select>` with `allowNull: false` selects the first choice only while it is drawn editable, and selects it at
  the moment it becomes editable. A select in a section that accepts no input no longer writes the first choice into
  its field on mount, and one whose field accepted no input at mount no longer stays empty once it does.
- `<df-file>` and `<df-image>` write into a field that accepts no input: an upload that finishes after the field was
  disabled keeps its identifier, and a touch that rejects with `FileGoneError` clears the field.

### Fixed

- `<df-datetime>` writes the offset in force on the date written rather than today's. In a time zone with daylight
  saving time a value on the other side of the change from today stopped the component with "Maximum recursive
  updates exceeded" on mount, and an edited time on such a date was written an hour off.
- `<df-datetime>` in `date` mode reads a date without a time as that day in local time. West of Greenwich it was read
  as UTC midnight, shown as the previous day, and the component stopped with "Maximum recursive updates exceeded".

## [0.11.7] - 2026-09-29

### Fixed

- `<df-select>` bound with `v-model` no longer swaps between the new and the previous value without end after a
  selection. The component compared the written value against `modelValue` before the parent had passed the new
  value back, took the old one as a refused write and emitted it again. Affected single and multiple selection
  since 0.9.0; a `<df-select>` bound through `control` was not affected.

## [0.11.6] - 2026-09-25

### Fixed

- `<df-select>` with `fetchChoices` and `multiple` no longer clears its value on mount. While the setup-time
  `fetchChoices` call was still loading the choices for the value, the component reconciled the value against the
  still-empty choices and wrote the empty result back into the model, so a field opened with a value showed no chips
  and held `null`. A value is now reconciled only once `fetchChoices` has answered for all its ids; an id it returns
  no choice for is still dropped then, as before.
- `<df-select>` with `fetchChoices` resolves the ids of a value set from outside the component after mount (a form
  loading another record into the same field) through `fetchChoices`' idValue, instead of dropping every id the
  already loaded choices do not cover.
- `<df-select>` with `fetchChoices` shows the chips for its value when read-only. The setup-time call used to be
  skipped for a read-only field, leaving it without choices to display the value by.

## [0.11.5] - 2026-09-22

### Changed

- `<df-rtf-editor>` no longer loads Lato and Oswald from Google Fonts on its own. The editing area and its named
  block styles (article category, Title, Subtitle, Info box, Side quote) now default to `font-family: inherit`,
  taking on whatever font the surrounding page already set, and a new `fontFamily` prop sets it explicitly. An
  application that wants the previous look back loads Lato/Oswald itself and passes `font-family` accordingly;
  loading a web font is an application concern, not something this library should do behind the scenes.

## [0.11.4] - 2026-09-22

### Added

- `<df-actions>`'s `buttonDensity` prop, forwarded to each button's `density`. Defaults to Vuetify's own
  `'default'`, unchanged from before.
- `toolbarButtonSize`/`buttonSize` props now type as a set of named Vuetify sizes (`'x-small' | 'small' |
  'default' | 'large' | 'x-large'`) in addition to an arbitrary string or number, so an IDE suggests the named
  sizes instead of collapsing the prop's type to a bare `string`.

### Fixed

- `<df-rtf-editor>`'s toolbar buttons render at `density="comfortable"`, closing the gap between an icon button's
  box and the icon inside it that Vuetify's default icon-button density otherwise leaves. At `size="small"` an
  icon button now renders at 28px instead of 40px, and at `size="x-small"` at 20px instead of 32px.
- `<df-rtf-editor>`'s toolbar buttons disable immediately when the editor becomes non-editable. `setEditable()`
  emits `update`, not `transaction`, so a toolbar computed that only re-evaluated on `transaction` kept reading
  the editor's previous `isEditable` value until the next actual edit.
- `<df-rtf-editor>`'s label no longer draws over a wrapped toolbar's second (or later) row. It was positioned by
  a fixed offset tuned for a single-row toolbar; the offset now tracks the toolbar's actual measured height.

## [0.11.3] - 2026-09-06

### Added

- `<df-rtf-editor>`'s `toolbarButtonSize` prop sets the size of every toolbar button (`v-btn`'s `size`, or
  `<df-actions>`'s `buttonSize` for the grouped clusters), so an app can render a bigger or more compact toolbar
  without overriding the component's internal markup.

### Fixed

- `<df-rtf-editor>`'s toolbar buttons render at a consistent size again. The static button clusters (undo/redo,
  bold/italic, alignment, lists) now render through `<df-actions>` rather than `v-btn-group`/`v-btn-toggle`,
  whose child `v-btn`s only inherit a handful of props (`height`, `color`, `density`, `variant`, `size`) from
  the group - not `rounded`, as 0.11.2 fixed - and are sized by a different formula than a standalone icon
  button of the same nominal size. The remaining cluster that hosts dropdown menus (horizontal rule, link,
  image, media, table, blockquote) - which `<df-actions>` has no slot to render - is now a plain flex row
  styled the same way, rather than a `v-btn-group`, so its buttons match the rest of the toolbar.

## [0.11.2] - 2026-09-06

### Fixed

- `<df-rtf-editor>`'s toolbar icon buttons are `rounded="sm"` again. `v-btn-group` and `v-btn-toggle` only style
  their own container with the `rounded` prop; they don't forward it to child `v-btn`s, so a toolbar button fell
  back to its default 50% circular radius and default (larger) icon-button size instead of matching the group.

## [0.11.1] - 2026-09-05

### Fixed

- `<df-rtf-editor>` emits `''` as `modelValue` when the document holds no actual content (no text, no image,
  no embed), instead of the empty paragraph's serialized HTML (`'<p></p>'`). A `required` rule checking for a
  falsy `modelValue` now correctly rejects an editor the user left empty.

## [0.11.0] - 2026-09-01

### Added

- `InvalidHexColor` to `translatableStrings`: the message `<df-color>` shows when a typed value isn't a hex color
  and no `control` validator is set. `translatableStrings.LinkUrl` now also names the `<df-rtf-editor>` bubble
  menu's `window.prompt()` for a link over selected text, alongside its existing use as the link menu's URL field
  label.

### Changed

- **Breaking:** `translatableStrings` is now backed by `@dynamicforms/translatable` and is reactive: a component
  already on screen, `<df-rtf-editor>`'s toolbar and heading dropdown included, picks up a later `translateStrings`
  call without remounting.
- **Breaking:** `translateStrings`'s callback now takes `(key, defaultValue)` instead of `(key)`, and a key it
  declines resets to its English default rather than keeping whatever a previous call set it to - each call is now
  a complete statement of the current locale, not a patch on top of the last one.
- Bumps the `@dynamicforms/vue-forms` peer range to `^1.0.0` and adds `@dynamicforms/translatable` (`^0.1.0`) as a
  peer dependency.
- `<df-rtf-editor>`'s toolbar buttons are rounded rectangles grouped with `v-btn-group`, rather than individual
  circular icon buttons - an active button's background reads as a segment of its group instead of a colored
  circle sitting on its own. The alignment buttons are a `v-btn-toggle`, since only one alignment is ever active.

## [0.10.5] - 2026-08-27

### Added

- `<df-image>`, an image upload field: a preview of the current image, a drag & drop zone, and a button opening
  the browser's file dialog. It shares the `FileComms` contract with `<df-file>`, with the difference that
  `upload` must resolve to a URL the component can render directly as the image's `src`.
- `dfInputComponentsByTag`, every component this library draws with, keyed by the tag that names it, and
  `DfInputComponentTag`, the union of those tags. A rendering layer that resolves a component out of a map rather
  than through Vue's resolver kept a list of its own, which had to be extended by hand whenever this package gained
  a component and drew nothing at all until it was.
- `DfInputHintProps` and `DfLabelProps` are declared alongside the other components' props and exported through
  `DfInputComponentProps`. The two components declared their props inline, so a caller building `<df-input-hint>` or
  `<df-label>` from a layout had nothing to type the props object against.
- `BreakpointsJSON` takes a second type argument for what a breakpoint may state, defaulting to the whole of the
  options type. `ActionBreakpointRenderOptions` is what it is given for an action: `ActionRenderOptions` without
  `name`, `defaultConfirm` and `defaultReject`, which belong to the action rather than to a screen width and are
  now a type error at a breakpoint.
- `<df-rtf-editor>`'s toolbar gained a "Style" dropdown applying named, class-based looks (article category, title,
  subtitle, info box, side quote, marker, spoiler, and dark/bright code) to the current block or selection, and a
  media-embed tool that turns a pasted YouTube or Vimeo URL into a responsive player (any other URL is inserted as
  a plain link instead).
- `<df-file>`/`<df-image>`'s keep-alive `touch` interval is configurable: a `touchInterval` prop per field, falling
  back to a new `defaultTouchInterval` plugin setting, falling back to the existing 60 second default. A
  `touch`/`delete` implementation can now throw `FileGoneError` to report that the backend has already discarded
  the file — the component clears the field and, where a `control` is bound, shows the error's `errorText` as a
  validation error. Any other thrown error is left to the consumer, as before.
- `<df-file>` shows a download button next to an existing value's name when `FileComms` implements the new,
  optional `getDownloadUrl`; a backend that offers no such lookup draws no button. `<df-image>` shows one next to
  its replace button whenever a value is set, since its existing value is already a URL the browser can fetch.
- `<df-file>` accepts a dropped file the same way `<df-image>` does: the field highlights while a file is dragged
  over it, and dropping uploads the file exactly as picking it from the browser's file dialog would.

### Changed

- **Breaking:** `<df-rtf-editor>` is built on [TipTap](https://tiptap.dev/) instead of CKEditor 5. CKEditor 5's core
  is dual-licensed GPL/commercial, which put every application built on this library under the same terms unless it
  paid for a commercial CKEditor licence; TipTap's core and the extensions this component uses are MIT. The toolbar
  is now assembled from this library's own Vuetify components and icons rather than a vendor UI, so its buttons
  follow the application's theme and every one of its labels is a `translatableStrings` key like the rest of the
  library's own text (see [Localisation](/examples/localisation)). Saved HTML content, and the content classes
  (`h3.category`, `p.info-box`, `span.marker`, and the rest) a document may already carry, are unaffected.
  `@ckeditor/ckeditor5-vue` and `ckeditor5` are dropped from `peerDependencies`, replaced by `@tiptap/core`,
  `@tiptap/vue-3`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-image`, `@tiptap/extension-link`,
  `@tiptap/extension-placeholder`, `@tiptap/extension-table` and its `-row`/`-cell`/`-header` companions, and
  `@tiptap/extension-text-align`.
- Images: insertion by URL, upload, or clipboard paste all embed the picture as a base64 `data:` URI, matching the
  previous `Base64UploadAdapter` behaviour, and a placed image resizes by dragging its corner and edge handles.
- Pasting a Word or Google Docs selection strips the source application's clutter — `mso-*` inline styles, `Mso*`
  classes, `o:p` and other namespaced tags, conditional comments — while formatted text, embedded images and tables
  come through as structured content.

### Removed

- **Breaking:** `setCkEditorLanguage()` and the `ckEditorLanguage` object. CKEditor 5 shipped its own translated UI
  bundles, which these configured; TipTap is headless, so the RTF editor's entire toolbar is text this library
  itself owns, translated the same way as everything else, through `translateStrings()`.

### Fixed

- `<df-image>`'s drag-over highlight no longer gets stuck on after a drag ends. `dragover` fires
  continuously while a file hovers over the drop zone, and was incrementing the same counter as
  `dragenter`; a single `dragleave` couldn't bring it back down, so the dashed outline stayed until
  the page reloaded, surviving even the field's own clear button.
- `<df-file>` shows an existing value's name. Its label read the raw `modelValue` prop, which
  stays unset when the field is bound through `control` rather than `v-model` - every consumer
  using the `control` binding saw a blank input for a field that already held a file.
- A field that only a breakpoint states is resolved. The fields taking part in the cascade were read off the base
  options, so an option named at `md` and nowhere else was dropped: `{ label: 'Save', md: { icon: 'save-outline',
  showIcon: true } }` drew no icon at any width, and an action whose value stated nothing at the base drew nothing
  anywhere. The cascade covers the fields each breakpoint states.
- `getRenderOptionsForBreakpoint()` answers `name`, `defaultConfirm`, `defaultReject` and `passthroughAttrs`. It
  declared `name` and returned `undefined` for it whatever the value held, and did not carry the other three at all,
  so `<df-actions>` read the colour flags and the attrs straight off the raw value to draw a button. Resolved
  options carry every member `ActionRenderOptions` declares.
- `passthroughAttrs` resolves per breakpoint, merged key by key like any plain object, so a breakpoint restating
  `color` leaves the `density` below it standing.

## [0.9.1] - 2026-08-20

### Added

- `<df-actions>` draws an action declared as the `Action` of `@dynamicforms/vue-forms`. It read the breakpoint
  options through an accessor only this library's subclass declares and threw a `TypeError` over anything else; it
  reads them off the action's value instead, so an action stating a label alone is drawn as a button showing it. The
  subclass is what an action needs to render responsively, as a text link or in a confirm / reject colour - not what
  it needs to be drawn at all.
- `getRenderOptionsForBreakpoint(value, breakpoint)` is exported: the `ActionRenderOptions` an action's value renders
  as at one breakpoint, defaults filled in and `label` / `icon` filtered by their flags. `Action.getBreakpointValue()`
  is a `computed()` over it.

### Changed

- A button `<df-actions>` draws is disabled where any container above the action is disabled, and while a run of the
  action has yet to settle - the latter draws it `loading` besides. The button bound the action's own `enabled` and
  read no `busy`, so an action in a disabled `Group` was clickable where the keyboard would not reach it, and a
  second click started a second run of a handler still in flight. What disables the button is
  `!action.effectiveEnabled || action.busy`; `enabled` on the action is unchanged and still answers what was written
  to it.
- `passthroughAttrs` now takes precedence over `loading` as well, which is one more prop the component computes on
  its own.

### Fixed

- `exports["."]` states a `types` condition. TypeScript resolves a package carrying an `exports` map through that map
  alone and ignores the top-level `types` field, so a consumer on `moduleResolution: "bundler"` or `"node16"` found
  no declarations: every import from the package was `any`, and nothing this library exports - `Action`,
  `BreakpointNames`, the components, the props - was checked at all.

## [0.9.0] - 2026-08-20

### Changed

- The `@dynamicforms/vue-forms` peer dependency is `^0.17.0`, the `vue` peer is `^3.5.2` and `engines.node` is `>=22`.
  The last two are the peer library's own floors. Eleven of its releases sit between 0.6.0 and 0.17.0; an
  application's own use of it migrates in the same step, which [the migration guide](/guide/migration) points at.
- `useInputBase()` returns `density` as the `ComputedRef` it computes, where it returned that computed's value as a
  plain string read once during setup. A consumer outside a template needs `.value`, and the density now follows a
  later change of the `density` prop. An injected `field-density` and the plugin's `defaultDensity` are read once,
  as configuration. `densityClass` is unchanged.
- The `visibility` prop is resolved through `DisplayMode.fromAny()`, so it accepts a constant's name
  case-insensitively - `visibility="hidden"` states what it looks like it states - and a value naming no
  `DisplayMode` constant throws where the field renders. Both used to render the field fully and say nothing. The
  prop is typed `Form.DisplayMode | string` accordingly.
- An input bound to a `control` emits `update:modelValue` with the value the control ended up holding rather than
  the value that was written to it. The two differ where the field does not take a write verbatim: a
  `ValueChangedAction` that normalises it, a disabled field that drops it, a handler that throws and so unwinds the
  operation. An input with no `control` emits what was written, as before.

- An input bound to a control is drawn disabled while any container above that control is disabled. It read the
  element's own `enabled`, so the fields of a disabled section stayed editable. `enabled` on each element is
  unchanged and still answers what was written to it; what an input draws from is `effectiveEnabled`.
- `ActionRenderOptions` states `label` and `icon` as strings. `ActionValue` types both `unknown` from vue-forms
  0.17.0, leaving what a label is to the rendering library, and this is that library saying so.

### Fixed

- An input treats an accepted write of an array or an object as accepted. An element holds its state behind
  `reactive()`, so such a value reads back as a proxy of what was written; the composable compared identities and
  concluded that every one of those writes had been refused, holding the written value for a tick and scheduling a
  second render of the input per change. The comparison is made over the raw objects.

- `Action.label` and `Action.icon` are the peer library's accessors and answer what the action carries. This class
  declared both as getters that filter the read by `showLabel` and `showIcon`; a getter declared alone defines the
  whole property, so the assignment the peer documents threw a `TypeError`, and the filter tested the flags for
  truthiness rather than for `false`, so an action stating neither answered `undefined` from both while
  `<df-actions>` drew the text and the icon. The filtered reads are `renderedLabel` and `renderedIcon`, which is
  what the action draws; `label` and `icon` answer the text and the name, and take writes.
- `df-file` and `df-datetime` apply their density-dependent wrapper class whatever the density is resolved from. The
  template read the `density` prop, so the class was missing whenever the density came from an injected
  `field-density` or from the plugin settings; both components now read the resolved density from `useInputBase()`.
- `df-select` no longer shows a selection the control refused. A write the model unwinds - a validator that throws,
  a disabled field - never reached the watch that pushes the model's value back into the chips, so they went on
  displaying a choice the control never took. What the control holds is compared against what was written, deeply,
  since a multiple selection reads back as a different array holding the same items.
- `df-select` warns about `choices` and `fetchChoices` only when both are set. The check tested the computed list of
  items, which is an array and so always truthy, and the warning therefore fired for every select given nothing but
  `fetchChoices`.

### Added

- An element carries the presentation the components render it with. `label`, `placeholder`, `helpText`, `hint`,
  `cssClass`, `density` and `variant` are declared on vue-forms' `Extras` augmentation point, so they are typed on
  every element in an application that installs this library - the fields written inline in a `Group` declaration
  included - and are stated in the parameters an element is built with or written later with `setExtendedValues()`.
  A form declared in code therefore describes itself, and `<df-input :control="form.fields.name" />` needs no
  attribute of its own. A prop wins where both state something, and what an element carries wins over an injected
  `field-density` / `field-variant` and over the plugin defaults.
- Documentation of the configuration cascade at `/examples/configuration`: the plugin's options, what `provide` of
  `field-density` and `field-variant` reaches, and the order the two are resolved in.
- Documentation of `DfInputHint` at `/examples/df-input-hint`: the props of the message row every input renders, and
  what it takes when it is used on its own for a group's errors.
- Documentation of localisation at `/examples/localisation`: every translatable string with its default and where it
  surfaces, CKEditor's interface language, and the date-fns locale `<df-date-time>` formats and parses with.

## [0.8.1] - 2026-08-16

### Fixed

- `ResponsiveRenderOptions.getOptionsForBreakpoint()` merges an object-valued option key by key. It replaced the
  object wholesale, so a breakpoint restating one key dropped every other key it inherited. Single values are
  replaced as before, and so is anything that is not a plain object - a `Date`, a `Map` or a class instance would
  come out of a merge as a bare copy of its own properties. The options this package ships are single values
  throughout, so `Action` and `<df-actions>` resolve exactly as before.

### Added

- Documentation of the cascade for anyone subclassing `ResponsiveRenderOptions`, at `/examples/responsive-render-options`:
  what each kind of value does at a breakpoint, that the object merge is shallow, and the contract `cleanBreakpoint()`
  has to keep - a field the breakpoint does not state comes back `undefined`, since an empty value is a value and
  replaces what was inherited.

## [0.8.0] - 2026-08-15

### Removed

- `Action.create()`. Actions are constructed with `new Action(...)`, matching @dynamicforms/vue-forms 0.6.0, which
  removed `Field.create()` and `Action.create()`. `Action.closeAction()`, `Action.yesAction()` and `Action.noAction()`
  are unaffected.
- The `DFInputHint` export. The component was reachable under two names; `DfInputHint` remains, and is the name the
  plugin registers it under, so the `<df-input-hint>` tag resolves under `registerComponents: true`.

### Changed

- The `control` prop is typed `FieldBase<T>`. vue-forms removed the `IField` interface the prop was typed with; the
  runtime guard has always been `instanceof FieldBase`.
- The `@dynamicforms/vue-forms` peer dependency is `^0.6.0`.

### Added

- Documentation for group-level validation errors and conditional group visibility, which @dynamicforms/vue-forms 0.6.0
  made observable by constructing `Group` and `List` as Vue reactive objects.
- A migration guide at `/guide/migration`.

### Fixed

- Every input component honours the visibility of its `control`; `df-checkbox`, `df-color` and `df-input` ignored it
  altogether, while `df-select` and `df-text-area` read the `visibility` prop instead of the control.
- `DisplayMode` is resolved in one place, `useInputBase`, which the components consume for both the render decision
  (`SUPPRESS`) and the `d-none` / `invisible` classes (`HIDDEN` / `INVISIBLE`).
- `DisplayMode.INVISIBLE` hides the element. The `invisible` class the components apply for it is defined by the
  package stylesheet; Vuetify ships no such rule, so the mode had no effect.

## [0.7.0] - 2026-01-28

### Added

- df-input-hint wrapper around messages-widget. It can take both a fields description / hint or a list of errors and
  displays errors as priority, otherwise hint / description
  messages-widget removed as it's provided in the vue-forms package
  The wrapper itself is now exported for use in further packages / apps

### Removed

- messages-widget (see df-input-hint above for details)

## [0.6.6] - 2025-11-10

### Added

- Translatable editor

## [0.6.3 - 0.6.5] - 2025-10-22

### Added

- Support additional attributes for rendering the MdString

## [0.6.2] - 2025-10-01

### Added

- Support MdString for label text

### Changed

- All label rendering goes through df-label

## [0.6.0] - 2025-09-28

### Added

- Initial effort for all the inputs to be correctly vertically aligned
- Initial effort for all inputs to render correctly in all Vuetify variants
- Density: inline for use in tables

## [0.5.13] - 2025-09-25

### Fixed

- Fix SSR

## [0.5.10 - 0.5.12] - 2025-09-24

### Fixed

- Version bumps
- Fixed CSS location in package.json

## [0.5.9] - 2025-09-19

### Added

- Add support for vue-forms' touched property

## [0.5.8] - 2025-09-18

### Changed

- Support vuetify 3.9+ instead of 3.8+

## [0.5.7] - 2025-09-05

### Added

- messages-widget now takes additional parameter "classes" to be used on its generated elements. default `'text-error'`

### Changed

- messages-widget modified to render functions to speed up rendering and remove redundancies in DOM elements

## [0.5.6] - 2025-08-25

### Added

- input base: all components now take `passthrough-attrs` prop that contains any props that should be passed to the
  underlying vuetify component.

## [0.5.5] - 2025-08-21

### Added

- df-date-time now supports tracking current locale via
  `DateTimeLocaleConfig.setDateTimeLocale(locale: Locale | Ref<Locale>)` configuration.

## [0.5.4] - 2025-07-29

### Fixed

- df-date-time did not implement the clearable prop

## [0.5.3] - 2025-07-17

### Added

- input retains its value when no v-model and no control is given to hold the value instead

## [0.5.2] - 2025-07-17

### Added

- export props interfaces for the inputs

## [0.5.1] - 2025-06-09

### Added

- Translation support for predefined actions

### Fixed

- Removed breakpoint parameter from predefined actions (it was useless)

## [0.5.0] - 2025-05-31

### Changed

- Refactored Action component to extend Form.Action instead of using it as a property, providing better
  inheritance and type safety
- Action is now fully responsive with support for breakpoint-based declarations

## [0.4.2 - 0.4.5] - 2025-05-19

### Added

- Reactive choices and value support for df-select component
- New slots (append-inner, prepend-inner) for df-select component customization

## [0.4.0 - 0.4.1] - 2025-05-18

### Fixed

- Uniform input styling across all input-base components
- Error display now only shows after field has been touched, improving user experience
- Proper error rendering with enhanced validation message support

## [0.3.1 - 0.3.3] - 2025-05-17

### Added

- Settings support with configurable input variants (outlined, underlined, etc.)
- Image support in component labels alongside existing icon support

### Fixed

- DateTime component label display issues
- Select component bug where previously selected choices were lost during new searches
- Density and variant processing for df-datetime component

## [0.2.4] - 2025-05-13

### Changed

- Reorganized dropdown layouts for better user experience

## [0.2.3] - 2025-05-08

### Added

- Exported getBreakpointName function for external use

## [0.2.1 - 0.2.2] - 2025-05-04

### Fixed

- Type declarations and member visibility improvements
- Generic solution for ResponsiveRenderOptions with correct exports

## [0.1.11 - 0.1.15] - 2025-04-21

### Changed

- Simplified select component due to variant changes
- Unified input heights across all components
- Enhanced message widget to support hints and help text

### Fixed

- Number input demo styling issues
- Precision handling (null when undefined)
- Selection clearing functionality in df-select component

### Removed

- Redundant form data handling

### Added

- Proper styles declaration

## [0.1.7 - 0.1.10] - 2025-04-19

### Fixed

- Color picker closing behavior - no longer closes on every internal click
- Checkbox unnecessary value reassignments
- DateTime values now include timezone information

### Changed

- Updated repository URL
- Excluded Vuetify components from package bundle for smaller distribution size

## [0.1.0 - 0.1.6] - 2025-04-18

### Added

- Initial implementation with three example components
- Helper classes for component development
- Complete documentation with working examples
- Integration with @dynamicforms/vue-forms
- TypeScript support
- Vuetify-based styling
- df-date-time component with full Vuetify integration
- df-textarea component with configurable rows and auto-grow
- df-file component with upload progress indication
- df-select component with static/dynamic options and multiple selection
- InputBase foundation component for all inputs
- Visibility support for textarea and select components
- Clearable functionality for input-base
- df-input component for general text input
- Support for multiple input types (text, email, password, URL, number)
- df-color component for color selection
- df-checkbox component with binary and ternary state support
- df-rtf-editor component with CKEditor integration
- df-actions component moved from separate package for better integration
- MDI font requirement for icons
- Advanced validation rendering supporting string, Markdown, and custom components
- Vue-forms validation support
