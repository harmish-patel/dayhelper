import {
  isComplete,
  NOT_A_REAL_DATE,
  YEAR_TOO_EARLY,
  partsFromDate,
  partsFromIso,
  readDob,
} from './dateOfBirth';

const TODAY = '2026-12-06';
const parts = (month: string, day: string, year: string) => ({
  month,
  day,
  year,
});

describe('date of birth boxes (issue #120)', () => {
  it('criterion 3: a valid date is built as zero-padded ISO', () => {
    expect(readDob(parts('7', '3', '1961'), TODAY)).toEqual({
      value: '1961-07-03',
      error: null,
    });
    expect(readDob(parts('07', '13', '1961'), TODAY).value).toBe('1961-07-13');
  });

  it('criterion 3: 02/30 and a leap day in a common year are not real dates', () => {
    expect(readDob(parts('02', '30', '1961'), TODAY)).toEqual({
      value: null,
      error: NOT_A_REAL_DATE,
    });
    expect(readDob(parts('02', '29', '1961'), TODAY).error).toBe(
      NOT_A_REAL_DATE,
    );
    expect(readDob(parts('02', '29', '1960'), TODAY).value).toBe('1960-02-29');
    expect(readDob(parts('13', '01', '1961'), TODAY).error).toBe(
      NOT_A_REAL_DATE,
    );
  });

  it('criterion 3: a short year is refused, not expanded to 1961 or padded to 0061', () => {
    expect(readDob(parts('07', '13', '61'), TODAY).error).toBe(NOT_A_REAL_DATE);
    expect(readDob(parts('07', '13', '0061'), TODAY).error).toBe(
      YEAR_TOO_EARLY,
    );
  });

  it('criterion 3: a date after today gets the shared refusal, today itself is fine', () => {
    expect(readDob(parts('12', '07', '2026'), TODAY)).toEqual({
      value: null,
      error: 'The date of birth cannot be in the future.',
    });
    expect(readDob(parts('12', '06', '2026'), TODAY).value).toBe('2026-12-06');
  });

  it('criterion 3: empty is allowed; a partly filled date is not a real date', () => {
    expect(readDob(parts('', '', ''), TODAY)).toEqual({
      value: null,
      error: null,
    });
    expect(readDob(parts('07', '', ''), TODAY).error).toBe(NOT_A_REAL_DATE);
  });

  it('criterion 1: a saved date, or a calendar pick, becomes the three boxes', () => {
    expect(partsFromIso('1961-07-13')).toEqual(parts('07', '13', '1961'));
    expect(partsFromIso(null)).toEqual(parts('', '', ''));
    expect(partsFromDate(new Date(1961, 6, 13, 12))).toEqual(
      parts('07', '13', '1961'),
    );
  });

  it('criterion 3: a year before 1900 is refused with plain wording (1061 is a typo, not a birth year)', () => {
    expect(readDob(parts('07', '13', '1061'), TODAY)).toEqual({
      value: null,
      error: YEAR_TOO_EARLY,
    });
    expect(readDob(parts('01', '01', '1900'), TODAY).value).toBe('1900-01-01');
  });

  it('criterion 3: month and day count as typed only at 2 digits, so the "0" of "07" is not judged', () => {
    expect(isComplete(parts('0', '13', '1961'))).toBe(false);
    expect(isComplete(parts('07', '1', '1961'))).toBe(false);
    expect(isComplete(parts('07', '13', '1961'))).toBe(true);
  });
});
