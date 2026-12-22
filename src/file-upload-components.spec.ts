import Form from '@dynamicforms/vue-forms';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import DfFile from '@/df-file.vue';
import DfImage from '@/df-image.vue';
import { abandonUpload, FileComms, FileGoneError } from '@/helpers';
import { fileList, makeComms, pickFile, pngFile, touchGone } from '@/test-utils/files';
import {
  collectUnhandledRejections,
  isRejecting,
  REJECTING_TIMINGS,
  RESOLVING_TIMINGS,
  respond,
  responder,
  type ResponseTiming,
  RESPONSE_TIMINGS,
  ServerError,
  settleResponses,
} from '@/test-utils/response-timing';
import { expectVueWarning } from '@/test-utils/vue-warnings';

const GONE = 'The uploaded file is no longer available on the server.';

const pdfFile = () => new File([new Uint8Array([37, 80, 68, 70])], 'doc.pdf', { type: 'application/pdf' });

// what the field shows: the picked file's name or the identifier the value holds, or the preview image's URL
const shownFile = (wrapper: VueWrapper<any>) => {
  const fileInput = wrapper.findComponent({ name: 'VFileInput' });
  if (fileInput.exists()) return (fileInput.props('modelValue') as File | null)?.name || fileInput.props('label') || '';
  return wrapper.findComponent({ name: 'VImg' }).exists() ? wrapper.findComponent({ name: 'VImg' }).props('src') : '';
};

describe.each([
  {
    name: 'DfFile',
    component: DfFile,
    file: pdfFile,
    id: 'file-id-1',
    existing: 'file-id-1',
    shownWhileUploaded: 'doc.pdf',
    shownExisting: 'file-id-0',
  },
  {
    name: 'DfImage',
    component: DfImage,
    file: pngFile,
    id: 'https://example.com/uploaded.png',
    existing: 'https://example.com/existing.png',
    shownWhileUploaded: 'blob:mock-url',
    shownExisting: 'file-id-0',
  },
])('$name file upload', ({ component, file, id, existing, shownWhileUploaded, shownExisting }) => {
  let comms: FileComms;

  const mountInput = (props: Record<string, any> = {}) =>
    mount(component, { props: { comms, label: 'Upload', ...props } });

  beforeEach(() => {
    comms = makeComms(async () => id);
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    globalThis.URL.revokeObjectURL = vi.fn();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('names the progress bar shown while a file uploads', async () => {
    comms.upload = vi.fn(() => new Promise<string>(() => {}));
    const wrapper = mountInput();

    await pickFile(wrapper, file());

    expect(wrapper.find('.v-field__loader [role="progressbar"]').attributes('aria-label')).toBe('Uploading');
  });

  it('uploads a picked file and reflects the returned identifier as modelValue', async () => {
    const wrapper = mountInput();

    await pickFile(wrapper, file());

    expect(comms.upload).toHaveBeenCalledTimes(1);
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([id]);
  });

  it('deletes a file it uploaded and clears modelValue on click:clear', async () => {
    const wrapper = mountInput();
    await pickFile(wrapper, file());

    await wrapper.findComponent({ name: 'VField' }).vm.$emit('click:clear');

    expect(comms.delete).toHaveBeenCalledWith(id);
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([null]);
  });

  it('clears a file it was given without deleting it', async () => {
    const control = new Form.Field<string | null>({ value: existing });
    const wrapper = mountInput({ control });

    await wrapper.findComponent({ name: 'VField' }).vm.$emit('click:clear');

    expect(comms.delete).not.toHaveBeenCalled();
    expect(control.value).toBeNull();
  });

  it('shows no clear button with clearable false', () => {
    const wrapper = mountInput({ modelValue: existing, clearable: false });

    expect(wrapper.findComponent({ name: 'VField' }).props('clearable')).toBe(false);
  });

  it('touches the uploaded file at a regular interval', async () => {
    const wrapper = mountInput({ touchInterval: 1_000 });
    await pickFile(wrapper, file());

    await vi.advanceTimersByTimeAsync(1_000);

    expect(comms.touch).toHaveBeenCalledWith(id);
  });

  it('keeps the uploaded file when the field is disabled while the upload runs', async () => {
    let finishUpload!: (id: string) => void;
    comms.upload = vi.fn(() => new Promise<string>((resolve) => (finishUpload = resolve)));
    const control = new Form.Field<string | null>({ value: null });
    const wrapper = mountInput({ control, touchInterval: 1_000 });
    await pickFile(wrapper, file());

    control.access = 'disabled';
    finishUpload(id);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(control.value).toBe(id);
    expect(comms.touch).toHaveBeenCalledWith(id);
  });

  it('clears the field and reports the error on control when touch reports the file is gone', async () => {
    comms.touch = touchGone(GONE);
    const control = new Form.Field<string>({ value: '' });
    const wrapper = mountInput({ control, touchInterval: 1_000 });
    await pickFile(wrapper, file());

    await vi.advanceTimersByTimeAsync(1_000);
    await wrapper.vm.$nextTick();

    expect(control.value).toBeFalsy();
    expect(control.errors).toHaveLength(1);
    expect(control.errors[0].detail).toBe(GONE);
  });

  it('clears a disabled field when touch reports the file is gone', async () => {
    comms.touch = touchGone(GONE);
    const control = new Form.Field<string | null>({ value: null });
    const wrapper = mountInput({ control, touchInterval: 1_000 });
    await pickFile(wrapper, file());
    await vi.advanceTimersByTimeAsync(0);
    expect(control.value).toBe(id);

    control.access = 'disabled';
    await vi.advanceTimersByTimeAsync(1_000);
    await wrapper.vm.$nextTick();

    expect(control.value).toBeNull();
    expect(control.errors).toHaveLength(1);
  });

  it('clears the field without throwing when touch reports the file is gone and no control is bound', async () => {
    comms.touch = touchGone(GONE);
    const wrapper = mountInput({ touchInterval: 1_000 });
    await pickFile(wrapper, file());

    await vi.advanceTimersByTimeAsync(1_000);
    await wrapper.vm.$nextTick();

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([null]);
  });

  it('leaves the field untouched when touch rejects with a transient error', async () => {
    comms.touch = vi.fn(async () => {
      throw new Error('network hiccup');
    });
    const wrapper = mountInput({ touchInterval: 1_000 });
    await pickFile(wrapper, file());

    await vi.advanceTimersByTimeAsync(1_000);
    await wrapper.vm.$nextTick();

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([id]);
  });

  describe('with every response timing of the backend', () => {
    let uploads = 0;
    const progressBar = (wrapper: VueWrapper<any>) => wrapper.find('[role="progressbar"][aria-label="Uploading"]');
    const nextId = () => `file-id-${++uploads}`;

    beforeEach(() => {
      uploads = 0;
    });

    it.each(RESOLVING_TIMINGS)('a picked file answered %s is shown and held by the field', async (timing) => {
      comms.upload = responder(timing, nextId);
      const control = new Form.Field<string | null>({ value: null });
      const wrapper = mountInput({ control, touchInterval: 2_000 });

      await pickFile(wrapper, file());
      if (timing === 'delayed') expect(progressBar(wrapper).exists()).toBe(true);
      await settleResponses();

      expect(progressBar(wrapper).exists()).toBe(false);
      expect(control.value).toBe('file-id-1');
      expect(control.touched).toBe(true);
      expect(shownFile(wrapper)).toBe(shownWhileUploaded);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(comms.touch).toHaveBeenCalledWith('file-id-1');
    });

    it.each(RESOLVING_TIMINGS)('a file picked over an upload answered %s replaces it', async (timing) => {
      comms.upload = responder(timing, nextId);
      comms.delete = responder(timing, () => undefined);
      const control = new Form.Field<string | null>({ value: null });
      const wrapper = mountInput({ control });
      await pickFile(wrapper, file());
      await settleResponses();

      await pickFile(wrapper, file());
      await settleResponses();

      expect(progressBar(wrapper).exists()).toBe(false);
      expect(control.value).toBe('file-id-2');
      expect(shownFile(wrapper)).toBe(shownWhileUploaded);
      expect(comms.delete).toHaveBeenCalledExactlyOnceWith('file-id-1');
    });

    it.each(REJECTING_TIMINGS)(
      'a failed upload (%s) leaves the field as it was, and a new pick uploads',
      async (timing) => {
        comms.upload = responder(timing, nextId);
        const control = new Form.Field<string | null>({ value: 'file-id-0' });
        const wrapper = mountInput({ control, touchInterval: 2_000 });
        const rejections = collectUnhandledRejections();

        await pickFile(wrapper, file());
        await settleResponses();

        expect(await rejections.stop()).toEqual([expect.any(ServerError)]);
        expect(progressBar(wrapper).exists()).toBe(false);
        expect(control.value).toBe('file-id-0');
        expect(shownFile(wrapper)).toBe(shownExisting);
        await vi.advanceTimersByTimeAsync(2_000);
        expect(comms.touch).not.toHaveBeenCalled();

        comms.upload = responder('immediate', () => 'file-id-9');
        await pickFile(wrapper, file());
        await settleResponses();
        expect(control.value).toBe('file-id-9');
        expect(shownFile(wrapper)).toBe(shownWhileUploaded);
      },
    );

    it.each(RESPONSE_TIMINGS)('clearing an upload whose deletion is answered %s empties the field', async (timing) => {
      comms.upload = responder('immediate', nextId);
      comms.delete = responder(timing, () => undefined);
      const control = new Form.Field<string | null>({ value: null });
      const wrapper = mountInput({ control, touchInterval: 2_000 });
      await pickFile(wrapper, file());
      await settleResponses();
      const rejections = collectUnhandledRejections();
      // the clear handler leaves a rejected deletion unhandled, and Vue reports it for the event handler
      if (isRejecting(timing)) expectVueWarning('Unhandled error during execution of component event handler');

      await wrapper.findComponent({ name: 'VField' }).vm.$emit('click:clear');
      expect(control.value).toBeNull();
      await settleResponses();

      expect(await rejections.stop()).toEqual(isRejecting(timing) ? [expect.any(ServerError)] : []);
      expect(comms.delete).toHaveBeenCalledExactlyOnceWith('file-id-1');
      expect(control.value).toBeNull();
      expect(shownFile(wrapper)).toBe('');
      await vi.advanceTimersByTimeAsync(2_000);
      expect(comms.touch).not.toHaveBeenCalled();
    });

    /** a form whose `file` member the input is bound to; its save action submits the form */
    const uploadForm = () => {
      const submitted = vi.fn((value: unknown) => value);
      const form = new Form.Group({
        name: new Form.Field({ value: 'Ada' }),
        file: new Form.Field<string | null>({ value: null }),
        save: new Form.Action({
          value: { defaultConfirm: true },
          actions: [new Form.SubmitAction((action) => action.parent, submitted)],
        }),
      });
      return { form, control: form.fields.file as Form.Field<string | null>, submitted };
    };

    /** picks `file` without letting the upload it starts answer */
    const startPick = async (wrapper: VueWrapper<any>, picked: File) => {
      const input = wrapper.find('input[type="file"]');
      Object.defineProperty(input.element, 'files', { value: fileList([picked]), configurable: true });
      await input.trigger('change');
    };

    /** an upload that answers with `timing` once `after` has resolved */
    const uploadAfter = (after: Promise<void>, timing: ResponseTiming) =>
      vi.fn(() => after.then(() => respond(timing, nextId())));

    it.each(
      RESPONSE_TIMINGS.flatMap((timing) => (['click', 'Enter'] as const).map((gesture) => [timing, gesture] as const)),
    )(
      'a form saved while an upload runs, answered %s, by a %s on Save sends the field the upload left',
      async (timing, gesture) => {
        let startSave!: () => void;
        comms.upload = uploadAfter(new Promise<void>((resolve) => (startSave = resolve)), timing);
        const { form, control, submitted } = uploadForm();
        const wrapper = mountInput({ control });
        const rejections = collectUnhandledRejections();

        await startPick(wrapper, file());
        // the upload does not disable Save: the submit waits for it
        expect(form.fields.save.executable).toBe(true);
        const saving = gesture === 'click' ? form.fields.save.execute() : form.confirm();
        startSave();
        await settleResponses();
        const result = await saving;

        expect(await rejections.stop()).toEqual(isRejecting(timing) ? [expect.any(ServerError)] : []);
        expect(submitted).toHaveBeenCalledExactlyOnceWith(
          { name: 'Ada', file: isRejecting(timing) ? null : 'file-id-1' },
          form,
        );
        expect(result).toMatchObject({ sent: { file: isRejecting(timing) ? null : 'file-id-1' } });
        expect(form.pending).toBe(false);
      },
    );

    it.each(RESPONSE_TIMINGS)(
      'an upload answered %s after the input bound to a control is unmounted is written into the control',
      async (timing) => {
        let unmounted!: () => void;
        comms.upload = uploadAfter(new Promise<void>((resolve) => (unmounted = resolve)), timing);
        const { form, control, submitted } = uploadForm();
        const wrapper = mountInput({ control });
        const rejections = collectUnhandledRejections();
        await startPick(wrapper, file());

        wrapper.unmount();
        // the form saved after the unmount waits for the upload
        expect(form.pending).toBe(true);
        const saving = form.fields.save.execute();
        unmounted();
        await settleResponses();
        await saving;

        expect(await rejections.stop()).toEqual(isRejecting(timing) ? [expect.any(ServerError)] : []);
        expect(form.pending).toBe(false);
        expect(control.value).toBe(isRejecting(timing) ? null : 'file-id-1');
        expect(submitted).toHaveBeenCalledExactlyOnceWith(
          { name: 'Ada', file: isRejecting(timing) ? null : 'file-id-1' },
          form,
        );
        expect(comms.delete).not.toHaveBeenCalled();
      },
    );

    it.each(RESPONSE_TIMINGS)(
      'an upload answered %s after the unmount replaces the upload the control held and deletes it',
      async (timing) => {
        let unmounted!: () => void;
        comms.upload = responder('immediate', nextId);
        const { control } = uploadForm();
        const wrapper = mountInput({ control });
        await pickFile(wrapper, file());
        expect(control.value).toBe('file-id-1');
        comms.upload = uploadAfter(new Promise<void>((resolve) => (unmounted = resolve)), timing);
        const rejections = collectUnhandledRejections();
        await startPick(wrapper, file());

        wrapper.unmount();
        unmounted();
        await settleResponses();

        expect(await rejections.stop()).toEqual(isRejecting(timing) ? [expect.any(ServerError)] : []);
        expect(control.value).toBe(isRejecting(timing) ? 'file-id-1' : 'file-id-2');
        if (isRejecting(timing)) expect(comms.delete).not.toHaveBeenCalled();
        else expect(comms.delete).toHaveBeenCalledExactlyOnceWith('file-id-1');
      },
    );

    it.each(RESPONSE_TIMINGS)(
      'an upload answered %s after a value is set on the control of the unmounted input is deleted',
      async (timing) => {
        let unmounted!: () => void;
        comms.upload = uploadAfter(new Promise<void>((resolve) => (unmounted = resolve)), timing);
        const { form, control } = uploadForm();
        const wrapper = mountInput({ control });
        const rejections = collectUnhandledRejections();
        await startPick(wrapper, file());

        wrapper.unmount();
        control.value = existing;
        await flushPromises();
        expect(form.pending).toBe(false);
        unmounted();
        await settleResponses();

        expect(await rejections.stop()).toEqual([]);
        expect(control.value).toBe(existing);
        if (isRejecting(timing)) expect(comms.delete).not.toHaveBeenCalled();
        else expect(comms.delete).toHaveBeenCalledExactlyOnceWith('file-id-1');
      },
    );

    it.each(RESPONSE_TIMINGS)(
      'an upload answered %s after the input without a control is unmounted is deleted',
      async (timing) => {
        let unmounted!: () => void;
        comms.upload = uploadAfter(new Promise<void>((resolve) => (unmounted = resolve)), timing);
        const wrapper = mountInput({ modelValue: null });
        const rejections = collectUnhandledRejections();
        await startPick(wrapper, file());

        wrapper.unmount();
        unmounted();
        await settleResponses();

        expect(await rejections.stop()).toEqual([]);
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        if (isRejecting(timing)) expect(comms.delete).not.toHaveBeenCalled();
        else expect(comms.delete).toHaveBeenCalledExactlyOnceWith('file-id-1');
      },
    );

    it.each(RESPONSE_TIMINGS.flatMap((timing) => (['mounted', 'unmounted'] as const).map((s) => [timing, s] as const)))(
      'an abandoned upload answered %s into the control of a %s input is deleted, the value is kept',
      async (timing, state) => {
        let abandoned!: () => void;
        comms.upload = uploadAfter(new Promise<void>((resolve) => (abandoned = resolve)), timing);
        const { form, control } = uploadForm();
        control.value = existing;
        const wrapper = mountInput({ control });
        const rejections = collectUnhandledRejections();
        await startPick(wrapper, file());
        if (state === 'unmounted') wrapper.unmount();
        expect(form.pending).toBe(true);

        abandonUpload(control);
        await flushPromises();
        expect(form.pending).toBe(false);
        abandoned();
        await settleResponses();

        expect(await rejections.stop()).toEqual([]);
        expect(control.value).toBe(existing);
        if (isRejecting(timing)) expect(comms.delete).not.toHaveBeenCalled();
        else expect(comms.delete).toHaveBeenCalledExactlyOnceWith('file-id-1');
        if (state === 'mounted') expect(shownFile(wrapper)).toBe(existing);
      },
    );

    it('abandoning a control without an upload running into it changes nothing', async () => {
      comms.upload = responder('immediate', nextId);
      const { form, control } = uploadForm();
      const idle = new Form.Field<string | null>({ value: existing });
      const wrapper = mountInput({ control, touchInterval: 1_000 });
      abandonUpload(idle);
      await pickFile(wrapper, file());

      abandonUpload(control);
      abandonUpload(idle);
      await vi.advanceTimersByTimeAsync(1_000);
      await settleResponses();

      expect(control.value).toBe('file-id-1');
      expect(idle.value).toBe(existing);
      expect(form.pending).toBe(false);
      expect(comms.delete).not.toHaveBeenCalled();
      expect(comms.touch).toHaveBeenCalledWith('file-id-1');
      expect(shownFile(wrapper)).toBe(shownWhileUploaded);
    });

    it.each(RESOLVING_TIMINGS)('a file picked after an abandoned upload is uploaded, answered %s', async (timing) => {
      comms.upload = uploadAfter(new Promise<void>(() => {}), 'immediate');
      const { form, control } = uploadForm();
      const wrapper = mountInput({ control });
      await startPick(wrapper, file());
      abandonUpload(control);

      comms.upload = responder(timing, nextId);
      await startPick(wrapper, file());
      await settleResponses();

      expect(control.value).toBe('file-id-1');
      expect(form.pending).toBe(false);
      expect(comms.delete).not.toHaveBeenCalled();
      expect(shownFile(wrapper)).toBe(shownWhileUploaded);
    });

    it.each(RESPONSE_TIMINGS)(
      'an upload answered %s after the user cleared the field is deleted, and the form does not wait for it',
      async (timing) => {
        let cleared!: () => void;
        comms.upload = uploadAfter(new Promise<void>((resolve) => (cleared = resolve)), timing);
        const { form, control } = uploadForm();
        const wrapper = mountInput({ control });
        const rejections = collectUnhandledRejections();
        await startPick(wrapper, file());

        await wrapper.findComponent({ name: 'VField' }).vm.$emit('click:clear');
        cleared();
        await flushPromises();
        expect(form.pending).toBe(false);
        await settleResponses();

        expect(await rejections.stop()).toEqual([]);
        expect(control.value).toBeNull();
        if (isRejecting(timing)) expect(comms.delete).not.toHaveBeenCalled();
        else expect(comms.delete).toHaveBeenCalledExactlyOnceWith('file-id-1');
      },
    );

    it.each(RESPONSE_TIMINGS)('an upload kept alive by a touch answered %s stays in the field', async (timing) => {
      comms.upload = responder('immediate', nextId);
      comms.touch = responder(timing, () => undefined);
      const control = new Form.Field<string | null>({ value: null });
      const wrapper = mountInput({ control, touchInterval: 1_000 });
      await pickFile(wrapper, file());

      await vi.advanceTimersByTimeAsync(1_000);
      await settleResponses();

      expect(control.value).toBe('file-id-1');
      expect(control.errors).toHaveLength(0);
      expect(shownFile(wrapper)).toBe(shownWhileUploaded);
    });

    it.each(RESOLVING_TIMINGS)(
      'a touch reporting the file gone %s clears the field and shows the error',
      async (timing) => {
        comms.upload = responder('immediate', nextId);
        comms.touch = vi.fn(() =>
          respond(timing, undefined).then(() => {
            throw new FileGoneError(GONE);
          }),
        );
        const control = new Form.Field<string | null>({ value: null });
        const wrapper = mountInput({ control, touchInterval: 1_000 });
        await pickFile(wrapper, file());

        await vi.advanceTimersByTimeAsync(1_000);
        await settleResponses();

        expect(control.value).toBeNull();
        expect(control.errors.map((error) => error.detail)).toEqual([GONE]);
        expect(shownFile(wrapper)).toBe('');
      },
    );
  });
});
