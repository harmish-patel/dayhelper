// .tsx on purpose: codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../gql';

export const LOAD_PROFILE_QUERY = graphql(`
  query ProfileScreen {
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
      assessmentDate
      bulbar
      fineMotor
      grossMotor
      respiratory
      total
    }
    appointments {
      title
      scheduledAt
    }
  }
`);
