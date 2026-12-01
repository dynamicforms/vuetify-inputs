import Form from '@dynamicforms/vue-forms';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import DfFile from '@/df-file.vue';
import { FileComms } from '@/helpers';
import { makeComms, pickFile, touchGone } from '@/test-utils/files';
import {
  collectUnhandledRejections,
  isRejecting,
  responder,
  RESPONSE_TIMINGS,
  ServerError,
  settleResponses,
} from '@/test-utils/response-timing';

const GONE = 'The uploaded file is no longer available on the server.';

const pdfFile = (name = 'doc.pdf') => new File([new Uint8Array([37, 80, 68, 70])], name, { type: 'application/pdf' });

describe('DfFile', () => {
  let comms: FileComms;

  const mountFile = (props: Record<string, any> = {}) =>
    mount(DfFile, {
      props: { comms, label: 'Document', ...props },
    });

  beforeEach(() => {
    comms = makeComms(async () => 'file-id-1');
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const dragFiles = { dataTransfer: { types: ['Files'] } };

  it('shows drag feedback while dragging files over the field', async () => {
    const wrapper = mountFile();

    await wrapper.find('input[type="file"]').trigger('dragover', dragFiles);

    expect(wrapper.find('.v-file-input').classes()).toContain('v-file-input--dragging');
  });

  it('shows no drag feedback while dragging something that is not a file', async () => {
    const wrapper = mountFile();

    await wrapper.find('input[type="file"]').trigger('dragover', { dataTransfer: { types: ['text/plain'] } });

    expect(wrapper.find('.v-file-input').classes()).not.toContain('v-file-input--dragging');
  });

  it('clears the drag feedback when the drag leaves the field', async () => {
    const wrapper = mountFile();
    await wrapper.find('input[type="file"]').trigger('dragover', dragFiles);

    await wrapper.find('.v-file-input .v-field').trigger('dragleave', { relatedTarget: document.body });

    expect(wrapper.find('.v-file-input').classes()).not.toContain('v-file-input--dragging');
  });

  it.each(['readonly', 'disabled'] as const)('shows no drag feedback on a %s field', async (access) => {
    const control = new Form.Field<string | null>({ value: null, access });
    const wrapper = mountFile({ control });

    await wrapper.find('input[type="file"]').trigger('dragover', dragFiles);

    expect(wrapper.find('.v-file-input').classes()).not.toContain('v-file-input--dragging');
  });

  it('shows a value set on the field after an upload as the file label', async () => {
    const control = new Form.Field<string | null>({ value: null });
    const wrapper = mountFile({ control });
    await pickFile(wrapper, pdfFile());

    control.value = 'other.pdf';
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();

    expect(wrapper.findComponent({ name: 'VFileInput' }).props('label')).toBe('other.pdf');
  });

  it('shows an existing control-bound value as the file label', () => {
    const control = new Form.Field<string>({ value: 'fonti/existing.ttf' });
    const wrapper = mountFile({ control });

    expect(wrapper.findComponent({ name: 'VFileInput' }).props('label')).toBe('fonti/existing.ttf');
  });

  it('does not render a download control when comms has no getDownloadUrl', () => {
    const wrapper = mountFile({ modelValue: 'doc.pdf' });

    expect(wrapper.find('.df-file-download-btn').exists()).toBe(false);
  });

  async function downloadAttribute(url: string, identifier: string) {
    comms.getDownloadUrl = vi.fn(async () => url);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      const wrapper = mountFile({ modelValue: identifier });
      await wrapper.find('.df-file-download-btn').trigger('click');
      await flushPromises();
      const link = click.mock.contexts[0] as HTMLAnchorElement;
      expect(link.getAttribute('href')).toBe(url);
      return link.getAttribute('download');
    } finally {
      click.mockRestore();
    }
  }

  it.each([
    ['contracts/doc.pdf', 'doc.pdf'],
    ['doc.pdf', 'doc.pdf'],
    ['uploads/Invoice #12.pdf', 'Invoice #12.pdf'],
    ['uploads/report?final.pdf', 'report?final.pdf'],
    ['uploads/a%41.pdf', 'a%41.pdf'],
    ['contracts/', ''],
  ])('names a blob URL download after the last path segment of identifier %s as is', async (identifier, name) => {
    expect(await downloadAttribute('blob:mock-url', identifier)).toBe(name);
  });

  it.each([
    ['https://cdn.example.com/contracts/doc.pdf', 'doc.pdf'],
    ['https://cdn.example.com/contracts/doc.pdf?v=2', 'doc.pdf'],
    ['s3://bucket/contracts/doc.pdf#page=3', 'doc.pdf'],
    ['https://cdn.example.com/contracts/doc.pdf?a=b/c#x/y', 'doc.pdf'],
    ['/media/contracts/my%20report%C3%A9.pdf', 'my reporté.pdf'],
    ['/media/contracts/100%.pdf', '100%.pdf'],
    ['/media/contracts/', ''],
  ])('names a blob URL download after URL identifier %s, decoded, without query', async (identifier, name) => {
    expect(await downloadAttribute('blob:mock-url', identifier)).toBe(name);
  });

  it('names a data URL download after the file identifier', async () => {
    expect(await downloadAttribute('data:text/plain,hello', 'notes/readme.txt')).toBe('readme.txt');
  });

  it.each(['https://files.example.com/download/doc.pdf', '/api/files/3f2a/download'])(
    'leaves the name of a download from %s to the browser',
    async (url) => {
      expect(await downloadAttribute(url, '3f2a9c1e-uuid')).toBe('');
    },
  );

  it('downloads the existing file through comms.getDownloadUrl', async () => {
    comms.getDownloadUrl = vi.fn(async () => 'blob:mock-url');
    const wrapper = mountFile({ modelValue: 'doc.pdf' });

    await wrapper.find('.df-file-download-btn').trigger('click');

    expect(comms.getDownloadUrl).toHaveBeenCalledWith('doc.pdf');
  });

  describe('download with every response timing of getDownloadUrl', () => {
    const downloadUrl = 'https://files.example.com/download/doc.pdf';

    async function download(getDownloadUrl: FileComms['getDownloadUrl']) {
      comms.getDownloadUrl = getDownloadUrl;
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const rejections = collectUnhandledRejections();
      try {
        const wrapper = mountFile({ modelValue: 'contracts/doc.pdf' });
        await wrapper.find('.df-file-download-btn').trigger('click');
        await settleResponses();
        return {
          links: click.mock.contexts.map((link) => (link as HTMLAnchorElement).getAttribute('href')),
          errors: [...(await rejections.stop()), ...errorSpy.mock.calls.flat().filter((arg) => arg instanceof Error)],
        };
      } finally {
        await rejections.stop();
        click.mockRestore();
        errorSpy.mockRestore();
        warnSpy.mockRestore();
      }
    }

    it('downloads from a URL getDownloadUrl returns synchronously', async () => {
      expect(await download(vi.fn(() => downloadUrl))).toEqual({ links: [downloadUrl], errors: [] });
    });

    it.each(RESPONSE_TIMINGS)('downloads from a URL getDownloadUrl answers %s', async (timing) => {
      const { links, errors } = await download(responder(timing, () => downloadUrl));

      if (isRejecting(timing)) {
        expect(links).toEqual([]);
        expect(errors).toEqual([expect.any(ServerError)]);
      } else {
        expect(links).toEqual([downloadUrl]);
        expect(errors).toEqual([]);
      }
    });
  });

  it('uploads no file selected on a read-only field', async () => {
    const control = new Form.Field<string | null>({ value: 'file-id-1', access: 'readonly' });
    const wrapper = mountFile({ control });

    await pickFile(wrapper, pdfFile());

    expect(comms.upload).not.toHaveBeenCalled();
    expect(control.value).toBe('file-id-1');
    expect(wrapper.findComponent({ name: 'VField' }).props('clearable')).toBe(false);
  });

  it('marks a bound field touched when the upload returns', async () => {
    const control = new Form.Field<string | null>({ value: null });
    const wrapper = mountFile({ control });

    await pickFile(wrapper, pdfFile());

    expect(control.value).toBe('file-id-1');
    expect(control.touched).toBe(true);
  });

  it('drops the file_gone error when a new file is uploaded', async () => {
    comms.touch = touchGone(GONE);
    const control = new Form.Field<string | null>({ value: null });
    const wrapper = mountFile({ control, touchInterval: 1_000 });
    await pickFile(wrapper, pdfFile());
    await vi.advanceTimersByTimeAsync(1_000);
    await wrapper.vm.$nextTick();
    expect(control.errors.map((error) => error.code)).toEqual(['vuetify-inputs.file_gone']);

    comms.touch = vi.fn(async () => undefined);
    await pickFile(wrapper, pdfFile());
    await vi.advanceTimersByTimeAsync(0);

    expect(control.value).toBeTruthy();
    expect(control.errors).toHaveLength(0);
  });

  it('takes the css class the bound control carries', () => {
    const control = new Form.Field<string | null>({ value: null, cssClass: 'own-class' });
    const wrapper = mountFile({ control });

    expect(wrapper.find('.v-input').classes()).toContain('own-class');
  });
});
