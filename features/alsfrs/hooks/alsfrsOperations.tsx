// .tsx on purpose: codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

// The visits the "CLINIC VISIT" picker can offer: today's (the past read stops before today) and
// the past ones. The app joins and filters them with the shared alsfrsVisitChoices.
export const ALSFRS_VISITS_QUERY = graphql(`
  query AlsfrsVisits($today: Date!) {
    todayVisits: appointmentsForDate(date: $today) {
      id
      date
      timeOfDay
      providerName
      outcome
      appointment {
        id
        title
      }
    }
    pastVisits: pastAppointmentOccurrences(today: $today) {
      id
      date
      timeOfDay
      providerName
      outcome
      appointment {
        id
        title
      }
    }
  }
`);

export const CREATE_FUNCTIONAL_ASSESSMENT_MUTATION = graphql(`
  mutation CreateFunctionalAssessment($input: FunctionalAssessmentInput!) {
    createFunctionalAssessment(input: $input) {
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
  }
`);

export const UPDATE_FUNCTIONAL_ASSESSMENT_MUTATION = graphql(`
  mutation UpdateFunctionalAssessment(
    $id: ID!
    $input: FunctionalAssessmentInput!
  ) {
    updateFunctionalAssessment(id: $id, input: $input) {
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
  }
`);

export const DELETE_FUNCTIONAL_ASSESSMENT_MUTATION = graphql(`
  mutation DeleteFunctionalAssessment($id: ID!) {
    deleteFunctionalAssessment(id: $id)
  }
`);

// The newest entry, which the "Update scores after a visit" sheet starts from when it opens from
// the Journal or the Appointments tab (the Profile tab has its history already). Oldest first.
export const LATEST_ALSFRS_QUERY = graphql(`
  query LatestAlsfrs {
    functionalAssessments {
      id
      assessmentDate
      bulbar
      fineMotor
      grossMotor
      respiratory
      weightLbs
    }
  }
`);
