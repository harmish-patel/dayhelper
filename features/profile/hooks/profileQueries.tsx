// .tsx on purpose: codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

export const LOAD_PROFILE_QUERY = graphql(`
  query ProfileScreen($today: Date!) {
    patient: myPatient {
      id
      name
      avatarUrl
      dateOfBirth
      condition
      diagnosisYearMonth
      underEvaluation
      physicianName
      careCenterName
      physicianPhone
      carePartnerName
      carePartnerRelation
    }
    functionalAssessments {
      id
      assessmentDate
      bulbar
      fineMotor
      grossMotor
      respiratory
      total
      visitLabel
      appointmentId
      appointmentDate
      notes
      weightLbs
    }
    upcomingAppointments(today: $today) {
      id
      date
    }
  }
`);

// Replaces every profile field from the edit sheet; the reply carries what the Profile screen
// reads, so the card updates from the cache.
export const UPDATE_PATIENT_PROFILE_MUTATION = graphql(`
  mutation UpdatePatientProfile($input: PatientProfileInput!) {
    updatePatientProfile(input: $input) {
      id
      name
      avatarUrl
      dateOfBirth
      condition
      diagnosisYearMonth
      underEvaluation
      physicianName
      careCenterName
      physicianPhone
      carePartnerName
      carePartnerRelation
    }
  }
`);
