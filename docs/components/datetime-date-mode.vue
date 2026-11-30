<template>
  <div class="demo-container">
    <v-card>
      <v-card-title>Date mode and dateInZone</v-card-title>
      <v-card-text>
        <p class="mb-2">
          Instant:
          <code>{{ instant }}</code>
        </p>
        <df-date-time
          :control="dateOfValue"
          input-type="date"
          display-format-date="yyyy-MM-dd"
          label="Date mode bound to the instant"
          hint="The date part as written, in every browser zone"
        />
        <div class="mt-2 mb-4">
          <strong>Bound value:</strong>
          <pre>{{ dateOfValue.value == null ? 'null' : dateOfValue.value }}</pre>
        </div>

        <df-select v-model="selectedZone" :choices="zoneChoices" label="dateInZone(instant, timeZone)" />
        <df-date-time
          :control="dateInSelectedZone"
          input-type="date"
          display-format-date="yyyy-MM-dd"
          label="Date mode bound to dateInZone()"
          hint="The instant's date in the selected zone"
        />
        <div class="mt-2">
          <strong>Bound value:</strong>
          <pre>{{ dateInSelectedZone.value == null ? 'null' : dateInSelectedZone.value }}</pre>
        </div>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { Field } from '@dynamicforms/vue-forms';
import { ref, watch } from 'vue';

import { dateInZone, DfDateTime, DfSelect } from '../../src';

const instant = '2026-07-15T23:30:00+02:00';
const zoneChoices = [
  { id: 'browser', text: 'not given (browser zone)' },
  { id: 'Pacific/Pago_Pago', text: 'Pacific/Pago_Pago (UTC-11)' },
  { id: 'America/New_York', text: 'America/New_York' },
  { id: 'UTC', text: 'UTC' },
  { id: 'Asia/Tokyo', text: 'Asia/Tokyo' },
  { id: 'Pacific/Kiritimati', text: 'Pacific/Kiritimati (UTC+14)' },
  { id: 'wall', text: "'wall' (date part as written)" },
];
const selectedZone = ref('Asia/Tokyo');

const dateOfValue = new Field<string | null>({ value: instant });
const dateInSelectedZone = new Field<string | null>({ value: null });
watch(
  selectedZone,
  (zone) => {
    dateInSelectedZone.value = dateInZone(instant, zone === 'browser' ? undefined : zone);
  },
  { immediate: true },
);
</script>
