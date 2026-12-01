<template>
  <div class="demo-container response-timing">
    <v-card>
      <v-card-text>
        <p>
          The backend answers
          <code class="response-timing-name">{{ timing }}</code>
        </p>

        <df-file :control="fileField" :comms="fileComms" label="Document" />
        <pre class="file-value">{{ fileField.value || 'No file' }}</pre>

        <df-image :control="imageField" :comms="imageComms" label="Picture" />
        <pre class="image-value">{{ imageField.value || 'No image' }}</pre>

        <v-btn class="mt-2 toggle-enabled" @click="toggleEnabled">
          {{ fileField.enabled ? 'Disable' : 'Enable' }} fields
        </v-btn>

        <df-actions :actions="[save]" class="mt-2" />
        <pre class="save-runs">Saved {{ saveRuns }} times</pre>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { ExecuteAction, Field } from '@dynamicforms/vue-forms';
import { onMounted, ref } from 'vue';

import { Action, DfActions, DfFile, DfImage, type FileComms } from '../../src';

type Timing = 'immediate' | 'macrotask' | 'delayed' | 'rejected' | 'rejected later';
const TIMINGS: Timing[] = ['immediate', 'macrotask', 'delayed', 'rejected', 'rejected later'];
/** milliseconds of a delayed answer: longer than the components' transitions */
const DELAYED_MS = 1500;

// the timing comes from the `timing` query parameter; read after mount, the server render has no location
const timing = ref<Timing>('immediate');
onMounted(() => {
  const requested = new URLSearchParams(window.location.search).get('timing') as Timing | null;
  if (requested && TIMINGS.includes(requested)) timing.value = requested;
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** `value()` as a promise settled with the timing of the page */
async function respond<T>(value: () => T): Promise<T> {
  switch (timing.value) {
    case 'macrotask':
      await wait(0);
      break;
    case 'delayed':
      await wait(DELAYED_MS);
      break;
    case 'rejected':
      throw new Error('The server refused the request');
    case 'rejected later':
      await wait(DELAYED_MS);
      throw new Error('The server refused the request');
  }
  return value();
}

function comms(result: (file: File) => string): FileComms {
  return {
    upload: (file) => respond(() => result(file)),
    delete: () => respond(() => undefined),
    touch: () => respond(() => undefined),
    getDownloadUrl: (fileIdentifier) =>
      respond(() => URL.createObjectURL(new Blob([`The file ${fileIdentifier}`], { type: 'text/plain' }))),
  };
}

let uploads = 0;
const fileField = new Field<string | null>({ value: 'contracts/existing.pdf' });
const fileComms = comms(() => `upload-${++uploads}`);

const imageField = new Field<string | null>({ value: null });
const imageComms = comms((file) => URL.createObjectURL(file));

function toggleEnabled() {
  const access = fileField.enabled ? 'disabled' : 'editable';
  fileField.access = access;
  imageField.access = access;
}

const saveRuns = ref(0);
const save = new Action({
  value: { name: 'save', label: 'Save', showLabel: true },
  actions: [new ExecuteAction(() => respond(() => saveRuns.value++))],
});
</script>
