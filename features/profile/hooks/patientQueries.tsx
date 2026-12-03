// .tsx on purpose: codegen.ts only scans `**/*.tsx`.
import { graphql } from '../../../gql';

export const HEADER_PATIENT_QUERY = graphql(`
  query HeaderPatient {
    myPatient {
      id
      name
    }
  }
`);
