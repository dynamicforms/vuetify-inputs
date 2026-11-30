# df-rtf-editor Component

`df-rtf-editor` is a rich text editor on [TipTap](https://tiptap.dev/). Its toolbar is built from Vuetify components,
so it uses the application's theme and this library's translated strings.

## Basic Usage

`df-rtf-editor` bound to a vue-forms field:

<rtf-editor-basic/>

## Features

- Text formatting, lists, tables, links, images, media embeds, named block styles and pasting from Word or Google
  Docs (see [Toolbar Features](#toolbar-features))

## Props

In addition to [common props from InputBase](./input-base), this component supports:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| minHeight | `string` | `'7em'` | Minimum height of the editing area |
| toolbarButtonSize | `VuetifyButtonSize` | `'small'` | Size of the toolbar buttons (Vuetify `v-btn` `size`) |
| fontFamily | `string` | `'inherit'` | `font-family` of the editing area and its named block styles. The component loads no font of its own; pass a value here (and load the font itself, if needed) to use something other than the surrounding page's font |

## Toolbar Features

- **Text formatting**
  - Bold, italic
  - Headings (paragraph, H1-H6)
  
- **Structured content**
  - Bulleted and numbered lists, with indent/outdent
  - Tables — insert, and add/delete rows and columns
  - Block quotes, horizontal line
  
- **Links, images and media**
  - Links, with an optional "Downloadable" attribute (`download="file"`)
  - Images — insert by URL, upload from disk, or paste from the clipboard; all three embed the picture as a base64
    `data:` URI, and a placed image can be resized by dragging its corner and edge handles
  - Media embed — paste a YouTube or Vimeo URL to insert a responsive `<iframe>` player; any other URL is inserted
    as a plain link instead

- **Style dropdown**
  - Applies one of the named styles from [Custom Styles](#custom-styles) to the current block or selection, and
    removes it on a second click
  
- **Alignment**
  - Left, centre, right, justify
  
- **Utilities**
  - Undo/redo, select all
  - A selection popup with bold, italic, link and list toggles
  - Pasting from Word or Google Docs: formatting, embedded images and tables are pasted as structured content,
    without the source application's markup

## Read-only and disabled

A read-only or disabled editor is not editable and shows no selection popup. While read-only, the toolbar's Select all
button stays enabled: it selects the whole content for copying, and every other button is disabled. While disabled,
the whole toolbar is disabled and dimmed. See [Access](./input-base#access).

## Events

This component emits the [common events of InputBase](./input-base#events).

## Working with HTML Content

The value is HTML, and the component does not sanitise it. An application that displays HTML entered by users sanitises
it first, to prevent XSS.

List items and table cells save their text wrapped in a paragraph (`<li><p>...</p></li>`, `<td><p>...</p></td>`),
so HTML rendered outside this component (a public page, a PDF export, a templated email) needs
`li p, td p, th p { margin: 0; }` in its stylesheet; otherwise the browser's default paragraph margin adds space to
every list item and cell. `<df-rtf-editor>`'s editing surface has this rule. See also the
[migration guide](/guide/migration#list-items-and-table-cells-wrap-their-text-in-a-p-now).

The component writes the value only when the user edits the content. A click into the editor writes nothing, also
where the editor adds an empty paragraph after a document that ends with a list, a table or another block that is not
a paragraph; the first edit writes the value with that paragraph (`<p></p>`) at the end.

## Custom Styles

The editor's stylesheet styles several predefined content classes, applied from the toolbar's Style dropdown:

| Style | Element | Class |
| --- | --- | --- |
| Article category | `h3` | `category` |
| Title | `h2` | `document-title` |
| Subtitle | `h3` | `document-subtitle` |
| Info box | `p` | `info-box` |
| Side quote | `blockquote` | `side-quote` |
| Marker | `span` (inline) | `marker` |
| Spoiler | `span` (inline) | `spoiler` |
| Code (dark) | `pre` | `fancy-code fancy-code-dark` |
| Code (bright) | `pre` | `fancy-code fancy-code-bright` |

The block-level styles (all but Marker and Spoiler) set the current block's element type and class; Marker and
Spoiler toggle over a text selection like bold or italic. Clicking an applied style removes it: the block becomes a
plain paragraph, or, for Marker and Spoiler, the mark is removed.

## Examples

### Basic Usage with v-model

```vue
<template>
  <df-rtf-editor
    v-model="content"
    label="Article Content"
    hint="Use the formatting toolbar to style your content"
  />
</template>

<script setup>
import { ref } from 'vue';
import { DfRtfEditor } from '@dynamicforms/vuetify-inputs';

const content = ref('<h2>Welcome</h2><p>This is a <strong>rich text editor</strong>.</p>');
</script>
```

### With DynamicForms Integration

```vue
<template>
  <df-rtf-editor
    :control="form.fields.description"
    label="Product Description"
    hint="Format the product description with rich text"
    min-height="15em"
  />
</template>

<script setup>
import { Group, Field, ValidationError, Validators } from '@dynamicforms/vue-forms';
import { DfRtfEditor } from '@dynamicforms/vuetify-inputs';

const form = new Group({
  description: new Field({
    value: '<p>Enter a detailed product description here.</p>',
    validators: [
      new Validators.Validator((value) => {
        if (!value || value === '<p></p>') return [new ValidationError('app.description_required', {}, 'Description is required')];
        if (value.length < 20) return [new ValidationError('app.description_too_short', { minLength: 20 }, 'Description is too short')];
        return null;
      })
    ]
  })
});
</script>
```

<script setup>
import RtfEditorBasic from '../components/rtf-editor-basic.vue';
</script>
