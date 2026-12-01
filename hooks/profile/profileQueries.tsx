// .tsx on purpose: codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../gql';

export const LOAD_PROFILE_QUERY = graphql(`
  query ProfileScreen($today: Date!) {
    patient: myPatient {
      id
      name
      avatarUrl
      dateOfBirth
      condition
      diagnosedDate
      physicianName
      careCenterName
      physicianPhone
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
    }
    upcomingAppointments(today: $today) {
      id
      date
    }
  }
`);
