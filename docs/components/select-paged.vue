<template>
  <div class="demo-container select-paged">
    <v-card>
      <v-card-title>A page of the matches</v-card-title>
      <v-card-text>
        <df-select v-model="stop" :fetch-choices="fetchStops" :fetch-debounce="300" label="Bus stop" />
        <div class="mt-4">
          <strong>Selected value:</strong>
          {{ stop }}
        </div>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

import { DfSelect, type SelectChoice, type SelectChoicesPage } from '../../src';

const PAGE_SIZE = 8;
const stops: SelectChoice[] = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, text: `Bus stop ${i + 1}` }));

const stop = ref<number | null>(null);

// a server that answers the first PAGE_SIZE matches of the search text and the number of all of them
async function fetchStops(query?: string, idValue?: number): Promise<SelectChoicesPage> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  const search = (query ?? '').toLowerCase();
  const matches = stops.filter((choice) =>
    idValue != null ? choice.id === idValue : String(choice.text).toLowerCase().includes(search),
  );
  return { choices: matches.slice(0, PAGE_SIZE), total: matches.length };
}
</script>
