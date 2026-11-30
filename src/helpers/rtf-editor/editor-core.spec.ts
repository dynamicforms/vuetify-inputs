import { Field } from '@dynamicforms/vue-forms';
import type { Editor } from '@tiptap/vue-3';
import { flushPromises, mount } from '@vue/test-utils';
import { vi } from 'vitest';

import { vuetifyInputsSettingsKey, type VuetifyInputsSettings } from '../settings';
import { translate } from '../translations';

import EditorCore from './editor-core.vue';

import DfRtfEditor from '@/df-rtf-editor.vue';

async function mountEditor(modelValue: string, settings?: VuetifyInputsSettings) {
  const wrapper = mount(EditorCore, {
    props: { modelValue },
    global: settings ? { provide: { [vuetifyInputsSettingsKey]: settings } } : {},
  });
  await flushPromises();
  const vm = wrapper.vm as unknown as { editor: Editor; toggleBubbleLink(): void };
  return { wrapper, vm };
}

describe('EditorCore empty-content modelValue', () => {
  it('emits an empty string, not the empty paragraph HTML, when the document is cleared', async () => {
    const { wrapper, vm } = await mountEditor('<p>hello world</p>');

    vm.editor.commands.clearContent();
    await flushPromises();

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['']);
  });

  it('still emits HTML when the document holds only an image', async () => {
    const { wrapper, vm } = await mountEditor('');

    vm.editor.commands.setContent('<img src="data:image/png;base64,x">');
    await flushPromises();

    const lastEmit = wrapper.emitted('update:modelValue')?.at(-1)?.[0] as string;
    expect(lastEmit).toContain('<img');
  });
});

describe('EditorCore writes only what the user edits', () => {
  const html = '<p>Hello <b>world</b></p>';

  it('does not write its own serialization of the value when it mounts', async () => {
    const { wrapper } = await mountEditor(html);

    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });

  it('leaves a bound field unchanged when it mounts', async () => {
    const control = new Field<string>({ value: html });
    mount(DfRtfEditor, { props: { control } });
    await flushPromises();

    expect(control.value).toBe(html);
    expect(control.isChanged).toBe(false);
  });

  it('does not write the value when it is made read-only or editable', async () => {
    const { wrapper } = await mountEditor(html);

    await wrapper.setProps({ readonly: true });
    await wrapper.setProps({ readonly: false });
    await flushPromises();

    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });
});

describe('EditorCore after a click without an edit', () => {
  const list = '<ul><li><p>one</p></li></ul>';

  it('writes nothing when the caret moves in a document that ends with a list', async () => {
    const { wrapper, vm } = await mountEditor(list);

    vm.editor.commands.setTextSelection(3);
    await flushPromises();

    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });

  it('writes nothing when the caret moves in a read-only editor', async () => {
    const { wrapper, vm } = await mountEditor(list);
    await wrapper.setProps({ readonly: true });

    vm.editor.commands.setTextSelection(3);
    await flushPromises();

    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });

  it('writes the value once the user types', async () => {
    const { wrapper, vm } = await mountEditor(list);

    vm.editor.commands.setTextSelection(3);
    vm.editor.commands.insertContent('x');
    await flushPromises();

    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toContain('<p>xone</p>');
  });
});

describe('EditorCore toolbar of a read-only or disabled editor', () => {
  it('is disabled while the editor is disabled and enabled again with it', async () => {
    const { wrapper } = await mountEditor('<p>hello</p>');
    const toolbar = () => wrapper.find('.rtf-toolbar');
    const horizontalLine = () => wrapper.find('.rtf-toolbar [title="Horizontal line"]');

    await wrapper.setProps({ disabled: true });
    await flushPromises();
    expect(toolbar().classes()).toContain('rtf-toolbar--disabled');
    expect(horizontalLine().attributes('disabled')).toBeDefined();
    expect(wrapper.findAll('.rtf-toolbar button').every((button) => button.attributes('disabled') !== undefined)).toBe(
      true,
    );

    await wrapper.setProps({ disabled: false });
    await flushPromises();
    expect(toolbar().classes()).not.toContain('rtf-toolbar--disabled');
    expect(horizontalLine().attributes('disabled')).toBeUndefined();
  });

  it('keeps only Select all enabled while the editor is read-only', async () => {
    const { wrapper } = await mountEditor('<p>hello</p>');

    await wrapper.setProps({ readonly: true });
    await flushPromises();
    const enabled = wrapper
      .findAll('.rtf-toolbar button')
      .filter((button) => button.attributes('disabled') === undefined);
    expect(enabled.map((button) => button.attributes('title'))).toEqual(['Select all']);
  });

  it('makes the content not editable while the editor is disabled', async () => {
    const { wrapper, vm } = await mountEditor('<p>hello</p>');

    await wrapper.setProps({ disabled: true });
    await flushPromises();
    expect(vm.editor.isEditable).toBe(false);
    expect(wrapper.find('.rtf-content').attributes('aria-readonly')).toBe('true');
  });
});

describe('EditorCore bubble menu of a read-only or disabled editor', () => {
  type BubbleVm = {
    editor: Editor;
    bubbleShouldShow(props: { editor: Editor; state: Editor['state'] }): boolean;
    toggle(command: 'toggleBold'): void;
  };

  it.each([{ readonly: true }, { disabled: true }])('is not shown for a text selection with %o', async (mode) => {
    const { wrapper, vm: core } = await mountEditor('<p>hello world</p>');
    const vm = core as unknown as BubbleVm;
    vm.editor.commands.setTextSelection({ from: 1, to: 6 });
    expect(vm.bubbleShouldShow({ editor: vm.editor, state: vm.editor.state })).toBe(true);

    await wrapper.setProps(mode);
    await flushPromises();
    expect(vm.bubbleShouldShow({ editor: vm.editor, state: vm.editor.state })).toBe(false);
  });

  it.each([{ readonly: true }, { disabled: true }])('its buttons edit nothing with %o', async (mode) => {
    const { wrapper, vm: core } = await mountEditor('<p>hello world</p>');
    const vm = core as unknown as BubbleVm;
    vm.editor.commands.setTextSelection({ from: 1, to: 6 });
    await wrapper.setProps(mode);
    await flushPromises();

    vm.toggle('toggleBold');
    await flushPromises();

    expect(vm.editor.getHTML()).toBe('<p>hello world</p>');
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });
});

describe('EditorCore bubble menu link prompt', () => {
  it('prompts for a URL using the translated LinkUrl label', async () => {
    const { vm } = await mountEditor('<p>hello world</p>');

    const promptSpy = vi.spyOn(window, 'prompt').mockReturnValue(null);

    vm.toggleBubbleLink();

    expect(promptSpy).toHaveBeenCalledWith(translate('LinkUrl'));

    promptSpy.mockRestore();
  });

  it('prompts with the translate setting the component reads, from an event handler', async () => {
    const settings: VuetifyInputsSettings = { translate: (key) => `app:${key}` };
    const { vm } = await mountEditor('<p>hello world</p>', settings);

    const promptSpy = vi.spyOn(window, 'prompt').mockReturnValue(null);

    vm.toggleBubbleLink();

    expect(promptSpy).toHaveBeenCalledWith('app:LinkUrl');

    promptSpy.mockRestore();
  });
});
