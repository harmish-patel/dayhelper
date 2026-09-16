import { useMutation } from '@apollo/client/react';
import { useApolloClient } from '@apollo/client/react';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import * as SecureStore from 'expo-secure-store';

import { graphql } from '../gql';
import { AUTH_TOKEN_KEY } from '../apolloClient';

const LOGIN_MUTATION = graphql(`
  mutation Login($input: LoginInput!) {
    login(input: $input) {
      token
      user {
        id
        username
      }
    }
  }
`);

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

type User = { id: string; username: string };
// 'error' covers a network failure during session restore (no response from the gateway at
// all) — distinct from 'unauthenticated', which means the gateway was reached and rejected the
// stored token (or there simply isn't one). Only the latter should route to Login; the former
// is retryable via `retry()` without discarding a possibly-still-valid session.
type Status = 'checking' | 'authenticated' | 'unauthenticated' | 'error';

type SessionContextValue = {
  status: Status;
  user: User | null;
  patientId: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  retry: () => void;
};

const SessionContext = createContext<SessionContextValue | undefined>(
  undefined,
);

// True when `error` is a GraphQL-level rejection carrying `extensions.code === 'UNAUTHENTICATED'`
// (the gateway responded but the token is missing/invalid/expired) — as opposed to a network
// failure (no response reached us at all: offline, timeout, DNS, 5xx before a GraphQL response
// body, etc.), which should NOT be treated as "log the user out".
function isUnauthenticatedError(error: unknown): boolean {
  return (
    CombinedGraphQLErrors.is(error) &&
    error.errors.some(
      (gqlError) =>
        (gqlError.extensions as { code?: string } | undefined)?.code ===
        'UNAUTHENTICATED',
    )
  );
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useApolloClient();
  const [status, setStatus] = useState<Status>('checking');
  const [user, setUser] = useState<User | null>(null);
  const [patientId, setPatientId] = useState<string | null>(null);
  // Bumped by `retry()` to re-run the restore effect below (rather than calling an imperative
  // "attempt restore" function from inside the effect, which would call setState synchronously
  // during the effect body — the restore effect is the single place that owns this fetch).
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  const [loginMutation] = useMutation(LOGIN_MUTATION);

  const finalizeSession = useCallback(
    async (sessionUser: User) => {
      setUser(sessionUser);
      const result = await client.query({
        query: PATIENT_QUERY,
        variables: { userId: sessionUser.id },
        fetchPolicy: 'network-only',
      });
      setPatientId(result.data?.patient?.id ?? null);
      setStatus('authenticated');
    },
    [client],
  );

  // Attempts to restore a session from the token (if any) stored in SecureStore. Runs on mount,
  // and again whenever `retry()` bumps `restoreEpoch` after an 'error' status. Awaits
  // `finalizeSession` fully (rather than firing it and letting `.then` return) so a rejection
  // from its PATIENT_QUERY call lands in this same try/catch instead of going unhandled and
  // leaving `status` stuck at 'checking'.
  useEffect(() => {
    let cancelled = false;

    async function attemptRestore() {
      try {
        const result = await client.query({
          query: ME_QUERY,
          fetchPolicy: 'network-only',
        });
        if (cancelled) return;
        if (result.data?.me) {
          await finalizeSession(result.data.me);
        } else {
          setUser(null);
          setPatientId(null);
          setStatus('unauthenticated');
        }
      } catch (err) {
        if (cancelled) return;
        if (isUnauthenticatedError(err)) {
          setUser(null);
          setPatientId(null);
          setStatus('unauthenticated');
        } else {
          // Network failure (or anything else that isn't a clear auth rejection) — don't log
          // the user out over a connectivity blip. Surface a retryable error state instead.
          setStatus('error');
        }
      }
    }

    attemptRestore();
    return () => {
      cancelled = true;
    };
  }, [client, finalizeSession, restoreEpoch]);

  // Re-runs the restore effect above. Exposed for `ErrorView`'s `onRetry` after an 'error' status.
  const retry = useCallback(() => {
    setStatus('checking');
    setRestoreEpoch((epoch) => epoch + 1);
  }, []);

  async function login(username: string, password: string) {
    const result = await loginMutation({
      variables: { input: { username, password } },
    });
    const payload = result.data?.login;
    if (!payload) throw new Error('Login failed');
    await SecureStore.setItemAsync(AUTH_TOKEN_KEY, payload.token);
    await finalizeSession(payload.user);
  }

  async function logout() {
    await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY);
    await client.clearStore();
    setUser(null);
    setPatientId(null);
    setStatus('unauthenticated');
  }

  return (
    <SessionContext.Provider
      value={{ status, user, patientId, login, logout, retry }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within a SessionProvider');
  return ctx;
}
