import { Field, Group, ValueChangedAction } from '@dynamicforms/vue-forms';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { defineComponent, h, nextTick, ref, toRaw } from 'vue';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import { VAutocomplete } from 'vuetify/components';

import DfSelect from '@/df-select.vue';
import { HtmlString, MdString, SelectChoice, type SelectChoicesPage } from '@/helpers';
import { withPlugins } from '@/test-utils/plugins';

const ALL_CHOICES: SelectChoice[] = [1, 2, 3, 4].map((id) => ({ id, text: `Choice ${id}` }));
// A search returns at most this many choices, the way a paginated endpoint does: not every choice is loaded by one.
// the search input; the select also renders a hidden input for each chosen value
const SEARCH_INPUT = 'input:not([type="hidden"])';

const PAGE_SIZE = 3;

/**
 * A fetchChoices whose every call stays pending until release() - the component's reaction to a value whose choices
 * are not there yet can then be checked before they arrive. Resolves ids through idValue, searches through query.
 */
function deferredFetchChoices(available: SelectChoice[] = ALL_CHOICES) {
  const pending: (() => void)[] = [];
  const fetchChoices = vi.fn(
    (query?: any, idValue?: any) =>
      new Promise<SelectChoice[]>((resolve) => {
        pending.push(() => {
          if (idValue != null) {
            const ids = Array.isArray(idValue) ? idValue : [idValue];
            resolve(available.filter((choice) => ids.includes(choice.id)));
          } else {
            resolve(available.filter((choice) => !query || choice.text.includes(query)).slice(0, PAGE_SIZE));
          }
        });
      }),
  );
  const release = async () => {
    await flushPromises();
    pending.splice(0).forEach((resolve) => resolve());
    await flushPromises();
  };
  return { fetchChoices, release };
}

// records every value written to the control
function recordWrites(control: Field<any>): unknown[] {
  const writes: unknown[] = [];
  control.registerAction(
    new ValueChangedAction((field, supr, newValue, oldValue) => {
      writes.push(newValue);
      return supr(field, newValue, oldValue);
    }),
  );
  return writes;
}

describe('DfSelect', () => {
  const mountSelect = (props: Record<string, any>) => mount(DfSelect, { props: { label: 'Select', ...props } });
  // mounted in the document, so that focus moves and the menu can be opened and read
  const mountAttached = (props: Record<string, any>) =>
    mount(DfSelect, { props: { label: 'Select', ...props }, attachTo: document.body });

  const chipTexts = (wrapper: ReturnType<typeof mountSelect>) => wrapper.findAll('.v-chip').map((chip) => chip.text());
  const closeLabels = (wrapper: ReturnType<typeof mountSelect>) =>
    wrapper.findAll('.v-chip__close').map((button) => button.attributes('aria-label'));
  const itemTitles = (
    wrapper: ReturnType<typeof mountSelect>,
    component: typeof VAutocomplete | typeof components.VCombobox = VAutocomplete,
  ) => (wrapper.findComponent(component).props('items') as { title: string }[]).map((item) => item.title);

  describe('with fetchChoices', () => {
    it('keeps a multiple value while its choices are being fetched', async () => {
      const { fetchChoices, release } = deferredFetchChoices();
      const control = new Field<number[] | null>({ value: [2, 3] });
      const wrapper = mountSelect({ control, multiple: true, fetchChoices });

      await flushPromises();
      expect(control.value).toEqual([2, 3]);
      expect(fetchChoices).toHaveBeenCalledWith(undefined, [2, 3]);
      expect(wrapper.findComponent(VAutocomplete).props('loading')).toBe(true);

      await release();
      expect(wrapper.findComponent(VAutocomplete).props('loading')).toBe(false);
      expect(control.value).toEqual([2, 3]);
      expect(chipTexts(wrapper)).toEqual(['Choice 2', 'Choice 3']);
    });

    it('keeps a single value while its choice is being fetched', async () => {
      const { fetchChoices, release } = deferredFetchChoices();
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountSelect({ control, fetchChoices });

      await flushPromises();
      expect(control.value).toBe(2);
      expect(fetchChoices).toHaveBeenCalledWith(undefined, 2);

      await release();
      expect(control.value).toBe(2);
      expect(chipTexts(wrapper)).toEqual(['Choice 2']);
    });

    it('shows an id fetchChoices has answered no choice for as the id, and keeps it', async () => {
      const { fetchChoices, release } = deferredFetchChoices();
      const control = new Field<number[] | null>({ value: [2, 99] });
      const wrapper = mountSelect({ control, multiple: true, fetchChoices });

      await flushPromises();
      expect(control.value).toEqual([2, 99]);
      expect(chipTexts(wrapper)).toEqual([]);

      await release();
      expect(control.value).toEqual([2, 99]);
      expect(control.isChanged).toBe(false);
      expect(chipTexts(wrapper)).toEqual(['Choice 2', '99']);
    });

    it('resolves the ids of a value set after mount that no loaded choice covers', async () => {
      const { fetchChoices, release } = deferredFetchChoices();
      const control = new Field<number[] | null>({ value: null });
      const wrapper = mountSelect({ control, multiple: true, fetchChoices });
      await release();
      fetchChoices.mockClear();

      control.value = [1, 4];
      await flushPromises();
      expect(control.value).toEqual([1, 4]);
      expect(fetchChoices).toHaveBeenCalledWith(undefined, [4]);

      await release();
      expect(control.value).toEqual([1, 4]);
      expect(chipTexts(wrapper)).toEqual(['Choice 1', 'Choice 4']);
    });

    it('fetches nothing for a value set after mount whose choices are already loaded', async () => {
      const { fetchChoices, release } = deferredFetchChoices();
      const control = new Field<number[] | null>({ value: null });
      const wrapper = mountSelect({ control, multiple: true, fetchChoices });
      await release();
      fetchChoices.mockClear();

      control.value = [1];
      await flushPromises();

      expect(fetchChoices).not.toHaveBeenCalled();
      expect(control.value).toEqual([1]);
      expect(chipTexts(wrapper)).toEqual(['Choice 1']);
    });

    it('loads the unfiltered choices for an empty value and selects nothing when null is not allowed', async () => {
      const { fetchChoices, release } = deferredFetchChoices();
      const control = new Field<number | null>({ value: null });
      mountSelect({ control, fetchChoices, allowNull: false });

      await release();
      expect(fetchChoices).toHaveBeenCalledWith(undefined, null);
      expect(control.value).toBeNull();
      expect(control.isChanged).toBe(false);
    });
  });

  describe('with fetchChoices, read-only', () => {
    it('shows the choices of its value without changing it', async () => {
      const { fetchChoices, release } = deferredFetchChoices();
      const control = new Field<number[] | null>({ value: [2, 4] });
      const wrapper = mountSelect({ control, multiple: true, fetchChoices, readonly: true });

      await release();
      expect(control.value).toEqual([2, 4]);
      expect(chipTexts(wrapper)).toEqual(['Choice 2', 'Choice 4']);
    });
  });

  describe('with static choices', () => {
    it('shows ids that are not among the choices as the id, and keeps them', async () => {
      const control = new Field<number[] | null>({ value: [2, 99] });
      const wrapper = mountSelect({ control, multiple: true, choices: ALL_CHOICES });

      await flushPromises();
      expect(control.value).toEqual([2, 99]);
      expect(chipTexts(wrapper)).toEqual(['Choice 2', '99']);
    });

    it('shows the choice for an id once the choices are given', async () => {
      const control = new Field<number | null>({ value: 3 });
      const wrapper = mountSelect({ control, choices: [] });
      await flushPromises();
      expect(chipTexts(wrapper)).toEqual(['3']);

      await wrapper.setProps({ choices: ALL_CHOICES });
      await flushPromises();
      expect(chipTexts(wrapper)).toEqual(['Choice 3']);
      expect(control.value).toBe(3);
    });
  });

  describe('setting up and mounting', () => {
    it.each([
      { name: 'an empty array', value: [], multiple: true, allowNull: true },
      { name: 'null', value: null, multiple: true, allowNull: true },
      { name: 'an empty array without allowNull', value: [], multiple: true, allowNull: false },
      { name: 'null without allowNull', value: null, multiple: false, allowNull: false },
      { name: 'a multiple value', value: [1, 2], multiple: true, allowNull: true },
      { name: 'a single value', value: 2, multiple: false, allowNull: true },
      { name: 'an id that is not among the choices', value: 99, multiple: false, allowNull: true },
    ])('leave $name as it is', async ({ value, multiple, allowNull }) => {
      const control = new Field<any>({ value });
      const writes = recordWrites(control);
      const wrapper = mountSelect({ control, multiple, allowNull, choices: ALL_CHOICES });
      await flushPromises();

      expect(toRaw(control.value)).toBe(value);
      expect(writes).toEqual([]);
      expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });
  });

  describe('emptying a multiple select', () => {
    it.each([{ initial: [1] }, { initial: [] as number[] }])(
      'closing the last chip leaves an empty array (initial $initial)',
      async ({ initial }) => {
        const control = new Field<number[] | null>({ value: initial });
        const wrapper = mountSelect({ control, multiple: true, choices: ALL_CHOICES });
        await flushPromises();
        if (!initial.length) {
          wrapper.findComponent(VAutocomplete).vm.$emit('update:modelValue', [1]);
          await flushPromises();
          expect(control.value).toEqual([1]);
        }

        await wrapper.find('.v-chip .v-chip__close').trigger('click');
        await flushPromises();
        expect(control.value).toEqual([]);
      },
    );

    it('the clear button sets null', async () => {
      const control = new Field<number[] | null>({ value: [1, 2] });
      const writes = recordWrites(control);
      const wrapper = mountSelect({ control, multiple: true, choices: ALL_CHOICES });
      await flushPromises();

      await wrapper.find('.v-field__clearable .v-icon').trigger('click');
      await flushPromises();
      expect(control.value).toBeNull();
      expect(writes).toEqual([null]);
    });
  });

  describe('the input', () => {
    const mountWithAttrs = (props: Record<string, any>, attrs: Record<string, any> = {}) =>
      mount(DfSelect, { props: { label: 'Select', ...props }, attrs, attachTo: document.body });
    // the text of the elements the input's aria-describedby names, in order
    const description = (wrapper: ReturnType<typeof mountSelect>) =>
      (wrapper.find(SEARCH_INPUT).attributes('aria-describedby') ?? '')
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => document.getElementById(id)?.textContent?.trim());

    it('is described by the chosen choice of a single select', async () => {
      const wrapper = mountWithAttrs({ modelValue: 2, choices: ALL_CHOICES, hint: 'Pick one' });
      await flushPromises();

      expect(description(wrapper)).toEqual(['Choice 2', 'Pick one']);
      wrapper.unmount();
    });

    it('is described by every chip text of a multiple select', async () => {
      const wrapper = mountWithAttrs({ modelValue: [1, 3], multiple: true, choices: ALL_CHOICES });
      await flushPromises();

      expect(description(wrapper)).toEqual(['Choice 1', 'Choice 3']);
      wrapper.unmount();
    });

    it('is described by no chip without a value', async () => {
      const wrapper = mountWithAttrs({ modelValue: null, choices: ALL_CHOICES });
      await flushPromises();

      expect(wrapper.find(SEARCH_INPUT).attributes('aria-describedby')).toBeUndefined();
      wrapper.unmount();
    });

    it("keeps the application's aria-describedby, with the chips and the messages row", async () => {
      const help = document.createElement('p');
      help.id = 'app-help';
      help.textContent = 'Help text';
      document.body.append(help);
      const wrapper = mountWithAttrs(
        { modelValue: 2, choices: ALL_CHOICES, hint: 'Pick one' },
        { 'aria-describedby': 'app-help' },
      );
      await flushPromises();

      expect(description(wrapper)).toEqual(['Choice 2', 'Pick one', 'Help text']);
      wrapper.unmount();
      help.remove();
    });

    it('takes the aria attributes the application passes, the wrapper does not', async () => {
      const wrapper = mountWithAttrs(
        { modelValue: 2, choices: ALL_CHOICES, passthroughAttrs: { 'aria-keyshortcuts': 'Alt+S' } },
        { 'aria-description': 'Stop search', 'data-test': 'stop' },
      );
      await flushPromises();

      const input = wrapper.find(SEARCH_INPUT);
      expect(input.attributes('aria-description')).toBe('Stop search');
      expect(input.attributes('aria-keyshortcuts')).toBe('Alt+S');
      expect(wrapper.find('.v-input').attributes('aria-description')).toBeUndefined();
      expect(wrapper.find('.v-input').attributes('data-test')).toBe('stop');
      wrapper.unmount();
    });
  });

  describe('with allowTags', () => {
    it('keeps a value set after mount that no choice covers', async () => {
      const control = new Field<string | null>({ value: null });
      const wrapper = mountSelect({ control, allowTags: true, choices: [] });
      await flushPromises();

      control.value = 'new';
      await flushPromises();
      expect(control.value).toBe('new');
      expect(wrapper.findComponent(components.VCombobox).props('modelValue')).toBe('new');
    });

    it('keeps a multiple value set after mount that no choice covers', async () => {
      const control = new Field<string[] | null>({ value: null });
      mountSelect({ control, allowTags: true, multiple: true, choices: [] });
      await flushPromises();

      control.value = ['a', 'b'];
      await flushPromises();
      expect(control.value).toEqual(['a', 'b']);
    });
  });

  describe('leaving the field', () => {
    const outside = () => {
      const button = document.createElement('button');
      document.body.appendChild(button);
      return button;
    };

    // focuses the input, opens the menu, clicks the option with `text`, then moves the focus out of the field
    async function pickAndLeave(wrapper: ReturnType<typeof mountSelect>, text: string) {
      const input = wrapper.find(SEARCH_INPUT).element as HTMLInputElement;
      input.focus();
      await wrapper.find('.v-field').trigger('mousedown');
      await flushPromises();
      const option = Array.from(document.querySelectorAll<HTMLElement>('.v-overlay-container [role="option"]')).find(
        (el) => el.textContent?.includes(text),
      );
      expect(option, `option ${text}`).toBeDefined();
      option!.click();
      await flushPromises();
      const button = outside();
      button.focus();
      await flushPromises();
      button.remove();
    }

    it.each([
      { allowNull: true, multiple: false, allowTags: false },
      { allowNull: false, multiple: false, allowTags: false },
      { allowNull: true, multiple: true, allowTags: false },
      { allowNull: false, multiple: true, allowTags: false },
      { allowNull: true, multiple: false, allowTags: true },
      { allowNull: false, multiple: false, allowTags: true },
      { allowNull: true, multiple: true, allowTags: true },
      { allowNull: false, multiple: true, allowTags: true },
    ])('keeps the picked choice once the focus leaves the field (%o)', async (variant) => {
      const control = new Field<any>({ value: variant.multiple ? [] : null });
      const wrapper = mountAttached({ control, choices: ALL_CHOICES, ...variant });
      await flushPromises();

      await pickAndLeave(wrapper, 'Choice 2');

      expect(control.value).toEqual(variant.multiple ? [2] : 2);
      expect(chipTexts(wrapper)).toEqual(['Choice 2']);
      wrapper.unmount();
    });

    it.each([false, true])('keeps the picked choice of a select with fetchChoices (multiple %s)', async (multiple) => {
      const fetchChoices = vi.fn(async () => ALL_CHOICES);
      const control = new Field<any>({ value: multiple ? [] : null });
      const wrapper = mountAttached({ control, fetchChoices, multiple, allowNull: false });
      await flushPromises();

      await pickAndLeave(wrapper, 'Choice 3');

      expect(control.value).toEqual(multiple ? [3] : 3);
      expect(chipTexts(wrapper)).toEqual(['Choice 3']);
      wrapper.unmount();
    });
  });

  describe('with allowNull false and multiple', () => {
    const closeButtons = (wrapper: ReturnType<typeof mountSelect>) =>
      wrapper.findAll('.v-chip').map((chip) => chip.find('.v-chip__close').exists());

    it('offers no close on the only chip and keeps its value', async () => {
      const control = new Field<number[] | null>({ value: [1] });
      const wrapper = mountSelect({ control, multiple: true, allowNull: false, choices: ALL_CHOICES });
      await flushPromises();

      expect(closeButtons(wrapper)).toEqual([false]);
    });

    it('offers close on every chip while more than one is selected', async () => {
      const control = new Field<number[] | null>({ value: [1, 2] });
      const wrapper = mountSelect({ control, multiple: true, allowNull: false, choices: ALL_CHOICES });
      await flushPromises();

      expect(closeButtons(wrapper)).toEqual([true, true]);
      await wrapper.find('.v-chip .v-chip__close').trigger('click');
      await flushPromises();
      expect(control.value).toEqual([2]);
      expect(closeButtons(wrapper)).toEqual([false]);
    });

    it('keeps the last tag of a taggable select', async () => {
      const control = new Field<string[] | null>({ value: ['a'] });
      const wrapper = mountSelect({ control, multiple: true, allowNull: false, allowTags: true, choices: [] });
      await flushPromises();

      expect(closeButtons(wrapper)).toEqual([false]);
      expect(control.value).toEqual(['a']);
    });

    // opens the menu and clicks the option with `text`; the option of a chosen choice toggles it off
    async function clickOption(wrapper: ReturnType<typeof mountSelect>, text: string) {
      (wrapper.find(SEARCH_INPUT).element as HTMLInputElement).focus();
      await wrapper.find('.v-field').trigger('mousedown');
      await flushPromises();
      const option = Array.from(document.querySelectorAll<HTMLElement>('.v-overlay-container [role="option"]')).find(
        (el) => el.textContent?.includes(text),
      );
      expect(option, `option ${text}`).toBeDefined();
      option!.click();
      await flushPromises();
    }

    it('keeps the last choice when its option is clicked in the menu', async () => {
      const control = new Field<number[] | null>({ value: [1, 2] });
      const writes = recordWrites(control);
      const wrapper = mountAttached({ control, multiple: true, allowNull: false, choices: ALL_CHOICES });
      await flushPromises();

      await clickOption(wrapper, 'Choice 1');
      expect(control.value).toEqual([2]);

      await clickOption(wrapper, 'Choice 2');
      expect(control.value).toEqual([2]);
      expect(writes).toEqual([[2]]);
      expect(chipTexts(wrapper)).toEqual(['Choice 2']);
      expect(
        document.querySelector('.v-overlay-container [role="option"][aria-selected="true"]')?.textContent,
      ).toContain('Choice 2');
      wrapper.unmount();
    });
  });

  describe('removing the selection with the keyboard', () => {
    const press = async (wrapper: ReturnType<typeof mountSelect>, ...keys: string[]) => {
      for (const key of keys) {
        await wrapper.find(SEARCH_INPUT).trigger('keydown', { key });
        await flushPromises();
      }
    };

    it.each(['Backspace', 'Delete'])('keeps the value of a single select without allowNull on %s', async (key) => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountAttached({ control, allowNull: false, choices: ALL_CHOICES });
      await flushPromises();

      await press(wrapper, key, key);

      expect(control.value).toBe(2);
      expect(chipTexts(wrapper)).toEqual(['Choice 2']);
      wrapper.unmount();
    });

    it('keeps the value of a single select without allowNull on a Backspace with keyCode 229', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountAttached({ control, allowNull: false, choices: ALL_CHOICES });
      await flushPromises();

      // a virtual keyboard's Backspace outside a composition; keyCode cannot be set through the init dictionary
      const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
      Object.defineProperty(event, 'keyCode', { get: () => 229 });
      wrapper.find(SEARCH_INPUT).element.dispatchEvent(event);
      await flushPromises();

      expect(control.value).toBe(2);
      expect(chipTexts(wrapper)).toEqual(['Choice 2']);
      wrapper.unmount();
    });

    it('keeps the value of a single taggable select without allowNull', async () => {
      const control = new Field<string | null>({ value: 'a' });
      const wrapper = mountAttached({ control, allowNull: false, allowTags: true, choices: [] });
      await flushPromises();

      await press(wrapper, 'Backspace', 'Delete');

      expect(control.value).toBe('a');
      wrapper.unmount();
    });

    it('empties a single select with allowNull on Backspace', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountAttached({ control, choices: ALL_CHOICES });
      await flushPromises();

      await press(wrapper, 'Backspace');

      expect(control.value).toBeNull();
      wrapper.unmount();
    });

    it('keeps the last chip of a multiple select without allowNull', async () => {
      const control = new Field<number[] | null>({ value: [1] });
      const wrapper = mountAttached({ control, multiple: true, allowNull: false, choices: ALL_CHOICES });
      await flushPromises();

      await press(wrapper, 'Backspace', 'Backspace', 'Delete', 'Backspace');

      expect(control.value).toEqual([1]);
      expect(chipTexts(wrapper)).toEqual(['Choice 1']);
      wrapper.unmount();
    });

    it('removes chips of a multiple select without allowNull down to the last one', async () => {
      const control = new Field<number[] | null>({ value: [1, 2] });
      const wrapper = mountAttached({ control, multiple: true, allowNull: false, choices: ALL_CHOICES });
      await flushPromises();

      await press(wrapper, 'Backspace', 'Backspace');
      expect(control.value).toEqual([1]);

      await press(wrapper, 'Backspace', 'Backspace', 'Delete');
      expect(control.value).toEqual([1]);
      expect(chipTexts(wrapper)).toEqual(['Choice 1']);
      wrapper.unmount();
    });

    it('keeps the last tag of a multiple taggable select without allowNull', async () => {
      const control = new Field<string[] | null>({ value: ['a'] });
      const wrapper = mountAttached({ control, multiple: true, allowNull: false, allowTags: true, choices: [] });
      await flushPromises();

      await press(wrapper, 'Backspace', 'Backspace', 'Delete');

      expect(control.value).toEqual(['a']);
      wrapper.unmount();
    });

    it('removes the last chip of a multiple select with allowNull', async () => {
      const control = new Field<number[] | null>({ value: [1] });
      const wrapper = mountAttached({ control, multiple: true, choices: ALL_CHOICES });
      await flushPromises();

      await press(wrapper, 'Backspace', 'Backspace');

      expect(control.value).toEqual([]);
      wrapper.unmount();
    });
  });

  describe('keys while the menu is open', () => {
    type Wrapper = ReturnType<typeof mountSelect>;
    // the select is mounted in `host`, which the button `next` follows in the tab order
    let host: HTMLElement;
    let next: HTMLButtonElement;
    beforeEach(() => {
      host = document.createElement('div');
      next = document.createElement('button');
      next.textContent = 'Next';
      document.body.append(host, next);
    });
    afterEach(() => {
      host.remove();
      next.remove();
    });
    const mountField = (props: Record<string, any>) =>
      mount(DfSelect, { props: { label: 'Select', ...props }, attachTo: host });
    const input = (wrapper: Wrapper) => wrapper.find(SEARCH_INPUT).element as HTMLInputElement;
    const optionEl = (text: string) =>
      Array.from(document.querySelectorAll<HTMLElement>('.v-overlay-container [role="option"]')).find(
        (el) => el.textContent?.trim() === text,
      );

    async function openMenu(wrapper: Wrapper) {
      input(wrapper).focus();
      await wrapper.find('.v-field').trigger('mousedown');
      await flushPromises();
      expect(input(wrapper).getAttribute('aria-expanded')).toBe('true');
    }

    // types `text` into the input; the menu opens on it and highlights the first match
    async function type(wrapper: Wrapper, text: string) {
      input(wrapper).focus();
      input(wrapper).value = text;
      // an input event only: a change event of an untrusted input is taken as autofill, which picks the text's choice
      await wrapper.find(SEARCH_INPUT).trigger('input');
      await flushPromises();
      expect(input(wrapper).getAttribute('aria-expanded')).toBe('true');
    }

    // presses `key` on `target`; returns whether its default action was prevented
    async function press(target: HTMLElement, key: string, shiftKey = false, init: KeyboardEventInit = {}) {
      const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(event);
      await flushPromises();
      return event.defaultPrevented;
    }

    // focuses the option with `text`, the way ArrowDown does
    function focusOption(text: string): HTMLElement {
      const option = optionEl(text);
      expect(option, `option ${text}`).toBeDefined();
      option!.focus();
      return option!;
    }

    function expectClosedInInput(wrapper: Wrapper) {
      expect(input(wrapper).getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(input(wrapper));
    }

    // the menu is closed and the focus is in the input, from where the browser's Tab moves it on
    function expectClosedForTab(wrapper: Wrapper) {
      expect(input(wrapper).getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(input(wrapper));
    }

    describe('single select', () => {
      it('Tab on the first match of typed text picks it and leaves the focus to the browser', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 3');
        expect(await press(input(wrapper), 'Tab')).toBe(false);

        expect(control.value).toBe(3);
        expectClosedForTab(wrapper);
        wrapper.unmount();
      });

      it.each(['Tab', 'Enter'])('%s on a focused option picks it and closes the menu', async (key) => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await openMenu(wrapper);
        await press(focusOption('Choice 2'), key);

        expect(control.value).toBe(2);
        if (key === 'Tab') expectClosedForTab(wrapper);
        else expectClosedInInput(wrapper);
        wrapper.unmount();
      });

      it('Enter on the first match of typed text picks it and closes the menu, also on the chosen one', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 4');
        expect(await press(input(wrapper), 'Enter')).toBe(true);
        expect(control.value).toBe(4);
        expectClosedInInput(wrapper);

        await type(wrapper, 'Choice 4');
        await press(input(wrapper), 'Enter');
        expect(control.value).toBe(4);
        expectClosedInInput(wrapper);
        wrapper.unmount();
      });

      it('Tab without a highlighted option keeps the value and leaves the focus to the browser', async () => {
        const control = new Field<number | null>({ value: 3 });
        const writes = recordWrites(control);
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await openMenu(wrapper);
        expect(await press(input(wrapper), 'Tab')).toBe(false);
        expectClosedForTab(wrapper);

        await type(wrapper, 'nothing like it');
        expect(await press(input(wrapper), 'Tab')).toBe(false);
        expectClosedForTab(wrapper);

        expect(control.value).toBe(3);
        expect(writes).toEqual([]);
        wrapper.unmount();
      });

      it('Shift+Tab closes the menu without a pick and leaves the focus move to the browser', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 3');
        expect(await press(input(wrapper), 'Tab', true)).toBe(false);

        expect(control.value).toBe(1);
        expect(input(wrapper).getAttribute('aria-expanded')).toBe('false');
        wrapper.unmount();
      });

      it('Tab with the menu closed is left to the browser', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        input(wrapper).focus();
        expect(await press(input(wrapper), 'Tab')).toBe(false);
        expect(input(wrapper).getAttribute('aria-expanded')).toBe('false');
        expect(control.value).toBe(1);
        wrapper.unmount();
      });

      it('Tab on the first match of a taggable select picks it', async () => {
        const control = new Field<any>({ value: null });
        const wrapper = mountField({ control, choices: ALL_CHOICES, allowTags: true });
        await flushPromises();

        await type(wrapper, 'Choice 2');
        expect(await press(input(wrapper), 'Tab')).toBe(false);

        expect(control.value).toBe(2);
        expectClosedForTab(wrapper);
        wrapper.unmount();
      });

      it('Tab on the first fetched match picks it', async () => {
        const fetchChoices = vi.fn(async (query?: any) =>
          ALL_CHOICES.filter((choice) => !query || choice.text.includes(query)),
        );
        const control = new Field<any>({ value: null });
        const wrapper = mountField({ control, fetchChoices });
        await flushPromises();

        await type(wrapper, 'Choice 3');
        expect(await press(input(wrapper), 'Tab')).toBe(false);

        expect(control.value).toBe(3);
        expectClosedForTab(wrapper);
        wrapper.unmount();
      });
      it.each(['Tab', 'Enter'])('%s on the chosen first match clears the typed text', async (key) => {
        const control = new Field<number | null>({ value: 2 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 2');
        await press(input(wrapper), key);

        expect(control.value).toBe(2);
        expect(input(wrapper).value).toBe('');
        if (key === 'Tab') expectClosedForTab(wrapper);
        else expectClosedInInput(wrapper);
        wrapper.unmount();
      });

      it('marks the first match of typed text as highlighted, not as chosen, and as the active option', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice');
        const first = optionEl('Choice 1')!;
        expect(first.classList.contains('df-select-option--highlighted')).toBe(true);
        expect(first.classList.contains('v-list-item--active')).toBe(true);
        expect(input(wrapper).getAttribute('aria-activedescendant')).toBe(first.id);

        await type(wrapper, 'Choice 3');
        const match = optionEl('Choice 3')!;
        expect(match.classList.contains('df-select-option--highlighted')).toBe(true);
        expect(match.classList.contains('v-list-item--active')).toBe(false);
        expect(match.getAttribute('aria-selected')).toBe('false');
        expect(match.id).toBeTruthy();
        expect(input(wrapper).getAttribute('aria-activedescendant')).toBe(match.id);
        wrapper.unmount();
      });

      it('marks the option focused with the arrows as highlighted, and not the first match', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await openMenu(wrapper);
        expect(document.querySelectorAll('.df-select-option--highlighted')).toHaveLength(0);
        expect(input(wrapper).hasAttribute('aria-activedescendant')).toBe(false);
        expect(optionEl('Choice 1')!.classList.contains('v-list-item--active')).toBe(true);

        const option = focusOption('Choice 2');
        await flushPromises();
        const marked = Array.from(document.querySelectorAll('.df-select-option--highlighted'));
        expect(marked).toEqual([option]);
        // the option holds the focus, not the input
        expect(input(wrapper).hasAttribute('aria-activedescendant')).toBe(false);

        await press(option, 'Tab');
        expect(control.value).toBe(2);
        expect(input(wrapper).hasAttribute('aria-activedescendant')).toBe(false);
        wrapper.unmount();
      });

      it('ignores Enter and Tab of an IME composition', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 3');
        expect(await press(input(wrapper), 'Enter', false, { isComposing: true })).toBe(false);
        expect(control.value).toBe(1);
        expect(input(wrapper).getAttribute('aria-expanded')).toBe('true');
        expect(await press(input(wrapper), 'Tab', false, { keyCode: 229 })).toBe(false);
        wrapper.unmount();
      });

      it.each([{ ctrlKey: true }, { altKey: true }, { metaKey: true }])(
        'leaves Tab with a modifier (%o) to the browser',
        async (modifier) => {
          const control = new Field<number | null>({ value: 1 });
          const wrapper = mountField({ control, choices: ALL_CHOICES });
          await flushPromises();

          await type(wrapper, 'Choice 3');
          expect(await press(input(wrapper), 'Tab', false, modifier)).toBe(false);
          wrapper.unmount();
        },
      );

      it.each(['Tab', 'Escape'])(
        'keeps the menu closed after %s while a fetch is in flight, until the user opens it',
        async (key) => {
          const { fetchChoices, release } = deferredFetchChoices();
          const control = new Field<any>({ value: null });
          const wrapper = mountField({ control, fetchChoices });
          await flushPromises();

          await type(wrapper, 'Choice');
          await press(input(wrapper), key);
          if (key === 'Tab') expectClosedForTab(wrapper);
          else expectClosedInInput(wrapper);

          await release();
          expect(input(wrapper).getAttribute('aria-expanded')).toBe('false');
          expect(control.value).toBeNull();

          input(wrapper).focus();
          await wrapper.find('.v-field').trigger('mousedown');
          await flushPromises();
          expect(input(wrapper).getAttribute('aria-expanded')).toBe('true');
          wrapper.unmount();
        },
      );

      it('picks nothing on Enter while a fetch is in flight, nor once the choices arrive', async () => {
        const { fetchChoices, release } = deferredFetchChoices();
        const control = new Field<any>({ value: null });
        const writes = recordWrites(control);
        const wrapper = mountField({ control, fetchChoices });
        await flushPromises();

        await type(wrapper, 'Choice');
        await press(input(wrapper), 'Enter');
        await release();

        expect(input(wrapper).getAttribute('aria-expanded')).toBe('true');
        expect(control.value).toBeNull();
        expect(writes).toEqual([]);
        wrapper.unmount();
      });

      it.each(['ArrowDown', 'Enter', 'typing'])('opens the menu again on %s after Escape', async (action) => {
        const control = new Field<any>({ value: 2 });
        const wrapper = mountField({ control, choices: ALL_CHOICES, multiple: action === 'ArrowDown' });
        await flushPromises();

        await openMenu(wrapper);
        await press(input(wrapper), 'Escape');
        expect(input(wrapper).getAttribute('aria-expanded')).toBe('false');

        if (action === 'typing') await type(wrapper, 'Choice');
        else await press(input(wrapper), action);
        await flushPromises();
        expect(input(wrapper).getAttribute('aria-expanded')).toBe('true');
        wrapper.unmount();
      });
    });

    describe('multiple select', () => {
      it('Enter toggles the first match of typed text and keeps the menu open', async () => {
        const control = new Field<number[] | null>({ value: [1] });
        const wrapper = mountField({ control, multiple: true, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 2');
        expect(await press(input(wrapper), 'Enter')).toBe(true);
        expect(control.value).toEqual([1, 2]);
        expect(input(wrapper).getAttribute('aria-expanded')).toBe('true');

        await type(wrapper, 'Choice 2');
        await press(input(wrapper), 'Enter');
        expect(control.value).toEqual([1]);
        expect(input(wrapper).getAttribute('aria-expanded')).toBe('true');
        expect(document.activeElement).toBe(input(wrapper));
        wrapper.unmount();
      });

      it('Enter toggles a focused option and keeps the menu open', async () => {
        const control = new Field<number[] | null>({ value: [1] });
        const wrapper = mountField({ control, multiple: true, choices: ALL_CHOICES });
        await flushPromises();

        await openMenu(wrapper);
        await press(focusOption('Choice 3'), 'Enter');
        expect(control.value).toEqual([1, 3]);
        await press(focusOption('Choice 1'), 'Enter');
        expect(control.value).toEqual([3]);
        expect(input(wrapper).getAttribute('aria-expanded')).toBe('true');
        wrapper.unmount();
      });

      it('Enter on a focused option keeps the focus on it once the typed text is cleared', async () => {
        const control = new Field<number[] | null>({ value: [1] });
        const wrapper = mountField({ control, multiple: true, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice');
        await press(focusOption('Choice 3'), 'Enter');
        await new Promise((resolve) => setTimeout(resolve));
        expect(input(wrapper).value).toBe('');
        expect(control.value).toEqual([1, 3]);
        expect(document.activeElement).toBe(optionEl('Choice 3'));
        wrapper.unmount();
      });

      it.each(['Tab', 'Enter'])('%s on the chosen first match clears the typed text', async (key) => {
        const control = new Field<number[] | null>({ value: [1, 2] });
        const wrapper = mountField({ control, multiple: true, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 2');
        await press(input(wrapper), key);

        expect(control.value).toEqual(key === 'Tab' ? [1, 2] : [1]);
        expect(input(wrapper).value).toBe('');
        wrapper.unmount();
      });

      it('Enter keeps the last choice without allowNull', async () => {
        const control = new Field<number[] | null>({ value: [1] });
        const wrapper = mountField({ control, multiple: true, allowNull: false, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 1');
        await press(input(wrapper), 'Enter');

        expect(control.value).toEqual([1]);
        expect(chipTexts(wrapper)).toEqual(['Choice 1']);
        wrapper.unmount();
      });

      it('Tab adds the first match of typed text, never removes it, and closes the menu', async () => {
        const control = new Field<number[] | null>({ value: [1] });
        const wrapper = mountField({ control, multiple: true, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 2');
        expect(await press(input(wrapper), 'Tab')).toBe(false);
        expect(control.value).toEqual([1, 2]);
        expectClosedForTab(wrapper);

        await type(wrapper, 'Choice 2');
        await press(input(wrapper), 'Tab');
        expect(control.value).toEqual([1, 2]);
        expectClosedForTab(wrapper);
        wrapper.unmount();
      });

      it('Tab on the chosen first match of a taggable select adds no tag of the typed text', async () => {
        const control = new Field<any>({ value: [2] });
        const writes = recordWrites(control);
        const wrapper = mountField({ control, multiple: true, allowTags: true, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 2');
        expect(await press(input(wrapper), 'Tab')).toBe(false);
        await flushPromises();

        expect(control.value).toEqual([2]);
        expect(writes).toEqual([]);
        expectClosedForTab(wrapper);
        wrapper.unmount();
      });

      it('Tab adds a focused option and leaves the focus to the browser', async () => {
        const control = new Field<number[] | null>({ value: [1] });
        const wrapper = mountField({ control, multiple: true, choices: ALL_CHOICES });
        await flushPromises();

        await openMenu(wrapper);
        expect(await press(focusOption('Choice 4'), 'Tab')).toBe(false);

        expect(control.value).toEqual([1, 4]);
        expectClosedForTab(wrapper);
        wrapper.unmount();
      });

      it('Tab without a highlighted option closes the menu and leaves the focus to the browser', async () => {
        const control = new Field<number[] | null>({ value: [3] });
        const writes = recordWrites(control);
        const wrapper = mountField({ control, multiple: true, choices: ALL_CHOICES });
        await flushPromises();

        await openMenu(wrapper);
        expect(await press(input(wrapper), 'Tab')).toBe(false);

        expect(control.value).toEqual([3]);
        expect(writes).toEqual([]);
        expectClosedForTab(wrapper);
        wrapper.unmount();
      });

      it('Tab on the first match of a taggable select adds it and closes the menu', async () => {
        const control = new Field<any>({ value: [] });
        const wrapper = mountField({ control, multiple: true, allowTags: true, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 3');
        expect(await press(input(wrapper), 'Tab')).toBe(false);

        expect(control.value).toEqual([3]);
        expectClosedForTab(wrapper);
        wrapper.unmount();
      });
    });

    describe('keys of an IME composition', () => {
      // keyCode cannot be set through the event's init dictionary
      const composing = (kind: string): KeyboardEventInit =>
        kind === 'isComposing' ? { isComposing: true } : ({ keyCode: 229 } as KeyboardEventInit);

      async function pressComposing(target: HTMLElement, key: string, kind: string) {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...composing(kind) });
        if (kind === 'keyCode') Object.defineProperty(event, 'keyCode', { get: () => 229 });
        target.dispatchEvent(event);
        await flushPromises();
        return event.defaultPrevented;
      }

      it.each(['isComposing', 'keyCode'])('leaves Tab and Enter to the composition (%s)', async (kind) => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 3');
        const target = input(wrapper);
        for (const key of ['Tab', 'Enter']) {
          // a key with keyCode 229 ends the composition right after compositionend, as Safari's Enter does
          if (kind === 'keyCode') target.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
          expect(await pressComposing(target, key, kind)).toBe(false);
          expect(control.value).toBe(1);
          expect(input(wrapper).getAttribute('aria-expanded')).toBe('true');
        }
        wrapper.unmount();
      });

      it('takes Enter with keyCode 229 outside a composition, e.g. from a virtual keyboard', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 3');
        expect(await pressComposing(input(wrapper), 'Enter', 'keyCode')).toBe(true);
        expect(control.value).toBe(3);
        expectClosedInInput(wrapper);
        wrapper.unmount();
      });

      it('takes Enter with keyCode 229 once the task of the composition end has passed', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await type(wrapper, 'Choice 3');
        input(wrapper).dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve));
        expect(await pressComposing(input(wrapper), 'Enter', 'keyCode')).toBe(true);
        expect(control.value).toBe(3);
        wrapper.unmount();
      });
    });

    describe('the highlighted option after the focus returns to the input', () => {
      it('is the first match of the text typed then, not the option focused before', async () => {
        const control = new Field<number | null>({ value: null });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();

        await openMenu(wrapper);
        focusOption('Choice 2');
        await flushPromises();
        input(wrapper).focus();
        await type(wrapper, 'Choice');

        const marked = Array.from(document.querySelectorAll('.df-select-option--highlighted'));
        expect(marked).toEqual([optionEl('Choice 1')]);
        expect(input(wrapper).getAttribute('aria-activedescendant')).toBe(optionEl('Choice 1')!.id);
        wrapper.unmount();
      });
    });

    describe('Tab', () => {
      it('is left to the browser and the page, from the input and from an option', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();
        const seen: EventTarget[] = [];
        // a dialog's focus trap: it moves the focus from the active element on the dialog's last element
        const trap = (event: KeyboardEvent) => {
          if (event.key !== 'Tab') return;
          seen.push(document.activeElement!);
          event.preventDefault();
        };
        document.addEventListener('keydown', trap);

        await type(wrapper, 'Choice 3');
        expect(await press(input(wrapper), 'Tab')).toBe(true);
        expect(control.value).toBe(3);
        expectClosedForTab(wrapper);

        await openMenu(wrapper);
        expect(await press(focusOption('Choice 2'), 'Tab')).toBe(true);
        expect(control.value).toBe(2);
        expectClosedForTab(wrapper);

        expect(seen).toEqual([input(wrapper), input(wrapper)]);
        document.removeEventListener('keydown', trap);
        wrapper.unmount();
      });

      it('finds the clear button out of the tab order until the menu has closed', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountField({ control, choices: ALL_CHOICES });
        await flushPromises();
        const clear = () => wrapper.find('.df-clear-button').element as HTMLButtonElement;
        expect(clear().tabIndex).toBe(0);

        await type(wrapper, 'Choice 3');
        expect(clear().tabIndex).toBe(-1);
        // the browser moves the focus after the re-render that follows the key
        const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
        input(wrapper).dispatchEvent(event);
        await nextTick();
        expect(input(wrapper).getAttribute('aria-expanded')).toBe('false');
        expect(clear().tabIndex).toBe(-1);

        await new Promise((resolve) => setTimeout(resolve));
        await nextTick();
        expect(clear().tabIndex).toBe(0);
        wrapper.unmount();
      });
    });
  });

  /**
   * An arrow key that opens the menu has Vuetify focus an option once the menu has entered (the landing). The menu's
   * transition runs here: it enters after two animation frames, which the tests run with runFrames(). Until then the
   * menu is hidden, and, as in a browser, its options take no focus.
   */
  describe('keys pressed while the menu opens on an arrow key', () => {
    let frames: FrameRequestCallback[];
    const scrollIntoView = Element.prototype.scrollIntoView;
    const focus = HTMLElement.prototype.focus;
    beforeEach(() => {
      frames = [];
      vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
      // jsdom has no layout; Vuetify's list scrolls a focused option into view
      Element.prototype.scrollIntoView = () => {};
      HTMLElement.prototype.focus = function focusShown(this: HTMLElement, options?: FocusOptions) {
        if (this.closest('[style*="visibility: hidden"]')) return;
        focus.call(this, options);
      };
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      Element.prototype.scrollIntoView = scrollIntoView;
      HTMLElement.prototype.focus = focus;
    });

    // runs the pending animation frames, and the frames they request, until none is left: the menu enters
    async function runFrames() {
      while (frames.length) {
        frames.splice(0).forEach((callback) => callback(0));
        await flushPromises();
      }
    }

    const mountOpening = (props: Record<string, any>) =>
      mount(DfSelect, {
        props: { label: 'Select', ...props },
        attachTo: document.body,
        global: { stubs: { transition: false } },
      });
    type Wrapper = ReturnType<typeof mountOpening>;
    const input = (wrapper: Wrapper) => wrapper.find(SEARCH_INPUT).element as HTMLInputElement;
    const expanded = (wrapper: Wrapper) => input(wrapper).getAttribute('aria-expanded');
    const focusedText = () => document.activeElement?.textContent?.trim();

    // the key events of the user, dispatched by press()
    const pressed = new WeakSet<Event>();
    // presses `key` on `target`; returns the event
    async function press(target: Element, key: string, init: KeyboardEventInit = {}) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      pressed.add(event);
      target.dispatchEvent(event);
      await flushPromises();
      return event;
    }

    // the keys the select sends itself from now on: key and the text of the element it is sent to ('' for the input)
    function recordSentKeys(): { key: string; on: string | undefined }[] {
      const sent: { key: string; on: string | undefined }[] = [];
      const listener = (event: KeyboardEvent) => {
        if (!pressed.has(event)) sent.push({ key: event.key, on: (event.target as Element).textContent?.trim() });
      };
      document.addEventListener('keydown', listener, true);
      onTestFinished(() => document.removeEventListener('keydown', listener, true));
      return sent;
    }

    async function openWithArrow(wrapper: Wrapper) {
      input(wrapper).focus();
      await press(input(wrapper), 'ArrowDown');
      expect(expanded(wrapper)).toBe('true');
    }

    it('holds a further arrow key until the menu has entered and sends it on from the option it lands on', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithArrow(wrapper);
      const sent = recordSentKeys();
      const held = await press(input(wrapper), 'ArrowDown');
      expect(held.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(input(wrapper));
      expect(sent).toEqual([]);

      await runFrames();
      expect(sent).toEqual([{ key: 'ArrowDown', on: 'Choice 2' }]);
      expect(control.value).toBe(2);
    });

    it('sends held arrow keys to the input when the menu has no option to land on', async () => {
      const control = new Field<number | null>({ value: null });
      const wrapper = mountOpening({ control, choices: [] });
      await flushPromises();

      await openWithArrow(wrapper);
      const sent = recordSentKeys();
      await press(input(wrapper), 'ArrowUp');
      await press(input(wrapper), 'ArrowUp');
      await runFrames();

      expect(sent).toEqual([
        { key: 'ArrowUp', on: '' },
        { key: 'ArrowUp', on: '' },
      ]);
    });

    it('Enter after held arrow keys picks the option they reach and closes the menu', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithArrow(wrapper);
      await press(input(wrapper), 'ArrowDown');
      const enter = await press(input(wrapper), 'Enter');
      await runFrames();

      expect(enter.defaultPrevented).toBe(true);
      expect(control.value).toBe(3);
      expect(expanded(wrapper)).toBe('false');
      expect(document.activeElement).toBe(input(wrapper));
    });

    it('Tab after held arrow keys adds the option they reach and leaves the focus to the browser', async () => {
      const control = new Field<number[]>({ value: [1] });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES, multiple: true });
      await flushPromises();

      await openWithArrow(wrapper);
      await press(input(wrapper), 'ArrowDown');
      const tab = await press(input(wrapper), 'Tab');
      await runFrames();

      expect(tab.defaultPrevented).toBe(false);
      expect(control.value).toEqual([1, 2]);
      expect(expanded(wrapper)).toBe('false');
      expect(document.activeElement).toBe(input(wrapper));
    });

    it.each([
      ['Enter', false],
      ['Tab', false],
      ['Enter', true],
      ['Tab', true],
    ])('%s right after the opening arrow key acts on the option it lands on (multiple: %s)', async (key, multiple) => {
      const control = new Field<any>({ value: multiple ? [3] : 3 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES, multiple });
      await flushPromises();

      await openWithArrow(wrapper);
      await press(input(wrapper), key);
      // Enter toggles the chosen option of a multiple select off, as it does once the menu shows
      expect(control.value).toEqual(multiple ? (key === 'Enter' ? [] : [3]) : 3);
      await runFrames();
      expect(expanded(wrapper)).toBe(multiple && key === 'Enter' ? 'true' : 'false');
      if (multiple && key === 'Enter') expect(focusedText()).toBe('Choice 3');
    });

    it('without a chosen option, ArrowUp lands on the last option; held arrows go on past the list ends', async () => {
      const control = new Field<number | null>({ value: null });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      input(wrapper).focus();
      await press(input(wrapper), 'ArrowUp');
      await press(input(wrapper), 'ArrowUp');
      await press(input(wrapper), 'Enter');
      expect(control.value).toBe(3);

      await press(input(wrapper), 'ArrowDown');
      await press(input(wrapper), 'ArrowDown');
      await press(input(wrapper), 'ArrowDown');
      await press(input(wrapper), 'Enter');
      // the chosen option 3, then 4, then past the end to 1
      expect(control.value).toBe(1);
      await runFrames();
    });

    it('arrow keys after an Enter in a multiple select move on from the option it toggled', async () => {
      const control = new Field<number[]>({ value: [1] });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES, multiple: true });
      await flushPromises();

      await openWithArrow(wrapper);
      await press(input(wrapper), 'ArrowDown');
      await press(input(wrapper), 'Enter');
      await press(input(wrapper), 'ArrowDown');
      await press(input(wrapper), 'Enter');
      expect(control.value).toEqual([1, 2, 3]);
      const sent = recordSentKeys();
      await press(input(wrapper), 'ArrowDown');
      await runFrames();
      expect(sent).toEqual([{ key: 'ArrowDown', on: 'Choice 3' }]);
    });

    it('Enter in a multiple select keeps the focus on the option it toggled once the menu has entered', async () => {
      const control = new Field<number[]>({ value: [1] });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES, multiple: true });
      await flushPromises();

      await openWithArrow(wrapper);
      await press(input(wrapper), 'ArrowDown');
      await press(input(wrapper), 'Enter');
      await runFrames();

      expect(control.value).toEqual([1, 2]);
      expect(expanded(wrapper)).toBe('true');
      expect(focusedText()).toBe('Choice 2');
    });

    it('text typed before the menu has entered keeps the focus in the input', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithArrow(wrapper);
      await press(input(wrapper), 'C');
      input(wrapper).value = 'C';
      await wrapper.find(SEARCH_INPUT).trigger('input');
      await flushPromises();
      await runFrames();

      expect(document.activeElement).toBe(input(wrapper));
      expect(expanded(wrapper)).toBe('true');
      expect(input(wrapper).value).toBe('C');
    });

    it('without a key before the menu has entered, the focus lands on the chosen option', async () => {
      const control = new Field<number | null>({ value: 3 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithArrow(wrapper);
      await press(input(wrapper), 'Shift');
      await runFrames();

      expect(focusedText()).toBe('Choice 3');
    });

    it('Escape drops the held arrow keys', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithArrow(wrapper);
      const sent = recordSentKeys();
      await press(input(wrapper), 'ArrowDown');
      await press(input(wrapper), 'Escape');
      await runFrames();

      expect(expanded(wrapper)).toBe('false');
      expect(sent).toEqual([]);
      expect(document.activeElement).toBe(input(wrapper));
    });

    it('unmounting drops the held arrow keys', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithArrow(wrapper);
      const sent = recordSentKeys();
      await press(input(wrapper), 'ArrowDown');
      wrapper.unmount();
      await runFrames();

      expect(sent).toEqual([]);
    });

    async function openWithClick(wrapper: Wrapper) {
      input(wrapper).focus();
      await wrapper.find('.v-field').trigger('mousedown');
      await flushPromises();
      expect(expanded(wrapper)).toBe('true');
    }

    it('holds an arrow key on a hidden click-opened menu and sends it to the input once it has entered', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithClick(wrapper);
      const sent = recordSentKeys();
      const arrow = await press(input(wrapper), 'ArrowDown');
      expect(arrow.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(input(wrapper));
      expect(sent).toEqual([]);

      await runFrames();
      expect(sent).toEqual([{ key: 'ArrowDown', on: '' }]);
      expect(focusedText()).toBe('Choice 3');
    });

    it('an arrow key on a shown menu opened by a click is not held', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithClick(wrapper);
      await runFrames();
      const sent = recordSentKeys();
      const arrow = await press(input(wrapper), 'ArrowDown');

      expect(arrow.defaultPrevented).toBe(true);
      expect(focusedText()).toBe('Choice 3');
      expect(sent).toEqual([]);
    });

    it('Enter after arrow keys held on a click-opened menu picks the option they reach from the choice', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithClick(wrapper);
      await press(input(wrapper), 'ArrowDown');
      await press(input(wrapper), 'ArrowDown');
      const enter = await press(input(wrapper), 'Enter');
      await runFrames();

      expect(enter.defaultPrevented).toBe(true);
      expect(control.value).toBe(4);
      expect(expanded(wrapper)).toBe('false');
    });

    it('Tab after arrow keys held on a click-opened menu without a chosen option: the first key lands', async () => {
      const control = new Field<number | null>({ value: null });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithClick(wrapper);
      await press(input(wrapper), 'ArrowUp');
      await press(input(wrapper), 'ArrowUp');
      await press(input(wrapper), 'Tab');
      await runFrames();

      expect(control.value).toBe(3);
      expect(expanded(wrapper)).toBe('false');
    });

    it('Tab or Enter on a menu opened by a click without held arrow keys is left to the menu keys', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithClick(wrapper);
      const enter = await press(input(wrapper), 'Enter');
      await runFrames();

      expect(enter.defaultPrevented).toBe(true);
      expect(control.value).toBe(2);
    });

    it('arrow keys on a click-opened menu move on from the option Enter toggles in a multiple select', async () => {
      const control = new Field<number[]>({ value: [1] });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES, multiple: true });
      await flushPromises();

      await openWithClick(wrapper);
      await press(input(wrapper), 'ArrowDown');
      await press(input(wrapper), 'Enter');
      expect(control.value).toEqual([1, 2]);
      const sent = recordSentKeys();
      await press(input(wrapper), 'ArrowDown');
      expect(sent).toEqual([]);
      await runFrames();

      expect(sent).toEqual([{ key: 'ArrowDown', on: 'Choice 2' }]);
      expect(expanded(wrapper)).toBe('true');
    });

    it('holds End after an arrow key held on a click-opened menu and sends it from the option it reaches', async () => {
      const control = new Field<number | null>({ value: 2 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithClick(wrapper);
      const sent = recordSentKeys();
      await press(input(wrapper), 'ArrowDown');
      const end = await press(input(wrapper), 'End');
      expect(end.defaultPrevented).toBe(true);
      expect(sent).toEqual([]);

      await runFrames();
      expect(sent).toEqual([
        { key: 'ArrowDown', on: '' },
        { key: 'End', on: 'Choice 3' },
      ]);
    });

    it.each(['ArrowLeft', 'ArrowRight', 'Delete'])(
      'drops %s after an arrow key held on a click-opened menu and keeps the arrow key held',
      async (key) => {
        const control = new Field<number[]>({ value: [1, 2] });
        const wrapper = mountOpening({ control, choices: ALL_CHOICES, multiple: true });
        await flushPromises();

        await openWithClick(wrapper);
        const sent = recordSentKeys();
        await press(input(wrapper), 'ArrowDown');
        const dropped = await press(input(wrapper), key);
        expect(dropped.defaultPrevented).toBe(true);
        await runFrames();

        expect(sent).toEqual([{ key: 'ArrowDown', on: '' }]);
        expect(control.value).toEqual([1, 2]);
      },
    );

    it('Tab after Home held on a click-opened menu adds the first option', async () => {
      const control = new Field<number[]>({ value: [3] });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES, multiple: true });
      await flushPromises();

      await openWithClick(wrapper);
      await press(input(wrapper), 'ArrowDown');
      await press(input(wrapper), 'Home');
      await press(input(wrapper), 'Tab');
      await runFrames();

      expect(control.value).toEqual([3, 1]);
      expect(expanded(wrapper)).toBe('false');
    });

    it('holds Home pressed before the landing and sends it from the option the menu lands on', async () => {
      const control = new Field<number | null>({ value: 3 });
      const wrapper = mountOpening({ control, choices: ALL_CHOICES });
      await flushPromises();

      await openWithArrow(wrapper);
      const sent = recordSentKeys();
      const home = await press(input(wrapper), 'Home');
      expect(home.defaultPrevented).toBe(true);
      await runFrames();

      expect(sent).toEqual([{ key: 'Home', on: 'Choice 3' }]);
    });

    describe.each(['at once', 'next macrotask', 'delayed', 'rejected'] as const)(
      'with fetchChoices answered %s',
      (timing) => {
        const DELAYED_MS = 400;
        beforeEach(() => {
          vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        });
        afterEach(() => {
          vi.useRealTimers();
        });

        function fetchChoices() {
          return vi.fn((query?: any, idValue?: any): Promise<SelectChoice[]> => {
            if (timing === 'rejected') return Promise.reject(new Error('server unavailable'));
            const ids = idValue == null ? null : Array.isArray(idValue) ? idValue : [idValue];
            const result = ALL_CHOICES.filter((choice) => (ids ? ids.includes(choice.id) : true));
            if (timing === 'at once') return Promise.resolve(result);
            return new Promise((resolve) => {
              setTimeout(() => resolve(result), timing === 'delayed' ? DELAYED_MS : 0);
            });
          });
        }

        it('a held arrow key is sent once, from where the focus lands', async () => {
          const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
          onTestFinished(() => consoleError.mockRestore());
          const control = new Field<number | null>({ value: null });
          const wrapper = mountOpening({ control, fetchChoices: fetchChoices() });
          await flushPromises();
          await vi.advanceTimersByTimeAsync(DELAYED_MS);

          await openWithArrow(wrapper);
          const sent = recordSentKeys();
          await press(input(wrapper), 'ArrowDown');
          expect(sent).toEqual([]);
          await runFrames();
          await vi.advanceTimersByTimeAsync(DELAYED_MS);
          await flushPromises();

          // the focus lands on the first choice, or stays in the input without choices
          const landedOn = timing === 'rejected' ? '' : 'Choice 1';
          expect(sent).toEqual([{ key: 'ArrowDown', on: landedOn }]);
          expect(control.value).toBeNull();
        });
      },
    );
  });

  describe('with a disabled control', () => {
    it('selects no default while disabled nor once enabled', async () => {
      const control = new Field<number | null>({ value: null, access: 'disabled' });
      mountSelect({ control, choices: ALL_CHOICES, allowNull: false });

      await flushPromises();
      expect(control.value).toBeNull();
      expect(control.isChanged).toBe(false);

      control.access = 'editable';
      await flushPromises();
      expect(control.value).toBeNull();
      expect(control.isChanged).toBe(false);
    });

    it('keeps ids that are not among the choices', async () => {
      const control = new Field<number[] | null>({ value: [2, 99], access: 'disabled' });
      mountSelect({ control, multiple: true, choices: ALL_CHOICES });

      await flushPromises();
      expect(control.value).toEqual([2, 99]);
    });

    it('selects no default inside a disabled container', async () => {
      const control = new Field<number | null>({ value: null });
      const form = new Group({ choice: control }, { access: 'disabled' });
      mountSelect({ control, choices: ALL_CHOICES, allowNull: false });

      await flushPromises();
      expect(control.value).toBeNull();
      expect(form.isChanged).toBe(false);
    });
  });

  describe('with v-model', () => {
    /**
     * Mounts the select under a parent that binds it with v-model. The parent stops taking values after
     * MAX_UPDATES, so a select and a parent that keep swapping values end the test instead of hanging it.
     */
    const MAX_UPDATES = 10;
    const mountWithVModel = (initial: any, props: Record<string, any>) => {
      const model = ref<any>(initial);
      const updates: any[] = [];
      const Parent = defineComponent({
        setup: () => () =>
          h(DfSelect, {
            label: 'Select',
            ...props,
            modelValue: model.value,
            'onUpdate:modelValue': (value: any) => {
              updates.push(value);
              if (updates.length <= MAX_UPDATES) model.value = value;
            },
          }),
      });
      const wrapper = mount(Parent);
      return { wrapper, model, updates };
    };

    it.each([
      { multiple: true, initial: [1], picked: [1, 2] },
      { multiple: false, initial: 1, picked: 2 },
    ])('keeps a selection the parent passes back (multiple: $multiple)', async ({ multiple, initial, picked }) => {
      const { wrapper, model, updates } = mountWithVModel(initial, { multiple, choices: ALL_CHOICES });
      await flushPromises();
      updates.length = 0;

      wrapper.findComponent(VAutocomplete).vm.$emit('update:modelValue', picked);
      await flushPromises();

      expect(model.value).toEqual(picked);
      expect(updates.every((value) => JSON.stringify(value) === JSON.stringify(picked))).toBe(true);
    });
  });

  describe('with a control that does not take a write verbatim', () => {
    it('shows the value the control holds', async () => {
      const control = new Field<number[] | null>({ value: [1] });
      control.registerAction(
        new ValueChangedAction<number[] | null>((field, supr, newValue, oldValue) => {
          const withoutFour = (newValue ?? []).filter((id) => id !== 4);
          if (withoutFour.length !== (newValue ?? []).length) field.value = withoutFour;
          return supr(field, newValue, oldValue);
        }),
      );
      const wrapper = mountSelect({ control, multiple: true, choices: ALL_CHOICES });
      await flushPromises();

      wrapper.findComponent(VAutocomplete).vm.$emit('update:modelValue', [1, 4]);
      await flushPromises();

      expect(control.value).toEqual([1]);
      expect(wrapper.findComponent(VAutocomplete).props('modelValue')).toEqual([1]);
    });
  });

  describe('accessibility', () => {
    const ICON_CHOICES: SelectChoice[] = [1, 2, 3].map((id) => ({ id, text: `Choice ${id}`, icon: 'mdi-account' }));

    it('labels each chip close button with the chip text', async () => {
      const wrapper = mountSelect({ control: new Field({ value: [1, 2] }), multiple: true, choices: ALL_CHOICES });
      await flushPromises();

      expect(closeLabels(wrapper)).toEqual(['Remove Choice 1', 'Remove Choice 2']);
    });

    it.each(['Enter', ' '])('removes a chip with %j on its close button and focuses the next one', async (key) => {
      const control = new Field<number[] | null>({ value: [1, 2, 3] });
      const wrapper = mountAttached({ control, multiple: true, choices: ALL_CHOICES });
      await flushPromises();

      const button = wrapper.findAll('.v-chip__close')[1];
      (button.element as HTMLElement).focus();
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      button.element.dispatchEvent(event);
      await flushPromises();

      expect(event.defaultPrevented).toBe(true);
      expect(control.value).toEqual([1, 3]);
      expect(wrapper.findComponent(VAutocomplete).props('menu')).toBe(false);
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove Choice 3');
    });

    it('removes no chip on a repeated Space keydown and keeps it from the autocomplete', async () => {
      const control = new Field<number[] | null>({ value: [1, 2, 3] });
      const wrapper = mountSelect({ control, multiple: true, choices: ALL_CHOICES });
      await flushPromises();
      const onParentKeydown = vi.fn();
      wrapper.find('.v-chip').element.addEventListener('keydown', onParentKeydown);

      const event = new KeyboardEvent('keydown', { key: ' ', repeat: true, bubbles: true, cancelable: true });
      wrapper.find('.v-chip__close').element.dispatchEvent(event);
      await flushPromises();

      expect(event.defaultPrevented).toBe(true);
      expect(onParentKeydown).not.toHaveBeenCalled();
      expect(control.value).toEqual([1, 2, 3]);
    });

    it('labels a close button with a choice text holding a placeholder as it is', async () => {
      const choices: SelectChoice[] = [
        { id: 1, text: 'Size {0}' },
        { id: 2, text: 'Size {choice}' },
      ];
      const wrapper = mountSelect({ control: new Field({ value: [1, 2] }), multiple: true, choices });
      await flushPromises();

      expect(closeLabels(wrapper)).toEqual(['Remove Size {0}', 'Remove Size {choice}']);
    });

    it('removes a chip on a click on its close button', async () => {
      const control = new Field<number[] | null>({ value: [1, 2] });
      const wrapper = mountSelect({ control, multiple: true, choices: ALL_CHOICES });
      await flushPromises();

      await wrapper.find('.v-chip__close').trigger('click');
      await flushPromises();

      expect(control.value).toEqual([2]);
      expect(wrapper.findAll('.v-chip')).toHaveLength(1);
    });

    it('focuses the input once no closable chip remains', async () => {
      const control = new Field<number[] | null>({ value: [1, 2] });
      const wrapper = mountAttached({ control, multiple: true, allowNull: false, choices: ALL_CHOICES });
      await flushPromises();

      wrapper
        .find('.v-chip__close')
        .element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await flushPromises();

      expect(control.value).toEqual([2]);
      expect(document.activeElement).toBe(wrapper.find(SEARCH_INPUT).element);
    });

    it('leaves other keys on a chip to the autocomplete', async () => {
      const control = new Field<number[] | null>({ value: [1, 2] });
      const wrapper = mountSelect({ control, multiple: true, choices: ALL_CHOICES });
      await flushPromises();

      const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
      wrapper.find('.v-chip__close').element.dispatchEvent(event);
      await flushPromises();

      expect(event.defaultPrevented).toBe(false);
      expect(control.value).toEqual([1, 2]);
    });

    it('hides choice icons in chips and options from assistive technology', async () => {
      const wrapper = mountAttached({ control: new Field({ value: [1] }), multiple: true, choices: ICON_CHOICES });
      await flushPromises();

      const chipIcons = wrapper.findAll('.v-chip .cached-icon-wrapper');
      expect(chipIcons).toHaveLength(1);
      expect(chipIcons[0].attributes('aria-hidden')).toBe('true');

      await wrapper.find('.v-field').trigger('mousedown');
      await flushPromises();
      const optionIcons = document.querySelectorAll('.v-overlay-container .v-list-item .cached-icon-wrapper');
      expect(optionIcons).toHaveLength(ICON_CHOICES.length);
      optionIcons.forEach((icon) => expect(icon.getAttribute('aria-hidden')).toBe('true'));
    });

    it.each(['', '  '])('gives a blank id outside the choices no choice and keeps it (%j)', async (blank) => {
      const control = new Field<any>({ value: blank });
      const onDisplay = vi.fn();
      const wrapper = mountSelect({ control, choices: ALL_CHOICES, 'onUpdate:modelValueDisplay': onDisplay });
      await flushPromises();

      expect(itemTitles(wrapper)).toEqual(ALL_CHOICES.map((choice) => choice.text));
      expect(wrapper.findAll('.v-chip')).toHaveLength(0);
      expect(onDisplay).toHaveBeenLastCalledWith([]);
      expect(control.value).toBe(blank);
    });

    it('keeps a blank id of a multiple value through chip removal and selection', async () => {
      const control = new Field<any>({ value: [1, ''] });
      const wrapper = mountSelect({ control, multiple: true, choices: ALL_CHOICES });
      await flushPromises();
      expect(chipTexts(wrapper)).toEqual(['Choice 1']);

      await wrapper.find('.v-chip__close').trigger('click');
      await flushPromises();
      expect(control.value).toEqual(['']);

      wrapper.findComponent(VAutocomplete).vm.$emit('update:modelValue', [2]);
      await flushPromises();
      expect(control.value).toEqual([2, '']);
    });

    it('names the progress bar shown while choices are fetched', async () => {
      const { fetchChoices, release } = deferredFetchChoices();
      const wrapper = mountSelect({ control: new Field({ value: 2 }), fetchChoices });
      await flushPromises();

      const bar = wrapper.find('.v-field__loader [role="progressbar"]');
      expect(bar.attributes('aria-label')).toBe('Loading');
      expect(bar.attributes('aria-hidden')).toBe('false');
      await release();
    });
  });

  describe('search states', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const openMenu = async (wrapper: ReturnType<typeof mountSelect>) => {
      await wrapper.find('.v-field').trigger('mousedown');
      await flushPromises();
    };
    const search = async (wrapper: ReturnType<typeof mountSelect>, query: string) => {
      wrapper.findComponent(VAutocomplete).vm.$emit('update:search', query);
      await nextTick();
    };
    const options = () => Array.from(document.querySelectorAll('.v-overlay-container [role="option"]'));
    const noData = () => document.querySelector('.v-overlay-container .df-select-no-data');
    const useFakeTimeouts = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    describe('choice text as content', () => {
      it('renders HTML in the option and the chip, and names the option by its text', async () => {
        const choices: SelectChoice[] = [
          { id: 1, text: new HtmlString('Lesce<br>Train') },
          { id: 2, text: 'Kranj' },
        ];
        const wrapper = mountAttached({ control: new Field({ value: 1 }), choices });
        await flushPromises();

        expect(wrapper.find('.v-chip br').exists()).toBe(true);
        expect(itemTitles(wrapper)).toEqual(['Lesce Train', 'Kranj']);

        await openMenu(wrapper);
        const [lesce, kranj] = options();
        expect(lesce.querySelector('br')).not.toBeNull();
        expect(lesce.getAttribute('aria-label')).toBe('Lesce Train');
        expect(kranj.hasAttribute('aria-label')).toBe(false);
        expect(kranj.textContent).toContain('Kranj');
      });

      it('names an option with markdown by its rendered text', async () => {
        const choices: SelectChoice[] = [{ id: 1, text: new MdString('**Koper**  \nTrain and Bus') }];
        const wrapper = mountAttached({ control: new Field({ value: null }), choices });
        await flushPromises();

        await openMenu(wrapper);
        const [koper] = options();
        expect(koper.querySelector('strong')?.textContent).toBe('Koper');
        expect(koper.getAttribute('aria-label')).toBe('Koper Train and Bus');
      });

      it('takes the rendered text of markdown for the title and the chip close button', async () => {
        const choices: SelectChoice[] = [
          { id: 1, text: new MdString('**Koper**  \nTrain and Bus') },
          { id: 2, text: 'Kranj' },
        ];
        const wrapper = mountSelect({ control: new Field({ value: [1, 2] }), multiple: true, choices });
        await flushPromises();

        expect(itemTitles(wrapper)).toEqual(['Koper Train and Bus', 'Kranj']);
        expect(closeLabels(wrapper)).toEqual(['Remove Koper Train and Bus', 'Remove Kranj']);
      });

      it('reads a function text on every render', async () => {
        const locale = ref('en');
        const choices: SelectChoice[] = [
          { id: 1, text: () => new HtmlString(locale.value === 'en' ? 'Train' : 'Vlak') },
          { id: 2, text: () => (locale.value === 'en' ? 'Bus' : 'Avtobus') },
        ];
        const wrapper = mountSelect({ control: new Field({ value: [1, 2] }), multiple: true, choices });
        await flushPromises();
        expect(chipTexts(wrapper)).toEqual(['Train', 'Bus']);

        locale.value = 'sl';
        await flushPromises();

        expect(chipTexts(wrapper)).toEqual(['Vlak', 'Avtobus']);
        expect(itemTitles(wrapper)).toEqual(['Vlak', 'Avtobus']);
        expect(closeLabels(wrapper)).toEqual(['Remove Vlak', 'Remove Avtobus']);
      });

      it('shows any other value as its string, and emits the choices as given', async () => {
        const html = new HtmlString('<b>Two</b>');
        const choices: SelectChoice[] = [
          { id: 1, text: 5 },
          { id: 2, text: html },
        ];
        const onDisplay = vi.fn();
        const wrapper = mountSelect({
          control: new Field({ value: [1, 2] }),
          multiple: true,
          choices,
          'onUpdate:modelValueDisplay': onDisplay,
        });
        await flushPromises();

        expect(chipTexts(wrapper)).toEqual(['5', 'Two']);
        expect(itemTitles(wrapper)).toEqual(['5', 'Two']);
        const display = onDisplay.mock.lastCall![0] as SelectChoice[];
        expect(display.map((choice) => choice.text)).toEqual([5, html]);
        expect(display[1].text).toBe(html);
      });
    });

    describe('noDataText', () => {
      it('shows it in a menu without choices, as an item that is not an option', async () => {
        const wrapper = mountAttached({
          control: new Field({ value: null }),
          fetchChoices: vi.fn(async () => []),
          noDataText: 'No stops found.',
        });
        await flushPromises();

        await openMenu(wrapper);
        expect(noData()?.textContent).toBe('No stops found.');
        expect(noData()?.getAttribute('role')).toBe('listitem');
        expect(noData()?.closest('.v-list')?.getAttribute('role')).toBe('list');
        expect(options()).toHaveLength(0);
      });

      it('gives an empty menu list no aria-multiselectable, and a multiple listbox aria-multiselectable', async () => {
        const empty = mountAttached({ control: new Field({ value: null }), choices: [] });
        await flushPromises();
        await openMenu(empty);
        expect(noData()?.closest('.v-list')?.hasAttribute('aria-multiselectable')).toBe(false);
        empty.unmount();

        const multiple = mountAttached({ control: new Field({ value: [] }), choices: ALL_CHOICES, multiple: true });
        await flushPromises();
        await openMenu(multiple);
        const list = document.querySelector('.v-overlay-container .v-list[role="listbox"]');
        expect(list?.getAttribute('aria-multiselectable')).toBe('true');
      });

      it('defaults to the translatable NoChoices', async () => {
        const wrapper = mountAttached({ control: new Field({ value: null }), choices: [] });
        await flushPromises();

        await openMenu(wrapper);
        expect(noData()?.textContent).toBe('No choices');
      });

      it('shows Loading in its place while a fetch is in flight', async () => {
        const { fetchChoices, release } = deferredFetchChoices([]);
        const wrapper = mountAttached({ control: new Field({ value: null }), fetchChoices });

        await openMenu(wrapper);
        expect(noData()?.textContent).toBe('Loading');

        await release();
        expect(noData()?.textContent).toBe('No choices');
      });
    });

    describe('opening the menu', () => {
      const optionTexts = () => options().map((option) => option.textContent?.trim());

      it('shows the unfiltered choices of an empty multiple value without typing', async () => {
        const { fetchChoices, release } = deferredFetchChoices();
        const wrapper = mountAttached({ control: new Field({ value: [] }), fetchChoices, multiple: true });
        await release();

        await openMenu(wrapper);
        await release();
        expect(optionTexts()).toEqual(['Choice 1', 'Choice 2', 'Choice 3']);
        expect(fetchChoices).not.toHaveBeenCalledWith(undefined, []);
        wrapper.unmount();
      });

      it.each([
        ['single', 4, false],
        ['multiple', [4], true],
      ])('shows the unfiltered choices after the chosen one of a %s value', async (_, value, multiple) => {
        const { fetchChoices, release } = deferredFetchChoices();
        const wrapper = mountAttached({ control: new Field({ value }), fetchChoices, multiple });
        await release();
        expect(itemTitles(wrapper)).toEqual(['Choice 4']);

        await openMenu(wrapper);
        await release();
        expect(optionTexts()).toEqual(['Choice 4', 'Choice 1', 'Choice 2', 'Choice 3']);
        wrapper.unmount();
      });

      it('keeps the order of the options loaded again for a changed value', async () => {
        const { fetchChoices, release } = deferredFetchChoices();
        const control = new Field<number | null>({ value: 2 });
        const wrapper = mountAttached({ control, fetchChoices });
        await release();
        await openMenu(wrapper);
        await release();
        expect(optionTexts()).toEqual(['Choice 1', 'Choice 2', 'Choice 3']);

        wrapper.findComponent(VAutocomplete).vm.$emit('update:modelValue', 3);
        wrapper.findComponent(VAutocomplete).vm.$emit('update:menu', false);
        await flushPromises();
        expect(control.value).toBe(3);
        await openMenu(wrapper);
        expect(optionTexts()).toEqual(['Choice 1', 'Choice 2', 'Choice 3']);
        await release();
        expect(optionTexts()).toEqual(['Choice 1', 'Choice 2', 'Choice 3']);
        wrapper.unmount();
      });

      it('loads the choices again on every opening', async () => {
        const available = ALL_CHOICES.slice(0, 2);
        const { fetchChoices, release } = deferredFetchChoices(available);
        const wrapper = mountAttached({ control: new Field({ value: null }), fetchChoices });
        await release();
        await openMenu(wrapper);
        await release();
        expect(optionTexts()).toEqual(['Choice 1', 'Choice 2']);

        wrapper.findComponent(VAutocomplete).vm.$emit('update:menu', false);
        await flushPromises();
        available.push(ALL_CHOICES[2]);
        await openMenu(wrapper);
        await release();
        expect(optionTexts()).toEqual(['Choice 1', 'Choice 2', 'Choice 3']);
        wrapper.unmount();
      });

      it('loads nothing again when the arriving choices open the menu of a focused field', async () => {
        const { fetchChoices, release } = deferredFetchChoices();
        const wrapper = mountAttached({ control: new Field({ value: [] }), fetchChoices, multiple: true });
        const input = wrapper.find(SEARCH_INPUT).element as HTMLInputElement;
        input.focus();
        await flushPromises();
        expect(input.getAttribute('aria-expanded')).toBe('false');

        await release();
        expect(input.getAttribute('aria-expanded')).toBe('true');
        expect(optionTexts()).toEqual(['Choice 1', 'Choice 2', 'Choice 3']);
        expect(fetchChoices).toHaveBeenCalledOnce();
        wrapper.unmount();
      });

      it('fetches nothing for an empty search text shorter than minQueryLength', async () => {
        const fetchChoices = vi.fn(async () => ALL_CHOICES);
        const control = new Field({ value: [] });
        const wrapper = mountAttached({ control, fetchChoices, multiple: true, minQueryLength: 2 });
        await flushPromises();

        await openMenu(wrapper);
        expect(fetchChoices).not.toHaveBeenCalled();
        expect(noData()?.textContent).toBe('Type at least 2 characters');
        wrapper.unmount();
      });

      it('waits for fetchDebounce with a search text typed as the menu opens', async () => {
        const fetchChoices = vi.fn(async () => ALL_CHOICES);
        const wrapper = mountAttached({ control: new Field({ value: null }), fetchChoices, fetchDebounce: 300 });
        await flushPromises();
        fetchChoices.mockClear();

        useFakeTimeouts();
        await search(wrapper, 'Ch');
        await openMenu(wrapper);
        expect(fetchChoices).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(300);
        expect(fetchChoices).toHaveBeenCalledExactlyOnceWith('Ch', undefined);
        wrapper.unmount();
      });
    });

    describe('minQueryLength', () => {
      it('skips the load for an empty query and shows minQueryText', async () => {
        const fetchChoices = vi.fn(async () => ALL_CHOICES);
        const wrapper = mountAttached({ control: new Field({ value: null }), fetchChoices, minQueryLength: 2 });
        await flushPromises();
        expect(fetchChoices).not.toHaveBeenCalled();

        await openMenu(wrapper);
        expect(noData()?.textContent).toBe('Type at least 2 characters');

        await wrapper.setProps({ minQueryText: 'Type two letters.' });
        await flushPromises();
        expect(noData()?.textContent).toBe('Type two letters.');
      });

      it('fetches a query once it is long enough, and drops its choices for a shorter one', async () => {
        const { fetchChoices, release } = deferredFetchChoices();
        const wrapper = mountSelect({ control: new Field({ value: null }), fetchChoices, minQueryLength: 2 });

        await search(wrapper, 'C');
        expect(fetchChoices).not.toHaveBeenCalled();

        await search(wrapper, 'Ch');
        expect(fetchChoices).toHaveBeenCalledExactlyOnceWith('Ch', undefined);
        await release();
        expect(itemTitles(wrapper)).toEqual(['Choice 1', 'Choice 2', 'Choice 3']);

        await search(wrapper, 'C');
        expect(itemTitles(wrapper)).toEqual([]);
        expect(fetchChoices).toHaveBeenCalledTimes(1);
      });

      it('keeps the choices of the value for a short query', async () => {
        const { fetchChoices, release } = deferredFetchChoices();
        const control = new Field<number | null>({ value: 2 });
        const wrapper = mountSelect({ control, fetchChoices, minQueryLength: 2 });
        expect(fetchChoices).toHaveBeenCalledWith(undefined, 2);
        await release();

        await search(wrapper, 'Choice');
        await release();
        expect(itemTitles(wrapper)).toEqual(['Choice 1', 'Choice 2', 'Choice 3']);

        await search(wrapper, 'C');
        expect(itemTitles(wrapper)).toEqual(['Choice 2']);
        expect(chipTexts(wrapper)).toEqual(['Choice 2']);
        expect(control.value).toBe(2);
      });

      it('drops the result of a longer query once the query is shorter', async () => {
        const { fetchChoices, release } = deferredFetchChoices();
        const wrapper = mountSelect({ control: new Field({ value: null }), fetchChoices, minQueryLength: 2 });

        await search(wrapper, 'Ch');
        await search(wrapper, 'C');
        await release();

        expect(itemTitles(wrapper)).toEqual([]);
      });

      it('replaces the value with a choice selected from a query', async () => {
        const { fetchChoices, release } = deferredFetchChoices();
        const control = new Field<number | null>({ value: 2 });
        const wrapper = mountSelect({ control, fetchChoices, minQueryLength: 2 });
        await release();
        await search(wrapper, 'Choice');
        await release();

        wrapper.findComponent(VAutocomplete).vm.$emit('update:modelValue', 3);
        await flushPromises();

        expect(control.value).toBe(3);
        expect(chipTexts(wrapper)).toEqual(['Choice 3']);
        expect(fetchChoices).toHaveBeenCalledTimes(2);
      });

      it('keeps only the selected choice once the search text is cleared by a selection', async () => {
        const { fetchChoices, release } = deferredFetchChoices();
        const control = new Field<number | null>({ value: 2 });
        const wrapper = mountSelect({ control, fetchChoices, minQueryLength: 2 });
        await release();
        await search(wrapper, 'Choice');
        await release();

        wrapper.findComponent(VAutocomplete).vm.$emit('update:modelValue', 3);
        await flushPromises();

        expect(control.value).toBe(3);
        expect(itemTitles(wrapper)).toEqual(['Choice 3']);
      });

      it('resolves the value of a taggable select through idValue', async () => {
        const { fetchChoices, release } = deferredFetchChoices();
        const control = new Field<number | null>({ value: 2 });
        const wrapper = mountSelect({ control, fetchChoices, allowTags: true, minQueryLength: 2 });
        expect(fetchChoices).toHaveBeenCalledExactlyOnceWith(undefined, 2);
        await release();

        expect(itemTitles(wrapper, components.VCombobox)).toEqual(['Choice 2']);
        expect(chipTexts(wrapper)).toEqual(['Choice 2']);
        expect(control.value).toBe(2);
      });

      it('applies a changed minQueryLength to the search text as it is', async () => {
        const fetchChoices = vi.fn(async () => ALL_CHOICES);
        const wrapper = mountSelect({ control: new Field({ value: null }), fetchChoices });
        await flushPromises();
        expect(itemTitles(wrapper)).toEqual(ALL_CHOICES.map((choice) => choice.text));

        await wrapper.setProps({ minQueryLength: 2 });
        await flushPromises();
        expect(itemTitles(wrapper)).toEqual([]);
        expect(fetchChoices).toHaveBeenCalledTimes(1);

        await wrapper.setProps({ minQueryLength: 0 });
        await flushPromises();
        expect(fetchChoices).toHaveBeenCalledTimes(2);
        expect(itemTitles(wrapper)).toEqual(ALL_CHOICES.map((choice) => choice.text));
      });

      it('applies to fetchChoices only', async () => {
        const wrapper = mountSelect({ control: new Field({ value: null }), choices: ALL_CHOICES, minQueryLength: 2 });
        await search(wrapper, 'C');

        expect(itemTitles(wrapper)).toEqual(ALL_CHOICES.map((choice) => choice.text));
      });
    });

    describe('a selection that clears the search text', () => {
      // answers an empty or short query at once with no choices, the way an application limits its searches
      const shortQueryFetch = () =>
        vi.fn(async (query?: any, idValue?: any) => {
          if (idValue != null) {
            const ids = Array.isArray(idValue) ? idValue : [idValue];
            return ALL_CHOICES.filter((choice) => ids.includes(choice.id));
          }
          if (!query || query.length < 3) return [];
          return ALL_CHOICES.filter((choice) => choice.text.includes(query));
        });
      const select = async (wrapper: ReturnType<typeof mountSelect>, value: any) => {
        wrapper.findComponent(VAutocomplete).vm.$emit('update:modelValue', value);
        await flushPromises();
      };

      it('shows the chosen choice of a single select', async () => {
        const onDisplay = vi.fn();
        const control = new Field<number | null>({ value: null });
        const wrapper = mountSelect({
          control,
          fetchChoices: shortQueryFetch(),
          'onUpdate:modelValueDisplay': onDisplay,
        });
        await flushPromises();
        await search(wrapper, 'Choice');
        await flushPromises();

        await select(wrapper, 2);

        expect(control.value).toBe(2);
        expect(chipTexts(wrapper)).toEqual(['Choice 2']);
        expect(onDisplay).toHaveBeenLastCalledWith([{ id: 2, text: 'Choice 2' }]);
      });

      it('shows the choice that replaces the value of a single select', async () => {
        const control = new Field<number | null>({ value: 1 });
        const wrapper = mountSelect({ control, fetchChoices: shortQueryFetch() });
        await flushPromises();
        await search(wrapper, 'Choice');
        await flushPromises();

        await select(wrapper, 3);

        expect(control.value).toBe(3);
        expect(chipTexts(wrapper)).toEqual(['Choice 3']);
      });

      it('shows every chosen choice of a multiple select', async () => {
        const control = new Field<number[] | null>({ value: [1] });
        const wrapper = mountSelect({ control, multiple: true, fetchChoices: shortQueryFetch() });
        await flushPromises();
        await search(wrapper, 'Choice');
        await flushPromises();

        await select(wrapper, [1, 3]);

        expect(control.value).toEqual([1, 3]);
        expect(chipTexts(wrapper)).toEqual(['Choice 1', 'Choice 3']);
      });

      it.each([0, 3])(
        'shows the last choice of a multiple select without allowNull that is kept, with minQueryLength %i',
        async (minQueryLength) => {
          const control = new Field<number[] | null>({ value: [1] });
          const wrapper = mountSelect({
            control,
            multiple: true,
            allowNull: false,
            minQueryLength,
            fetchChoices: shortQueryFetch(),
          });
          await flushPromises();
          await search(wrapper, 'Choice');
          await flushPromises();

          await select(wrapper, []);

          expect(control.value).toEqual([1]);
          expect(chipTexts(wrapper)).toEqual(['Choice 1']);
        },
      );

      it('shows the chosen choice when the fetch for the cleared search text answers after the write', async () => {
        const { fetchChoices, release } = deferredFetchChoices();
        const control = new Field<number | null>({ value: null });
        const wrapper = mountSelect({ control, fetchChoices });
        await release();
        await search(wrapper, 'Choice 4');
        await release();

        await select(wrapper, 4);
        expect(control.value).toBe(4);
        await release();

        expect(chipTexts(wrapper)).toEqual(['Choice 4']);
        expect(itemTitles(wrapper)).toEqual(['Choice 4', 'Choice 1', 'Choice 2', 'Choice 3']);
      });
    });

    describe('fetchDebounce', () => {
      it('fetches the last query once it has not changed for fetchDebounce', async () => {
        useFakeTimeouts();
        const fetchChoices = vi.fn(async (query?: string) =>
          ALL_CHOICES.filter((choice) => !query || choice.text.includes(query)),
        );
        const wrapper = mountSelect({ control: new Field({ value: null }), fetchChoices, fetchDebounce: 300 });
        expect(fetchChoices).toHaveBeenCalledExactlyOnceWith(undefined, null);
        fetchChoices.mockClear();

        await search(wrapper, 'C');
        await vi.advanceTimersByTimeAsync(200);
        await search(wrapper, 'Choice 4');
        await vi.advanceTimersByTimeAsync(299);
        expect(fetchChoices).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(1);
        expect(fetchChoices).toHaveBeenCalledExactlyOnceWith('Choice 4', undefined);
        await flushPromises();
        expect(itemTitles(wrapper)).toEqual(['Choice 4']);
      });

      it('resolves the ids of the value at once', async () => {
        useFakeTimeouts();
        const fetchChoices = vi.fn(async () => ALL_CHOICES);
        const control = new Field<number | null>({ value: 2 });
        mountSelect({ control, fetchChoices, fetchDebounce: 300 });
        expect(fetchChoices).toHaveBeenCalledExactlyOnceWith(undefined, 2);
        await flushPromises();
        fetchChoices.mockClear();

        control.value = 4;
        await nextTick();
        expect(fetchChoices).not.toHaveBeenCalled();
        control.value = 9;
        await nextTick();
        expect(fetchChoices).toHaveBeenCalledExactlyOnceWith(undefined, 9);
      });

      it('shows Loading while a fetch waits', async () => {
        const fetchChoices = vi.fn(async () => []);
        const wrapper = mountAttached({ control: new Field({ value: null }), fetchChoices, fetchDebounce: 300 });
        await flushPromises();
        await openMenu(wrapper);
        expect(noData()?.textContent).toBe('No choices');

        useFakeTimeouts();
        await search(wrapper, 'x');
        expect(noData()?.textContent).toBe('Loading');

        await vi.advanceTimersByTimeAsync(300);
        await flushPromises();
        expect(noData()?.textContent).toBe('No choices');
      });

      it('drops a waiting fetch on unmount', async () => {
        useFakeTimeouts();
        const fetchChoices = vi.fn(async () => ALL_CHOICES);
        const wrapper = mountSelect({ control: new Field({ value: null }), fetchChoices, fetchDebounce: 300 });
        fetchChoices.mockClear();

        await search(wrapper, 'Ch');
        wrapper.unmount();
        await vi.advanceTimersByTimeAsync(300);

        expect(fetchChoices).not.toHaveBeenCalled();
      });

      it('drops a waiting fetch once the select is read-only', async () => {
        useFakeTimeouts();
        const fetchChoices = vi.fn(async () => ALL_CHOICES);
        const control = new Field<number | null>({ value: null });
        const wrapper = mountSelect({ control, fetchChoices, fetchDebounce: 300 });
        fetchChoices.mockClear();

        await search(wrapper, 'Ch');
        control.access = 'disabled';
        await nextTick();
        await vi.advanceTimersByTimeAsync(300);

        expect(fetchChoices).not.toHaveBeenCalled();
      });

      it('skips a short query without waiting', async () => {
        useFakeTimeouts();
        const fetchChoices = vi.fn(async () => ALL_CHOICES);
        const wrapper = mountSelect({
          control: new Field({ value: null }),
          fetchChoices,
          fetchDebounce: 300,
          minQueryLength: 2,
        });

        await search(wrapper, 'Ch');
        await search(wrapper, 'C');
        await vi.advanceTimersByTimeAsync(300);

        expect(fetchChoices).not.toHaveBeenCalled();
        expect(itemTitles(wrapper)).toEqual([]);
      });
    });
  });

  /**
   * The user-visible scenarios of a select with fetchChoices under every response timing an application's fetchChoices
   * can have: answered at once (an already resolved promise), on the next macrotask, after longer than the menu's
   * transitions, or rejected. The server answers either an empty query with every choice or, the way an application
   * limits its searches, an empty or short query with no choices.
   */
  describe('fetchChoices response timings', () => {
    const DELAYED_MS = 400;
    type Timing = 'at once' | 'next macrotask' | 'delayed';
    type Server = 'every choice' | 'none for a short query';

    function timedFetchChoices(timing: Timing, server: Server) {
      return vi.fn((query?: any, idValue?: any): Promise<SelectChoice[]> => {
        let result: SelectChoice[];
        if (idValue != null) {
          const ids = Array.isArray(idValue) ? idValue : [idValue];
          result = ALL_CHOICES.filter((choice) => ids.includes(choice.id));
        } else if (server === 'none for a short query' && String(query ?? '').length < 3) {
          result = [];
        } else {
          result = ALL_CHOICES.filter((choice) => !query || choice.text.includes(query));
        }
        if (timing === 'at once') return Promise.resolve(result);
        return new Promise((resolve) => {
          setTimeout(() => resolve(result), timing === 'delayed' ? DELAYED_MS : 0);
        });
      });
    }

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    // lets every fetch answer and the select take it
    const settle = async () => {
      await flushPromises();
      await vi.advanceTimersByTimeAsync(DELAYED_MS);
      await flushPromises();
    };
    const openMenu = async (wrapper: ReturnType<typeof mountSelect>) => {
      (wrapper.find(SEARCH_INPUT).element as HTMLInputElement).focus();
      await wrapper.find('.v-field').trigger('mousedown');
      await settle();
    };
    const typeText = async (wrapper: ReturnType<typeof mountSelect>, text: string) => {
      wrapper.findComponent(VAutocomplete).vm.$emit('update:search', text);
      await settle();
    };
    const optionTexts = () =>
      Array.from(document.querySelectorAll('.v-overlay-container [role="option"]')).map((el) => el.textContent?.trim());
    const clickOption = async (text: string) => {
      const option = Array.from(document.querySelectorAll<HTMLElement>('.v-overlay-container [role="option"]')).find(
        (el) => el.textContent?.trim() === text,
      );
      expect(option, `option ${text}`).toBeDefined();
      option!.click();
      await settle();
    };

    describe.each<[Timing, Server]>([
      ['at once', 'every choice'],
      ['at once', 'none for a short query'],
      ['next macrotask', 'every choice'],
      ['next macrotask', 'none for a short query'],
      ['delayed', 'every choice'],
      ['delayed', 'none for a short query'],
    ])('answered %s, with %s', (timing, server) => {
      it('typing filters the options, and a picked option shows its text', async () => {
        const control = new Field<number | null>({ value: null });
        const wrapper = mountAttached({ control, fetchChoices: timedFetchChoices(timing, server) });
        await settle();

        await openMenu(wrapper);
        await typeText(wrapper, 'Choice 2');
        expect(optionTexts()).toEqual(['Choice 2']);
        await clickOption('Choice 2');

        expect(control.value).toBe(2);
        expect(chipTexts(wrapper)).toEqual(['Choice 2']);
        wrapper.unmount();
      });

      it('the reopened menu shows the picked option as selected', async () => {
        const control = new Field<number | null>({ value: null });
        const wrapper = mountAttached({ control, fetchChoices: timedFetchChoices(timing, server) });
        await settle();
        await openMenu(wrapper);
        await typeText(wrapper, 'Choice 3');
        await clickOption('Choice 3');
        (document.activeElement as HTMLElement | null)?.blur();
        await settle();

        await openMenu(wrapper);

        const selectedOption = document.querySelector('.v-overlay-container [role="option"][aria-selected="true"]');
        expect(selectedOption?.textContent?.trim()).toBe('Choice 3');
        expect(chipTexts(wrapper)).toEqual(['Choice 3']);
        wrapper.unmount();
      });

      it('a multiple select shows a chip with the text of every picked option', async () => {
        const control = new Field<number[] | null>({ value: [] });
        const wrapper = mountAttached({ control, multiple: true, fetchChoices: timedFetchChoices(timing, server) });
        await settle();

        await openMenu(wrapper);
        await typeText(wrapper, 'Choice 1');
        await clickOption('Choice 1');
        await typeText(wrapper, 'Choice 4');
        await clickOption('Choice 4');

        expect(control.value).toEqual([1, 4]);
        expect(chipTexts(wrapper)).toEqual(['Choice 1', 'Choice 4']);
        wrapper.unmount();
      });

      it('a value set from outside shows the text of its choices', async () => {
        const control = new Field<number[] | null>({ value: null });
        const wrapper = mountAttached({ control, multiple: true, fetchChoices: timedFetchChoices(timing, server) });
        await settle();

        control.value = [2, 4];
        await settle();

        expect(control.value).toEqual([2, 4]);
        expect(chipTexts(wrapper)).toEqual(['Choice 2', 'Choice 4']);
        wrapper.unmount();
      });

      it('the clear button empties a picked value', async () => {
        const control = new Field<number | null>({ value: null });
        const wrapper = mountAttached({ control, fetchChoices: timedFetchChoices(timing, server) });
        await settle();
        await openMenu(wrapper);
        await typeText(wrapper, 'Choice 2');
        await clickOption('Choice 2');

        await wrapper.find('.v-field__clearable .v-icon').trigger('click');
        await settle();

        expect(control.value).toBeNull();
        expect(chipTexts(wrapper)).toEqual([]);
        wrapper.unmount();
      });
    });

    describe('rejected', () => {
      const rejectingFetchChoices = () => vi.fn(() => Promise.reject(new Error('server unavailable')));
      let consoleError: ReturnType<typeof vi.spyOn>;
      beforeEach(() => {
        consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      });
      afterEach(() => {
        consoleError.mockRestore();
      });

      it('typing shows no options and reports the error', async () => {
        const control = new Field<number | null>({ value: null });
        const wrapper = mountAttached({ control, fetchChoices: rejectingFetchChoices() });
        await settle();

        await openMenu(wrapper);
        await typeText(wrapper, 'Choice');

        expect(optionTexts()).toEqual([]);
        expect(consoleError).toHaveBeenCalledWith(new Error('server unavailable'));
        expect(control.value).toBeNull();
        wrapper.unmount();
      });

      it('a value set from outside is kept and shown as its ids', async () => {
        const control = new Field<number[] | null>({ value: [2] });
        const wrapper = mountAttached({ control, multiple: true, fetchChoices: rejectingFetchChoices() });
        await settle();

        control.value = [2, 4];
        await settle();

        expect(control.value).toEqual([2, 4]);
        expect(chipTexts(wrapper)).toEqual(['2', '4']);
        wrapper.unmount();
      });

      it('the clear button empties the value', async () => {
        const control = new Field<number | null>({ value: 2 });
        const wrapper = mountAttached({ control, fetchChoices: rejectingFetchChoices() });
        await settle();

        await wrapper.find('.v-field__clearable .v-icon').trigger('click');
        await settle();

        expect(control.value).toBeNull();
        expect(chipTexts(wrapper)).toEqual([]);
        wrapper.unmount();
      });
    });
  });

  describe('a fetchChoices answer that is a page of the matches', () => {
    const TIMINGS = ['at once', 'next macrotask', 'delayed', 'rejected'] as const;
    type Timing = (typeof TIMINGS)[number];
    // longer than fetchDebounce below and Vuetify's menu transitions
    const DELAYED_MS = 400;
    const DEBOUNCE_MS = 100;
    const MANY: SelectChoice[] = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, text: `Stop ${i + 1}` }));
    const SHOWN = 5;

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    /** A fetchChoices answering with `timing`: a page of the first SHOWN matches, and the choices of idValue's ids. */
    function pagedFetch(timing: Timing, capped = false) {
      return vi.fn((query?: any, idValue?: any): Promise<SelectChoice[] | SelectChoicesPage> => {
        if (timing === 'rejected') return Promise.reject(new Error('server unavailable'));
        const ids = idValue == null ? null : Array.isArray(idValue) ? idValue : [idValue];
        const matches = MANY.filter((choice) =>
          ids ? ids.includes(choice.id) : !query || choice.text.toLowerCase().includes(String(query).toLowerCase()),
        );
        const answer = { choices: matches.slice(0, SHOWN), total: capped ? 10 : matches.length, totalCapped: capped };
        if (timing === 'at once') return Promise.resolve(answer);
        return new Promise((resolve) => {
          setTimeout(() => resolve(answer), timing === 'delayed' ? DELAYED_MS : 0);
        });
      });
    }

    const input = (wrapper: ReturnType<typeof mountSelect>) => wrapper.find(SEARCH_INPUT).element as HTMLInputElement;
    const notice = () => document.querySelector<HTMLElement>('.v-overlay-container .df-select-choices-notice');
    const optionTexts = () =>
      Array.from(document.querySelectorAll('.v-overlay-container .v-list-item[role="option"]')).map((el) =>
        el.textContent?.trim(),
      );
    async function settle() {
      await flushPromises();
      await vi.advanceTimersByTimeAsync(DELAYED_MS + DEBOUNCE_MS);
      await flushPromises();
    }
    function silenceRejections() {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      onTestFinished(() => consoleError.mockRestore());
    }
    async function openMenu(wrapper: ReturnType<typeof mountSelect>) {
      input(wrapper).focus();
      await wrapper.find('.v-field').trigger('mousedown');
      await settle();
    }
    async function type(wrapper: ReturnType<typeof mountSelect>, text: string) {
      input(wrapper).focus();
      input(wrapper).value = text;
      await wrapper.find(SEARCH_INPUT).trigger('input');
      await settle();
    }
    async function press(target: Element, key: string) {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      await settle();
    }

    describe.each(TIMINGS)('answered %s', (timing) => {
      const answers = timing !== 'rejected';

      it.each([false, true])(
        'shows the counts after the options, as an option that is disabled (multiple %s)',
        async (multiple) => {
          silenceRejections();
          const wrapper = mountAttached({
            control: new Field({ value: multiple ? [] : null }),
            multiple,
            fetchChoices: pagedFetch(timing),
          });
          await settle();
          await openMenu(wrapper);

          if (!answers) {
            expect(notice()).toBeNull();
            return;
          }
          expect(optionTexts()).toEqual(['Stop 1', 'Stop 2', 'Stop 3', 'Stop 4', 'Stop 5']);
          expect(notice()?.textContent?.trim()).toBe('Showing 5 of 12 matches, refine the search.');
          expect(notice()?.getAttribute('role')).toBe('option');
          expect(notice()?.getAttribute('aria-disabled')).toBe('true');
          expect(notice()?.hasAttribute('tabindex')).toBe(false);
          const list = notice()?.closest('.v-list');
          expect(list?.lastElementChild).toBe(notice());
          expect(itemTitles(wrapper)).toHaveLength(SHOWN);
        },
      );

      it('says "more than" for a capped total', async () => {
        silenceRejections();
        const wrapper = mountAttached({ control: new Field({ value: null }), fetchChoices: pagedFetch(timing, true) });
        await settle();
        await openMenu(wrapper);

        if (answers)
          expect(notice()?.textContent?.trim()).toBe('Showing 5 of more than 10 matches, refine the search.');
        else expect(notice()).toBeNull();
      });

      it('a click on the notice picks nothing and keeps the menu open', async () => {
        silenceRejections();
        const control = new Field<number | null>({ value: null });
        const wrapper = mountAttached({ control, fetchChoices: pagedFetch(timing) });
        await settle();
        await openMenu(wrapper);
        if (!answers) return;

        notice()!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        notice()!.click();
        await settle();

        expect(control.value).toBeNull();
        expect(input(wrapper).getAttribute('aria-expanded')).toBe('true');
      });

      it.each(['Enter', 'Tab'])('%s after typed text picks the first match, never the notice', async (key) => {
        silenceRejections();
        const control = new Field<number | null>({ value: null });
        const wrapper = mountAttached({ control, fetchChoices: pagedFetch(timing), fetchDebounce: DEBOUNCE_MS });
        await settle();
        await type(wrapper, 'Stop');
        expect(notice() !== null).toBe(answers);

        await press(input(wrapper), key);

        expect(control.value).toBe(answers ? 1 : null);
      });
    });

    it('drops the notice once a fetch answers a list, or a page holding all its matches', async () => {
      let answer: SelectChoice[] | SelectChoicesPage = { choices: MANY.slice(0, 3), total: 12 };
      const wrapper = mountAttached({ control: new Field({ value: null }), fetchChoices: vi.fn(async () => answer) });
      await settle();
      await openMenu(wrapper);
      expect(notice()?.textContent?.trim()).toBe('Showing 3 of 12 matches, refine the search.');

      answer = MANY.slice(0, 3);
      await type(wrapper, 'S');
      expect(notice()).toBeNull();

      answer = { choices: MANY.slice(0, 3), total: 12 };
      await type(wrapper, 'St');
      expect(notice()).not.toBeNull();
      answer = { choices: MANY.slice(0, 3), total: 3 };
      await type(wrapper, 'Sto');
      expect(notice()).toBeNull();
    });

    it('keeps the notice after a rejected fetch for the search text of the page', async () => {
      silenceRejections();
      let reject = false;
      const fetchChoices = vi.fn(async () => {
        if (reject) throw new Error('server unavailable');
        return { choices: MANY.slice(0, 3), total: 12 };
      });
      const wrapper = mountAttached({ control: new Field({ value: null }), fetchChoices });
      await settle();
      await type(wrapper, 'S');
      await press(input(wrapper), 'Escape');
      expect(fetchChoices).toHaveBeenLastCalledWith('S', undefined);
      reject = true;
      const calls = fetchChoices.mock.calls.length;
      await openMenu(wrapper);

      expect(fetchChoices.mock.calls.length).toBe(calls + 1);
      expect(optionTexts()).toEqual(['Stop 1', 'Stop 2', 'Stop 3']);
      expect(notice()?.textContent?.trim()).toBe('Showing 3 of 12 matches, refine the search.');
    });

    it('hides the notice after a rejected fetch for another search text, and filters the page by it', async () => {
      silenceRejections();
      let reject = false;
      const fetchChoices = vi.fn(async () => {
        if (reject) throw new Error('server unavailable');
        return { choices: MANY.slice(0, 5), total: 12 };
      });
      const wrapper = mountAttached({ control: new Field({ value: null }), fetchChoices });
      await settle();
      await openMenu(wrapper);
      reject = true;
      await type(wrapper, 'Stop 2');

      expect(optionTexts()).toEqual(['Stop 2']);
      expect(notice()).toBeNull();
    });

    it('hides the notice while a changed search text waits for its answer', async () => {
      const fetchChoices = pagedFetch('delayed');
      const wrapper = mountAttached({ control: new Field({ value: null }), fetchChoices, fetchDebounce: DEBOUNCE_MS });
      await settle();
      await type(wrapper, 'stop');
      expect(notice()?.textContent?.trim()).toBe('Showing 5 of 12 matches, refine the search.');

      input(wrapper).value = 'stop 1';
      await wrapper.find(SEARCH_INPUT).trigger('input');
      await flushPromises();
      expect(optionTexts()).toEqual(['Stop 1']);
      expect(notice()).toBeNull();
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
      await flushPromises();
      expect(notice()).toBeNull();

      await settle();
      expect(optionTexts()).toEqual(['Stop 1', 'Stop 10', 'Stop 11', 'Stop 12']);
      expect(notice()).toBeNull();
    });

    it('leaves a chosen choice the answer for the search text did not return out of the menu', async () => {
      const control = new Field<number[] | null>({ value: [12] });
      const wrapper = mountAttached({ control, multiple: true, fetchChoices: pagedFetch('at once') });
      await settle();
      await type(wrapper, 'stop');

      expect(chipTexts(wrapper)).toEqual(['Stop 12']);
      expect(optionTexts()).toEqual(['Stop 1', 'Stop 2', 'Stop 3', 'Stop 4', 'Stop 5']);
      expect(notice()?.textContent?.trim()).toBe('Showing 5 of 12 matches, refine the search.');
    });

    it('shows the choices answered for the search text unfiltered, in their order', async () => {
      // the server matches the words of the search text in any order
      const fetchChoices = vi.fn(async (query?: any) =>
        query === '1 stop' ? { choices: [MANY[9], MANY[0]], total: 4 } : { choices: MANY.slice(0, 5), total: 12 },
      );
      const control = new Field<number | null>({ value: null });
      const wrapper = mountAttached({ control, fetchChoices });
      await settle();
      await type(wrapper, '1 stop');

      expect(optionTexts()).toEqual(['Stop 10', 'Stop 1']);
      expect(notice()?.textContent?.trim()).toBe('Showing 2 of 4 matches, refine the search.');
      await press(input(wrapper), 'Enter');
      expect(control.value).toBe(10);
    });

    it('drops the notice for a search text shorter than minQueryLength', async () => {
      const wrapper = mountAttached({
        control: new Field({ value: null }),
        fetchChoices: pagedFetch('at once'),
        minQueryLength: 2,
      });
      await settle();
      await type(wrapper, 'St');
      expect(notice()).not.toBeNull();

      await type(wrapper, 'S');
      expect(notice()).toBeNull();
    });

    it('shows no notice in a menu without options', async () => {
      const fetchChoices = vi.fn(async () => ({ choices: [], total: 3 }));
      const wrapper = mountAttached({ control: new Field({ value: null }), fetchChoices });
      await settle();
      await openMenu(wrapper);

      expect(document.querySelector('.v-overlay-container .df-select-no-data')).not.toBeNull();
      expect(notice()).toBeNull();
    });

    it('shows the notice in a taggable select', async () => {
      const wrapper = mountAttached({
        control: new Field({ value: null }),
        allowTags: true,
        fetchChoices: pagedFetch('at once'),
      });
      await settle();
      await type(wrapper, 'Stop');

      expect(notice()?.textContent?.trim()).toBe('Showing 5 of 12 matches, refine the search.');
    });

    it('takes the choices of a page answering the ids of the value', async () => {
      const control = new Field<number[] | null>({ value: [7, 9] });
      const wrapper = mountAttached({ control, multiple: true, fetchChoices: pagedFetch('next macrotask') });
      await settle();

      expect(chipTexts(wrapper)).toEqual(['Stop 7', 'Stop 9']);
      expect(control.value).toEqual([7, 9]);
    });
  });

  it('renders the autocomplete once mounted where Vuetify is created for server-side rendering', async () => {
    const ssrVuetify = createVuetify({ ssr: true, components });
    const choices = [{ id: 1, text: 'One' }];
    const wrapper = withPlugins([ssrVuetify], () => mount(DfSelect, { props: { choices, modelValue: 1 } }));

    await flushPromises();

    expect(wrapper.findComponent(VAutocomplete).exists()).toBe(true);
  });
});
