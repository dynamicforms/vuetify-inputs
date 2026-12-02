<template>
  <input-base v-bind="{ ...props, loading } as any" :class="densityClass" @click:clear="clear" @blur="touched = true">
    <template #prepend-inner><cached-icon name="mdi-paperclip" /></template>
    <template #loader>
      <upload-progress v-if="loading" :progress="progress" />
    </template>
    <template #default="slotProps">
      <div class="d-flex w-100 position-relative df-input-wrapper" :class="density">
        <v-file-input
          :id="slotProps.props.id"
          v-model="selectedFile"
          :label="storedName"
          density="compact"
          variant="plain"
          :readonly="vuetifyBindings.readonly"
          :disabled="vuetifyBindings.disabled"
          :name="vuetifyBindings.name"
          :hide-details="true"
          :show-size="true"
          :multiple="false"
          :style="loading ? 'visibility: hidden' : ''"
          :clearable="false"
          v-bind="{ ...fileInputAria(slotProps.props), ...withoutAutofocus(passthroughAttrs) }"
          prepend-icon=""
          @update:model-value="handleFileChange"
          @focus="slotProps.focus()"
          @blur="slotProps.blur()"
        >
          <template v-if="canDownload" #append-inner>
            <button
              type="button"
              class="df-file-download-btn"
              :title="t('FileDownload')"
              :aria-label="t('FileDownload')"
              @click.stop.prevent="downloadFile"
            >
              <cached-icon name="mdi-download" />
            </button>
          </template>
          <template v-if="storedName" #label>
            <span :id="storedNameId">{{ storedName }}</span>
          </template>
        </v-file-input>
      </div>
    </template>
  </input-base>
</template>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import { CachedIcon } from 'vue-cached-icon';

import { DfFileProps } from './dynamicforms-component-props';
import { BaseEmits, defaultBaseProps, InputBase, type InputBaseControlProps, translate, useInputBase } from './helpers';
import { isAutofocusRequested, useAutofocus, withoutAutofocus } from './helpers/autofocus';
import { controlAria } from './helpers/control-aria';
import UploadProgress from './helpers/upload-progress.vue';
import { useFileUpload } from './helpers/use-file-upload';

const props = withDefaults(defineProps<DfFileProps>(), defaultBaseProps);

interface Emits extends BaseEmits {}
const emits = defineEmits<Emits>();

const { density, densityClass, touched, value, vuetifyBindings } = useInputBase(props, emits);
useAutofocus(() => isAutofocusRequested(props.passthroughAttrs));
const t = translate;

const { currentFile, progress, loading, upload, clear } = useFileUpload({
  value,
  touched,
  comms: () => props.comms,
  touchInterval: () => props.touchInterval,
  control: () => props.control,
});
const selectedFile = ref<File | null>();
// the file input shows the picked file only while the value holds its upload
watch(currentFile, (file) => {
  if (!file) selectedFile.value = null;
});

// the file the value holds, shown in v-file-input's label while no file is picked; the field label names the input
// (aria-labelledby takes precedence over label[for]) and the file name describes it
const storedName = computed(() => (!selectedFile.value && value.value ? String(value.value) : ''));
const storedNameId = useId();

function fileInputAria(controlProps: InputBaseControlProps) {
  const aria = controlAria(controlProps);
  const describedBy = [aria['aria-describedby'], storedName.value ? storedNameId : undefined].filter(Boolean);
  return { ...aria, 'aria-describedby': describedBy.join(' ') || undefined };
}

const canDownload = computed(() => !selectedFile.value && !!value.value && !!props.comms.getDownloadUrl);

// the browser takes the file name of a blob: or data: URL from the `download` attribute alone; for any other URL an
// empty attribute lets it use Content-Disposition or the URL's last path segment
function downloadName(url: string, fileIdentifier: string): string {
  if (!/^(blob|data):/i.test(url)) return '';
  // only an identifier that is itself a URL has a query, a fragment and percent-encoding
  if (!/^([a-z][a-z0-9+.-]*:|\/)/i.test(fileIdentifier)) return fileIdentifier.split('/').pop() ?? '';
  const segment = fileIdentifier.split(/[?#]/, 1)[0].split('/').pop() ?? '';
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

async function downloadFile() {
  if (!value.value || !props.comms.getDownloadUrl) return;

  const url = await props.comms.getDownloadUrl(value.value);
  const link = document.createElement('a');
  link.href = url;
  link.download = downloadName(url, String(value.value));
  link.rel = 'noopener';
  link.click();
}

function handleFileChange(file: File | File[]): any {
  // a read-only field uploads no file, whatever selects one on the input
  if (vuetifyBindings.value.readonly) {
    selectedFile.value = null;
    return;
  }
  if (file) {
    if (Array.isArray(file)) {
      console.error('Uploading multiple files not supported right now');
    } else {
      upload(file);
    }
  }
}
</script>

<style>
.df-file-download-btn {
  display: inline-flex;
  align-items: center;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  opacity: 0.7;
}
.df-file-download-btn:hover {
  opacity: 1;
}
.df-file-download-btn:focus-visible {
  opacity: 1;
  outline: 2px solid currentColor;
  outline-offset: 1px;
}

/* the drag highlight covers the whole field, so the outline v-file-input draws on its own v-field is not shown */
.df-input-wrapper .v-file-input .v-field {
  outline: none;
}
.df-input-wrapper .v-file-input--dragging {
  outline: 2px dashed rgb(var(--v-theme-primary));
  outline-offset: -2px;
  background-color: color-mix(in srgb, rgb(var(--v-theme-primary)) 8%, transparent);
}
</style>
