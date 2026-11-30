import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { dateInZone } from '@/index';

describe('dateInZone', () => {
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['2026-07-15T21:59:59Z', 'Europe/Ljubljana', '2026-07-15'],
    ['2026-07-15T22:00:00Z', 'Europe/Ljubljana', '2026-07-16'],
    ['2026-07-15T23:30:00+02:00', 'UTC', '2026-07-15'],
    ['2026-07-15T23:30:00+02:00', 'Asia/Tokyo', '2026-07-16'],
    ['2026-07-15T00:30:00+02:00', 'America/New_York', '2026-07-14'],
    ['2026-07-15T10:00:00Z', 'Pacific/Kiritimati', '2026-07-16'],
    ['2026-07-15T10:00:00Z', 'Pacific/Pago_Pago', '2026-07-14'],
    ['2026-07-15T10:00:00.250+0200', 'UTC', '2026-07-15'],
    ['2026-07-15T01:00:00+02', 'UTC', '2026-07-14'],
    ['2026-07-15 23:30:00+02:00', 'Asia/Tokyo', '2026-07-16'],
  ])('gives the date of %s in %s', (value, timeZone, date) => {
    expect(dateInZone(value, timeZone)).toBe(date);
  });

  // Europe/Ljubljana goes from +01:00 to +02:00 at 2026-03-29T01:00Z and back at 2026-10-25T01:00Z;
  // America/New_York goes from -05:00 to -04:00 at 2026-03-08T07:00Z and back at 2026-11-01T06:00Z.
  it.each([
    ['2026-03-28T23:30:00Z', 'Europe/Ljubljana', '2026-03-29'],
    ['2026-03-29T21:59:00Z', 'Europe/Ljubljana', '2026-03-29'],
    ['2026-03-29T22:00:00Z', 'Europe/Ljubljana', '2026-03-30'],
    ['2026-10-24T22:00:00Z', 'Europe/Ljubljana', '2026-10-25'],
    ['2026-10-25T22:30:00Z', 'Europe/Ljubljana', '2026-10-25'],
    ['2026-10-25T23:00:00Z', 'Europe/Ljubljana', '2026-10-26'],
    ['2026-03-08T04:30:00Z', 'America/New_York', '2026-03-07'],
    ['2026-03-09T03:30:00Z', 'America/New_York', '2026-03-08'],
    ['2026-03-09T04:00:00Z', 'America/New_York', '2026-03-09'],
    ['2026-11-02T04:30:00Z', 'America/New_York', '2026-11-01'],
    ['2026-11-02T05:00:00Z', 'America/New_York', '2026-11-02'],
  ])('gives the date of %s in %s with the offset in force at that instant', (value, timeZone, date) => {
    expect(dateInZone(value, timeZone)).toBe(date);
  });

  it.each([
    ['Asia/Tokyo', '2026-07-16'],
    ['America/Los_Angeles', '2026-07-15'],
    ['Pacific/Pago_Pago', '2026-07-15'],
  ])('gives the date in the browser zone, %s, without a zone', (browser, date) => {
    vi.stubEnv('TZ', browser);
    expect(dateInZone('2026-07-15T23:30:00+02:00')).toBe(date);
  });

  it('gives the date of a time the browser zone skips', () => {
    vi.stubEnv('TZ', 'America/Santiago');
    // 2026-09-06 00:00-01:00 does not exist in America/Santiago
    expect(dateInZone('2026-09-06T04:30:00Z')).toBe('2026-09-06');
  });

  it.each([['2026-07-15T23:30:00+02:00'], ['2026-07-15T23:30:00Z'], ['2026-07-15T00:30:00-11:00'], ['2026-07-15']])(
    "gives the date part of %s as written with 'wall'",
    (value) => {
      expect(dateInZone(value, 'wall')).toBe('2026-07-15');
    },
  );

  it.each([['2026-07-15'], ['2026-07-15T23:30:00'], ['2026-07-15T23:30'], ['2026-07-15 00:30:00']])(
    'gives the date part of %s, which has no offset, as written',
    (value) => {
      vi.stubEnv('TZ', 'Asia/Tokyo');
      expect(dateInZone(value)).toBe('2026-07-15');
      expect(dateInZone(value, 'America/New_York')).toBe('2026-07-15');
    },
  );

  it.each([
    [''],
    ['not a date'],
    ['15.07.2026'],
    ['2026-02-30T10:00:00Z'],
    ['2026-13-01'],
    ['2026-07-15T25:00:00Z'],
    ['2026-07-15Tnoon'],
  ])('gives null for %j', (value) => {
    expect(dateInZone(value, 'Europe/Ljubljana')).toBeNull();
    expect(dateInZone(value, 'wall')).toBeNull();
    expect(dateInZone(value)).toBeNull();
  });

  it('uses the browser zone for an unknown zone name and reports it', () => {
    vi.stubEnv('TZ', 'Asia/Tokyo');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(dateInZone('2026-07-15T23:30:00+02:00', 'Mars/Date_Line')).toBe('2026-07-16');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Mars/Date_Line'));
  });
});
