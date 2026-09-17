import {
  ApolloClient,
  InMemoryCache,
  HttpLink,
  ApolloLink,
  gql,
} from '@apollo/client';
import { SetContextLink } from '@apollo/client/link/context';

const TOKEN = process.env.REPRO_TOKEN;
const patientId = process.env.REPRO_PATIENT_ID;

const httpLink = new HttpLink({ uri: 'http://127.0.0.1:4000/graphql', fetch });
const authLink = new SetContextLink(async (prevContext) => ({
  headers: {
    ...prevContext.headers,
    authorization: TOKEN ? `Bearer ${TOKEN}` : '',
  },
}));

const client = new ApolloClient({
  link: ApolloLink.from([authLink, httpLink]),
  cache: new InMemoryCache(),
});

const GET_APPOINTMENTS_QUERY = gql`
  query GetAppointments($patientId: ID!) {
    appointments(patientId: $patientId) {
      id
      title
      providerName
      modality
      scheduledAt
      location
      notes
      actionRequired
    }
  }
`;

const CREATE_APPOINTMENT_MUTATION = gql`
  mutation CreateAppointment($input: CreateAppointmentInput!) {
    createAppointment(input: $input) {
      id
      patientId
      title
      providerName
      modality
      scheduledAt
      location
      notes
      actionRequired
      createdAt
      updatedAt
    }
  }
`;

console.log('TOKEN len', TOKEN?.length, 'patientId', patientId);

client
  .watchQuery({ query: GET_APPOINTMENTS_QUERY, variables: { patientId } })
  .subscribe({
    next: () => {},
    error: (e) => console.error('watchQuery error', e.message),
  });

try {
  const result = await client.mutate({
    mutation: CREATE_APPOINTMENT_MUTATION,
    variables: {
      input: {
        patientId,
        title: 'Asdf',
        providerName: 'Asdf',
        modality: 'IN_PERSON',
        scheduledAt: new Date('2026-09-20T14:30').toISOString(),
        location: 'Asdf',
        notes: 'asdf' || undefined,
      },
    },
    refetchQueries: ['GetAppointments'],
    awaitRefetchQueries: true,
  });
  console.log('SUCCESS', JSON.stringify(result, null, 2));
} catch (err) {
  console.error('MUTATE THREW:', err?.message);
  console.error('graphQLErrors:', err?.errors);
}
