import {
  HttpLink,
  ApolloClient,
  ApolloLink,
  InMemoryCache,
} from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';
import { ErrorLink } from '@apollo/client/link/error';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

import { isUnauthenticatedError } from './shared/utils/apolloErrors';
import { reportError } from './shared/utils/reportError';

export const AUTH_TOKEN_KEY = 'alsli_auth_token';

// This ApolloClient singleton is built at module scope, outside React, so it has no direct way
// to reach SessionContext's React state when the authExpiredLink below detects an expired/
// invalid token. SessionProvider registers a handler here (in a `useEffect` on mount) that
// clears its local session state and transitions to 'unauthenticated'; the link just calls it.
export let onAuthExpired: (() => void) | null = null;

// `onAuthExpired` is a live binding within this module, but ES modules only let the *declaring*
// module reassign a `let` export — an importer can read it, not set it — so SessionProvider goes
// through this setter instead of assigning `onAuthExpired` directly.
export function setAuthExpiredHandler(handler: (() => void) | null): void {
  onAuthExpired = handler;
}

// 127.0.0.1, not `localhost` — RN's native fetch fails to resolve `localhost` on the iOS
// Simulator even though Safari/`curl` reach it fine. The Android emulator is different: its
// 127.0.0.1 is the emulator itself, and the host machine is reachable at the 10.0.2.2 alias.
// Used by the dev variant, which has no gatewayURL of its own in app.config.js.
const DEFAULT_GRAPHQL_URL =
  Platform.OS === 'android'
    ? 'http://10.0.2.2:4000/graphql'
    : 'http://127.0.0.1:4000/graphql';

// Which backend: the build variant decides (APP_VARIANT in app.config.js sets `extra.gatewayURL`
// for preview and production). In a dev-client session (`__DEV__`), EXPO_PUBLIC_GRAPHQL_URL
// from the shell or .env wins over the variant, e.g. a physical device on the same wifi. Release
// builds ignore it, so a stray .env can never point a preview or production build elsewhere.
const extraGatewayURL: unknown = Constants.expoConfig?.extra?.gatewayURL;
const FLAVOR_GRAPHQL_URL =
  typeof extraGatewayURL === 'string' && extraGatewayURL
    ? extraGatewayURL
    : undefined;

const GRAPHQL_URL = __DEV__
  ? process.env.EXPO_PUBLIC_GRAPHQL_URL ||
    FLAVOR_GRAPHQL_URL ||
    DEFAULT_GRAPHQL_URL
  : FLAVOR_GRAPHQL_URL || DEFAULT_GRAPHQL_URL;

// Development builds say which backend they're talking to: local and production look identical
// in the app, and a cached bundle can quietly keep an old URL (restart with `--clear`).
if (__DEV__) {
  console.log(`GraphQL → ${GRAPHQL_URL}`);
}

// RN's fetch has no default timeout, so an unreachable host (wrong URL, firewall, stale
// bundle pointing at the wrong backend) can hang forever, leaving the session on its
// 'checking' spinner. Aborting turns that into a network error, which SessionContext
// routes to the retryable error screen.
const REQUEST_TIMEOUT_MS = 10_000;

const fetchWithTimeout: typeof fetch = (input, init) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  // Apollo passes its own signal to cancel in-flight requests (e.g. a screen unmounting
  // mid-query). Forward it rather than replacing it, so both cancellation paths still work.
  const upstream = init?.signal;
  const onUpstreamAbort = () => controller.abort();
  if (upstream) {
    if (upstream.aborted) controller.abort();
    else upstream.addEventListener('abort', onUpstreamAbort);
  }

  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    upstream?.removeEventListener('abort', onUpstreamAbort);
  });
};

const httpLink = new HttpLink({
  uri: GRAPHQL_URL,
  fetch: fetchWithTimeout,
});

const authLink = new SetContextLink(async (prevContext) => {
  const token = await SecureStore.getItemAsync(AUTH_TOKEN_KEY);
  return {
    headers: {
      ...prevContext.headers,
      authorization: token ? `Bearer ${token}` : '',
    },
  };
});

// identity-service issues long-lived (7-day) JWTs with no refresh flow, so an expired/invalid
// token showing up mid-session is a real, expected path. When the gateway responds with a
// GraphQL error carrying `extensions.code === 'UNAUTHENTICATED'` (see alsli-gateway/src/auth.ts),
// this clears the stale token from SecureStore and signals the session to log out — graceful
// expiry, not silent renewal, since there's no refresh token to renew with. Every other failure
// is only logged via reportError — after the early return, so expected logouts aren't logged
// as faults.
const authExpiredLink = new ErrorLink(({ error, operation }) => {
  if (!isUnauthenticatedError(error)) {
    reportError(error, `apollo:${operation.operationName}`);
    return;
  }

  SecureStore.deleteItemAsync(AUTH_TOKEN_KEY).catch(() => {
    // Best-effort: if SecureStore itself is unavailable there's nothing more to do here, and
    // authLink will simply keep sending whatever (now-stale) token it can still read.
  });
  onAuthExpired?.();
});

export const apolloClient = new ApolloClient({
  link: ApolloLink.from([authExpiredLink, authLink, httpLink]),
  // No type policies: every cached type has an `id`. A MedicationDose is one stored row, so the
  // Journal on today and the Medications tab share it, and ticking it updates both.
  cache: new InMemoryCache(),
});
