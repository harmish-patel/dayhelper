// The post-visit summary of an appointment (alsli-lite-docs#44, R37): one rule for how a summary is
// cleaned and checked, so the app and the service store the same thing. Kept apart from
// normalizeSessionNote so the two limits can differ later. Throws the shared plain
// InvalidInputError, never a GraphQLError.
import { InvalidInputError } from '../date/errors';

export const VISIT_SUMMARY_MAX_LENGTH = 2000;

/** Trims the summary; null, undefined or blank becomes null; non-text or over 2000 characters (trimmed) throws. */
export function normalizeVisitSummary(summary: unknown): string | null {
  if (summary === null || summary === undefined) return null;
  if (typeof summary !== 'string')
    throw new InvalidInputError('The summary must be text.');
  const trimmed = summary.trim();
  if (trimmed === '') return null;
  if (trimmed.length > VISIT_SUMMARY_MAX_LENGTH) {
    throw new InvalidInputError('The summary is too long.');
  }
  return trimmed;
}
