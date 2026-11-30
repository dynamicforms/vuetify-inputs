import { Field, Group } from '@dynamicforms/vue-forms';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import DfDateTime from '@/df-datetime.vue';
import { vuetifyInputsSettingsKey } from '@/helpers/settings';

// Europe/Ljubljana skips 02:00-03:00 on 2026-03-29 and repeats 02:00-03:00 on 2026-10-25.
// America/New_York skips 02:00-03:00 on 2026-03-08 and repeats 01:00-02:00 on 2026-11-01.
// America/Santiago skips 00:00-01:00 on 2026-09-06.
describe('DfDateTime timeZone', () => {
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const browserZone = (zone: string) => vi.stubEnv('TZ', zone);

  const useFakeDate = (at: Date) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at);
  };

  const mountDateTime = (props: Record<string, any>, settings?: Record<string, any>) =>
    mount(DfDateTime, {
      props: { label: 'When', displayFormatDate: 'yyyy-MM-dd', ...props },
      ...(settings ? { global: { provide: { [vuetifyInputsSettingsKey]: settings } } } : {}),
    });

  type Wrapper = ReturnType<typeof mountDateTime>;

  const inputs = (wrapper: Wrapper) =>
    wrapper.findAll('input').map((input) => (input.element as HTMLInputElement).value);

  const errorCodes = (control: Field<string | null>) => control.errors.map((error) => error.code);

  const typeAndLeave = async (input: DOMWrapper<HTMLInputElement>, text: string) => {
    await input.setValue(text);
    await input.trigger('blur');
    await flushPromises();
  };

  const typeTime = (wrapper: Wrapper, text: string) => typeAndLeave(wrapper.findAll('input')[1], text);
  const typeDate = (wrapper: Wrapper, text: string) => typeAndLeave(wrapper.findAll('input')[0], text);

  const pad = (n: number) => String(n).padStart(2, '0');
  // the calendar day a picker value stands for, as the picker reads it (browser-local for a Date)
  const pickerDay = (value: unknown) =>
    value instanceof Date
      ? `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
      : String(value).slice(0, 10);
  const pickerTime = (value: unknown) =>
    value instanceof Date ? `${pad(value.getHours())}:${pad(value.getMinutes())}` : String(value).slice(0, 5);

  describe('unset, in the browser zone', () => {
    it('writes an edited winter time with the winter offset of the browser zone', async () => {
      browserZone('Europe/Ljubljana');
      const control = new Field<string | null>({ value: '2026-01-15T10:00:00+01:00' });
      const wrapper = mountDateTime({ control });

      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-01-15T11:30:00+01:00');
    });

    it('writes an edited summer time with the summer offset of the browser zone', async () => {
      browserZone('Europe/Ljubljana');
      const control = new Field<string | null>({ value: '2026-07-15T10:00:00+02:00' });
      const wrapper = mountDateTime({ control });

      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00+02:00');
    });

    it('shows a value with another offset in the browser zone', async () => {
      browserZone('Europe/Ljubljana');
      const control = new Field<string | null>({ value: '2026-07-15T16:00:00-04:00' });
      const wrapper = mountDateTime({ control });

      await flushPromises();
      expect(inputs(wrapper)).toEqual(['2026-07-15', '22:00']);
    });

    it('writes a zero offset as Z', async () => {
      browserZone('Europe/London');
      const control = new Field<string | null>({ value: '2026-01-15T10:00:00Z' });
      const wrapper = mountDateTime({ control });

      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-01-15T11:30:00Z');
    });
  });

  describe.each(['Asia/Tokyo', 'America/Santiago'])('an IANA zone, with the browser in %s', (browser) => {
    const mountIn = (timeZone: string, value: string | null, props: Record<string, any> = {}) => {
      browserZone(browser);
      const control = new Field<string | null>({ value });
      return { control, wrapper: mountDateTime({ control, timeZone, ...props }) };
    };

    it('shows a value with another offset in the zone', async () => {
      const { wrapper } = mountIn('America/New_York', '2026-07-15T16:00:00+02:00');

      await flushPromises();
      expect(inputs(wrapper)).toEqual(['2026-07-15', '10:00']);
    });

    it('shows a value in Z on the day it falls on in the zone', async () => {
      const { wrapper } = mountIn('America/New_York', '2026-01-15T03:00:00Z');

      await flushPromises();
      expect(inputs(wrapper)).toEqual(['2026-01-14', '22:00']);
    });

    it('shows a value without an offset as wall-clock time in the zone', async () => {
      const { wrapper } = mountIn('America/New_York', '2026-07-15T10:00:00');

      await flushPromises();
      expect(inputs(wrapper)).toEqual(['2026-07-15', '10:00']);
    });

    it('writes a value without an offset with the zone offset once it is edited', async () => {
      const { control, wrapper } = mountIn('America/New_York', '2026-07-15T10:00:00');

      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00-04:00');
    });

    it('writes an edited winter time with the winter offset of the zone', async () => {
      const { control, wrapper } = mountIn('America/New_York', '2026-01-15T10:00:00-05:00');

      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-01-15T11:30:00-05:00');
      expect(inputs(wrapper)).toEqual(['2026-01-15', '11:30']);
    });

    it('writes an edited summer time with the summer offset of the zone', async () => {
      const { control, wrapper } = mountIn('America/New_York', '2026-07-15T10:00:00-04:00');

      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00-04:00');
    });

    it('writes the winter offset when the date is moved from summer into winter', async () => {
      const { control, wrapper } = mountIn('America/New_York', '2026-07-15T10:00:00-04:00');

      await typeDate(wrapper, '2026-01-15');
      expect(control.value).toBe('2026-01-15T10:00:00-05:00');
      expect(inputs(wrapper)).toEqual(['2026-01-15', '10:00']);
    });

    it('writes an edited value given in another offset with the zone offset', async () => {
      const { control, wrapper } = mountIn('America/New_York', '2026-07-15T16:00:00+02:00');

      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00-04:00');
    });

    it('moves a wall time the zone skips forward by the gap', async () => {
      const { control, wrapper } = mountIn('Europe/Ljubljana', '2026-03-29T01:00:00+01:00');

      await typeTime(wrapper, '02:30');
      expect(control.value).toBe('2026-03-29T03:30:00+02:00');
    });

    it('moves a skipped wall time forward when the date is moved onto the day of the gap', async () => {
      const { control, wrapper } = mountIn('Europe/Ljubljana', '2026-03-28T02:30:00+01:00');

      await typeDate(wrapper, '2026-03-29');
      expect(control.value).toBe('2026-03-29T03:30:00+02:00');
    });

    it('takes the first occurrence of a wall time the zone repeats', async () => {
      const { control, wrapper } = mountIn('Europe/Ljubljana', '2026-10-25T00:30:00+02:00');

      await typeTime(wrapper, '02:30');
      expect(control.value).toBe('2026-10-25T02:30:00+02:00');
    });

    it('takes the first occurrence of a repeated wall time in a zone west of Greenwich', async () => {
      const { control, wrapper } = mountIn('America/New_York', '2026-11-01T00:30:00-04:00');

      await typeTime(wrapper, '01:45');
      expect(control.value).toBe('2026-11-01T01:45:00-04:00');
    });

    it('writes a zero offset of the zone as Z', async () => {
      const { control, wrapper } = mountIn('UTC', '2026-07-15T09:00:00Z');

      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00Z');
    });

    it('writes Z for a winter time and an offset for a summer time in a zone at Greenwich', async () => {
      const { control, wrapper } = mountIn('Europe/London', '2026-01-15T10:00:00Z');

      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-01-15T11:30:00Z');
      await typeDate(wrapper, '2026-07-15');
      expect(control.value).toBe('2026-07-15T11:30:00+01:00');
    });

    it.each([
      ['2026-07-15T16:00:00+02:00'],
      ['2026-01-15T03:00:00Z'],
      ['2026-07-15T10:00:00'],
      ['2026-03-29T02:30:00'],
    ])('shows %s without writing into the field', async (value) => {
      const { control } = mountIn('America/New_York', value);

      await flushPromises();
      expect(control.value).toBe(value);
      expect(control.isChanged).toBe(false);
    });

    it('opens the date picker on the day of the value in the zone', async () => {
      const { wrapper } = mountIn('America/New_York', '2026-01-15T03:00:00Z');
      await wrapper.findAll('input')[0].trigger('click');
      await flushPromises();

      expect(pickerDay(wrapper.findComponent({ name: 'VDatePicker' }).props('modelValue'))).toBe('2026-01-14');
    });

    it('opens the time picker on the time of the value in the zone', async () => {
      const { wrapper } = mountIn('America/New_York', '2026-07-15T16:00:00+02:00');
      await wrapper.findAll('input')[1].trigger('click');
      await flushPromises();

      expect(pickerTime(wrapper.findComponent({ name: 'VTimePicker' }).props('modelValue'))).toBe('10:00');
    });
  });

  describe('pickers on a day the browser zone changes its offset', () => {
    it('opens the date picker on a day the browser zone skips midnight', async () => {
      browserZone('America/Santiago');
      const control = new Field<string | null>({ value: '2026-09-06T00:30:00+02:00' });
      const wrapper = mountDateTime({ control, timeZone: 'Europe/Ljubljana' });
      await flushPromises();
      expect(inputs(wrapper)).toEqual(['2026-09-06', '00:30']);

      await wrapper.findAll('input')[0].trigger('click');
      await flushPromises();
      expect(pickerDay(wrapper.findComponent({ name: 'VDatePicker' }).props('modelValue'))).toBe('2026-09-06');
    });

    it('opens the time picker on a time the browser zone skips', async () => {
      browserZone('America/New_York');
      const control = new Field<string | null>({ value: '2026-03-08T02:30:00+01:00' });
      const wrapper = mountDateTime({ control, timeZone: 'Europe/Ljubljana' });
      await flushPromises();
      expect(inputs(wrapper)).toEqual(['2026-03-08', '02:30']);

      await wrapper.findAll('input')[1].trigger('click');
      await flushPromises();
      expect(pickerTime(wrapper.findComponent({ name: 'VTimePicker' }).props('modelValue'))).toBe('02:30');
    });

    it('writes a time the browser zone skips with the offset of the chosen zone', async () => {
      browserZone('America/New_York');
      const control = new Field<string | null>({ value: '2026-03-08T01:00:00+01:00' });
      const wrapper = mountDateTime({ control, timeZone: 'Europe/Ljubljana' });

      await typeTime(wrapper, '02:30');
      expect(control.value).toBe('2026-03-08T02:30:00+01:00');
    });
  });

  describe('the timeZone setting', () => {
    it('applies the setting where the prop is not given', async () => {
      browserZone('Europe/Ljubljana');
      const control = new Field<string | null>({ value: '2026-07-15T16:00:00+02:00' });
      const wrapper = mountDateTime({ control }, { timeZone: 'America/New_York' });

      await flushPromises();
      expect(inputs(wrapper)[1]).toBe('10:00');
      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00-04:00');
    });

    it('lets the prop override the setting', async () => {
      browserZone('Europe/Ljubljana');
      const control = new Field<string | null>({ value: '2026-07-15T16:00:00+02:00' });
      const wrapper = mountDateTime({ control, timeZone: 'Asia/Tokyo' }, { timeZone: 'America/New_York' });

      await flushPromises();
      expect(inputs(wrapper)).toEqual(['2026-07-15', '23:00']);
      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00+09:00');
    });

    it('applies the wall setting where the prop is not given', async () => {
      browserZone('America/New_York');
      const control = new Field<string | null>({ value: '2026-03-08T01:00:00' });
      const wrapper = mountDateTime({ control }, { timeZone: 'wall' });

      await typeTime(wrapper, '02:30');
      expect(control.value).toBe('2026-03-08T02:30:00');
    });

    it('lets an IANA prop override the wall setting', async () => {
      browserZone('Europe/Ljubljana');
      const control = new Field<string | null>({ value: '2026-07-15T10:00:00-04:00' });
      const wrapper = mountDateTime({ control, timeZone: 'America/New_York' }, { timeZone: 'wall' });

      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00-04:00');
    });
  });

  describe('wall', () => {
    const mountWall = (value: string | null, props: Record<string, any> = {}) => {
      browserZone('America/New_York');
      const control = new Field<string | null>({ value });
      return { control, wrapper: mountDateTime({ control, timeZone: 'wall', ...props }) };
    };

    it.each([
      ['2026-03-08T02:30:00', '2026-03-08', '02:30'],
      ['2026-03-08T02:30', '2026-03-08', '02:30'],
      ['2026-03-08 02:30:00', '2026-03-08', '02:30'],
      ['2026-11-01T01:30:00', '2026-11-01', '01:30'],
      ['2026-07-15T10:00:00+02:00', '2026-07-15', '10:00'],
      ['2026-01-15T23:00:00Z', '2026-01-15', '23:00'],
      ['2026-01-15T09:00:00.250-08:00', '2026-01-15', '09:00'],
    ])('shows %s by its date and time as written, without writing into the field', async (value, day, time) => {
      const { control, wrapper } = mountWall(value);

      await flushPromises();
      expect(inputs(wrapper)).toEqual([day, time]);
      expect(control.value).toBe(value);
      expect(control.isChanged).toBe(false);
    });

    it('shows a value it cannot read as written, reports an error and leaves the value', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { control, wrapper } = mountWall('not a date');

      await flushPromises();
      expect(inputs(wrapper)).toEqual(['not a date', '']);
      expect(control.value).toBe('not a date');
      expect(errorCodes(control)).toEqual(['vuetify-inputs.invalid_date']);
    });

    it('writes a time the browser zone skips as typed, without an offset', async () => {
      const { control, wrapper } = mountWall('2026-03-08T01:00:00');

      await typeTime(wrapper, '02:30');
      expect(control.value).toBe('2026-03-08T02:30:00');
      expect(inputs(wrapper)[1]).toBe('02:30');
    });

    it('writes a time the browser zone repeats as typed, without an offset', async () => {
      const { control, wrapper } = mountWall('2026-11-01T00:30:00');

      await typeTime(wrapper, '01:45');
      expect(control.value).toBe('2026-11-01T01:45:00');
    });

    it('writes the date and time of a value given with an offset once it is edited', async () => {
      const { control, wrapper } = mountWall('2026-07-15T10:00:00+02:00');

      await typeTime(wrapper, '11:30');
      expect(control.value).toBe('2026-07-15T11:30:00');
    });

    it('keeps the time when the date is moved onto a day the browser zone skips it', async () => {
      const { control, wrapper } = mountWall('2026-03-07T02:30:00');

      await typeDate(wrapper, '2026-03-08');
      expect(control.value).toBe('2026-03-08T02:30:00');
      expect(inputs(wrapper)).toEqual(['2026-03-08', '02:30']);
    });

    it('opens the time picker on a time the browser zone skips', async () => {
      const { wrapper } = mountWall('2026-03-08T02:30:00');
      await wrapper.findAll('input')[1].trigger('click');
      await flushPromises();

      expect(pickerTime(wrapper.findComponent({ name: 'VTimePicker' }).props('modelValue'))).toBe('02:30');
    });
  });

  describe('an unknown zone', () => {
    it('warns once per name and behaves as the browser zone', async () => {
      browserZone('Europe/Ljubljana');
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const first = new Field<string | null>({ value: '2026-01-15T09:00:00Z' });
      const wrapper = mountDateTime({ control: first, timeZone: 'Mars/Olympus_Mons' });
      await flushPromises();
      expect(inputs(wrapper)).toEqual(['2026-01-15', '10:00']);
      expect(first.isChanged).toBe(false);

      await typeTime(wrapper, '11:30');
      expect(first.value).toBe('2026-01-15T11:30:00+01:00');

      const second = new Field<string | null>({ value: '2026-07-15T09:00:00Z' });
      mountDateTime({ control: second, timeZone: 'Mars/Olympus_Mons' });
      await flushPromises();

      const mentions = (name: string) =>
        warn.mock.calls.filter((args) => args.some((arg) => String(arg).includes(name))).length;
      expect(mentions('Mars/Olympus_Mons')).toBe(1);

      mountDateTime({ control: new Field<string | null>({ value: null }), timeZone: 'Venus/Maxwell' });
      await flushPromises();
      expect(mentions('Venus/Maxwell')).toBe(1);
    });
  });

  describe.each([[undefined], ['Europe/Ljubljana'], ['Pacific/Kiritimati'], ['wall'], ['Mars/Nowhere']])(
    'modes without a zone, with timeZone %s',
    (timeZone) => {
      it('shows and writes a time the browser zone skips today in time mode', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        browserZone('America/New_York');
        useFakeDate(new Date('2026-03-08T12:00:00-04:00'));
        const control = new Field<string | null>({ value: '02:30:00' });
        const wrapper = mountDateTime({ control, inputType: 'time', timeZone });

        await flushPromises();
        expect(inputs(wrapper)).toEqual(['02:30']);
        expect(control.isChanged).toBe(false);
        await typeAndLeave(wrapper.find('input'), '02:15');
        expect(control.value).toBe('02:15:00');
      });

      it('keeps a time on the day the browser zone in Europe changes its offset in time mode', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        browserZone('Europe/Ljubljana');
        useFakeDate(new Date('2026-03-29T12:00:00+02:00'));
        const control = new Field<string | null>({ value: '02:30:00' });
        const wrapper = mountDateTime({ control, inputType: 'time', timeZone });

        await flushPromises();
        expect(inputs(wrapper)).toEqual(['02:30']);
        await wrapper.find('input').trigger('click');
        await flushPromises();
        expect(pickerTime(wrapper.findComponent({ name: 'VTimePicker' }).props('modelValue'))).toBe('02:30');
      });

      it('shows and writes a date without an offset in date mode', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        browserZone('America/New_York');
        const control = new Field<string | null>({ value: '2026-03-08' });
        const wrapper = mountDateTime({ control, inputType: 'date', timeZone });

        await flushPromises();
        expect(inputs(wrapper)).toEqual(['2026-03-08']);
        expect(control.isChanged).toBe(false);
        await typeAndLeave(wrapper.find('input'), '2026-11-01');
        expect(control.value).toBe('2026-11-01');
      });

      it.each([
        ['Asia/Tokyo', '2026-07-15T23:30:00+02:00', '2026-07-15'],
        ['America/New_York', '2026-07-15T00:30:00+02:00', '2026-07-15'],
        ['Pacific/Pago_Pago', '2026-07-15T05:00:00Z', '2026-07-15'],
        ['Pacific/Kiritimati', '2026-07-15T23:00:00-05:00', '2026-07-15'],
      ])(
        'shows the date part of a value with an offset as written in date mode, with the browser in %s',
        async (browser, value, shown) => {
          vi.spyOn(console, 'warn').mockImplementation(() => {});
          browserZone(browser);
          const control = new Field<string | null>({ value });
          const wrapper = mountDateTime({ control, inputType: 'date', timeZone });

          await flushPromises();
          expect(inputs(wrapper)).toEqual([shown]);
          expect(control.value).toBe(value);
          expect(control.isChanged).toBe(false);
          await wrapper.find('input').trigger('click');
          await flushPromises();
          expect(pickerDay(wrapper.findComponent({ name: 'VDatePicker' }).props('modelValue'))).toBe(shown);
        },
      );

      it('writes a date without an offset once a date with an offset is edited in date mode', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        browserZone('Asia/Tokyo');
        const control = new Field<string | null>({ value: '2026-07-15T23:30:00+02:00' });
        const wrapper = mountDateTime({ control, inputType: 'date', timeZone });

        await typeAndLeave(wrapper.find('input'), '2026-07-20');
        expect(control.value).toBe('2026-07-20');
      });

      it.each([
        ['not a date', ['not a date', ''], 'invalid_date'],
        ['2026-02-30T10:00:00', ['2026-02-30', '10:00:00'], 'invalid_date'],
        ['2026-02-30T10:00:00Z', ['2026-02-30', '10:00:00Z'], 'invalid_date'],
        ['2026-07-15T25:00:00+02:00', ['2026-07-15', '25:00:00+02:00'], 'invalid_time'],
      ])(
        'shows %s, which is not a date and time, as written in datetime mode and reports an error',
        async (value, shown, code) => {
          vi.spyOn(console, 'warn').mockImplementation(() => {});
          vi.spyOn(console, 'error').mockImplementation(() => {});
          const control = new Field<string | null>({ value });
          const wrapper = mountDateTime({ control, timeZone });

          await flushPromises();
          expect(inputs(wrapper)).toEqual(shown);
          expect(control.value).toBe(value);
          expect(errorCodes(control)).toEqual([`vuetify-inputs.${code}`]);
        },
      );

      it.each(['not a date', '2026-02-30', '2026-13-01', '2026-02-30T10:00:00Z', '2026-07-15T25:00:00+02:00'])(
        'shows %s, which is not a date, as written in date mode and reports an error',
        async (value) => {
          vi.spyOn(console, 'warn').mockImplementation(() => {});
          vi.spyOn(console, 'error').mockImplementation(() => {});
          const control = new Field<string | null>({ value });
          const wrapper = mountDateTime({ control, inputType: 'date', timeZone });

          await flushPromises();
          expect(inputs(wrapper)).toEqual([value]);
          expect(control.value).toBe(value);
          expect(errorCodes(control)).toEqual(['vuetify-inputs.invalid_date']);
        },
      );
    },
  );

  describe.each(['America/Denver', 'Asia/Tokyo'])(
    'a bound value that cannot be read, with the browser in %s',
    (browser) => {
      const mountUnreadable = (value: string | null, props: Record<string, any> = {}) => {
        browserZone(browser);
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const control = new Field<string | null>({ value });
        const form = new Group({ when: control });
        const wrapper = mountDateTime({ control, ...props });
        return { control, error, form, wrapper };
      };

      const notADate = 'it is not a date';
      const noDay = 'the day does not exist';
      const noTime = 'the time does not exist';

      describe.each([[undefined], ['Europe/Ljubljana'], ['wall']])('with timeZone %s', (timeZone) => {
        it.each([
          ['datetime', 'not a date', ['not a date', ''], 'invalid_date', notADate],
          ['datetime', '20260715', ['20260715', ''], 'invalid_date', notADate],
          ['datetime', '2026-07-15Tfoo', ['2026-07-15', 'foo'], 'invalid_time', notADate],
          ['datetime', '2026-02-30', ['2026-02-30', ''], 'invalid_date', noDay],
          ['datetime', '2026-13-01', ['2026-13-01', ''], 'invalid_date', noDay],
          ['datetime', '2026-02-30T10:00:00Z', ['2026-02-30', '10:00:00Z'], 'invalid_date', noDay],
          ['datetime', '2026-07-15T25:00:00+02:00', ['2026-07-15', '25:00:00+02:00'], 'invalid_time', noTime],
          ['date', 'not a date', ['not a date'], 'invalid_date', notADate],
          ['date', '20260715', ['20260715'], 'invalid_date', notADate],
          ['date', '2026-07-15Tfoo', ['2026-07-15Tfoo'], 'invalid_date', notADate],
          ['date', '2026-02-30', ['2026-02-30'], 'invalid_date', noDay],
          ['date', '2026-13-01', ['2026-13-01'], 'invalid_date', noDay],
          ['date', '2026-02-30T10:00:00Z', ['2026-02-30T10:00:00Z'], 'invalid_date', noDay],
          ['date', '2026-07-15T25:00:00+02:00', ['2026-07-15T25:00:00+02:00'], 'invalid_date', noTime],
          ['time', 'not a date', ['not a date'], 'invalid_time', 'it is not a time'],
          ['time', '25:00:00', ['25:00:00'], 'invalid_time', noTime],
          ['time', '10:60', ['10:60'], 'invalid_time', noTime],
        ])(
          'in %s mode shows %s as written, reports %s on the control and %s once on the console',
          async (inputType, value, shown, code, reason) => {
            const { control, error, form, wrapper } = mountUnreadable(value, { inputType, timeZone });

            await flushPromises();
            expect(inputs(wrapper)).toEqual(shown);
            expect(control.value).toBe(value);
            expect(control.isChanged).toBe(false);
            expect(errorCodes(control)).toEqual([`vuetify-inputs.${code}`]);
            expect(form.valid).toBe(false);
            expect(error).toHaveBeenCalledTimes(1);
            expect(error).toHaveBeenCalledWith(`DfDateTime "When" cannot read its value "${value}": ${reason}.`);

            await wrapper.setProps({ label: 'Then' });
            await flushPromises();
            expect(error).toHaveBeenCalledTimes(1);
          },
        );

        it('shows the error under the field once the field is touched', async () => {
          const { control, wrapper } = mountUnreadable('2026-02-30T10:00:00', { timeZone });

          await flushPromises();
          expect(control.touched).toBe(false);
          expect(wrapper.text()).not.toContain('Not a valid date.');

          control.touched = true;
          await flushPromises();
          expect(wrapper.text()).toContain('Not a valid date.');
        });

        it('leaves the value and the error when the fields are left unedited', async () => {
          const { control, wrapper } = mountUnreadable('2026-02-30T10:00:00', { timeZone });
          await flushPromises();

          for (const input of wrapper.findAll('input')) {
            await input.trigger('focus');
            await input.trigger('blur');
          }
          await flushPromises();
          expect(control.value).toBe('2026-02-30T10:00:00');
          expect(inputs(wrapper)).toEqual(['2026-02-30', '10:00:00']);
          expect(errorCodes(control)).toEqual(['vuetify-inputs.invalid_date']);
        });

        it('keeps the error while the text typed into the part is not a date', async () => {
          const { control, wrapper } = mountUnreadable('2026-02-30T10:00:00', { timeZone });

          await typeDate(wrapper, '2026-02-31');
          expect(control.value).toBe('2026-02-30T10:00:00');
          expect(errorCodes(control)).toEqual(['vuetify-inputs.invalid_date']);
        });

        it('writes the edited date with the time it can read and clears the error', async () => {
          const { control, error, form, wrapper } = mountUnreadable('2026-02-30T10:00:00', { timeZone });

          await typeDate(wrapper, '2026-02-28');
          expect(control.value).toMatch(/^2026-02-28T10:00:00/);
          expect(inputs(wrapper)).toEqual(['2026-02-28', '10:00']);
          expect(control.errors).toEqual([]);
          expect(form.valid).toBe(true);
          expect(error).toHaveBeenCalledTimes(1);
        });

        it('writes the edited time with the current date where the date cannot be read', async () => {
          useFakeDate(new Date('2026-07-01T12:00:00Z'));
          const { control, wrapper } = mountUnreadable('2026-02-30T10:00:00', { timeZone });

          await typeTime(wrapper, '11:00');
          expect(control.value).toMatch(/^2026-07-01T11:00:00/);
          expect(control.errors).toEqual([]);
        });

        it('writes the edited time and clears the error in time mode', async () => {
          const { control, wrapper } = mountUnreadable('25:00:00', { inputType: 'time', timeZone });

          await typeAndLeave(wrapper.find('input'), '10:15');
          expect(control.value).toBe('10:15:00');
          expect(control.errors).toEqual([]);
        });

        it('writes the edited date and clears the error in date mode', async () => {
          const { control, wrapper } = mountUnreadable('2026-02-30T10:00:00Z', { inputType: 'date', timeZone });

          await typeAndLeave(wrapper.find('input'), '2026-02-28');
          expect(control.value).toBe('2026-02-28');
          expect(control.errors).toEqual([]);
        });

        it('clears the error and the reported value once a value it can read is bound', async () => {
          const { control, error, form, wrapper } = mountUnreadable('not a date', { timeZone });
          await flushPromises();

          control.value = '2026-07-15T10:00:00';
          await flushPromises();
          expect(control.errors).toEqual([]);
          expect(form.valid).toBe(true);
          expect(inputs(wrapper)[0]).toBe('2026-07-15');

          control.value = 'not a date';
          await flushPromises();
          expect(errorCodes(control)).toEqual(['vuetify-inputs.invalid_date']);
          expect(error).toHaveBeenCalledTimes(2);
        });

        it('reports each distinct value it cannot read', async () => {
          const { control, error, wrapper } = mountUnreadable('2026-02-30T10:00:00', { timeZone });
          await flushPromises();

          control.value = '2026-07-15T25:00:00';
          await flushPromises();
          expect(error).toHaveBeenCalledTimes(2);
          expect(errorCodes(control)).toEqual(['vuetify-inputs.invalid_time']);
          expect(inputs(wrapper)).toEqual(['2026-07-15', '25:00:00']);
        });

        it('reports nothing for a value it can read or an empty value', async () => {
          const { control, error } = mountUnreadable('2026-07-15T10:00:00', { timeZone });
          await flushPromises();
          control.value = null;
          await flushPromises();
          control.value = '';
          await flushPromises();

          expect(error).not.toHaveBeenCalled();
          expect(control.errors).toEqual([]);
        });

        it('does not read an offset beyond 23:59', async () => {
          const { control, error, wrapper } = mountUnreadable('2026-07-15T10:00:00+99:99', { timeZone });

          await flushPromises();
          expect(inputs(wrapper)).toEqual(['2026-07-15', '10:00:00+99:99']);
          expect(errorCodes(control)).toEqual(['vuetify-inputs.invalid_time']);
          expect(error).toHaveBeenCalledWith(
            'DfDateTime "When" cannot read its value "2026-07-15T10:00:00+99:99": it is not a date.',
          );
        });

        it.each([['datetime'], ['date'], ['time']])(
          'reports a bound value that is not a string in %s mode as not read',
          async (inputType) => {
            browserZone(browser);
            const error = vi.spyOn(console, 'error').mockImplementation(() => {});
            const control = new Field<any>({ value: 20260715 });
            const wrapper = mountDateTime({ control, inputType, timeZone });

            await flushPromises();
            expect(inputs(wrapper)[0]).toBe('20260715');
            expect(errorCodes(control)).toEqual([`vuetify-inputs.invalid_${inputType === 'time' ? 'time' : 'date'}`]);
            expect(error).toHaveBeenCalledTimes(1);
          },
        );

        it('moves the error to a control that replaces the bound one', async () => {
          const { control, wrapper } = mountUnreadable('2026-02-30T10:00:00', { timeZone });
          await flushPromises();
          const next = new Field<string | null>({ value: '2026-02-31T10:00:00' });

          await wrapper.setProps({ control: next });
          await flushPromises();
          expect(control.errors).toEqual([]);
          expect(errorCodes(next)).toEqual(['vuetify-inputs.invalid_date']);

          await wrapper.setProps({ control: new Field<string | null>({ value: '2026-07-15T10:00:00' }) });
          await flushPromises();
          expect(next.errors).toEqual([]);
        });
      });

      it('removes the error of typed text that is not a date once the shown text is typed again', async () => {
        browserZone(browser);
        const control = new Field<string | null>({ value: '2026-07-15T10:00:00' });
        const wrapper = mountDateTime({ control, timeZone: 'wall' });

        await typeDate(wrapper, 'not a date');
        expect(errorCodes(control)).toEqual(['vuetify-inputs.invalid_date']);

        await typeDate(wrapper, '2026-07-15');
        expect(control.errors).toEqual([]);
        expect(control.value).toBe('2026-07-15T10:00:00');
      });

      it('names the field by its name where it has no label', async () => {
        const { error } = mountUnreadable('not a date', { label: undefined });

        await flushPromises();
        expect(error).toHaveBeenCalledWith('DfDateTime "when" cannot read its value "not a date": it is not a date.');
      });

      it('shows the text and, once touched, the error where no control is bound', async () => {
        browserZone(browser);
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const wrapper = mount(DfDateTime, { props: { label: 'When', modelValue: '2026-02-30', inputType: 'date' } });
        const input = wrapper.find('input');

        await flushPromises();
        expect(inputs(wrapper)).toEqual(['2026-02-30']);
        expect(wrapper.text()).not.toContain('Not a valid date.');
        expect(error).toHaveBeenCalledTimes(1);

        await input.trigger('focus');
        await input.trigger('blur');
        await flushPromises();
        expect(wrapper.text()).toContain('Not a valid date.');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
      });
    },
  );
});
