import { Field, ValidationError } from '@dynamicforms/vue-forms';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import { ja } from 'date-fns/locale';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import DfDateTime from '@/df-datetime.vue';
import { viewSettleMs } from '@/helpers/picker-double-click';
import { vuetifyInputsSettingsKey } from '@/helpers/settings';

describe('DfDateTime', () => {
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const useFakeDate = (at?: Date) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    if (at) vi.setSystemTime(at);
  };

  const mountDateTime = (props: Record<string, any>) => mount(DfDateTime, { props: { label: 'When', ...props } });

  const inputs = (wrapper: ReturnType<typeof mountDateTime>) =>
    wrapper.findAll('input').map((input) => (input.element as HTMLInputElement).value);

  const typeAndLeave = async (input: DOMWrapper<HTMLInputElement>, text: string) => {
    await input.setValue(text);
    await input.trigger('blur');
    await flushPromises();
  };

  describe('in a time zone with daylight saving time, in summer', () => {
    beforeAll(() => {
      vi.stubEnv('TZ', 'Europe/Ljubljana');
    });

    beforeEach(() => {
      useFakeDate(new Date('2026-07-01T12:00:00+02:00'));
    });

    it.each([['2026-01-15T10:00:00+01:00'], ['2026-01-15T09:00:00Z'], ['2026-07-15T10:00:00+02:00']])(
      'shows %s without writing into the field',
      async (value) => {
        const control = new Field<string | null>({ value });
        const wrapper = mountDateTime({ control });

        await flushPromises();
        expect(control.value).toBe(value);
        expect(control.isChanged).toBe(false);
        expect(inputs(wrapper)[1]).toBe('10:00');
      },
    );

    it('writes an edited winter time with the winter offset', async () => {
      const control = new Field<string | null>({ value: '2026-01-15T10:00:00+01:00' });
      const wrapper = mountDateTime({ control });

      await typeAndLeave(wrapper.findAll('input')[1], '11:30');
      expect(control.value).toBe('2026-01-15T11:30:00+01:00');
      expect(inputs(wrapper)[1]).toBe('11:30');
    });

    it('writes an edited summer time with the summer offset', async () => {
      const control = new Field<string | null>({ value: '2026-07-15T10:00:00+02:00' });
      const wrapper = mountDateTime({ control });

      await typeAndLeave(wrapper.findAll('input')[1], '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00+02:00');
    });

    it('leaves a disabled field as it is', async () => {
      const control = new Field<string | null>({ value: '2026-01-15T09:00:00Z', access: 'disabled' });
      mountDateTime({ control });

      await flushPromises();
      expect(control.value).toBe('2026-01-15T09:00:00Z');
      expect(control.isChanged).toBe(false);
    });
  });

  describe('west of Greenwich', () => {
    beforeAll(() => {
      vi.stubEnv('TZ', 'America/New_York');
    });

    it('shows a date without a time as that date', async () => {
      const control = new Field<string | null>({ value: '2026-01-15' });
      const wrapper = mountDateTime({ control, inputType: 'date' });

      await flushPromises();
      expect(inputs(wrapper)[0]).toBe('15. 01. 26');
      expect(control.value).toBe('2026-01-15');
    });
  });

  // America/New_York skips 2:00-3:00 on 2026-03-08 and repeats 1:00-2:00 on 2026-11-01
  describe('wall time, in a time zone with daylight saving time', () => {
    beforeAll(() => {
      vi.stubEnv('TZ', 'America/New_York');
    });

    const mountWall = (props: Record<string, any>) =>
      mountDateTime({ timeZone: 'wall', displayFormatDate: 'yyyy-MM-dd', ...props });

    it.each([
      ['2026-03-08T02:30:00', '02:30'],
      ['2026-03-08T02:30', '02:30'],
      ['2026-11-01T01:30:00', '01:30'],
      ['2026-07-15T10:00:00+02:00', '10:00'],
      ['2026-01-15T09:00:00Z', '09:00'],
      ['2026-01-15T09:00:00.250-08:00', '09:00'],
    ])('shows the wall-clock time of %s without writing into the field', async (value, shown) => {
      const control = new Field<string | null>({ value });
      const wrapper = mountWall({ control });

      await flushPromises();
      expect(inputs(wrapper)).toEqual([value.slice(0, 10), shown]);
      expect(control.value).toBe(value);
      expect(control.isChanged).toBe(false);
    });

    it('writes a time the browser zone skips as typed, without an offset', async () => {
      const control = new Field<string | null>({ value: '2026-03-08T01:00:00' });
      const wrapper = mountWall({ control });

      await typeAndLeave(wrapper.findAll('input')[1], '2:30');
      expect(control.value).toBe('2026-03-08T02:30:00');
      expect(inputs(wrapper)[1]).toBe('02:30');
    });

    it('writes a time the browser zone repeats as typed, without an offset', async () => {
      const control = new Field<string | null>({ value: '2026-11-01T00:30:00' });
      const wrapper = mountWall({ control });

      await typeAndLeave(wrapper.findAll('input')[1], '1:45');
      expect(control.value).toBe('2026-11-01T01:45:00');
    });

    it('keeps the time when the date is moved onto a day the zone skips it', async () => {
      const control = new Field<string | null>({ value: '2026-03-07T02:30:00' });
      const wrapper = mountWall({ control });

      await typeAndLeave(wrapper.findAll('input')[0], '2026-03-08');
      expect(control.value).toBe('2026-03-08T02:30:00');
      expect(inputs(wrapper)).toEqual(['2026-03-08', '02:30']);
    });

    it('writes the wall-clock part of a value given with an offset once it is edited', async () => {
      const control = new Field<string | null>({ value: '2026-07-15T10:00:00+02:00' });
      const wrapper = mountWall({ control });

      await typeAndLeave(wrapper.findAll('input')[1], '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00');
    });

    it('applies the timeZone setting where the prop is not given', async () => {
      const control = new Field<string | null>({ value: '2026-03-08T01:00:00' });
      const wrapper = mount(DfDateTime, {
        props: { label: 'When', control },
        global: { provide: { [vuetifyInputsSettingsKey]: { timeZone: 'wall' } } },
      });

      await typeAndLeave(wrapper.findAll('input')[1], '2:30');
      expect(control.value).toBe('2026-03-08T02:30:00');
    });

    it('lets the prop override the timeZone setting', async () => {
      const control = new Field<string | null>({ value: '2026-07-15T10:00:00-04:00' });
      const wrapper = mount(DfDateTime, {
        props: { label: 'When', control, timeZone: 'America/New_York' },
        global: { provide: { [vuetifyInputsSettingsKey]: { timeZone: 'wall' } } },
      });

      await typeAndLeave(wrapper.findAll('input')[1], '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00-04:00');
    });

    it('shows and writes a time the zone skips today in time mode', async () => {
      useFakeDate(new Date('2026-03-08T12:00:00-04:00'));
      const control = new Field<string | null>({ value: '02:30:00' });
      const wrapper = mountWall({ control, inputType: 'time' });

      await flushPromises();
      expect(inputs(wrapper)).toEqual(['02:30']);
      await typeAndLeave(wrapper.find('input'), '2:15');
      expect(control.value).toBe('02:15:00');
    });

    it('shows and writes a date in date mode', async () => {
      const control = new Field<string | null>({ value: '2026-03-08' });
      const wrapper = mountWall({ control, inputType: 'date' });

      await flushPromises();
      expect(inputs(wrapper)).toEqual(['2026-03-08']);
      await typeAndLeave(wrapper.find('input'), '2026-11-01');
      expect(control.value).toBe('2026-11-01');
    });
  });

  describe('a typed time', () => {
    it('writes a time it reads', async () => {
      const control = new Field<string | null>({ value: '10:00:00' });
      const wrapper = mountDateTime({ control, inputType: 'time' });

      await typeAndLeave(wrapper.find('input'), '12:30 AM');
      expect(control.value).toBe('00:30:00');
    });

    it('leaves the value as it is for a time it cannot read', async () => {
      const control = new Field<string | null>({ value: '10:00:00' });
      const wrapper = mountDateTime({ control, inputType: 'time' });

      await typeAndLeave(wrapper.find('input'), '13:00 PM');
      expect(control.value).toBe('10:00:00');
    });
  });

  describe('typed text', () => {
    beforeEach(() => {
      useFakeDate(new Date(2026, 9, 15, 12, 0));
    });

    it.each([
      ['empty', null],
      ['wholly selected', '2026-10-15T09:00:00'],
    ])('selects text a value sets into the focused part while it is %s', async (_, value) => {
      const control = new Field<string | null>({ value });
      const wrapper = mount(DfDateTime, { props: { label: 'When', control }, attachTo: document.body });
      const time = wrapper.findAll('input')[1].element as HTMLInputElement;

      time.focus();
      await flushPromises();
      control.value = '2026-10-15T10:00:00';
      await flushPromises();
      expect(time.value).toBe('10:00');
      expect([time.selectionStart, time.selectionEnd]).toEqual([0, 5]);
      wrapper.unmount();
    });

    it('keeps the caret where the user put it when a value sets the focused part', async () => {
      const control = new Field<string | null>({ value: '2026-10-15T09:00:00' });
      const wrapper = mount(DfDateTime, { props: { label: 'When', control }, attachTo: document.body });
      const time = wrapper.findAll('input')[1].element as HTMLInputElement;

      time.focus();
      time.setSelectionRange(2, 2);
      control.value = '2026-10-15T10:00:00';
      await flushPromises();
      expect(time.value).toBe('10:00');
      expect(time.selectionStart).toBe(time.selectionEnd);
      wrapper.unmount();
    });

    it('keeps the text as typed and the value as it is until the field loses focus', async () => {
      const control = new Field<string | null>({ value: '10:00:00' });
      const wrapper = mountDateTime({ control, inputType: 'time' });
      const input = wrapper.find('input');

      await input.setValue('184');
      await flushPromises();
      expect(control.value).toBe('10:00:00');
      expect((input.element as HTMLInputElement).value).toBe('184');

      await typeAndLeave(input, '1843');
      expect(control.value).toBe('18:43:00');
      expect((input.element as HTMLInputElement).value).toBe('18:43');
    });

    it('reads the text on Enter', async () => {
      const control = new Field<string | null>({ value: '2026-01-15' });
      const wrapper = mountDateTime({ control, inputType: 'date' });
      const input = wrapper.find('input');

      await input.setValue('1206');
      await input.trigger('keydown', { key: 'Enter' });
      await flushPromises();
      expect(control.value).toBe('2026-06-12');
    });

    it('reads a date in the order of the locale', async () => {
      const control = new Field<string | null>({ value: null });
      const wrapper = mountDateTime({ control, inputType: 'date', locale: ja });
      const input = wrapper.find('input');

      await typeAndLeave(input, '812');
      expect(control.value).toBe('2026-08-12');
    });

    it('leaves text it cannot read and the value as they are and reports an error on the control', async () => {
      const control = new Field<string | null>({ value: '2026-01-15' });
      const wrapper = mountDateTime({ control, inputType: 'date' });
      const input = wrapper.find('input');

      await typeAndLeave(input, '131');
      expect(control.value).toBe('2026-01-15');
      expect((input.element as HTMLInputElement).value).toBe('131');
      expect(control.errors.map((error) => error.code)).toEqual(['vuetify-inputs.invalid_date']);
      expect(control.valid).toBe(false);

      await typeAndLeave(input, '1301');
      expect(control.value).toBe('2026-01-13');
      expect(control.errors).toEqual([]);
    });

    it('removes the error when the text is put back to the value it holds', async () => {
      const control = new Field<string | null>({ value: '10:00:00' });
      const wrapper = mountDateTime({ control, inputType: 'time' });
      const input = wrapper.find('input');

      await typeAndLeave(input, '99:99');
      expect(control.errors.map((error) => error.code)).toEqual(['vuetify-inputs.invalid_time']);

      await typeAndLeave(input, '10');
      expect(control.value).toBe('10:00:00');
      expect(control.errors).toEqual([]);
      expect((input.element as HTMLInputElement).value).toBe('10:00');
    });

    it('shows the error of text it cannot read where no control is bound', async () => {
      const wrapper = mountDateTime({ modelValue: '10:00:00', inputType: 'time' });
      const input = wrapper.find('input');

      await input.trigger('focus');
      await typeAndLeave(input, 'abc');
      expect(wrapper.text()).toContain('Not a valid time.');
    });

    it('clears the value when the text is removed', async () => {
      const control = new Field<string | null>({ value: '2026-01-15T10:00:00+01:00' });
      const wrapper = mountDateTime({ control });

      await typeAndLeave(wrapper.find('input'), '');
      expect(control.value).toBeNull();
    });

    it('shows a value set on the field in place of text it could not read', async () => {
      const control = new Field<string | null>({ value: '2026-01-15' });
      const wrapper = mountDateTime({ control, inputType: 'date' });
      const input = wrapper.find('input');
      await typeAndLeave(input, '131');

      control.value = '2026-02-20';
      await flushPromises();
      expect((input.element as HTMLInputElement).value).toBe('20. 02. 26');
      expect(control.errors).toEqual([]);
    });
  });

  describe('a read-only field', () => {
    it('opens no menu on a click and shows no clear button', async () => {
      const control = new Field<string | null>({ value: '2026-01-15', access: 'readonly' });
      const wrapper = mountDateTime({ control, inputType: 'date' });
      await wrapper.find('input').trigger('click');
      await flushPromises();

      expect(wrapper.findComponent({ name: 'VField' }).props('disabled')).toBe(false);
      expect(wrapper.findComponent({ name: 'VMenu' }).props('modelValue')).toBe(false);
      expect(wrapper.findComponent({ name: 'VField' }).props('clearable')).toBe(false);
    });
  });

  describe('the keyboard', () => {
    const menuShown = (wrapper: ReturnType<typeof mountDateTime>) =>
      wrapper.findComponent({ name: 'VMenu' }).props('modelValue');

    it('moves the day in an open picker with the arrows and writes it on Enter', async () => {
      const control = new Field<string | null>({ value: '2026-01-31' });
      const wrapper = mountDateTime({ control, inputType: 'date' });
      const input = wrapper.find('input');
      await input.trigger('click');
      await input.trigger('keydown', { key: 'ArrowRight' });
      await input.trigger('keydown', { key: 'ArrowDown' });
      await input.trigger('keydown', { key: 'ArrowLeft' });
      await flushPromises();

      expect(wrapper.findComponent({ name: 'VDatePicker' }).props('modelValue')).toEqual(new Date(2026, 1, 7));
      expect(control.value).toBe('2026-01-31');
      await input.trigger('keydown', { key: 'Enter' });
      await flushPromises();
      expect(control.value).toBe('2026-02-07');
      expect(menuShown(wrapper)).toBe(false);
    });

    it.each([
      ['2026-05-10', 'ArrowRight', '2026-06-08'],
      ['2026-06-08', 'ArrowLeft', '2026-05-10'],
      ['2026-06-07', 'ArrowRight', '2026-07-01'],
      ['2026-05-31', 'ArrowRight', '2026-06-29'],
      ['2026-03-30', 'ArrowRight', '2026-03-31'],
      ['2026-04-30', 'ArrowRight', '2026-05-01'],
    ])('steps from %s on %s to %s across the edge of a calendar row', async (value, key, expected) => {
      const control = new Field<string | null>({ value });
      const wrapper = mountDateTime({ control, inputType: 'date' });
      const input = wrapper.find('input');
      await input.trigger('click');
      await input.trigger('keydown', { key });
      await input.trigger('keydown', { key: 'Enter' });
      await flushPromises();

      expect(control.value).toBe(expected);
    });

    it('moves the hour with left and right and the minute with up and down, across midnight', async () => {
      const control = new Field<string | null>({ value: '23:59:00' });
      const wrapper = mountDateTime({ control, inputType: 'time' });
      const input = wrapper.find('input');
      await input.trigger('click');
      await input.trigger('keydown', { key: 'ArrowUp' });
      await flushPromises();
      expect(wrapper.findComponent({ name: 'VTimePicker' }).props('viewMode')).toBe('minute');
      await input.trigger('keydown', { key: 'ArrowLeft' });
      await flushPromises();
      expect(wrapper.findComponent({ name: 'VTimePicker' }).props('viewMode')).toBe('hour');
      await input.trigger('keydown', { key: 'Enter' });
      await flushPromises();

      expect(control.value).toBe('23:00:00');
    });

    it('leaves the arrows to the text while no picker is open', async () => {
      const control = new Field<string | null>({ value: '2026-01-15' });
      const wrapper = mountDateTime({ control, inputType: 'date' });
      const input = wrapper.find('input');
      await input.trigger('keydown', { key: 'ArrowRight' });
      await input.trigger('keydown', { key: 'Enter' });
      await flushPromises();

      expect(control.value).toBe('2026-01-15');
    });

    it('closes the picker on Escape and leaves the value', async () => {
      const control = new Field<string | null>({ value: '2026-01-15' });
      const wrapper = mountDateTime({ control, inputType: 'date' });
      const input = wrapper.find('input');
      await input.trigger('click');
      await input.trigger('keydown', { key: 'ArrowRight' });
      await input.trigger('keydown', { key: 'Escape' });
      await flushPromises();

      expect(menuShown(wrapper)).toBe(false);
      expect(control.value).toBe('2026-01-15');
    });

    it('closes the picker when text is typed', async () => {
      const wrapper = mountDateTime({ control: new Field<string | null>({ value: '2026-01-15' }), inputType: 'date' });
      const input = wrapper.find('input');
      await input.trigger('click');
      expect(menuShown(wrapper)).toBe(true);
      await input.setValue('2');

      expect(menuShown(wrapper)).toBe(false);
    });

    it('opens the picker on space while the text shows the value, and types the space into edited text', async () => {
      const wrapper = mountDateTime({ control: new Field<string | null>({ value: '2026-01-15' }), inputType: 'date' });
      const input = wrapper.find('input');
      await input.trigger('keydown', { key: ' ' });
      expect(menuShown(wrapper)).toBe(true);

      await input.setValue('15.');
      await input.trigger('keydown', { key: ' ' });
      expect(menuShown(wrapper)).toBe(false);
    });

    it('closes the picker when the field loses focus and discards the choice in it', async () => {
      const wrapper = mountDateTime({ control: new Field<string | null>({ value: '2026-01-15' }), inputType: 'date' });
      const input = wrapper.find('input');
      await input.trigger('click');
      await input.trigger('keydown', { key: 'ArrowRight' });
      await input.trigger('blur');
      expect(menuShown(wrapper)).toBe(false);

      await input.trigger('click');
      await flushPromises();
      expect(wrapper.findComponent({ name: 'VDatePicker' }).props('modelValue')).toEqual(new Date(2026, 0, 15));
    });
  });

  describe('concluding an edit', () => {
    const serverError = () => new ValidationError('taken', {}, 'This date is taken.', 'server');

    it('removes a server error when a date picked in the menu is saved', async () => {
      const control = new Field<string | null>({ value: '2026-01-15' });
      control.errors = [serverError()];
      const wrapper = mountDateTime({ control, inputType: 'date' });
      await wrapper.find('input').trigger('click');
      await flushPromises();

      const confirm = wrapper.findComponent({ name: 'VConfirmEdit' });
      confirm.vm.$emit('update:modelValue', new Date(2026, 0, 20));
      confirm.vm.$emit('save', new Date(2026, 0, 20));
      await flushPromises();

      expect(control.value).toBe('2026-01-20');
      expect(control.touched).toBe(true);
      expect(control.errors).toHaveLength(0);
    });

    it('saves a day on a double-click on it', async () => {
      const control = new Field<string | null>({ value: '2026-01-15' });
      const wrapper = mountDateTime({ control, inputType: 'date' });
      await wrapper.find('input').trigger('click');
      await flushPromises();

      const month = wrapper.findComponent({ name: 'VDatePickerMonth' });
      const day = month.findAll('.v-date-picker-month__day button').find((button) => button.text() === '20')!;
      await day.trigger('click');
      expect(control.value).toBe('2026-01-15');
      await day.trigger('dblclick');
      await flushPromises();

      expect(control.value).toBe('2026-01-20');
      expect(control.touched).toBe(true);
    });

    it('does not save a day within viewSettleMs of a switch to another month', async () => {
      useFakeDate();
      const control = new Field<string | null>({ value: '2026-01-15' });
      const wrapper = mountDateTime({ control, inputType: 'date' });
      await wrapper.find('input').trigger('click');
      await flushPromises();
      const picker = wrapper.findComponent({ name: 'VDatePicker' });

      // a click on a day of the adjacent month chooses it and shows that month
      picker.vm.$emit('update:modelValue', new Date(2026, 1, 1));
      picker.vm.$emit('update:month', 1);
      await flushPromises();
      const month = wrapper.findComponent({ name: 'VDatePickerMonth' });
      await month
        .findAll('.v-date-picker-month__day button')
        .find((button) => button.text() === '20')!
        .trigger('dblclick');
      await flushPromises();

      expect(control.value).toBe('2026-01-15');
    });

    describe('a double-click on the clock', () => {
      beforeEach(() => {
        useFakeDate();
      });

      async function chooseMinute() {
        const control = new Field<string | null>({ value: '10:00' });
        const wrapper = mountDateTime({ control, inputType: 'time' });
        await wrapper.find('input').trigger('click');
        await flushPromises();
        const picker = wrapper.findComponent({ name: 'VTimePicker' });
        // a click on an hour switches the clock to the minutes
        picker.vm.$emit('update:viewMode', 'minute');
        picker.vm.$emit('update:modelValue', '10:30');
        await flushPromises();
        return { control, clock: picker.find('.v-time-picker-clock') };
      }

      it('does not save within viewSettleMs of the switch to the minutes', async () => {
        const { control, clock } = await chooseMinute();

        vi.advanceTimersByTime(viewSettleMs - 100);
        await clock.trigger('dblclick');
        await flushPromises();

        expect(control.value).toBe('10:00');
      });

      it('saves after viewSettleMs', async () => {
        const { control, clock } = await chooseMinute();

        vi.advanceTimersByTime(viewSettleMs);
        await clock.trigger('dblclick');
        await flushPromises();

        expect(control.value).toBe('10:30:00');
      });
    });

    it('removes a server error when the field is cleared', async () => {
      const control = new Field<string | null>({ value: '2026-01-15' });
      control.errors = [serverError()];
      const wrapper = mountDateTime({ control, inputType: 'date', clearable: true });

      await wrapper.findComponent({ name: 'VField' }).vm.$emit('click:clear');

      expect(control.value).toBeNull();
      expect(control.errors).toHaveLength(0);
    });
  });
});
