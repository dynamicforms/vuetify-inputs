<template>
  <v-checkbox
    v-if="isRendered"
    v-model="boolValue"
    density="compact"
    :class="[densityClass, variantClass, visibilityClass]"
    :indeterminate="indeterminate"
    :false-value="false"
    :true-value="true"
    v-bind="checkboxBindings as any"
    @change="change"
    @blur="touched = true"
  >
    <template #label="labelData"><df-label :allow-wrap="true" :data="labelData as any" /></template>
    <template #message="{ message }">
      <df-input-hint :message="message" />
    </template>
  </v-checkbox>
</template>

<script setup lang="ts">
import { clone, omit } from 'lodash-es';
import { computed } from 'vue';

import { DfCheckboxProps } from './dynamicforms-component-props';
import { BaseEmits, defaultBaseProps, DfInputHint, DfLabel, useInputBase } from './helpers';
import { isAutofocusRequested, useAutofocus } from './helpers/autofocus';
import { isFramelessVariant } from './helpers/frameless-variant';

const props = withDefaults(defineProps<DfCheckboxProps>(), { ...defaultBaseProps, allowNull: false });

interface Emits extends BaseEmits {}
const emits = defineEmits<Emits>();

const { densityClass, isRendered, touched, value, visibilityClass, vuetifyBindings } = useInputBase(props, emits);
useAutofocus(() => isAutofocusRequested(props.passthroughAttrs));

// v-checkbox takes no variant: the class lets the label line up with the text of plain and underlined fields
const variantClass = computed(() =>
  isFramelessVariant(vuetifyBindings.value.variant) ? 'df-variant-plain-underlined' : '',
);

// the bindings v-checkbox takes: the rest would reach the native checkbox as attributes
const checkboxBindings = computed(() =>
  omit(vuetifyBindings.value, ['variant', 'bgColor', 'placeholder', 'persistent-placeholder', 'autofocus']),
);

const indeterminate = computed(() => props.allowNull && value.value == null);

const boolValue = computed({
  get(): any {
    return value.value;
  },
  set() {},
});

function change() {
  const oldVal = clone(value.value);
  if (oldVal === true) {
    value.value = props.allowNull ? null : false;
  } else {
    value.value = oldVal === false;
  }
}
</script>
