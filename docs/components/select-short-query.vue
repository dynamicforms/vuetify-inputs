<template>
  <div class="demo-container select-short-query">
    <df-checkbox v-model="atOnce" label="Server answers at once" />
    <df-select v-model="employee" :fetch-choices="fetchEmployees" label="Employee" />
    <div class="employee-value">Employee value: {{ employee }}</div>
    <df-select v-model="employees" :fetch-choices="fetchEmployees" multiple label="Employees" />
    <div class="employees-value">Employees value: {{ employees }}</div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

import { DfCheckbox, DfSelect, type SelectChoice } from '../../src';

const staff: SelectChoice[] = [
  { id: 53006, text: 'JURČEK GALE (53006)' },
  { id: 53007, text: 'JURIJ NOVAK (53007)' },
  { id: 53008, text: 'MARTA KRANJC (53008)' },
];

const employee = ref<number | null>(null);
const employees = ref<number[]>([]);
const atOnce = ref(false);

// A server that answers after 500 ms, or at once; a query shorter than three characters is answered at once with no
// choices.
const fetchEmployees = async (query?: string): Promise<SelectChoice[]> => {
  if (!query || query.length < 3) return [];
  if (!atOnce.value) await new Promise((resolve) => setTimeout(resolve, 500));
  const search = query.toUpperCase();
  return staff.filter((person) => String(person.text).includes(search));
};
</script>
