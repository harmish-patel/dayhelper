// .tsx on purpose: codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../gql';

export const CREATE_APPOINTMENT_MUTATION = graphql(`
  mutation CreateAppointment($today: Date!, $input: AppointmentInput!) {
    createAppointment(today: $today, input: $input) {
      id
      title
      notes
      scheduleFrom
      timeOfDay
      providerName
      location
      modality
    }
  }
`);

export const UPDATE_APPOINTMENT_MUTATION = graphql(`
  mutation UpdateAppointment(
    $id: ID!
    $today: Date!
    $input: AppointmentInput!
  ) {
    updateAppointment(id: $id, today: $today, input: $input) {
      id
      title
      notes
      scheduleFrom
      timeOfDay
      providerName
      location
      modality
    }
  }
`);
