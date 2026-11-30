<template>
  <div class="demo-container select-dialog">
    <v-btn @click="open = true">Open the dialog</v-btn>
    <df-input :control="form.fields.behind" label="Behind the dialog" />
    <v-dialog v-model="open" max-width="500">
      <v-card title="Travel">
        <template #append>
          <v-btn @click="open = false">Close</v-btn>
        </template>
        <v-card-text>
          <df-select :control="form.fields.country" :choices="countries" label="Country" />
          <df-input :control="form.fields.notes" label="Notes" />
          <df-select :control="form.fields.transport" :choices="transports" label="Transport" />
        </v-card-text>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { Field, Group } from '@dynamicforms/vue-forms';
import { ref } from 'vue';

import { DfInput, DfSelect, type SelectChoice } from '../../src';

const countries: SelectChoice[] = [
  { id: 'at', text: 'Austria' },
  { id: 'hr', text: 'Croatia' },
  { id: 'it', text: 'Italy' },
  { id: 'si', text: 'Slovenia' },
];

const transports: SelectChoice[] = [
  { id: 'bus', text: 'Bus' },
  { id: 'car', text: 'Car' },
  { id: 'train', text: 'Train' },
];

const open = ref(false);
const form = new Group({
  behind: new Field({ value: '' }),
  country: new Field<string | null>({ value: null }),
  notes: new Field({ value: '' }),
  transport: new Field<string | null>({ value: null }),
});
</script>
