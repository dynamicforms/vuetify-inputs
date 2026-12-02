<template>
  <v-text-field
    v-if="isRendered"
    v-model="value"
    v-input-role="hasPopup ? 'combobox' : undefined"
    :class="[densityClass, visibilityClass]"
    :clearable="offersClear"
    type="text"
    v-bind="{ ...withoutAutofocus(vuetifyBindings), ...dialogPopupAria(hasPopup, dropdownShown, popupId) }"
    @blur="commitTyped"
    @keydown.enter="commitTyped"
  >
    <template #label="labelData"><df-label :data="labelData" /></template>
    <template #message="{ message }">
      <df-input-hint :message="message" />
    </template>
    <template v-if="offersClear" #clear="{ props: clearProps }">
      <df-clear-button :field="clearProps" :label="vuetifyBindings.label" />
    </template>
    <template #prepend-inner>
      <div
        style="position: relative; width: 24px; height: 24px; border-radius: 4px; border: 1px solid #ccc"
        :style="{ backgroundColor: swatchColor }"
      />
    </template>
    <template #default>
      <v-menu
        v-if="clientRendered"
        v-model="dropdownShown"
        :close-on-content-click="false"
        :disabled="vuetifyBindings.readonly"
        activator="parent"
        :activator-props="fieldMenuActivatorProps"
        :content-props="dialogPopupContentProps(popupId, { 'aria-label': vuetifyBindings.label })"
        min-width="0"
        content-class="df-component"
      >
        <v-confirm-edit
          :model-value="value"
          hide-actions
          @update:model-value="commitPicked"
          @cancel="dropdownShown = false"
          @save="concludeEdit"
        >
          <template #default="{ model: proxyModel, save, cancel, isPristine }">
            <v-card class="df-color-picker">
              <slot
                name="picker-prepend"
                :color="pendingColor"
                :select="(color: string) => selectPending(proxyModel, color)"
                :save="save"
              />
              <hexagon-palette
                v-if="picker === 'hexagon'"
                v-model="proxyModel.value"
                :rings="hexagonRings"
                :levels="paletteLevels"
                @update:model-value="previewPicked"
                @dblclick="saveOnDoubleClick($event, hexagonChoices, save)"
              />
              <v-color-picker
                v-else-if="picker !== 'none'"
                v-model="proxyModel.value"
                :mode="alpha ? 'hexa' : 'hex'"
                :modes="alpha ? undefined : opaqueModes"
                elevation="0"
                @update:model-value="previewPicked"
                @dblclick="saveOnDoubleClick($event, colorChoices, save)"
              />
              <v-card-actions class="justify-end">
                <confirm-actions :save="save" :cancel="cancel" :is-pristine="isPristine" />
              </v-card-actions>
            </v-card>
          </template>
        </v-confirm-edit>
      </v-menu>
    </template>
  </v-text-field>
</template>

<script setup lang="ts">
import { ValidationError } from '@dynamicforms/vue-forms';
import { computed, ref, useId, watch } from 'vue';

import { DfColorProps } from './dynamicforms-component-props';
import { BaseEmits, defaultBaseProps, DfInputHint, DfLabel, useInputBase } from './helpers';
import { isAutofocusRequested, useAutofocus, withoutAutofocus } from './helpers/autofocus';
import { useClientRendered } from './helpers/client-rendered';
import ConfirmActions from './helpers/confirm-actions.vue';
import DfClearButton from './helpers/df-clear-button.vue';
import { namespaced } from './helpers/error-namespace';
import { hexColorPattern, lightnessLevelsOf, opaqueHexColorPattern } from './helpers/hexagon-palette';
import HexagonPalette from './helpers/hexagon-palette.vue';
import { usePickerDoubleClick } from './helpers/picker-double-click';
import { dialogPopupAria, dialogPopupContentProps, fieldMenuActivatorProps, vInputRole } from './helpers/popup-aria';

const props = withDefaults(defineProps<DfColorProps>(), {
  ...defaultBaseProps,
  allowNull: false,
  alpha: true,
  normalize: undefined,
  picker: 'generic',
  hexagonRings: 5,
  lightnessLevels: undefined,
});

interface Emits extends BaseEmits {
  (e: 'preview', value: string | null): void;
}

const emits = defineEmits<Emits>();
defineSlots<{
  /**
   * Content above the picker in the menu, or in its place under `picker: 'none'`: `color` is the pending colour,
   * `select` makes a colour the pending one, `save` writes the pending colour to the field and closes the menu.
   */
  'picker-prepend'?: (props: { color: string | null; select: (color: string) => void; save: () => void }) => any;
}>();

// the picker's modes without an alpha channel, offered under `alpha: false`
const opaqueModes = ['hex', 'rgb', 'hsl'] as const;

/** Whether `color` is a hex colour of the format the `alpha` prop allows. */
function isValidColor(color: string | null | undefined): color is string {
  return (props.alpha ? hexColorPattern : opaqueHexColorPattern).test(color ?? '');
}

/** `color` as `normalize` returns it, for a valid colour; any other value as it is. */
function normalized(color: string | null | undefined): string | null {
  if (!color) return null;
  return props.normalize && isValidColor(color) ? props.normalize(color) : color;
}

// without a control the component checks the format itself; a bound control is checked by its own validators
function hexColorErrors(): ValidationError[] {
  const val = value.value;
  if (!val && props.allowNull) return [];
  if (isValidColor(val)) return [];
  if (props.alpha) {
    return [new ValidationError(namespaced('invalid_hex_color'), {}, 'Not a valid hex string.', 'validator')];
  }
  const detail = 'Not a valid hex string without alpha.';
  return [new ValidationError(namespaced('invalid_opaque_hex_color'), {}, detail, 'validator')];
}

const { densityClass, isRendered, touched, value, visibilityClass, vuetifyBindings } = useInputBase(
  props,
  emits,
  hexColorErrors,
);
useAutofocus(() => isAutofocusRequested(props.passthroughAttrs));
const offersClear = computed(() => props.allowNull && !vuetifyBindings.value.readonly);
const dropdownShown = ref(false);
// the field is the combobox that opens the picker
const popupId = `${useId()}-picker`;
const clientRendered = useClientRendered();
const hasPopup = computed(() => clientRendered.value && !vuetifyBindings.value.readonly);
const colorChoices = '.v-color-picker-canvas';
const hexagonChoices = '.df-hexagon-cell';
const paletteLevels = computed(() => lightnessLevelsOf(props.lightnessLevels));
const { saveOnDoubleClick } = usePickerDoubleClick();

const swatchColor = computed(() => normalized(value.value) ?? undefined);

// a typed value is written as typed; it is normalised when the field loses focus or Enter commits it
function commitTyped() {
  touched.value = true;
  const val = value.value;
  const committed = normalized(val);
  if (committed !== null && committed !== val) value.value = committed;
}

// the picker's model keeps the raw colour, so its handle stays under the pointer; the saved value is normalised
function commitPicked(color: string | null) {
  value.value = (normalized(color) ?? color) as string;
}

// the pending colour while the picker is open, normalised; null while it is closed
const pendingColor = ref<string | null>(null);

function previewPicked(color: string | null) {
  if (!dropdownShown.value) return;
  pendingColor.value = normalized(color);
  emits('preview', pendingColor.value);
}

// select() of the picker-prepend slot: sets the pending colour like a pick in the picker
function selectPending(proxyModel: { value: string | null }, color: string) {
  proxyModel.value = color;
  previewPicked(color);
}

watch(dropdownShown, (shown) => {
  pendingColor.value = shown ? normalized(value.value) : null;
  emits('preview', pendingColor.value);
});

// a value confirmed in the picker concludes the edit: the field may hold no focus to lose
function concludeEdit() {
  dropdownShown.value = false;
  touched.value = true;
}
</script>
