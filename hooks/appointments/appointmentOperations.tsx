// .tsx on purpose: codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../gql';

export const CREATE_APPOINTMENT_MUTATION = graphql(`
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
`);

export const UPDATE_APPOINTMENT_MUTATION = graphql(`
  mutation UpdateAppointment($id: ID!, $input: UpdateAppointmentInput!) {
    updateAppointment(id: $id, input: $input) {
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
`);
