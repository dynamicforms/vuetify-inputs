<template>
  <div class="demo-container density-demo" :class="{ fullscreen }">
    <v-card class="mb-4">
      <v-card-title>Density and Variant Demo</v-card-title>
      <v-card-text>
        <v-row class="mb-6">
          <v-col cols="6" class="d-flex justify-center">
            <df-select
              v-model="selectedVariant"
              :choices="variantOptions"
              label="Select Variant"
              :variant="selectedVariant"
            />
          </v-col>
          <v-col cols="6" class="d-flex justify-center">
            <v-btn color="primary" @click="fullscreen = !fullscreen">
              {{ fullscreen ? 'Return' : 'stretch demo to browser' }}
            </v-btn>
          </v-col>
        </v-row>

        <div class="demo-grid-scroller">
          <div class="demo-grid">
            <!-- Header row -->
            <div class="grid-header">
              <div class="density-label" />
              <div v-for="component in components" :key="component.name" class="component-header">
                {{ component.label }}
              </div>
            </div>
            <div class="density-separator" />
            <!-- Density rows -->
            <template v-for="density in fieldDensities" :key="density">
              <div class="grid-row">
                <div class="density-label">{{ density }}</div>
                <div v-for="component in components" :key="`${density}-${component.name}`" class="component-cell">
                  <df-input-group
                    v-if="component.name === 'group'"
                    :label="component.label"
                    :variant="selectedVariant"
                    :density="density"
                  >
                    <df-checkbox v-model="formData.groupFirst" label="First" />
                    <df-checkbox v-model="formData.groupSecond" label="Second" />
                  </df-input-group>
                  <component
                    :is="component.component"
                    v-else
                    v-model="formData[component.model]"
                    :label="component.label"
                    v-bind="component.props"
                    :variant="selectedVariant"
                    :density="density"
                  />
                </div>
              </div>
              <div class="density-separator" />
            </template>
          </div>
        </div>
      </v-card-text>
    </v-card>

    <v-card class="mb-4">
      <v-card-title>A field with a hint</v-card-title>
      <v-card-text>
        <p class="mb-4">
          The columns stretch their fields to the height of the row. The hint of one field makes the row taller, and the
          controls of all fields stay level.
        </p>
        <v-row class="hint-row">
          <v-col cols="3">
            <df-input v-model="formData.input" label="df-input" :variant="selectedVariant" />
          </v-col>
          <v-col cols="3">
            <df-select
              v-model="formData.select"
              label="df-select"
              :choices="selectChoices"
              :variant="selectedVariant"
            />
          </v-col>
          <v-col cols="3">
            <df-date-time
              v-model="formData.datetime"
              label="df-date-time"
              input-type="date"
              :variant="selectedVariant"
            />
          </v-col>
          <v-col cols="3">
            <df-color
              v-model="formData.color"
              label="df-color"
              hint="A hint long enough to wrap onto a second line in this column"
              :variant="selectedVariant"
            />
          </v-col>
        </v-row>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup>
import { ref } from 'vue';

import { DfInput, DfInputGroup, DfSelect, DfCheckbox, DfDateTime, DfFile, DfTextArea, DfColor } from '../../src';

import { choicesOf, fieldDensities, fieldVariants } from './demo-choices';
import { mockFileComms } from './demo-file-comms';

const selectedVariant = ref('outlined');
const fullscreen = ref(false);

const variantOptions = choicesOf(fieldVariants);

const formData = ref({
  input: 'Sample text',
  select: 'option1',
  checkbox: true,
  groupFirst: true,
  groupSecond: false,
  datetime: new Date().toISOString().split('T')[0],
  file: null,
  textarea: 'Sample text area content',
  color: '#1976d2',
});

const selectChoices = [
  { id: 'option1', text: 'Option 1' },
  { id: 'option2', text: 'Option 2' },
  { id: 'option3', text: 'Option 3' },
];

const fileComms = mockFileComms({ steps: 5, stepMs: 100, result: () => `file-${Date.now()}` });

const components = [
  {
    name: 'input',
    label: 'df-input',
    component: DfInput,
    model: 'input',
    props: {},
  },
  {
    name: 'select',
    label: 'df-select',
    component: DfSelect,
    model: 'select',
    props: { choices: selectChoices },
  },
  {
    name: 'checkbox',
    label: 'df-checkbox',
    component: DfCheckbox,
    model: 'checkbox',
    props: {},
  },
  {
    name: 'group',
    label: 'df-input-group',
    component: DfInputGroup,
    model: 'groupFirst',
    props: {},
  },
  {
    name: 'datetime',
    label: 'df-date-time',
    component: DfDateTime,
    model: 'datetime',
    props: { inputType: 'date' },
  },
  {
    name: 'file',
    label: 'df-file',
    component: DfFile,
    model: 'file',
    props: { comms: fileComms },
  },
  {
    name: 'textarea',
    label: 'df-text-area',
    component: DfTextArea,
    model: 'textarea',
    props: { rows: 1 },
  },
  {
    name: 'color',
    label: 'df-color',
    component: DfColor,
    model: 'color',
    props: {},
  },
];
</script>

<style scoped>
.fullscreen {
  position: fixed;
  inset: 0;
  margin: 0;
  z-index: 1000;
}

.fullscreen > .v-card {
  height: 100%;
}

.demo-grid-scroller {
  overflow-x: scroll;
}

.demo-grid {
  display: grid;
  grid-template-columns:
    repeat(4, minmax(8em, max-content)) minmax(13em, max-content) minmax(11em, max-content)
    repeat(3, minmax(8em, max-content));
  gap: 8px;
  align-items: center;
}

.grid-header {
  display: contents;
}

.grid-row {
  display: contents;
}

.density-label {
  font-weight: 600;
  text-align: right;
  padding-right: 1em;
  color: color-mix(in srgb, rgb(var(--v-theme-on-surface)) calc(var(--v-medium-emphasis-opacity) * 100%), transparent);
  font-size: 0.875rem;
}

.component-header {
  font-weight: 600;
  text-align: center;
  padding: 8px 4px;
  background-color: color-mix(in srgb, rgb(var(--v-theme-on-surface)) 4%, transparent);
  border-radius: 4px;
  font-size: 0.75rem;
  color: color-mix(in srgb, rgb(var(--v-theme-on-surface)) calc(var(--v-medium-emphasis-opacity) * 100%), transparent);
}

.component-cell > * {
  width: 100%;
}

.hint-row > .v-col {
  display: flex;
}

.hint-row > .v-col > * {
  flex: 1 1 auto;
}
.density-separator {
  grid-column: 1/10;
  border-top: 1px solid color-mix(in srgb, rgb(var(--v-theme-on-surface)) 40%, transparent);
}
</style>
