<template>
  <div class="demo-container autofocus-demo">
    <v-btn @click="shown = true">Show the form</v-btn>
    <template v-if="shown">
      <df-input :control="form.fields.username" label="Username" :passthrough-attrs="{ autofocus: true }" />
      <df-input :control="form.fields.password" label="Password" input-type="password" />
    </template>
    <v-dialog max-width="500">
      <template #activator="{ props: activator }">
        <v-btn v-bind="activator">Open the dialog</v-btn>
      </template>
      <v-card title="Verification">
        <v-card-text>
          <df-input :control="form.fields.code" label="Code" :passthrough-attrs="{ autofocus: true }" />
          <df-input :control="form.fields.note" label="Note" />
        </v-card-text>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { Field, Group } from '@dynamicforms/vue-forms';
import { ref } from 'vue';

import { DfInput } from '../../src';

const shown = ref(false);
const form = new Group({
  username: new Field({ value: '' }),
  password: new Field({ value: '' }),
  code: new Field({ value: '' }),
  note: new Field({ value: '' }),
});
</script>
