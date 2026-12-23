import { InvalidInputError } from '../date/errors';
import {
  assertPatientProfileDates,
  normalizePatientProfileInput,
  PATIENT_PROFILE_TEXT_MAX_LENGTH,
} from './patientProfile';

const base = { name: 'Margaret Chen' };

describe('normalizePatientProfileInput', () => {
  it('trims the name', () => {
    expect(
      normalizePatientProfileInput({ name: '  Margaret Chen  ' }).name,
    ).toBe('Margaret Chen');
  });

  it('refuses a blank, whitespace-only, missing or non-text name', () => {
    for (const name of ['', '   ', null, undefined, 5]) {
      expect(() => normalizePatientProfileInput({ name })).toThrow(
        InvalidInputError,
      );
    }
  });

  it('date of birth null, undefined or empty is null; a real date is kept; a fake one refused', () => {
    for (const dateOfBirth of [null, undefined, '']) {
      expect(
        normalizePatientProfileInput({ ...base, dateOfBirth }).dateOfBirth,
      ).toBeNull();
    }
    expect(
      normalizePatientProfileInput({ ...base, dateOfBirth: '1958-03-14' })
        .dateOfBirth,
    ).toBe('1958-03-14');
    for (const dateOfBirth of ['1958-02-30', 'March 1958', 19580314]) {
      expect(() =>
        normalizePatientProfileInput({ ...base, dateOfBirth }),
      ).toThrow(InvalidInputError);
    }
  });

  it('refuses a name over the limit and keeps one at it', () => {
    const max = PATIENT_PROFILE_TEXT_MAX_LENGTH;
    expect(max).toBe(200);
    expect(
      normalizePatientProfileInput({ name: `  ${'a'.repeat(max)}  ` }).name,
    ).toHaveLength(max);
    expect(() =>
      normalizePatientProfileInput({ name: 'a'.repeat(max + 1) }),
    ).toThrow(InvalidInputError);
  });

  it('does not change the input and is repeatable', () => {
    const input = {
      name: '  Margaret Chen ',
      dateOfBirth: '',
    };
    const copy = JSON.parse(JSON.stringify(input));
    const first = normalizePatientProfileInput(input);
    expect(input).toEqual(copy);
    expect(normalizePatientProfileInput(input)).toEqual(first);
    expect(normalizePatientProfileInput(first)).toEqual(first);
  });
});

describe('assertPatientProfileDates', () => {
  const today = '2026-12-05';

  it('the date of birth may be today, not tomorrow', () => {
    expect(() =>
      assertPatientProfileDates({ dateOfBirth: today }, today),
    ).not.toThrow();
    const run = () =>
      assertPatientProfileDates({ dateOfBirth: '2026-12-06' }, today);
    expect(run).toThrow(InvalidInputError);
    expect(run).toThrow('The date of birth cannot be in the future.');
  });

  it('accepts a profile with no date of birth', () => {
    expect(() =>
      assertPatientProfileDates({ dateOfBirth: null }, today),
    ).not.toThrow();
  });
});
