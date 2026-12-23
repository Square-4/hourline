import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  formatRangeTitle,
  formatTime,
  fromTimeInput,
  isDayKey,
  snap,
  startOfWeek,
  toTimeInput,
} from '../src/lib/dates';

describe('dates', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('counts days between keys', () => {
    expect(daysBetween('2027-01-03', '2027-01-09')).toBe(6);
    expect(daysBetween('2027-01-09', '2027-01-03')).toBe(-6);
  });

  it('starts weeks on Sunday', () => {
    expect(startOfWeek('2027-01-06')).toBe('2027-01-03');
    expect(startOfWeek('2027-01-03')).toBe('2027-01-03');
  });

  it('validates day keys', () => {
    expect(isDayKey('2027-01-04')).toBe(true);
    expect(isDayKey('2027-02-30')).toBe(false);
    expect(isDayKey('hello')).toBe(false);
  });

  it('snaps to 15 minutes', () => {
    expect(snap(547)).toBe(540);
    expect(snap(553)).toBe(555);
  });

  it('round-trips time inputs, with 23:59 meaning end of day', () => {
    expect(fromTimeInput(toTimeInput(570))).toBe(570);
    expect(fromTimeInput('23:59')).toBe(1440);
    expect(toTimeInput(1440)).toBe('23:59');
    expect(fromTimeInput('25:00')).toBeNull();
  });

  it('formats short times', () => {
    expect(formatTime(540)).toBe('9am');
    expect(formatTime(870)).toBe('2:30pm');
    expect(formatTime(0)).toBe('12am');
  });

  it('titles ranges', () => {
    expect(formatRangeTitle('2027-01-03', '2027-01-09')).toBe('January 2027');
    expect(formatRangeTitle('2027-01-31', '2027-02-06')).toBe('Jan – Feb 2027');
    expect(formatRangeTitle('2026-12-27', '2027-01-02')).toBe('Dec 2026 – Jan 2027');
  });
});
