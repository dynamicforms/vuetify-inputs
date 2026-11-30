<template>
  <div class="rtf-toolbar" :class="{ 'rtf-toolbar--disabled': disabled }">
    <df-actions :actions="undoRedoActions" v-bind="dfActionsProps" show-as-group="grouped-no-borders" />

    <v-divider vertical inset class="mx-1" />

    <v-btn
      v-bind="toolbarButtonProps"
      :disabled="disabled || !editor"
      icon
      rounded="sm"
      :title="t('SelectAll')"
      @click="selectAll"
    >
      <cached-icon name="mdi-select-all" />
    </v-btn>

    <v-divider vertical inset class="mx-1" />

    <v-menu content-class="df-component">
      <template #activator="{ props: menuProps }">
        <v-btn v-bind="{ ...toolbarButtonProps, ...menuProps }">
          {{ headingLabel }}
          <template #append><cached-icon name="mdi-chevron-down" /></template>
        </v-btn>
      </template>
      <v-list density="compact">
        <v-list-item
          v-for="option in headingOptions"
          :key="option.level"
          :active="isHeadingActive(option.level)"
          @click="setHeading(option.level)"
        >
          <v-list-item-title>{{ option.label }}</v-list-item-title>
        </v-list-item>
      </v-list>
    </v-menu>

    <v-menu content-class="df-component">
      <template #activator="{ props: menuProps }">
        <v-btn v-bind="{ ...toolbarButtonProps, ...menuProps }">
          {{ t('Style') }}
          <template #append><cached-icon name="mdi-chevron-down" /></template>
        </v-btn>
      </template>
      <v-list density="compact">
        <v-list-item v-for="def in styleDefs" :key="def.key" :active="styleActive(def)" @click="applyStyleDef(def)">
          <v-list-item-title>{{ t(def.key) }}</v-list-item-title>
        </v-list-item>
      </v-list>
    </v-menu>

    <v-divider vertical inset class="mx-1" />

    <df-actions :actions="boldItalicActions" v-bind="dfActionsProps" show-as-group="grouped-no-borders" />

    <v-divider vertical inset class="mx-1" />

    <div class="rtf-toolbar-group">
      <v-btn
        v-bind="toolbarButtonProps"
        icon
        :title="t('HorizontalLine')"
        @click="editableEditor()?.chain().focus().setHorizontalRule().run()"
      >
        <cached-icon name="mdi-minus" />
      </v-btn>

      <v-menu
        content-class="df-component"
        :close-on-content-click="false"
        @update:model-value="(shown: boolean) => shown && openLinkMenu()"
      >
        <template #activator="{ props: menuProps }">
          <v-btn v-bind="{ ...toolbarButtonProps, ...menuProps }" icon :title="t('Link')" :active="state.link">
            <cached-icon name="mdi-link-variant" />
          </v-btn>
        </template>
        <v-card min-width="280" class="pa-3">
          <v-text-field
            v-model="linkUrl"
            :label="t('LinkUrl')"
            density="compact"
            hide-details
            autofocus
            @keydown.enter="applyLink"
          />
          <v-checkbox
            v-model="linkDownloadable"
            :label="t('Downloadable')"
            density="compact"
            hide-details
            class="mt-1"
          />
          <div class="d-flex justify-end ga-2 mt-2">
            <v-btn v-if="state.link" size="small" variant="text" @click="removeLink">{{ t('LinkRemove') }}</v-btn>
            <v-btn size="small" color="primary" variant="tonal" @click="applyLink">{{ t('LinkApply') }}</v-btn>
          </div>
        </v-card>
      </v-menu>

      <v-menu content-class="df-component" :close-on-content-click="false">
        <template #activator="{ props: menuProps }">
          <v-btn v-bind="{ ...toolbarButtonProps, ...menuProps }" icon :title="t('Image')">
            <cached-icon name="mdi-image-plus" />
          </v-btn>
        </template>
        <v-card min-width="280" class="pa-3">
          <v-text-field
            v-model="imageUrl"
            :label="t('ImageUrl')"
            density="compact"
            hide-details
            autofocus
            @keydown.enter="insertImageFromUrl"
          />
          <div class="d-flex justify-space-between align-center ga-2 mt-2">
            <v-btn size="small" variant="text" @click="triggerImageUpload">
              <template #prepend><cached-icon name="mdi-upload" /></template>
              {{ t('ImageUpload') }}
            </v-btn>
            <v-btn size="small" color="primary" variant="tonal" @click="insertImageFromUrl">
              {{ t('ImageInsert') }}
            </v-btn>
          </div>
        </v-card>
      </v-menu>
      <input ref="imageInput" type="file" accept="image/*" class="d-none" @change="onImageFileChosen" />

      <v-menu content-class="df-component" :close-on-content-click="false">
        <template #activator="{ props: menuProps }">
          <v-btn v-bind="{ ...toolbarButtonProps, ...menuProps }" icon :title="t('MediaEmbed')">
            <cached-icon name="mdi-video-plus" />
          </v-btn>
        </template>
        <v-card min-width="280" class="pa-3">
          <v-text-field
            v-model="embedUrl"
            :label="t('MediaEmbedUrl')"
            density="compact"
            hide-details
            autofocus
            @keydown.enter="insertMediaEmbed"
          />
          <div class="d-flex justify-end mt-2">
            <v-btn size="small" color="primary" variant="tonal" @click="insertMediaEmbed">
              {{ t('MediaEmbedInsert') }}
            </v-btn>
          </div>
        </v-card>
      </v-menu>

      <v-menu content-class="df-component">
        <template #activator="{ props: menuProps }">
          <v-btn v-bind="{ ...toolbarButtonProps, ...menuProps }" icon :title="t('Table')">
            <cached-icon name="mdi-table" />
          </v-btn>
        </template>
        <v-list density="compact">
          <v-list-item
            @click="editableEditor()?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()"
          >
            <template #prepend><cached-icon name="mdi-table-plus" /></template>
            <v-list-item-title>{{ t('TableInsert') }}</v-list-item-title>
          </v-list-item>
          <v-divider />
          <v-list-item :disabled="!state.inTable" @click="editableEditor()?.chain().focus().addRowBefore().run()">
            <template #prepend><cached-icon name="mdi-table-row-plus-before" /></template>
            <v-list-item-title>{{ t('TableAddRowAbove') }}</v-list-item-title>
          </v-list-item>
          <v-list-item :disabled="!state.inTable" @click="editableEditor()?.chain().focus().addRowAfter().run()">
            <template #prepend><cached-icon name="mdi-table-row-plus-after" /></template>
            <v-list-item-title>{{ t('TableAddRowBelow') }}</v-list-item-title>
          </v-list-item>
          <v-list-item :disabled="!state.inTable" @click="editableEditor()?.chain().focus().deleteRow().run()">
            <template #prepend><cached-icon name="mdi-table-row-remove" /></template>
            <v-list-item-title>{{ t('TableDeleteRow') }}</v-list-item-title>
          </v-list-item>
          <v-divider />
          <v-list-item :disabled="!state.inTable" @click="editableEditor()?.chain().focus().addColumnBefore().run()">
            <template #prepend><cached-icon name="mdi-table-column-plus-before" /></template>
            <v-list-item-title>{{ t('TableAddColumnBefore') }}</v-list-item-title>
          </v-list-item>
          <v-list-item :disabled="!state.inTable" @click="editableEditor()?.chain().focus().addColumnAfter().run()">
            <template #prepend><cached-icon name="mdi-table-column-plus-after" /></template>
            <v-list-item-title>{{ t('TableAddColumnAfter') }}</v-list-item-title>
          </v-list-item>
          <v-list-item :disabled="!state.inTable" @click="editableEditor()?.chain().focus().deleteColumn().run()">
            <template #prepend><cached-icon name="mdi-table-column-remove" /></template>
            <v-list-item-title>{{ t('TableDeleteColumn') }}</v-list-item-title>
          </v-list-item>
          <v-divider />
          <v-list-item :disabled="!state.inTable" @click="editableEditor()?.chain().focus().toggleHeaderRow().run()">
            <template #prepend><cached-icon name="mdi-table-row" /></template>
            <v-list-item-title>{{ t('TableToggleHeaderRow') }}</v-list-item-title>
          </v-list-item>
          <v-list-item :disabled="!state.inTable" @click="editableEditor()?.chain().focus().deleteTable().run()">
            <template #prepend><cached-icon name="mdi-table-remove" /></template>
            <v-list-item-title>{{ t('TableDeleteTable') }}</v-list-item-title>
          </v-list-item>
        </v-list>
      </v-menu>

      <v-btn
        v-bind="toolbarButtonProps"
        icon
        :title="t('Blockquote')"
        :active="state.blockquote"
        @click="editableEditor()?.chain().focus().toggleBlockquote().run()"
      >
        <cached-icon name="mdi-format-quote-close" />
      </v-btn>
    </div>

    <v-divider vertical inset class="mx-1" />

    <df-actions :actions="alignActions" v-bind="dfActionsProps" show-as-group="grouped-no-borders" />

    <v-divider vertical inset class="mx-1" />

    <df-actions :actions="listActions" v-bind="dfActionsProps" show-as-group="grouped-no-borders" />
  </div>
</template>

<script setup lang="ts">
import { Action, ExecuteAction } from '@dynamicforms/vue-forms';
import { Editor } from '@tiptap/vue-3';
import { isEqual } from 'lodash-es';
import { computed, ref, watchEffect } from 'vue';
import { CachedIcon } from 'vue-cached-icon';

import DfActions from '../../df-actions.vue';
import { ActionRenderOptions } from '../action';
import { VuetifyButtonSize } from '../input-base';
import { translate } from '../translations';

import { applyStyle, isStyleActive, STYLE_DEFS } from './block-styles';
import { fileToDataUrl } from './image-paste';
import { toEmbedSrc } from './media-embed';
import { useEditorTick } from './use-editor-tick';

// `readonly` disables the buttons that edit the content; `disabled` disables every button, also Select all
const props = withDefaults(
  defineProps<{ editor?: Editor; buttonSize?: VuetifyButtonSize; readonly?: boolean; disabled?: boolean }>(),
  {
    editor: undefined,
    buttonSize: 'small',
    readonly: false,
    disabled: false,
  },
);

const buttonSize = computed(() => props.buttonSize);

const t = translate;

const editor = computed(() => props.editor);
const tick = useEditorTick(editor);
// `readonly` and `disabled` follow the field at once: `setEditable(…, false)` changes `isEditable` without a
// transaction or an update
const editable = computed(() => {
  void tick.value;
  return !props.readonly && !props.disabled && !!props.editor?.isEditable;
});

// the editor while it takes edits; a click dispatched to a disabled button still runs its handler
function editableEditor() {
  const instance = props.editor;
  return !props.readonly && !props.disabled && instance?.isEditable ? instance : undefined;
}

// a read-only view takes no focus and does not draw its selection: the content is selected in the document
function selectAll() {
  const instance = props.editor;
  if (!instance || props.disabled) return;
  if (editableEditor()) {
    instance.chain().focus().selectAll().run();
    return;
  }
  instance.commands.selectAll();
  window.getSelection()?.selectAllChildren(instance.view.dom);
}

// the bindings common to every button of the toolbar
const toolbarButtonProps = computed(() => ({
  size: buttonSize.value,
  density: 'comfortable' as const,
  variant: 'text' as const,
  disabled: !editable.value,
}));
const dfActionsProps = computed(() => ({ buttonSize: buttonSize.value, buttonDensity: 'comfortable' as const }));

const state = computed(() => {
  void tick.value;
  const e = props.editor;
  return {
    canUndo: !!e?.can().undo(),
    canRedo: !!e?.can().redo(),
    bold: !!e?.isActive('bold'),
    italic: !!e?.isActive('italic'),
    link: !!e?.isActive('link'),
    blockquote: !!e?.isActive('blockquote'),
    bulletList: !!e?.isActive('bulletList'),
    orderedList: !!e?.isActive('orderedList'),
    alignLeft: !!e?.isActive({ textAlign: 'left' }),
    alignCenter: !!e?.isActive({ textAlign: 'center' }),
    alignRight: !!e?.isActive({ textAlign: 'right' }),
    alignJustify: !!e?.isActive({ textAlign: 'justify' }),
    inTable: !!e?.isActive('table'),
    canLift: !!e?.can().liftListItem('listItem'),
    canSink: !!e?.can().sinkListItem('listItem'),
  };
});

const alignValue = computed(() => {
  if (state.value.alignLeft) return 'left';
  if (state.value.alignCenter) return 'center';
  if (state.value.alignRight) return 'right';
  if (state.value.alignJustify) return 'justify';
  return undefined;
});

function setAlign(value: unknown) {
  if (typeof value !== 'string') return;
  editableEditor()?.chain().focus().setTextAlign(value).run();
}

interface ToolbarActionSync {
  action: Action<ActionRenderOptions>;
  disabled: () => boolean;
  active?: () => boolean;
}

const toolbarActionSyncs: ToolbarActionSync[] = [];

// Toolbar buttons are `Action`s rendered by `<df-actions>`; `disabled`/`active` are getters that the
// `watchEffect` below writes into the action.
function toolbarAction(
  icon: string,
  onClick: () => void,
  title: () => string,
  disabled: () => boolean,
  active?: () => boolean,
): Action<ActionRenderOptions> {
  const action = new Action<ActionRenderOptions>({
    value: { icon, label: title, renderAs: 'text', showIcon: true, showLabel: false },
    actions: [
      new ExecuteAction((a, supr, params) => {
        onClick();
        return supr(a, params);
      }),
    ],
  });
  toolbarActionSyncs.push({ action, disabled, active });
  return action;
}

function syncToolbarAction({ action, disabled, active }: ToolbarActionSync) {
  const wantAttrs: Record<string, unknown> = { icon: true };
  if (active) wantAttrs.active = active();
  if (!isEqual(action.value.passthroughAttrs ?? {}, wantAttrs)) {
    action.value = { ...action.value, passthroughAttrs: wantAttrs };
  }

  const wantEnabled = !disabled();
  if (action.enabled !== wantEnabled) action.access = wantEnabled ? 'editable' : 'disabled';
}

const undoRedoActions = [
  toolbarAction(
    'mdi-undo',
    () => editableEditor()?.chain().focus().undo().run(),
    () => t('Undo'),
    () => !editable.value || !state.value.canUndo,
  ),
  toolbarAction(
    'mdi-redo',
    () => editableEditor()?.chain().focus().redo().run(),
    () => t('Redo'),
    () => !editable.value || !state.value.canRedo,
  ),
];

const boldItalicActions = [
  toolbarAction(
    'mdi-format-bold',
    () => editableEditor()?.chain().focus().toggleBold().run(),
    () => t('Bold'),
    () => !editable.value,
    () => state.value.bold,
  ),
  toolbarAction(
    'mdi-format-italic',
    () => editableEditor()?.chain().focus().toggleItalic().run(),
    () => t('Italic'),
    () => !editable.value,
    () => state.value.italic,
  ),
];

const ALIGN_DEFS: { value: string; icon: string; title: () => string }[] = [
  { value: 'left', icon: 'mdi-format-align-left', title: () => t('AlignLeft') },
  { value: 'center', icon: 'mdi-format-align-center', title: () => t('AlignCenter') },
  { value: 'right', icon: 'mdi-format-align-right', title: () => t('AlignRight') },
  { value: 'justify', icon: 'mdi-format-align-justify', title: () => t('AlignJustify') },
];
const alignActions = ALIGN_DEFS.map((def) =>
  toolbarAction(
    def.icon,
    () => setAlign(def.value),
    def.title,
    () => !editable.value,
    () => alignValue.value === def.value,
  ),
);

const listActions = [
  toolbarAction(
    'mdi-format-list-bulleted',
    () => editableEditor()?.chain().focus().toggleBulletList().run(),
    () => t('BulletedList'),
    () => !editable.value,
    () => state.value.bulletList,
  ),
  toolbarAction(
    'mdi-format-list-numbered',
    () => editableEditor()?.chain().focus().toggleOrderedList().run(),
    () => t('NumberedList'),
    () => !editable.value,
    () => state.value.orderedList,
  ),
  toolbarAction(
    'mdi-format-indent-decrease',
    () => editableEditor()?.chain().focus().liftListItem('listItem').run(),
    () => t('Outdent'),
    () => !editable.value || !state.value.canLift,
  ),
  toolbarAction(
    'mdi-format-indent-increase',
    () => editableEditor()?.chain().focus().sinkListItem('listItem').run(),
    () => t('Indent'),
    () => !editable.value || !state.value.canSink,
  ),
];

watchEffect(() => {
  toolbarActionSyncs.forEach(syncToolbarAction);
});

const headingOptions = computed(
  () =>
    [
      { level: 0, label: t('Paragraph') },
      { level: 1, label: t('Heading1') },
      { level: 2, label: t('Heading2') },
      { level: 3, label: t('Heading3') },
      { level: 4, label: t('Heading4') },
      { level: 5, label: t('Heading5') },
      { level: 6, label: t('Heading6') },
    ] as const,
);

function isHeadingActive(level: number) {
  void tick.value;
  if (level === 0) return !!editor.value?.isActive('paragraph');
  return !!editor.value?.isActive('heading', { level });
}
const headingLabel = computed(
  () => headingOptions.value.find((option) => isHeadingActive(option.level))?.label ?? t('Paragraph'),
);

function setHeading(level: number) {
  const chain = editableEditor()?.chain().focus();
  if (!chain) return;
  if (level === 0) chain.setParagraph().run();
  else chain.toggleHeading({ level: level as 1 | 2 | 3 | 4 | 5 | 6 }).run();
}

// Style dropdown
const styleDefs = STYLE_DEFS;
function applyStyleDef(def: (typeof STYLE_DEFS)[number]) {
  const instance = editableEditor();
  if (instance) applyStyle(instance, def);
}
function styleActive(def: (typeof STYLE_DEFS)[number]) {
  void tick.value;
  return !!editor.value && isStyleActive(editor.value, def);
}

// Link menu
const linkUrl = ref('');
const linkDownloadable = ref(false);
function openLinkMenu() {
  const attrs = editor.value?.getAttributes('link') ?? {};
  linkUrl.value = attrs.href ?? '';
  linkDownloadable.value = !!attrs.download;
}
function applyLink() {
  if (!linkUrl.value) return;
  editableEditor()
    ?.chain()
    .focus()
    .extendMarkRange('link')
    .setLink({ href: linkUrl.value })
    .updateAttributes('link', { download: linkDownloadable.value ? 'file' : null })
    .run();
}
function removeLink() {
  editableEditor()?.chain().focus().unsetLink().run();
}

// Image menu
const imageUrl = ref('');
const imageInput = ref<HTMLInputElement>();
function insertImageFromUrl() {
  if (!imageUrl.value) return;
  editableEditor()?.chain().focus().setImage({ src: imageUrl.value }).run();
  imageUrl.value = '';
}
function triggerImageUpload() {
  imageInput.value?.click();
}
async function onImageFileChosen(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const src = await fileToDataUrl(file);
  editableEditor()?.chain().focus().setImage({ src }).run();
  (event.target as HTMLInputElement).value = '';
}

// Media embed menu
const embedUrl = ref('');
function insertMediaEmbed() {
  if (!embedUrl.value) return;
  const src = toEmbedSrc(embedUrl.value);
  const chain = editableEditor()?.chain().focus();
  if (!chain) return;
  if (src) chain.insertContent({ type: 'mediaEmbed', attrs: { src } }).run();
  else {
    chain
      .insertContent({ type: 'text', text: embedUrl.value, marks: [{ type: 'link', attrs: { href: embedUrl.value } }] })
      .run();
  }
  embedUrl.value = '';
}
</script>

<style>
.rtf-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  padding: 4px;
  overflow-x: auto;
  border-bottom: 1px solid rgb(var(--v-theme-surface-variant));
}

.rtf-toolbar--disabled {
  opacity: 0.6;
}

/* df-actions' button-group look for the cluster with a v-menu activator */
.rtf-toolbar-group {
  display: flex;
}

.rtf-toolbar-group .v-btn {
  border-radius: 0;
}

.rtf-toolbar-group .v-btn:first-child {
  border-start-start-radius: 0.5em;
  border-end-start-radius: 0.5em;
}

.rtf-toolbar-group .v-btn:last-child {
  border-start-end-radius: 0.5em;
  border-end-end-radius: 0.5em;
}
</style>
