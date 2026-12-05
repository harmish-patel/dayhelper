import { CombinedGraphQLErrors } from '@apollo/client/errors';

// Whether a failed save was refused because an entry for that day exists (the server's code).
export function isDuplicate(error: unknown): boolean {
  return (
    CombinedGraphQLErrors.is(error) &&
    error.errors.some(
      (e) =>
        (e.extensions as { code?: string } | undefined)?.code ===
        'DUPLICATE_ASSESSMENT',
    )
  );
}
