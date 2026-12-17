# Accessibility

What the components give assistive technology, and what the application sets up itself.

## Names and descriptions

- Every input's field label names the control the user operates, and the message row (hint and shown errors)
  describes it through `aria-describedby`.
- `df-date-time`, `df-file`, `df-rtf-editor`: how each names and describes its controls is listed in
  [InputBase: Accessibility](/examples/input-base#accessibility).
- `df-actions`: a button that does not show its label is named by the label's plain text, so an icon-only action
  takes a `label` with `showLabel: false`. [df-actions](/examples/df-actions#action-value-configuration)
- `df-select`: the choice text names the option and the chip; an option whose text is rendered content is named by
  the content's text, a line break read as a space. The input is described by the text of the chips of the chosen
  choices, then the message row, then an `aria-describedby` the application passes; the input shows chips, not the
  chosen text, so this is how the chosen value is read on focus. Choice icons are hidden from assistive technology.
  The menu's text while it has no choices (`noDataText`, `minQueryText`, `Loading`) is a list item, not an option,
  in the menu's polite live region.
  The notice after the options of a page with more matches (`ChoicesShown`, `ChoicesShownCapped`) is the listbox's
  last option, with `aria-disabled="true"` and `aria-selected="false"` and without `tabindex`: a listbox owns only
  options and groups, so the notice is an option that cannot be chosen, read in the menu's polite live region and by a
  screen reader's reading mode; the arrow keys skip it.
- Progress bars are named `Loading` (`df-select`) and `Uploading` (`df-file`, `df-image`).

The strings the components add (`Date`, `Time`, `RemoveChoice`, `ClearField`, `NoChoices`, `MinQuery`,
`ChoicesShown`, `ChoicesShownCapped`, `Loading`, `Uploading`) are translation keys; see [Localisation](/examples/localisation).

## States

- An input carries `aria-invalid="true"` while errors are shown.
- While errors are shown, the hint stays in the message row, visually hidden, so it is read with the errors.
- `df-rtf-editor` carries `aria-readonly="true"` while the field accepts no input.
- `df-date-time` and `df-color`: each input that opens a picker (the date, the time, the colour) is a `combobox` with
  `aria-haspopup="dialog"` and `aria-expanded`, and `aria-controls` while the picker is shown. The picker's menu is a
  `dialog`, named by the field label (`df-date-time`: and the part, `Date` or `Time`); the focus stays in the input.
  A read-only field has no picker and none of these attributes.
- A required field has no marker and no `aria-required`: a vue-forms field does not state that it is required. State
  it in the field's `hint`, together with the other constraints on its value (minimum, pattern …); no ARIA attribute
  announces those.
- The browser's own `required` validation is not used; validation is vue-forms'.

## Keyboard and focus

- `df-select`: a chip's close button is a native button named `Remove <choice>`. A click, Enter or Space removes the
  chip (a held Space removes one), Enter does not open the menu, and focus moves to the next chip's close button, or to
  the input when no closable chip remains.
- Clear button (`df-select`, `df-color`, `df-date-time`, `df-file`, `df-image`, `df-rtf-editor`): a native button in
  the tab order after the input, named `Clear <label>`, rendered while the field holds a value and accepts input. A
  click, Enter or Space clears the value (a held Space clears once), Enter does not open a select's menu, and focus
  moves to the field's input.
- `df-actions` with `simple`: each action is a native `<button type="button">`, reached with Tab and activated with
  Enter or Space. [df-actions](/examples/df-actions#simple-mode)

## Contrast

The contrast of labels, hints and messages comes from the Vuetify theme. `VLabel`, `VField` and `VMessages` set
`opacity: var(--v-medium-emphasis-opacity)`, which Vuetify sets to 0.60 in the light theme and 0.70 in the dark
theme. At 0.60, label and hint text on white has a contrast of 4.29:1, below the 4.5:1 of WCAG 1.4.3; 0.62 reaches
4.5:1. The variable applies to every Vuetify component of the application, so the library leaves it alone; the
application sets it in its theme:

```ts
createVuetify({
  theme: { themes: { light: { variables: { 'medium-emphasis-opacity': 0.62 } } } },
});
```

## Own components

A component built on `InputBase` binds the default slot's `props` (`InputBaseControlProps`) on the element the user
operates, which gives it the label, the description and the state. [InputBase: Accessibility](/examples/input-base#accessibility)

## Automated check

The e2e suite runs axe on every docs example page, also with menus open and errors shown. Violations that are known
and not yet fixed are listed in `e2e/a11y-baseline.json`; a violation not in the list, or a listed one that no longer
occurs, fails the suite.
