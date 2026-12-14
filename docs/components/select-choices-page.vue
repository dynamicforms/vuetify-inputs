<template>
  <div class="demo-container select-choices-page">
    <p>
      The server answers
      <code class="choices-page-timing">{{ timing }}</code>
    </p>
    <template v-if="ready">
      <df-select v-model="stop" :fetch-choices="fetchStops" :fetch-debounce="200" label="Stop" />
      <div class="stop-value">Stop value: {{ String(stop) }}</div>
      <df-select v-model="stops" :fetch-choices="fetchStops" multiple label="Stops" />
      <div class="stops-value">Stops value: {{ stops }}</div>
      <df-select v-model="tag" :fetch-choices="fetchStops" allow-tags label="Stop or new name" />
      <div class="tag-value">Tag value: {{ String(tag) }}</div>
      <df-select v-model="capped" :fetch-choices="fetchCapped" label="Stop, counted up to 10" />
      <div class="capped-value">Capped value: {{ String(capped) }}</div>
      <df-select v-model="refused" :fetch-choices="fetchOnce" label="Stop, refused after the first answer" />
      <div class="refused-value">Refused value: {{ String(refused) }}</div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';

import { DfSelect, type SelectChoice, type SelectChoicesPage } from '../../src';

type Timing = 'immediate' | 'macrotask' | 'delayed' | 'rejected';
const TIMINGS: Timing[] = ['immediate', 'macrotask', 'delayed', 'rejected'];
/** milliseconds of a delayed answer: longer than the select's fetchDebounce and menu transitions */
const DELAYED_MS = 1500;
/** the most choices one answer holds */
const PAGE_SIZE = 5;

const allStops: SelectChoice[] = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, text: `Stop ${i + 1}` }));

// the timing comes from the `timing` query parameter; read after mount, the server render has no location, and the
// selects are mounted after it, so that their first fetch answers with it too
const timing = ref<Timing>('immediate');
const ready = ref(false);
onMounted(() => {
  const requested = new URLSearchParams(window.location.search).get('timing') as Timing | null;
  if (requested && TIMINGS.includes(requested)) timing.value = requested;
  ready.value = true;
});

const stop = ref<number | null>(null);
const stops = ref<number[]>([]);
const tag = ref<number | string | null>(null);
const capped = ref<number | null>(null);
const refused = ref<number | null>(null);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A page of the stops matching every word of `query` in any order, or the stops of `idValue`, settled with the page's
 * timing.
 */
async function answer(query: string | undefined, idValue: unknown, cap?: number): Promise<SelectChoicesPage> {
  if (timing.value === 'macrotask') await wait(0);
  if (timing.value === 'delayed') await wait(DELAYED_MS);
  if (timing.value === 'rejected') throw new Error('The server refused the request');
  const ids = idValue == null ? null : Array.isArray(idValue) ? idValue : [idValue];
  const words = (query ?? '').toLowerCase().split(/\s+/);
  const matches = allStops.filter((choice) =>
    ids ? ids.includes(choice.id) : words.every((word) => String(choice.text).toLowerCase().includes(word)),
  );
  const choices = matches.slice(0, PAGE_SIZE);
  if (cap !== undefined && matches.length > cap) return { choices, total: cap, totalCapped: true };
  return { choices, total: matches.length };
}

const fetchStops = (query?: string, idValue?: unknown) => answer(query, idValue);
const fetchCapped = (query?: string, idValue?: unknown) => answer(query, idValue, 10);
let answeredOnce = false;
/** answers the first call, and rejects every later one */
const fetchOnce = (query?: string, idValue?: unknown) => {
  if (answeredOnce) return Promise.reject(new Error('The server refused the request'));
  answeredOnce = true;
  return answer(query, idValue);
};
</script>
