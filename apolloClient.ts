import {
  HttpLink,
  ApolloClient,
  ApolloLink,
  InMemoryCache,
} from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';
import * as SecureStore from 'expo-secure-store';

export const AUTH_TOKEN_KEY = 'alsli_auth_token';

// 127.0.0.1, not `localhost` — RN's native fetch fails to resolve `localhost` on the iOS
// Simulator even though Safari/`curl` reach it fine. Override via EXPO_PUBLIC_GRAPHQL_URL for a
// physical device on the same wifi network, or a non-default gateway.
const DEFAULT_GRAPHQL_URL = 'http://127.0.0.1:4000/graphql';

const httpLink = new HttpLink({
  uri: process.env.EXPO_PUBLIC_GRAPHQL_URL || DEFAULT_GRAPHQL_URL,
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

export const apolloClient = new ApolloClient({
  link: ApolloLink.from([authLink, httpLink]),
  cache: new InMemoryCache({
    typePolicies: {
      IntakeStatus: {
        keyFields: ['scheduleTimeId', 'date'],
      },
    },
  }),
});
