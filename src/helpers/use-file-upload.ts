import Form, { ValidationError } from '@dynamicforms/vue-forms';
import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue';

import { FileComms, FileGoneError } from './df-file.interface';
import { namespaced } from './error-namespace';
import { useSettings } from './use-settings';

export interface FileUploadOptions {
  value: Ref<string | null>;
  touched: Ref<boolean>;
  comms: () => FileComms;
  touchInterval: () => number | undefined;
  control: () => Form.FieldBase | undefined;
}

/**
 * The upload state of `<df-file>`/`<df-image>`.
 *
 * An identifier is a temporary upload while the value holds the identifier this component's last upload returned
 * and, where a `control` is bound, that identifier is not the control's `originalValue`. Only a temporary upload is
 * touched every `touchInterval` milliseconds and deleted through `comms.delete` when the field is cleared or another
 * upload replaces it. An identifier the field was given, or one that became the control's `originalValue` (a saved
 * form), is neither touched nor deleted.
 *
 * Only the latest upload writes into the value. An upload superseded by another upload, a clear, a value set on the
 * field, another bound `control` or the unmount of the component while it runs writes nothing, and the identifier it
 * returns is deleted. A touch that rejects with a {@link FileGoneError} clears the field only while the value still
 * holds the touched identifier.
 *
 * The latest upload keeps the bound `control` pending with `keepPending()` until it has written its identifier into
 * the value or failed, so `settled()` of the form waits for it and a `SubmitAction` sends the identifier. A superseded
 * upload stops keeping it pending when it is superseded: the form does not wait for an identifier it will not hold.
 */
export function useFileUpload({ value, touched, comms, touchInterval, control }: FileUploadOptions) {
  const settings = useSettings();

  // the file of the latest upload, kept once it succeeds; null when the value holds no upload of this component
  const currentFile = ref<File | null>(null);
  const progress = ref(0);
  const loading = computed(() => !!currentFile.value && progress.value < 100);

  const ownUpload = ref<string | null>(null);
  const temporaryUpload = computed(() => {
    const id = ownUpload.value;
    if (!id || value.value !== id) return null;
    const ctrl = control();
    return ctrl && ctrl.originalValue === id ? null : id;
  });

  let uploadSeq = 0;
  let inFlight = false;
  // stops keeping the bound control pending for the upload in flight
  let endTracked = () => {};

  function deleteIgnoringGone(id: string): Promise<void> {
    return comms()
      .delete(id)
      .catch((err) => {
        if (!(err instanceof FileGoneError)) throw err;
      });
  }

  function stopUpload() {
    endTracked();
    inFlight = false;
    currentFile.value = null;
    progress.value = 0;
  }

  function clearValue() {
    uploadSeq++;
    stopUpload();
    ownUpload.value = null;
    value.value = null;
  }

  // a value set on the field from outside supersedes an upload in flight and the file shown for the last one; the
  // watch is synchronous, so a write in the same task as the upload's answer is not overwritten by the answer
  watch(
    value,
    (newValue) => {
      if (inFlight || (currentFile.value && newValue !== ownUpload.value)) {
        uploadSeq++;
        stopUpload();
      }
    },
    { flush: 'sync' },
  );

  // another bound control supersedes an upload in flight: the control it started on stops waiting for it
  watch(
    control,
    () => {
      if (!inFlight) return;
      uploadSeq++;
      stopUpload();
    },
    { flush: 'sync' },
  );

  async function upload(file: File) {
    const seq = ++uploadSeq;
    endTracked();
    void control()?.keepPending(
      new Promise<void>((resolve) => {
        endTracked = resolve;
      }),
    );
    inFlight = true;
    currentFile.value = file;
    progress.value = -1;
    let id: string;
    try {
      id = await comms().upload(file, (loaded: number, total: number) => {
        if (seq === uploadSeq) progress.value = Math.round((loaded * 100) / total);
      });
    } catch (err) {
      if (seq !== uploadSeq) return;
      stopUpload();
      throw err;
    }
    if (seq !== uploadSeq) {
      deleteIgnoringGone(id);
      return;
    }
    const replaced = temporaryUpload.value;
    inFlight = false;
    ownUpload.value = id;
    value.value = id;
    progress.value = 100;
    // a picked file concludes the edit: the file dialog and a drop have no blur of the field
    touched.value = true;
    endTracked();
    if (replaced && replaced !== id) deleteIgnoringGone(replaced);
  }

  async function clear() {
    const temporary = temporaryUpload.value;
    clearValue();
    touched.value = true;
    if (temporary) await deleteIgnoringGone(temporary);
  }

  let touchHandle: number | null = null;
  function stopTouching() {
    if (touchHandle != null) window.clearInterval(touchHandle);
    touchHandle = null;
  }
  watch(temporaryUpload, (id) => {
    stopTouching();
    if (!id) return;
    const interval = touchInterval() ?? settings.defaultTouchInterval ?? 60_000;
    touchHandle = window.setInterval(() => {
      comms()
        .touch(id)
        .catch((err) => {
          if (!(err instanceof FileGoneError) || value.value !== id) return;
          clearValue();
          setFileGoneError(control(), err.errorText);
        });
    }, interval);
  });
  onBeforeUnmount(() => {
    stopTouching();
    // an upload that returns after the unmount deletes its file: no component is left to show or clear it
    if (inFlight) {
      uploadSeq++;
      stopUpload();
    }
  });

  return { currentFile, progress, loading, upload, clear };
}

/**
 * Reports a {@link FileGoneError}'s message on `control`, where one is bound.
 */
export function setFileGoneError(control: Form.FieldBase | undefined, errorText: string) {
  if (control) control.errors = [new ValidationError(namespaced('file_gone'), {}, errorText, 'server')];
}
