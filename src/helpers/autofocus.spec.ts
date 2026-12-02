import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Component, defineComponent, h } from 'vue';

import DfCheckbox from '@/df-checkbox.vue';
import DfColor from '@/df-color.vue';
import DfDateTime from '@/df-datetime.vue';
import DfFile from '@/df-file.vue';
import DfInput from '@/df-input.vue';
import DfSelect from '@/df-select.vue';
import DfTextArea from '@/df-text-area.vue';

const autofocus = { autofocus: true };
const frames = (count: number) =>
  new Array(count)
    .fill(0)
    .reduce<Promise<void>>(
      (previous) => previous.then(() => new Promise((resolve) => requestAnimationFrame(() => resolve()))),
      Promise.resolve(),
    );
const comms = { upload: async () => 'id', touch: async () => {}, delete: async () => {} };

// an autofocused field followed by another field, as in a sign-in form
const SignIn = defineComponent({
  props: { autofocusAttrs: { type: Object, default: () => autofocus } },
  setup: (props) => () =>
    h('div', [
      h(DfInput, { label: 'Username', class: 'username', passthroughAttrs: props.autofocusAttrs }),
      h(DfInput, { label: 'Password', class: 'password' }),
    ]),
});

const field = (wrapper: ReturnType<typeof mount>, name: string) =>
  wrapper.find(`.${name} input`).element as HTMLInputElement;

afterEach(() => {
  (document.activeElement as HTMLElement | null)?.blur();
});

describe('autofocus', () => {
  it.each<[string, Component, Record<string, unknown>]>([
    ['df-input', DfInput, {}],
    ['df-input of type number', DfInput, { inputType: 'number' }],
    ['df-text-area', DfTextArea, {}],
    ['df-select', DfSelect, { choices: [{ id: 1, text: 'One' }] }],
    ['df-color', DfColor, {}],
    ['df-checkbox', DfCheckbox, {}],
    ['df-datetime', DfDateTime, {}],
    ['df-file', DfFile, { comms }],
  ])('%s focuses its first input once mounted and passes no autofocus on', async (_, component, props) => {
    const wrapper = mount(component, {
      props: { label: 'Field', passthroughAttrs: autofocus, ...props },
      attachTo: document.body,
    });
    await flushPromises();
    await frames(2);

    const input = wrapper.find('input:not([type=hidden]), textarea').element;
    expect(document.activeElement).toBe(input);
    expect(wrapper.find('[autofocus]').exists()).toBe(false);
  });

  it('focuses nothing without autofocus or with autofocus false', async () => {
    const wrapper = mount(SignIn, { props: { autofocusAttrs: { autofocus: false } }, attachTo: document.body });
    await flushPromises();
    await frames(2);

    expect(document.activeElement).toBe(document.body);
    expect(wrapper.find('[autofocus]').exists()).toBe(false);
  });

  describe.each(['immediate', 'later'] as const)('the user moving to another field %s', (timing) => {
    it('keeps the focus and the typed text in that field', async () => {
      const wrapper = mount(SignIn, { attachTo: document.body });
      if (timing === 'later') {
        await flushPromises();
        await frames(2);
        expect(document.activeElement).toBe(field(wrapper, 'username'));
      }
      field(wrapper, 'password').focus();
      await flushPromises();
      await frames(5);

      expect(document.activeElement).toBe(field(wrapper, 'password'));
    });

    it('with a click outside the field leaves the focus where the click put it', async () => {
      const wrapper = mount(SignIn, { attachTo: document.body });
      await flushPromises();
      if (timing === 'later') await frames(2);
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      field(wrapper, 'username').blur();
      await flushPromises();
      await frames(5);

      expect(document.activeElement).toBe(document.body);
    });
  });

  it('does not take the focus from a text field focused before mount', async () => {
    const other = document.createElement('input');
    document.body.append(other);
    other.focus();
    try {
      mount(SignIn, { attachTo: document.body });
      await flushPromises();
      await frames(5);

      expect(document.activeElement).toBe(other);
    } finally {
      other.remove();
    }
  });

  it('takes the focus from a button focused before mount, as a dialog opened by it', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    try {
      const wrapper = mount(SignIn, { attachTo: document.body });
      await flushPromises();
      await frames(2);

      expect(document.activeElement).toBe(field(wrapper, 'username'));
    } finally {
      opener.remove();
    }
  });

  it('puts the focus back when a dialog focuses its own content while entering', async () => {
    const content = document.createElement('div');
    content.tabIndex = -1;
    document.body.append(content);
    try {
      const wrapper = mount(SignIn, { attachTo: content });
      await flushPromises();
      await frames(2);
      content.focus();
      await frames(3);

      expect(document.activeElement).toBe(field(wrapper, 'username'));
    } finally {
      content.remove();
    }
  });

  it('leaves the focus on the dialog content when a key was pressed before the dialog focused it', async () => {
    const content = document.createElement('div');
    content.tabIndex = -1;
    document.body.append(content);
    try {
      mount(SignIn, { attachTo: content });
      await flushPromises();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      content.focus();
      await frames(3);

      expect(document.activeElement).toBe(content);
    } finally {
      content.remove();
    }
  });

  it('removes its document listeners on unmount', async () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    try {
      const wrapper = mount(SignIn, { attachTo: document.body });
      await flushPromises();
      const added = add.mock.calls.filter(([type]) => ['focusin', 'pointerdown', 'keydown'].includes(type));
      expect(added.length).toBeGreaterThan(0);
      wrapper.unmount();

      added.forEach(([type, listener]) =>
        expect(remove.mock.calls.some(([t, l]) => t === type && l === listener)).toBe(true),
      );
    } finally {
      add.mockRestore();
      remove.mockRestore();
    }
  });
});
