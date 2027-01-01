# df-file Component

`df-file` uploads a file through a `FileComms` object, with upload progress, deletion and a periodic keep-alive touch.

## Basic Usage

`df-file` bound to a vue-forms field:

<file-basic/>

## Features

- File upload with a progress bar
- Deletion of a temporary upload when the field is cleared or another upload replaces it
- Downloading the file currently held by the field, where `comms` implements `getDownloadUrl`
- Periodic touches that keep the uploaded file on the backend
- Dropping a file on the field or pasting one into the focused field uploads it; a disabled or read-only field takes
  neither
- Labels, hints and error messages
- Backend communication through the `FileComms` interface

## Props

In addition to [common props from InputBase](./input-base), this component requires:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| comms | `FileComms` | **Required** | Object with methods for file operations |
| touchInterval | `number` | `undefined`: the plugin's `defaultTouchInterval`, else `60000` | Milliseconds between keep-alive touches. See [Configuration](/examples/configuration) for setting this application-wide instead |

## Value Format

The component stores and emits a string identifier for the file, not the file itself. This identifier is:

1. Obtained from the `upload` method in the `comms` object when a file is selected
2. Used in subsequent operations (delete, touch) to reference the file
3. Stored in the form data when using DynamicForms

While no file is picked, the field shows the identifier it holds. The field label names the file input, and the
identifier is part of the input's description.

A started upload completes when the field is disabled while it runs: the identifier is still written into it and touched
from then on. A later upload, a clear of the field, a value set on the field or another bound `control` while an upload
runs supersedes that upload: it writes nothing into the field, and the identifier it returns is deleted through
`comms.delete`.

An upload that runs when the component unmounts continues where a `control` is bound: the control stays pending, and the
identifier is written into the control (which becomes touched) and replaces a temporary upload the control held, as on
a mounted field. A value set on the control before the upload returns supersedes it. The unmounted component does not
touch the identifier: the form saves it, or the backend expires it. Without a `control` (`v-model` only), the unmount
supersedes the upload.

[`abandonUpload(control)`](#abandonupload) supersedes the upload running into a bound control, mounted or unmounted,
without changing the control's value, e.g. when an app loads another record into the same form:

```ts
import { abandonUpload } from '@dynamicforms/vuetify-inputs';

function loadRecord(record: Member) {
  abandonUpload(form.fields.avatar); // the upload for the previous record is deleted when it returns
  form.rebind(record);
}
```

## Saving While an Upload Runs

Where a `control` is bound, the component keeps the control pending with vue-forms'
[`keepPending()`](:vue-forms:/api/field-base.html#keeppending-promise-promise-p) from the pick until the identifier is
written into the field or the upload fails. Meanwhile the control and every container above it are `pending`,
`settled()` of the form waits for the upload, and a
[`SubmitAction`](:vue-forms:/api/action.html#submitaction-target-handler-options) on the form waits for it before it
sends the value, so the saved record holds the uploaded identifier. With the default `invalid` `'touch'` the upload does
not disable the save button: a click or Enter during the upload starts the submit, which waits for the upload and sends
the uploaded identifier. A failed upload ends the wait and the field keeps the value it had. A superseded upload ends
the wait when it is superseded.

## Temporary Uploads

The identifier the component's last upload returned is a temporary upload while the field holds it and, where a
`control` is bound, it differs from the control's `originalValue`.

- A temporary upload is touched every `touchInterval` milliseconds.
- Clearing the field deletes a temporary upload through `comms.delete`. Clearing any other identifier, such as one the
  field was given with its record, sets the value to `null` and calls no `comms` method.
- An upload that replaces a temporary upload deletes the replaced one through `comms.delete`.
- Once the identifier is the control's `originalValue` (`control.originalValue = control.value` or a `rebind` after the
  form is saved), it is no longer touched or deleted. Without a `control`, an uploaded identifier is temporary for as
  long as the field holds it.

## abandonUpload

`abandonUpload(control: FieldBase): void` supersedes the `df-file` or `df-image` upload running into `control`, also
one whose component has unmounted, as a value set on the control does: the upload writes nothing into the control, the
identifier it returns is deleted through `comms.delete`, and the control stops being pending for it. The control's
value is not changed. Without an upload running into `control`, the call does nothing; a finished upload is left in
the field.

## FileComms Interface

The `comms` prop requires an object implementing the FileComms interface:

```typescript
interface FileComms {
  /**
   * Called when a file is added and needs to be uploaded
   * @param file The file to be uploaded
   * @param progressCallback Callback function for upload progress
   * @return Promise resolving to file identifier
   */
  upload: (file: File, progressCallback?: FileProgressCallback) => Promise<string>;

  /**
   * Called for a temporary upload the field clears or another upload replaces, and for an upload
   * superseded before it returned (by another upload, a clear, a value set on the field, another bound control,
   * abandonUpload or, without a control, the unmount of the component). Throw FileGoneError if the backend already
   * reports the identifier as gone; any other thrown error is treated as transient.
   * @param fileIdentifier The identifier that was returned by upload
   */
  delete: (fileIdentifier: string) => Promise<void>;

  /**
   * Called periodically to keep a temporary upload active. Throw FileGoneError if the backend reports the
   * identifier no longer exists — the component then clears the field and, where a `control` is bound, reports an
   * error of code `vuetify-inputs.file_gone` with the error's `errorText` as its detail. Any other thrown error is
   * treated as transient and left to the consumer.
   * @param fileIdentifier The identifier that was returned by upload
   */
  touch: (fileIdentifier: string) => Promise<void>;

  /**
   * Called when the user asks to download the file currently held by the field. Optional - omit it if the
   * backend offers no way to retrieve an already-uploaded file, and the component renders no download button.
   * For a `blob:` or `data:` URL the file is saved under the last path segment of the identifier. An identifier that is
   * a URL (it has a scheme or starts with `/`) loses its query and fragment and is percent-decoded; any other
   * identifier is used as is (`uploads/Invoice #12.pdf` → `Invoice #12.pdf`). For any other URL the browser names the
   * file: from the response's Content-Disposition header, otherwise from the URL.
   * @param fileIdentifier The identifier that was returned by upload
   * @return A URL the browser can fetch the file from directly (e.g. a signed URL or a same-origin path)
   */
  getDownloadUrl?: (fileIdentifier: string) => string | Promise<string>;
}

// Progress callback type
type FileProgressCallback = (loaded: number, total: number) => void;

// Thrown by touch/delete to report that the backend has already discarded the file
class FileGoneError extends Error {
  constructor(public errorText: string) {
    super(errorText);
  }
}
```

## Upload Progress

During an upload the component shows a progress bar from the values passed to `progressCallback` of `upload`.

If a touch rejects with a `FileGoneError` while the field still holds the touched identifier, the field is cleared, a
disabled one as well, and, where a `control` is bound, its errors are replaced with one `ValidationError` of code
`vuetify-inputs.file_gone` and origin `'server'`, whose `detail` is the error's `errorText`; the [`errorText`
setting](/examples/localisation#translating-errors) can render another text for the code. Under vue-forms' default
[`ErrorPolicy`](:vue-forms:/api/validators.html#errorpolicy) the field drops the error when a new file is uploaded. Any
other rejection is ignored by the component and left to the application.

An upload that returns and a clear of the field mark the field touched.

## Events

This component emits the [common events of InputBase](./input-base#events).

## Examples

### Basic Example with Direct API Communication

```vue
<template>
  <df-file
    v-model="fileId"
    :comms="fileComms"
    label="Upload Document"
    hint="Accepted file formats: PDF, DOCX (max 5MB)"
  />
</template>

<script setup>
import { ref } from 'vue';
import axios from 'axios';
import { DfFile } from '@dynamicforms/vuetify-inputs';
import { FileGoneError } from '@dynamicforms/vuetify-inputs';

const fileId = ref(null);

// Implementation of FileComms for API communication
const fileComms = {
  upload: async (file, progressCallback) => {
    const formData = new FormData();
    formData.append('file', file);
    
    const response = await axios.post('/api/upload', formData, {
      onUploadProgress: (progressEvent) => {
        if (progressCallback) {
          progressCallback(progressEvent.loaded, progressEvent.total);
        }
      }
    });
    
    return response.data.fileId;
  },
  
  delete: async (fileId) => {
    await axios.delete(`/api/files/${fileId}`);
  },
  
  touch: async (fileId) => {
    try {
      await axios.post(`/api/files/${fileId}/touch`);
    } catch (err) {
      if (err.response?.status === 404) {
        throw new FileGoneError('This file is no longer available. Please upload it again.');
      }
      throw err;
    }
  },

  getDownloadUrl: async (fileId) => `/api/files/${fileId}/download`
};
</script>
```

### With DynamicForms Integration

```vue
<template>
  <df-file
    :control="form.fields.document"
    :comms="fileComms"
    label="Upload Document"
  />
</template>

<script setup>
import { Group, Field } from '@dynamicforms/vue-forms';
import { DfFile } from '@dynamicforms/vuetify-inputs';

const form = new Group({
  document: new Field({ value: null })
});

// Implementation of FileComms (same as above)
const fileComms = {
  // ... implementation as in previous example
};
</script>
```

<script setup>
import FileBasic from '../components/file-basic.vue';
</script>
