<template>
  <div class="demo-container">
    <v-card>
      <v-card-title>Time zone</v-card-title>
      <v-card-text>
        <df-select v-model="selectedZone" :choices="zoneChoices" :allow-null="false" label="timeZone" />
        <df-date-time :control="departure" :time-zone="timeZone" label="Departure" display-format-date="yyyy-MM-dd" />
        <div class="mt-2">
          <strong>Bound value:</strong>
          <pre>{{ departure.value == null ? 'null' : departure.value }}</pre>
          <p class="text-body-small text-medium-emphasis">
            Editing the date or the time rewrites the bound value in the selected zone's form; with 'wall', without an
            offset.
          </p>
        </div>
        <div class="mt-2">
          <v-btn color="secondary" size="small" @click="departure.value = initialValue">Reset value</v-btn>
        </div>
        <p class="mt-2 text-body-small text-medium-emphasis">Browser zone: {{ browserZone }}</p>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { Field } from '@dynamicforms/vue-forms';
import { computed, onMounted, ref } from 'vue';

import { DfDateTime, DfSelect } from '../../src';

// read after mount: the page is rendered on the server first
const browserZone = ref('');
onMounted(() => {
  browserZone.value = Intl.DateTimeFormat().resolvedOptions().timeZone;
});
const zoneChoices = [
  { id: 'browser', text: 'not set (browser zone)' },
  { id: 'Pacific/Pago_Pago', text: 'Pacific/Pago_Pago (UTC-11)' },
  { id: 'America/Los_Angeles', text: 'America/Los_Angeles' },
  { id: 'America/New_York', text: 'America/New_York' },
  { id: 'UTC', text: 'UTC' },
  { id: 'Europe/Ljubljana', text: 'Europe/Ljubljana' },
  { id: 'Asia/Tokyo', text: 'Asia/Tokyo' },
  { id: 'Pacific/Kiritimati', text: 'Pacific/Kiritimati (UTC+14)' },
  { id: 'wall', text: "'wall' (no offset)" },
];
const selectedZone = ref('browser');
const timeZone = computed(() => (selectedZone.value === 'browser' ? undefined : selectedZone.value));

const initialValue = '2026-07-15T23:30:00+02:00';
const departure = new Field<string | null>({ value: initialValue });
</script>
