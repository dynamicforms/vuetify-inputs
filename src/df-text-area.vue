<template>
  <div v-if="isRendered" class="df-textarea-container" :class="[densityClass, visibilityClass]">
    <v-textarea
      v-model="value"
      :rows="rows"
      :auto-grow="(maxRows || 0) > 0"
      :max-rows="maxRows"
      v-bind="withoutAutofocus(vuetifyBindings) as any"
      @blur="touched = true"
    >
      <template #label="labelData"><df-label :data="labelData" /></template>
      <template #message="{ message }">
        <df-input-hint :message="message" />
      </template>
    </v-textarea>
  </div>
</template>

<script setup lang="ts">
import { DfTextAreaProps } from './dynamicforms-component-props';
import { BaseEmits, defaultBaseProps, DfInputHint, DfLabel, useInputBase } from './helpers';
import { isAutofocusRequested, useAutofocus, withoutAutofocus } from './helpers/autofocus';

const props = withDefaults(defineProps<DfTextAreaProps>(), {
  ...defaultBaseProps,
  rows: undefined,
  maxRows: undefined,
});

interface Emits extends BaseEmits {}
const emits = defineEmits<Emits>();

const { densityClass, isRendered, touched, value, visibilityClass, vuetifyBindings } = useInputBase(props, emits);
useAutofocus(() => isAutofocusRequested(props.passthroughAttrs));
</script>
