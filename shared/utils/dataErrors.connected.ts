import { CombinedGraphQLErrors } from '@apollo/client/errors';

// True when `error` is a GraphQL-level rejection carrying `extensions.code === 'UNAUTHENTICATED'`
// (the gateway responded but the token is missing/invalid/expired) — as opposed to a network
// failure (no response reached us at all: offline, timeout, DNS, 5xx before a GraphQL response
// body, etc.), which callers should NOT treat as "log the user out". Shared between
// SessionContext (session-restore path) and apolloClient's error link (every other query/
// mutation, once a token expires mid-session).
export function isUnauthenticatedError(error: unknown): boolean {
  return (
    CombinedGraphQLErrors.is(error) &&
    error.errors.some(
      (gqlError) =>
        (gqlError.extensions as { code?: string } | undefined)?.code ===
        'UNAUTHENTICATED',
    )
  );
}

// The server's message when it refused the input (`extensions.code === 'BAD_USER_INPUT'`, for
// example "The start date can be at most one year before today."), or null for anything else, a
// network failure included. Callers show the message when there is one and their own wording
// otherwise.
export function badUserInputMessage(error: unknown): string | null {
  if (!CombinedGraphQLErrors.is(error)) return null;
  const refused = error.errors.find(
    (gqlError) =>
      (gqlError.extensions as { code?: string } | undefined)?.code ===
      'BAD_USER_INPUT',
  );
  return refused ? refused.message : null;
}

// True when the service answered `extensions.code === 'NOT_FOUND'` (the thing is already gone).
export function isNotFoundError(error: unknown): boolean {
  return (
    CombinedGraphQLErrors.is(error) &&
    error.errors.some(
      (gqlError) =>
        (gqlError.extensions as { code?: string } | undefined)?.code ===
        'NOT_FOUND',
    )
  );
}
