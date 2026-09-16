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
