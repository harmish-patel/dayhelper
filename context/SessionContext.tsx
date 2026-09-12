import { useMutation } from '@apollo/client/react';
import { useApolloClient } from '@apollo/client/react';
import {
  createContext,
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
type Status = 'checking' | 'authenticated' | 'unauthenticated';

type SessionContextValue = {
  status: Status;
  user: User | null;
  patientId: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | undefined>(
  undefined,
);

export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useApolloClient();
  const [status, setStatus] = useState<Status>('checking');
  const [user, setUser] = useState<User | null>(null);
  const [patientId, setPatientId] = useState<string | null>(null);
  const [loginMutation] = useMutation(LOGIN_MUTATION);

  async function finalizeSession(sessionUser: User) {
    setUser(sessionUser);
    const result = await client.query({
      query: PATIENT_QUERY,
      variables: { userId: sessionUser.id },
      fetchPolicy: 'network-only',
    });
    setPatientId(result.data?.patient?.id ?? null);
    setStatus('authenticated');
  }

  useEffect(() => {
    client
      .query({
        query: ME_QUERY,
        fetchPolicy: 'network-only',
      })
      .then((result) => {
        if (result.data?.me) {
          finalizeSession(result.data.me);
        } else {
          setStatus('unauthenticated');
        }
      })
      .catch(() => setStatus('unauthenticated'));
  }, [client]);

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
    <SessionContext.Provider value={{ status, user, patientId, login, logout }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within a SessionProvider');
  return ctx;
}
