<template>
  <div class="editor-container">
    <rtf-toolbar
      v-if="clientRendered"
      :ref="setToolbar"
      :editor="editor"
      :button-size="toolbarButtonSize"
      :readonly="!editable"
      :disabled="disabled"
    />
    <editor-content v-if="clientRendered" class="editor-container__editor" :editor="editor" />
    <!-- on the server, and until it renders in the browser, the value's text -->
    <div v-else class="editor-container__editor">{{ valueText }}</div>
    <bubble-menu v-if="editor" :editor="editor" :should-show="bubbleShouldShow">
      <div class="rtf-bubble-menu">
        <v-btn v-bind="bubbleButtonProps" :active="bubbleState.bold" @click="toggle('toggleBold')">
          <cached-icon name="mdi-format-bold" />
        </v-btn>
        <v-btn v-bind="bubbleButtonProps" :active="bubbleState.italic" @click="toggle('toggleItalic')">
          <cached-icon name="mdi-format-italic" />
        </v-btn>
        <v-btn v-bind="bubbleButtonProps" :active="bubbleState.link" @click="toggleBubbleLink">
          <cached-icon name="mdi-link-variant" />
        </v-btn>
        <v-btn v-bind="bubbleButtonProps" :active="bubbleState.bulletList" @click="toggle('toggleBulletList')">
          <cached-icon name="mdi-format-list-bulleted" />
        </v-btn>
        <v-btn v-bind="bubbleButtonProps" :active="bubbleState.orderedList" @click="toggle('toggleOrderedList')">
          <cached-icon name="mdi-format-list-numbered" />
        </v-btn>
      </div>
    </bubble-menu>
  </div>
</template>

<script setup lang="ts">
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { Table } from '@tiptap/extension-table';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import TableRow from '@tiptap/extension-table-row';
import TextAlign from '@tiptap/extension-text-align';
import { NodeSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import { EditorContent, useEditor } from '@tiptap/vue-3';
import { BubbleMenu } from '@tiptap/vue-3/menus';
import { type ComponentPublicInstance, computed, onBeforeUnmount, ref, watch } from 'vue';
import { CachedIcon } from 'vue-cached-icon';

import { useClientRendered } from '../client-rendered';
import { VuetifyButtonSize } from '../input-base';
import { HtmlString, renderContentText } from '../render-content';
import { useTranslate } from '../translations';

import { ClassAttribute, Marker, Spoiler } from './block-styles';
import { createImagePasteHandler } from './image-paste';
import { LinkWithDownload } from './link-with-download';
import { MediaEmbed } from './media-embed';
import RtfToolbar from './rtf-toolbar.vue';
import { useEditorTick } from './use-editor-tick';
import { stripWordArtifacts } from './word-paste';

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    minHeight?: string;
    /** The content is not editable. */
    readonly?: boolean;
    /** The content is not editable and the toolbar is disabled as a whole. */
    disabled?: boolean;
    toolbarButtonSize?: VuetifyButtonSize;
    fontFamily?: string;
    /** Attributes of the editable element, such as its ARIA attributes; an undefined value sets none. */
    contentAttributes?: Record<string, string | undefined>;
  }>(),
  {
    modelValue: '',
    minHeight: '7em',
    readonly: false,
    disabled: false,
    toolbarButtonSize: 'small',
    fontFamily: 'inherit',
    contentAttributes: () => ({}),
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

// publishes the toolbar's height as --rtf-toolbar-height on the enclosing .v-field
// a function ref: a template ref by name would put the toolbar's types into the declarations this component emits
const toolbarRef = ref<ComponentPublicInstance | null>(null);
function setToolbar(el: unknown) {
  toolbarRef.value = el as ComponentPublicInstance | null;
}
const clientRendered = useClientRendered();
const valueText = computed(() => renderContentText(new HtmlString(props.modelValue ?? '')));
const t = useTranslate();
let toolbarResizeObserver: ResizeObserver | undefined;

// the toolbar is rendered once the component renders in the browser, at mount or after it
watch(
  toolbarRef,
  (toolbar) => {
    toolbarResizeObserver?.disconnect();
    const toolbarEl = toolbar?.$el as HTMLElement | undefined;
    const fieldEl = toolbarEl?.closest<HTMLElement>('.v-field');
    if (!toolbarEl || !fieldEl) return;
    toolbarResizeObserver = new ResizeObserver(([entry]) => {
      fieldEl.style.setProperty('--rtf-toolbar-height', `${entry.contentRect.height}px`);
    });
    toolbarResizeObserver.observe(toolbarEl);
  },
  { flush: 'post' },
);
onBeforeUnmount(() => toolbarResizeObserver?.disconnect());

// ProseMirror writes every attribute it is given, an undefined one as the text "undefined"
const editable = computed(() => !props.readonly && !props.disabled);

const editableAttributes = computed(() => {
  const attributes: Record<string, string> = { class: 'rtf-content', 'aria-multiline': 'true' };
  if (!editable.value) attributes['aria-readonly'] = 'true';
  Object.entries(props.contentAttributes).forEach(([name, attrValue]) => {
    if (attrValue !== undefined) attributes[name] = attrValue;
  });
  return attributes;
});

const editor = useEditor({
  content: props.modelValue,
  editable: editable.value,
  extensions: [
    StarterKit.configure({ link: false }),
    LinkWithDownload.configure({ openOnClick: false, autolink: true, defaultProtocol: 'https' }),
    Image.configure({
      inline: true,
      allowBase64: true,
      resize: {
        enabled: true,
        directions: ['top', 'right', 'bottom', 'left', 'top-left', 'top-right', 'bottom-left', 'bottom-right'],
        minWidth: 24,
        minHeight: 24,
      },
    }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    Table.configure({ resizable: true }),
    TableRow,
    TableHeader,
    TableCell,
    Placeholder.configure({ placeholder: '' }),
    ClassAttribute,
    Marker,
    Spoiler,
    MediaEmbed,
  ],
  editorProps: {
    // read at every view update; the watch below makes one when they change
    attributes: () => editableAttributes.value,
    transformPastedHTML: (html: string) => stripWordArtifacts(html),
    handlePaste: createImagePasteHandler(() => editor.value),
  },
  // a cleared document is one empty paragraph ('<p></p>'); it is emitted as '', which Required rejects
  onUpdate: ({ editor: instance, transaction }) => {
    // only plugins changed the document (the trailing paragraph appended after a click): the user edited nothing
    if (!transaction.docChanged) return;
    emit('update:modelValue', instance.isEmpty ? '' : instance.getHTML());
  },
});

// a value set from outside is applied with setContent's emitUpdate: false, so it emits no update:modelValue
watch(
  () => props.modelValue,
  (value) => {
    const instance = editor.value;
    if (!instance) return;
    const incoming = value ?? '';
    if (incoming === instance.getHTML()) return;
    instance.commands.setContent(incoming, { emitUpdate: false });
  },
);

// setEditable emits an `update` unless told not to: it would write the editor's serialisation of the value, which
// differs from the value as written (`<b>` read back as `<strong>`), into the field the user has not edited
watch(editable, (value) => editor.value?.setEditable(value, false));
watch(editor, (instance) => instance?.setEditable(editable.value, false));

watch(editableAttributes, () => {
  const instance = editor.value;
  if (instance && !instance.isDestroyed) instance.view.updateState(instance.state);
});

/** Moves the focus into the editable element. */
function focus() {
  editor.value?.commands.focus();
}
defineExpose({ focus });

const bubbleButtonProps = { icon: true, size: 'small', density: 'comfortable', variant: 'text' } as const;

const bubbleTick = useEditorTick(editor);
const bubbleState = computed(() => {
  void bubbleTick.value;
  return {
    bold: !!editor.value?.isActive('bold'),
    italic: !!editor.value?.isActive('italic'),
    link: !!editor.value?.isActive('link'),
    bulletList: !!editor.value?.isActive('bulletList'),
    orderedList: !!editor.value?.isActive('orderedList'),
  };
});

// not shown in a read-only editor, nor for a NodeSelection (image, table, rule): text formatting does not apply to a
// selected node
function bubbleShouldShow({
  editor: instance,
  state,
}: {
  editor: { isEditable: boolean };
  state: { selection: { empty: boolean } };
}) {
  if (!editable.value || !instance.isEditable) return false;
  return !state.selection.empty && !(state.selection instanceof NodeSelection);
}

// the bubble menu's buttons edit nothing while the editor is read-only
function toggle(command: 'toggleBold' | 'toggleItalic' | 'toggleBulletList' | 'toggleOrderedList') {
  if (!editable.value || !editor.value?.isEditable) return;
  editor.value.chain().focus()[command]().run();
}

function toggleBubbleLink() {
  const instance = editor.value;
  if (!instance || !editable.value || !instance.isEditable) return;
  if (instance.isActive('link')) {
    instance.chain().focus().unsetLink().run();
    return;
  }

  const href = window.prompt(t('LinkUrl'));
  if (href) instance.chain().focus().extendMarkRange('link').setLink({ href }).run();
}
</script>

<style>
.editor-container {
  font-family: v-bind(fontFamily);
  width: 100%;
}

.rtf-content {
  line-height: 1.6;
  word-break: break-word;
  min-height: v-bind(minHeight);
  padding: 0.5em 0.75em;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
  outline: none;
}

/* the editor sets the spacing of its content; the application's base styles do not reach it */
.rtf-content :is(h1, h2, h3, h4, h5, h6) {
  margin: 0 0 0.5em;
}

.rtf-content :is(p, ul, ol, blockquote, pre, table) {
  margin: 0 0 1em;
}

.rtf-content :is(ul, ol) {
  padding: 0 0 0 1.5em;
}

.rtf-content blockquote {
  padding: 0 1.5em;
  border-left: 5px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.rtf-content pre {
  padding: 0.5em 0.75em;
  overflow-x: auto;
}

.rtf-content hr {
  margin: 1em 0;
  border: 0;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

/* no space below the last block (also a table in its resize wrapper), the last block of a quote and a nested list */
.rtf-content > :last-child,
.rtf-content > .tableWrapper:last-child > table,
.rtf-content blockquote > :last-child,
.rtf-content li :is(ul, ol) {
  margin-bottom: 0;
}

/* paragraphs inside list items and table cells have no margin */
.rtf-content li p,
.rtf-content td p,
.rtf-content th p {
  margin: 0;
}

.rtf-content li + li {
  margin-top: 0;
}

.rtf-content img {
  max-width: 100%;
  height: auto;
}

/* the look of the resize handles that TipTap's image NodeView (`resize` option) creates; TipTap positions them only */
.rtf-content [data-resize-handle] {
  background: rgb(var(--v-theme-primary));
  border: 1px solid rgb(var(--v-theme-surface));
  border-radius: 2px;
  opacity: 0;
  transition: opacity 0.1s ease;
  z-index: 1;
}

.rtf-content [data-resize-container]:hover [data-resize-handle],
.rtf-content [data-resize-container]:focus-within [data-resize-handle] {
  opacity: 1;
}

.rtf-content [data-resize-handle='top'],
.rtf-content [data-resize-handle='bottom'] {
  height: 6px;
  cursor: ns-resize;
}

.rtf-content [data-resize-handle='left'],
.rtf-content [data-resize-handle='right'] {
  width: 6px;
  cursor: ew-resize;
}

.rtf-content [data-resize-handle='top-left'],
.rtf-content [data-resize-handle='bottom-right'] {
  width: 10px;
  height: 10px;
  cursor: nwse-resize;
}

.rtf-content [data-resize-handle='top-right'],
.rtf-content [data-resize-handle='bottom-left'] {
  width: 10px;
  height: 10px;
  cursor: nesw-resize;
}

/* hint: Shift keeps the aspect ratio while resizing */
.rtf-content [data-resize-handle='bottom-right']:hover::after {
  content: 'Hold Shift to keep the aspect ratio';
  position: absolute;
  bottom: 14px;
  right: 0;
  white-space: nowrap;
  font-size: 12px;
  padding: 2px 6px;
  border-radius: 4px;
  background: rgb(var(--v-theme-surface-variant));
  color: rgb(var(--v-theme-on-surface-variant));
  pointer-events: none;
}

.rtf-content iframe.media-embed {
  width: 100%;
  aspect-ratio: 16 / 9;
  margin: 1em 0;
  border: 0;
}

.rtf-bubble-menu {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgb(var(--v-theme-surface-variant));
  border-radius: 4px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}

.rtf-content h3.category {
  font-size: 20px;
  font-weight: bold;
  color: #555;
  letter-spacing: 10px;
  margin: 0;
  padding: 0;
}

.rtf-content h2.document-title {
  font-size: 50px;
  font-weight: bold;
  margin: 0;
  padding: 0;
  border: 0;
}

.rtf-content h3.document-subtitle {
  font-size: 20px;
  color: #555;
  margin: 0 0 1em;
  font-weight: bold;
  padding: 0;
}

.rtf-content p.info-box {
  --background-size: 30px;
  --background-color: #e91e63;
  padding: 1.2em 2em;
  border: 1px solid var(--background-color);
  background:
    linear-gradient(
      135deg,
      var(--background-color) 0%,
      var(--background-color) var(--background-size),
      transparent var(--background-size)
    ),
    linear-gradient(
      135deg,
      transparent calc(100% - var(--background-size)),
      var(--background-color) calc(100% - var(--background-size)),
      var(--background-color)
    );
  border-radius: 10px;
  margin: 1.5em 2em;
  box-shadow: 5px 5px 0 #ffe6ef;
}

.rtf-content blockquote.side-quote {
  font-style: normal;
  float: right;
  width: 35%;
  position: relative;
  border: 0;
  overflow: visible;
  z-index: 1;
  margin-left: 1em;
}

.rtf-content blockquote.side-quote::before {
  content: '“';
  position: absolute;
  top: -37px;
  left: -10px;
  display: block;
  font-size: 200px;
  color: #e7e7e7;
  z-index: -1;
  line-height: 1;
}

.rtf-content blockquote.side-quote p {
  font-size: 2em;
  line-height: 1;
}

.rtf-content blockquote.side-quote p:last-child:not(:first-child) {
  font-size: 1.3em;
  text-align: right;
  color: #555;
}

.rtf-content span.marker {
  background: yellow;
}

.rtf-content span.spoiler {
  background: #000;
  color: #000;
}

.rtf-content span.spoiler:hover {
  background: #000;
  color: #fff;
}

.rtf-content pre.fancy-code {
  border: 0;
  margin-left: 2em;
  margin-right: 2em;
  border-radius: 10px;
}

.rtf-content pre.fancy-code::before {
  content: '';
  display: block;
  height: 13px;
  background: url(data:image/svg+xml;base64,PHN2ZyBmaWxsPSJub25lIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA1NCAxMyI+CiAgPGNpcmNsZSBjeD0iNi41IiBjeT0iNi41IiByPSI2LjUiIGZpbGw9IiNGMzZCNUMiLz4KICA8Y2lyY2xlIGN4PSIyNi41IiBjeT0iNi41IiByPSI2LjUiIGZpbGw9IiNGOUJFNEQiLz4KICA8Y2lyY2xlIGN4PSI0Ny41IiBjeT0iNi41IiByPSI2LjUiIGZpbGw9IiM1NkM0NTMiLz4KPC9zdmc+Cg==);
  margin-bottom: 8px;
  background-repeat: no-repeat;
}

.rtf-content pre.fancy-code-dark {
  background: #272822;
  color: #fff;
  box-shadow: 5px 5px 0 #0000001f;
}

.rtf-content pre.fancy-code-bright {
  background: #dddfe0;
  color: #000;
  box-shadow: 5px 5px 0 #b3b3b3;
}
</style>
