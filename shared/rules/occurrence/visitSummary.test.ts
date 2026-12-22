import { InvalidInputError } from '../date/errors';
import {
  normalizeVisitSummary,
  VISIT_SUMMARY_MAX_LENGTH,
} from './visitSummary';

describe('normalizeVisitSummary', () => {
  it('criterion 1: trims the summary', () => {
    expect(normalizeVisitSummary('  Swallow study booked  ')).toBe(
      'Swallow study booked',
    );
  });

  it('criterion 2: null, undefined, empty or spaces-only becomes null', () => {
    expect(normalizeVisitSummary(null)).toBeNull();
    expect(normalizeVisitSummary(undefined)).toBeNull();
    expect(normalizeVisitSummary('')).toBeNull();
    expect(normalizeVisitSummary('   ')).toBeNull();
  });

  it('criterion 3: 2000 characters after trimming is accepted, 2001 is refused', () => {
    expect(VISIT_SUMMARY_MAX_LENGTH).toBe(2000);
    const core = 'a'.repeat(2000);
    expect(normalizeVisitSummary(core)).toBe(core);
    expect(normalizeVisitSummary(`  ${core}  `)).toBe(core);
    const call = () => normalizeVisitSummary('a'.repeat(2001));
    expect(call).toThrow(InvalidInputError);
    expect(call).toThrow('The summary is too long.');
  });

  it('criterion 4: a summary that is not text is refused with InvalidInputError', () => {
    const call = () => normalizeVisitSummary(42);
    expect(call).toThrow(InvalidInputError);
    expect(call).toThrow('The summary must be text.');
    expect(() => normalizeVisitSummary({})).toThrow(InvalidInputError);
  });
});
