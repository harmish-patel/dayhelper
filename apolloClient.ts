import {
  HttpLink,
  ApolloClient,
  ApolloLink,
  InMemoryCache,
} from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';
import * as SecureStore from 'expo-secure-store';

export const AUTH_TOKEN_KEY = 'alsli_auth_token';

const httpLink = new HttpLink({
  uri: 'http://127.0.0.1:4000/graphql',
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
