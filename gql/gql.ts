/* eslint-disable */
import * as types from './graphql';
import { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';

/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
  '\n  query RestoreSession {\n    me {\n      id\n      username\n    }\n  }\n': typeof types.RestoreSessionDocument;
  '\n  query GetPatient {\n    myPatient {\n      id\n    }\n  }\n': typeof types.GetPatientDocument;
  '\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      token\n      user {\n        id\n        username\n      }\n    }\n  }\n': typeof types.LoginDocument;
  '\n  mutation CreateAppointment($input: CreateAppointmentInput!) {\n    createAppointment(input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n': typeof types.CreateAppointmentDocument;
  '\n  mutation UpdateAppointment($id: ID!, $input: UpdateAppointmentInput!) {\n    updateAppointment(id: $id, input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n': typeof types.UpdateAppointmentDocument;
  '\n  query JournalScreen_CalendarStrip($from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(from: $from, to: $to) {\n      entryDate\n      overallFeeling\n    }\n  }\n': typeof types.JournalScreen_CalendarStripDocument;
  '\n  query JournalScreen_DayView($date: Date!) {\n    dayView: journalDayView(date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n      }\n      medications {\n        id\n        medication {\n          id\n          name\n        }\n        doses {\n          id\n          date\n          timeOfDay\n          dosage\n          taken\n          takenAt\n        }\n      }\n      appointments {\n        id\n        title\n        scheduledAt\n      }\n    }\n  }\n': typeof types.JournalScreen_DayViewDocument;
  '\n  mutation SaveJournalEntry($input: SaveJournalEntryInput!) {\n    saveJournalEntry(input: $input) {\n      id\n      entryDate\n      overallFeeling\n      notes\n      createdAt\n      updatedAt\n    }\n  }\n': typeof types.SaveJournalEntryDocument;
  '\n  query MedicationsTab_List {\n    medications {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n': typeof types.MedicationsTab_ListDocument;
  '\n  query MedicationsTab_DosesForDay($date: Date!) {\n    medicationsForDate(date: $date) {\n      id\n      doses {\n        id\n        taken\n      }\n    }\n  }\n': typeof types.MedicationsTab_DosesForDayDocument;
  '\n  mutation SetDoseTaken($doseId: ID!, $today: Date!, $taken: Boolean!) {\n    setDoseTaken(doseId: $doseId, today: $today, taken: $taken) {\n      id\n      date\n      timeOfDay\n      dosage\n      taken\n      takenAt\n    }\n  }\n': typeof types.SetDoseTakenDocument;
  '\n  query HeaderPatient {\n    myPatient {\n      id\n      name\n    }\n  }\n': typeof types.HeaderPatientDocument;
  '\n  query ProfileScreen {\n    patient: myPatient {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosedDate\n      physicianName\n      careCenterName\n      physicianPhone\n    }\n    functionalAssessments {\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n    }\n    appointments {\n      title\n      scheduledAt\n    }\n  }\n': typeof types.ProfileScreenDocument;
  '\n  query GetAppointments {\n    appointments {\n      id\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n    }\n  }\n': typeof types.GetAppointmentsDocument;
};
const documents: Documents = {
  '\n  query RestoreSession {\n    me {\n      id\n      username\n    }\n  }\n':
    types.RestoreSessionDocument,
  '\n  query GetPatient {\n    myPatient {\n      id\n    }\n  }\n':
    types.GetPatientDocument,
  '\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      token\n      user {\n        id\n        username\n      }\n    }\n  }\n':
    types.LoginDocument,
  '\n  mutation CreateAppointment($input: CreateAppointmentInput!) {\n    createAppointment(input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n':
    types.CreateAppointmentDocument,
  '\n  mutation UpdateAppointment($id: ID!, $input: UpdateAppointmentInput!) {\n    updateAppointment(id: $id, input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n':
    types.UpdateAppointmentDocument,
  '\n  query JournalScreen_CalendarStrip($from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(from: $from, to: $to) {\n      entryDate\n      overallFeeling\n    }\n  }\n':
    types.JournalScreen_CalendarStripDocument,
  '\n  query JournalScreen_DayView($date: Date!) {\n    dayView: journalDayView(date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n      }\n      medications {\n        id\n        medication {\n          id\n          name\n        }\n        doses {\n          id\n          date\n          timeOfDay\n          dosage\n          taken\n          takenAt\n        }\n      }\n      appointments {\n        id\n        title\n        scheduledAt\n      }\n    }\n  }\n':
    types.JournalScreen_DayViewDocument,
  '\n  mutation SaveJournalEntry($input: SaveJournalEntryInput!) {\n    saveJournalEntry(input: $input) {\n      id\n      entryDate\n      overallFeeling\n      notes\n      createdAt\n      updatedAt\n    }\n  }\n':
    types.SaveJournalEntryDocument,
  '\n  query MedicationsTab_List {\n    medications {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n':
    types.MedicationsTab_ListDocument,
  '\n  query MedicationsTab_DosesForDay($date: Date!) {\n    medicationsForDate(date: $date) {\n      id\n      doses {\n        id\n        taken\n      }\n    }\n  }\n':
    types.MedicationsTab_DosesForDayDocument,
  '\n  mutation SetDoseTaken($doseId: ID!, $today: Date!, $taken: Boolean!) {\n    setDoseTaken(doseId: $doseId, today: $today, taken: $taken) {\n      id\n      date\n      timeOfDay\n      dosage\n      taken\n      takenAt\n    }\n  }\n':
    types.SetDoseTakenDocument,
  '\n  query HeaderPatient {\n    myPatient {\n      id\n      name\n    }\n  }\n':
    types.HeaderPatientDocument,
  '\n  query ProfileScreen {\n    patient: myPatient {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosedDate\n      physicianName\n      careCenterName\n      physicianPhone\n    }\n    functionalAssessments {\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n    }\n    appointments {\n      title\n      scheduledAt\n    }\n  }\n':
    types.ProfileScreenDocument,
  '\n  query GetAppointments {\n    appointments {\n      id\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n    }\n  }\n':
    types.GetAppointmentsDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 *
 *
 * @example
 * ```ts
 * const query = graphql(`query GetUser($id: ID!) { user(id: $id) { name } }`);
 * ```
 *
 * The query argument is unknown!
 * Please regenerate the types.
 */
export function graphql(source: string): unknown;

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query RestoreSession {\n    me {\n      id\n      username\n    }\n  }\n',
): (typeof documents)['\n  query RestoreSession {\n    me {\n      id\n      username\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query GetPatient {\n    myPatient {\n      id\n    }\n  }\n',
): (typeof documents)['\n  query GetPatient {\n    myPatient {\n      id\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      token\n      user {\n        id\n        username\n      }\n    }\n  }\n',
): (typeof documents)['\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      token\n      user {\n        id\n        username\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation CreateAppointment($input: CreateAppointmentInput!) {\n    createAppointment(input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n',
): (typeof documents)['\n  mutation CreateAppointment($input: CreateAppointmentInput!) {\n    createAppointment(input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation UpdateAppointment($id: ID!, $input: UpdateAppointmentInput!) {\n    updateAppointment(id: $id, input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n',
): (typeof documents)['\n  mutation UpdateAppointment($id: ID!, $input: UpdateAppointmentInput!) {\n    updateAppointment(id: $id, input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query JournalScreen_CalendarStrip($from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(from: $from, to: $to) {\n      entryDate\n      overallFeeling\n    }\n  }\n',
): (typeof documents)['\n  query JournalScreen_CalendarStrip($from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(from: $from, to: $to) {\n      entryDate\n      overallFeeling\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query JournalScreen_DayView($date: Date!) {\n    dayView: journalDayView(date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n      }\n      medications {\n        id\n        medication {\n          id\n          name\n        }\n        doses {\n          id\n          date\n          timeOfDay\n          dosage\n          taken\n          takenAt\n        }\n      }\n      appointments {\n        id\n        title\n        scheduledAt\n      }\n    }\n  }\n',
): (typeof documents)['\n  query JournalScreen_DayView($date: Date!) {\n    dayView: journalDayView(date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n      }\n      medications {\n        id\n        medication {\n          id\n          name\n        }\n        doses {\n          id\n          date\n          timeOfDay\n          dosage\n          taken\n          takenAt\n        }\n      }\n      appointments {\n        id\n        title\n        scheduledAt\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation SaveJournalEntry($input: SaveJournalEntryInput!) {\n    saveJournalEntry(input: $input) {\n      id\n      entryDate\n      overallFeeling\n      notes\n      createdAt\n      updatedAt\n    }\n  }\n',
): (typeof documents)['\n  mutation SaveJournalEntry($input: SaveJournalEntryInput!) {\n    saveJournalEntry(input: $input) {\n      id\n      entryDate\n      overallFeeling\n      notes\n      createdAt\n      updatedAt\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query MedicationsTab_List {\n    medications {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n',
): (typeof documents)['\n  query MedicationsTab_List {\n    medications {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query MedicationsTab_DosesForDay($date: Date!) {\n    medicationsForDate(date: $date) {\n      id\n      doses {\n        id\n        taken\n      }\n    }\n  }\n',
): (typeof documents)['\n  query MedicationsTab_DosesForDay($date: Date!) {\n    medicationsForDate(date: $date) {\n      id\n      doses {\n        id\n        taken\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation SetDoseTaken($doseId: ID!, $today: Date!, $taken: Boolean!) {\n    setDoseTaken(doseId: $doseId, today: $today, taken: $taken) {\n      id\n      date\n      timeOfDay\n      dosage\n      taken\n      takenAt\n    }\n  }\n',
): (typeof documents)['\n  mutation SetDoseTaken($doseId: ID!, $today: Date!, $taken: Boolean!) {\n    setDoseTaken(doseId: $doseId, today: $today, taken: $taken) {\n      id\n      date\n      timeOfDay\n      dosage\n      taken\n      takenAt\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query HeaderPatient {\n    myPatient {\n      id\n      name\n    }\n  }\n',
): (typeof documents)['\n  query HeaderPatient {\n    myPatient {\n      id\n      name\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query ProfileScreen {\n    patient: myPatient {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosedDate\n      physicianName\n      careCenterName\n      physicianPhone\n    }\n    functionalAssessments {\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n    }\n    appointments {\n      title\n      scheduledAt\n    }\n  }\n',
): (typeof documents)['\n  query ProfileScreen {\n    patient: myPatient {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosedDate\n      physicianName\n      careCenterName\n      physicianPhone\n    }\n    functionalAssessments {\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n    }\n    appointments {\n      title\n      scheduledAt\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query GetAppointments {\n    appointments {\n      id\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n    }\n  }\n',
): (typeof documents)['\n  query GetAppointments {\n    appointments {\n      id\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n    }\n  }\n'];

export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}

export type DocumentType<TDocumentNode extends DocumentNode<any, any>> =
  TDocumentNode extends DocumentNode<infer TType, any> ? TType : never;
