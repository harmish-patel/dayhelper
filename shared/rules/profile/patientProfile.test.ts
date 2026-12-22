import { InvalidInputError } from '../date/errors';
import {
  assertPatientProfileDates,
  normalizePatientProfileInput,
  PATIENT_PROFILE_PHONE_MAX_LENGTH,
  PATIENT_PROFILE_TEXT_MAX_LENGTH,
} from './patientProfile';

const base = { name: 'Margaret Chen' };

describe('normalizePatientProfileInput', () => {
  it('criterion 1: trims the name', () => {
    expect(
      normalizePatientProfileInput({ name: '  Margaret Chen  ' }).name,
    ).toBe('Margaret Chen');
  });

  it('criterion 2: refuses a blank, whitespace-only, missing or non-text name', () => {
    for (const name of ['', '   ', null, undefined, 5]) {
      expect(() => normalizePatientProfileInput({ name })).toThrow(
        InvalidInputError,
      );
    }
  });

  it('criterion 3: blank optional text becomes null, other text is trimmed', () => {
    for (const blank of [null, undefined, '', '   ']) {
      const result = normalizePatientProfileInput({
        ...base,
        physicianName: blank,
        careCenterName: blank,
        physicianPhone: blank,
        carePartnerName: blank,
      });
      expect(result.physicianName).toBeNull();
      expect(result.careCenterName).toBeNull();
      expect(result.physicianPhone).toBeNull();
      expect(result.carePartnerName).toBeNull();
    }
    const result = normalizePatientProfileInput({
      ...base,
      physicianName: ' Dr. Patel ',
      careCenterName: ' Mercy Clinic ',
      physicianPhone: ' 555-0100 ',
      carePartnerName: ' Ana Lopez ',
    });
    expect(result.physicianName).toBe('Dr. Patel');
    expect(result.careCenterName).toBe('Mercy Clinic');
    expect(result.physicianPhone).toBe('555-0100');
    expect(result.carePartnerName).toBe('Ana Lopez');
  });

  it('criterion 4: a blank care partner name drops the relation', () => {
    for (const carePartnerName of [null, undefined, '', '  ']) {
      const result = normalizePatientProfileInput({
        ...base,
        carePartnerName,
        carePartnerRelation: 'SPOUSE_PARTNER',
      });
      expect(result.carePartnerName).toBeNull();
      expect(result.carePartnerRelation).toBeNull();
    }
  });

  it('criterion 5: keeps a care partner name with its relation', () => {
    const result = normalizePatientProfileInput({
      ...base,
      carePartnerName: 'Ana Lopez',
      carePartnerRelation: 'FRIEND_ADVOCATE',
    });
    expect(result.carePartnerName).toBe('Ana Lopez');
    expect(result.carePartnerRelation).toBe('FRIEND_ADVOCATE');
  });

  it('a named care partner may have no relation, but an unknown one is refused', () => {
    expect(
      normalizePatientProfileInput({ ...base, carePartnerName: 'Ana' })
        .carePartnerRelation,
    ).toBeNull();
    expect(() =>
      normalizePatientProfileInput({
        ...base,
        carePartnerName: 'Ana',
        carePartnerRelation: 'NEIGHBOUR',
      }),
    ).toThrow(InvalidInputError);
  });

  it('criterion 6: keeps a real diagnosis month, refuses a bad one, null becomes null', () => {
    expect(
      normalizePatientProfileInput({ ...base, diagnosisYearMonth: '2025-06' })
        .diagnosisYearMonth,
    ).toBe('2025-06');
    for (const diagnosisYearMonth of [
      '2025-13',
      '2025-00',
      '2025-6',
      'soon',
      202506,
    ]) {
      expect(() =>
        normalizePatientProfileInput({ ...base, diagnosisYearMonth }),
      ).toThrow(InvalidInputError);
    }
    for (const diagnosisYearMonth of [null, undefined]) {
      expect(
        normalizePatientProfileInput({ ...base, diagnosisYearMonth })
          .diagnosisYearMonth,
      ).toBeNull();
    }
  });

  it('criterion 7: under evaluation refuses a month and keeps no month', () => {
    expect(() =>
      normalizePatientProfileInput({
        ...base,
        underEvaluation: true,
        diagnosisYearMonth: '2025-05',
      }),
    ).toThrow(InvalidInputError);
    const result = normalizePatientProfileInput({
      ...base,
      underEvaluation: true,
    });
    expect(result.underEvaluation).toBe(true);
    expect(result.diagnosisYearMonth).toBeNull();
  });

  it('criterion 8: date of birth null, undefined or empty is null; a real date is kept; a fake one refused', () => {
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

  it('criterion 9: refuses text over the limits and keeps text at them', () => {
    const text = (n: number) => 'a'.repeat(n);
    const max = PATIENT_PROFILE_TEXT_MAX_LENGTH;
    expect(max).toBe(200);
    expect(PATIENT_PROFILE_PHONE_MAX_LENGTH).toBe(40);
    const atLimit = normalizePatientProfileInput({
      name: text(max),
      physicianName: text(max),
      careCenterName: text(max),
      carePartnerName: text(max),
      physicianPhone: text(40),
    });
    expect(atLimit.name).toHaveLength(max);
    expect(atLimit.physicianPhone).toHaveLength(40);
    for (const over of [
      { name: text(max + 1) },
      { physicianName: text(max + 1) },
      { careCenterName: text(max + 1) },
      { carePartnerName: text(max + 1) },
      { physicianPhone: text(41) },
    ]) {
      expect(() => normalizePatientProfileInput({ ...base, ...over })).toThrow(
        InvalidInputError,
      );
    }
    // the limit applies after trimming
    expect(
      normalizePatientProfileInput({ name: `  ${text(max)}  ` }).name,
    ).toHaveLength(max);
  });

  it('refuses optional text that is not text', () => {
    expect(() =>
      normalizePatientProfileInput({ ...base, physicianName: 7 }),
    ).toThrow(InvalidInputError);
  });

  it('criterion 10: does not change the input and is repeatable', () => {
    const input = {
      name: '  Margaret Chen ',
      dateOfBirth: '',
      physicianName: ' ',
      carePartnerName: ' Ana ',
      carePartnerRelation: 'FAMILY_MEMBER',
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

  it('criterion 5: the date of birth may be today, not tomorrow', () => {
    expect(() =>
      assertPatientProfileDates(
        { dateOfBirth: today, diagnosisYearMonth: null },
        today,
      ),
    ).not.toThrow();
    const run = () =>
      assertPatientProfileDates(
        { dateOfBirth: '2026-12-06', diagnosisYearMonth: null },
        today,
      );
    expect(run).toThrow(InvalidInputError);
    expect(run).toThrow('The date of birth cannot be in the future.');
  });

  it('criterion 5: the diagnosis month may be this month, not next', () => {
    expect(() =>
      assertPatientProfileDates(
        { dateOfBirth: null, diagnosisYearMonth: '2026-12' },
        today,
      ),
    ).not.toThrow();
    const run = () =>
      assertPatientProfileDates(
        { dateOfBirth: null, diagnosisYearMonth: '2027-01' },
        today,
      );
    expect(run).toThrow(InvalidInputError);
    expect(run).toThrow('The diagnosis month cannot be in the future.');
  });

  it('accepts a profile with neither date', () => {
    expect(() =>
      assertPatientProfileDates(
        { dateOfBirth: null, diagnosisYearMonth: null },
        today,
      ),
    ).not.toThrow();
  });
});
