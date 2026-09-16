import { act, renderHook, waitFor } from '@testing-library/react-native';
import { ApolloProvider } from '@apollo/client/react';
import { MockedProvider } from '@apollo/client/testing/react';
import * as SecureStore from 'expo-secure-store';
import type { ReactNode } from 'react';

import { graphql } from '../gql';
import { apolloClient, AUTH_TOKEN_KEY } from '../apolloClient';
import { SessionProvider, useSession } from './SessionContext';

// Same query text as context/SessionContext.tsx's (private) ME_QUERY / PATIENT_QUERY consts —
// MockLink matches mocked responses by the operation's printed document + variables, not by
// object identity, so redefining the same query text here is enough for the mocks below to
// match what SessionContext actually sends.
const ME_QUERY = graphql(`
  query RestoreSession {
    me {
      id
      username
    }
  }
`);

const PATIENT_QUERY = graphql(`
  query GetPatient($userId: ID!) {
    patient(userId: $userId) {
      id
    }
  }
`);

function withMocks(mocks: readonly unknown[]) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MockedProvider mocks={mocks as never}>
        <SessionProvider>{children}</SessionProvider>
      </MockedProvider>
    );
  };
}

describe('SessionContext restore', () => {
  it('successfully restores a session: checking -> authenticated, with patientId set', async () => {
    const { result } = await renderHook(() => useSession(), {
      wrapper: withMocks([
        {
          request: { query: ME_QUERY },
          result: { data: { me: { id: 'u1', username: 'pat' } } },
        },
        {
          request: { query: PATIENT_QUERY, variables: { userId: 'u1' } },
          result: { data: { patient: { id: 'p1' } } },
        },
      ]),
    });

    expect(result.current.status).toBe('checking');

    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.user).toEqual({ id: 'u1', username: 'pat' });
    expect(result.current.patientId).toBe('p1');
  });

  it('does NOT log the user out on a network failure during restore', async () => {
    const { result } = await renderHook(() => useSession(), {
      wrapper: withMocks([
        {
          request: { query: ME_QUERY },
          // MockLink's `error` option simulates a failure below the GraphQL response layer
          // (nothing reached the server, or the server never responded) — not a GraphQL
          // error response, which is the "network failure" case D1 must not treat as a
          // logout.
          error: new Error('Network request failed'),
        },
      ]),
    });

    await waitFor(() => expect(result.current.status).toBe('error'));
    // Explicitly assert it never reached 'unauthenticated' — the bug this test guards against
    // would have bounced the user to Login on a plain connectivity blip.
    expect(result.current.status).not.toBe('unauthenticated');
    expect(result.current.user).toBeNull();
  });

  it('logs the user out when the gateway rejects the token as UNAUTHENTICATED', async () => {
    const { result } = await renderHook(() => useSession(), {
      wrapper: withMocks([
        {
          request: { query: ME_QUERY },
          result: {
            errors: [
              {
                message: 'Not authenticated',
                extensions: { code: 'UNAUTHENTICATED' },
              },
            ],
          },
        },
      ]),
    });

    await waitFor(() => expect(result.current.status).toBe('unauthenticated'));
    expect(result.current.user).toBeNull();
  });

  it('treats a legitimate "no session" response (no `me`, no error) as unauthenticated', async () => {
    const { result } = await renderHook(() => useSession(), {
      wrapper: withMocks([
        {
          request: { query: ME_QUERY },
          result: { data: { me: null } },
        },
      ]),
    });

    await waitFor(() => expect(result.current.status).toBe('unauthenticated'));
  });

  it('does not get stuck on "checking" when finalizeSession\'s PATIENT_QUERY rejects with a network error', async () => {
    const { result } = await renderHook(() => useSession(), {
      wrapper: withMocks([
        {
          request: { query: ME_QUERY },
          result: { data: { me: { id: 'u1', username: 'pat' } } },
        },
        {
          request: { query: PATIENT_QUERY, variables: { userId: 'u1' } },
          error: new Error('Network request failed'),
        },
      ]),
    });

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.status).not.toBe('checking');
  });

  it('retry() re-runs the restore attempt after an error state', async () => {
    const { result } = await renderHook(() => useSession(), {
      wrapper: withMocks([
        {
          request: { query: ME_QUERY },
          error: new Error('Network request failed'),
        },
        {
          request: { query: ME_QUERY },
          result: { data: { me: { id: 'u1', username: 'pat' } } },
        },
        {
          request: { query: PATIENT_QUERY, variables: { userId: 'u1' } },
          result: { data: { patient: { id: 'p1' } } },
        },
      ]),
    });

    await waitFor(() => expect(result.current.status).toBe('error'));

    await act(() => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.status).toBe('authenticated'));
    expect(result.current.patientId).toBe('p1');
  });
});

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('auth-expiry link (D2)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('clears the stored token and logs out when a query mid-session comes back UNAUTHENTICATED', async () => {
    // This test exercises the REAL apolloClient (not MockedProvider's MockLink) so it actually
    // runs through apolloClient.ts's authExpiredLink — MockedProvider replaces the whole link
    // chain, which would bypass exactly the code this test is meant to cover.
    const deleteSpy = jest
      .spyOn(SecureStore, 'deleteItemAsync')
      .mockResolvedValue();

    let callCount = 0;
    globalThis.fetch = jest.fn(async () => {
      callCount += 1;
      // First two calls are SessionProvider's own restore (ME_QUERY then PATIENT_QUERY),
      // getting the session to 'authenticated' before the mid-session expiry below.
      if (callCount === 1) {
        return jsonResponse({ data: { me: { id: 'u1', username: 'pat' } } });
      }
      if (callCount === 2) {
        return jsonResponse({ data: { patient: { id: 'p1' } } });
      }
      return jsonResponse({
        errors: [
          { message: 'jwt expired', extensions: { code: 'UNAUTHENTICATED' } },
        ],
      });
    }) as unknown as typeof fetch;

    const { result } = await renderHook(() => useSession(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <ApolloProvider client={apolloClient}>
          <SessionProvider>{children}</SessionProvider>
        </ApolloProvider>
      ),
    });

    await waitFor(() => expect(result.current.status).toBe('authenticated'));

    // Simulate some unrelated screen's query hitting the gateway after the token has expired —
    // the query itself doesn't matter; authExpiredLink reacts to the UNAUTHENTICATED code on
    // ANY operation.
    await act(async () => {
      await apolloClient
        .query({
          query: PATIENT_QUERY,
          variables: { userId: 'u1' },
          fetchPolicy: 'network-only',
        })
        .catch(() => {
          // Expected to reject — the assertions below are what this test cares about.
        });
    });

    await waitFor(() => expect(result.current.status).toBe('unauthenticated'));
    expect(deleteSpy).toHaveBeenCalledWith(AUTH_TOKEN_KEY);
  });
});
