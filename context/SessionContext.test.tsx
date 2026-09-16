import { act, renderHook, waitFor } from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';
import type { ReactNode } from 'react';

import { graphql } from '../gql';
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
