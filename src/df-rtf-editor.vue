<template>
  <input-base v-bind="props" class="rtf-editor" :class="densityClass" @click="focusFromLabel" @click:clear="value = ''">
    <template #default="slotProps">
      <rtf-editor-core
        ref="editorRef"
        v-model="value"
        :class="{ 'mt-6': !!label }"
        :min-height="minHeight"
        :readonly="vuetifyBindings.readonly"
        :disabled="vuetifyBindings.disabled"
        :toolbar-button-size="toolbarButtonSize"
        :font-family="fontFamily"
        :content-attributes="{ id: slotProps.props.id, ...controlAria(slotProps.props) }"
        v-bind="passthroughAttrs"
        @focusin="slotProps.focus()"
        @focusout="slotProps.blur()"
      />
    </template>
  </input-base>
</template>

<script setup lang="ts">
import { ref } from 'vue';

import { DfRtfEditorProps } from './dynamicforms-component-props';
import { BaseEmits, defaultBaseProps, InputBase, useInputBase } from './helpers';
import { controlAria } from './helpers/control-aria';
import RtfEditorCore from './helpers/rtf-editor/editor-core.vue';

const props = withDefaults(defineProps<DfRtfEditorProps>(), { ...defaultBaseProps, minHeight: undefined });

interface Emits extends BaseEmits {}
const emits = defineEmits<Emits>();

const { densityClass, value, vuetifyBindings } = useInputBase(props, emits);

// the editable element is not labelable, and the field's content lies over the label (which takes no pointer events),
// so a click on the label is recognised by its position: a click on a visible label outside the editor's controls
const editorRef = ref<InstanceType<typeof RtfEditorCore> | null>(null);
function focusFromLabel(event: MouseEvent) {
  if (vuetifyBindings.value.disabled) return;
  const field = event.currentTarget as Element | null;
  if (!field || (event.target as Element | null)?.closest?.('button, a, input, .rtf-toolbar, .rtf-content')) return;
  const onLabel = Array.from(field.querySelectorAll('.v-field-label')).some((label) => {
    if (getComputedStyle(label).visibility === 'hidden') return false;
    const rect = label.getBoundingClientRect();
    return (
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
  });
  if (onLabel) editorRef.value?.focus();
}
</script>

<style>
.rtf-editor .v-field:not(.v-field--active) .v-label.v-field-label:not(.v-field-label--floating) {
  /* below the toolbar: its height (3em until measured) plus 1em */
  transform: translate(0.5em, calc(var(--rtf-toolbar-height, 3em) + 1em));
}

.rtf-editor .v-input__control {
  /* So the toolbar's dropdown menus draw over vuetify inputs that are positioned underneath */
  z-index: 1;
}
</style>
