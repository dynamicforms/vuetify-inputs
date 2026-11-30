<template>
  <div class="demo-container form-journey">
    <v-card>
      <v-card-title>Conference registration</v-card-title>
      <v-card-text>
        <v-row>
          <v-col cols="12" md="6">
            <df-input :control="form.fields.name" label="Full name" />
          </v-col>
          <v-col cols="12" md="6">
            <df-input :control="form.fields.email" label="Email" />
          </v-col>
          <v-col cols="12" md="6">
            <df-input :control="form.fields.age" input-type="number" label="Age" :min="1" :max="120" />
          </v-col>
          <v-col cols="12" md="6">
            <df-input
              :control="form.fields.fee"
              input-type="number"
              label="Donation"
              :precision="2"
              :step="0.5"
              :min="0"
            />
          </v-col>
          <v-col cols="12">
            <df-text-area :control="form.fields.bio" label="Short bio" :rows="3" />
          </v-col>
          <v-col cols="12" md="4">
            <df-select :control="form.fields.country" :choices="countries" label="Country" />
          </v-col>
          <v-col cols="12" md="4">
            <df-select :control="form.fields.languages" :choices="languages" :multiple="true" label="Languages" />
          </v-col>
          <v-col cols="12" md="4">
            <df-select :control="form.fields.track" :fetch-choices="fetchTracks" label="Track" />
          </v-col>
          <v-col cols="12" md="4">
            <df-select :control="form.fields.ticket" :choices="tickets" :allow-null="false" label="Ticket" />
          </v-col>
          <v-col cols="12" md="8">
            <df-select
              :control="form.fields.topics"
              :choices="topics"
              :multiple="true"
              :allow-tags="true"
              :allow-null="false"
              label="Topics"
            />
          </v-col>
          <v-col cols="12" md="4">
            <df-date-time :control="form.fields.arrival" input-type="date" label="Arrival" />
          </v-col>
          <v-col cols="12" md="4">
            <df-date-time :control="form.fields.talkTime" input-type="time" label="Talk time" />
          </v-col>
          <v-col cols="12" md="4">
            <df-date-time :control="form.fields.dinner" label="Dinner" />
          </v-col>
          <v-col cols="12" md="6">
            <df-input-group :control="form.fields.days" label="Days attending" hint="At least one day">
              <df-checkbox
                v-for="(field, day) in form.fields.days.fields"
                :key="day"
                :control="field"
                :label="String(day)"
              />
            </df-input-group>
          </v-col>
          <v-col cols="12" md="6">
            <df-checkbox :control="form.fields.newsletter" label="Send me the newsletter" />
          </v-col>
          <v-col cols="12" md="4">
            <df-color :control="form.fields.badgeColor" label="Badge colour" />
          </v-col>
          <v-col cols="12" md="4">
            <df-file :control="form.fields.cv" :comms="fileComms" label="CV" />
          </v-col>
          <v-col cols="12" md="4">
            <df-image :control="form.fields.photo" :comms="imageComms" label="Photo" />
          </v-col>
          <v-col cols="12">
            <df-rtf-editor :control="form.fields.notes" label="Notes" />
          </v-col>
        </v-row>
      </v-card-text>
      <v-card-actions>
        <df-actions :actions="[form.fields.submit]" />
      </v-card-actions>
    </v-card>

    <v-card class="mt-4">
      <v-card-text>
        <strong>Current value:</strong>
        <pre class="demo-output journey-value">{{ JSON.stringify(form.value, null, 2) }}</pre>
        <strong>Submitted value:</strong>
        <pre class="demo-output journey-submitted">{{ submitted }}</pre>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { Field, Group, SubmitAction, ValidationError, Validators } from '@dynamicforms/vue-forms';
import { ref } from 'vue';

import {
  Action,
  DfActions,
  DfCheckbox,
  DfColor,
  DfDateTime,
  DfFile,
  DfImage,
  DfInput,
  DfInputGroup,
  DfRtfEditor,
  DfSelect,
  DfTextArea,
  type SelectChoice,
} from '../../src';

import { mockFileComms } from './demo-file-comms';

const countries = [
  { id: 'at', text: 'Austria' },
  { id: 'hr', text: 'Croatia' },
  { id: 'de', text: 'Germany' },
  { id: 'it', text: 'Italy' },
  { id: 'si', text: 'Slovenia' },
];
const languages = [
  { id: 'en', text: 'English' },
  { id: 'de', text: 'German' },
  { id: 'it', text: 'Italian' },
  { id: 'sl', text: 'Slovenian' },
];
const tickets = [
  { id: 'standard', text: 'Standard' },
  { id: 'student', text: 'Student' },
  { id: 'speaker', text: 'Speaker' },
];
const topics = [
  { id: 'vue', text: 'Vue' },
  { id: 'typescript', text: 'TypeScript' },
  { id: 'testing', text: 'Testing' },
];
const tracks: SelectChoice[] = [
  { id: 'web', text: 'Web' },
  { id: 'data', text: 'Data' },
  { id: 'mobile', text: 'Mobile' },
  { id: 'security', text: 'Security' },
];

// a server that answers after 200 ms: by the ids of a value, else by the typed text
async function fetchTracks(query?: string, ids?: unknown) {
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (ids != null) {
    const wanted = (Array.isArray(ids) ? ids : [ids]).map(String);
    return tracks.filter((track) => wanted.includes(String(track.id)));
  }
  const search = (query ?? '').toLowerCase();
  return tracks.filter((track) => String(track.text).toLowerCase().includes(search));
}

const fileComms = mockFileComms({ steps: 5, stepMs: 20, result: (file) => `files/${file.name}` });
const imageComms = mockFileComms({ steps: 5, stepMs: 20, result: (file) => `images/${file.name}` });

const dayNames = ['Mon', 'Tue', 'Wed'];
const days = new Group(Object.fromEntries(dayNames.map((day) => [day, new Field({ value: false })])));
days.registerAction(
  new Validators.Validator(() =>
    Object.values(days.value).some(Boolean) ? null : [new ValidationError('app.no_day', {}, 'Choose at least one day')],
  ),
);

const submitted = ref('nothing submitted');

const form = new Group({
  name: new Field({ value: '', validators: [new Validators.Required()] }),
  email: new Field({
    value: '',
    validators: [
      new Validators.Required(),
      new Validators.Pattern(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i, {
        code: 'app.invalid_email',
        detail: 'Please enter a valid email address',
      }),
    ],
  }),
  age: new Field({ value: null, validators: [new Validators.Required(), new Validators.ValueInRange(18, 120)] }),
  fee: new Field({ value: 10 }),
  bio: new Field({ value: '' }),
  country: new Field({ value: null, validators: [new Validators.Required()] }),
  languages: new Field({ value: [] }),
  track: new Field({ value: null, validators: [new Validators.Required()] }),
  ticket: new Field({ value: 'standard' }),
  topics: new Field({ value: [] }),
  arrival: new Field({ value: null }),
  talkTime: new Field({ value: null }),
  dinner: new Field({ value: null }),
  days,
  newsletter: new Field({ value: false }),
  badgeColor: new Field({ value: '#1976D2' }),
  cv: new Field({ value: null }),
  photo: new Field({ value: null }),
  notes: new Field({ value: '<p>Vegetarian meals, please.</p><ul><li><p>No nuts</p></li></ul>' }),
  submit: new Action({ value: { name: 'submit', label: 'Register', defaultConfirm: true } }),
});

form.fields.submit.registerAction(
  new SubmitAction(
    form,
    (value) => {
      submitted.value = JSON.stringify(value, null, 2);
    },
    { rebind: false },
  ),
);
</script>
