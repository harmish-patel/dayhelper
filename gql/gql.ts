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
  '\n  query GetPatient($userId: ID!) {\n    patient(userId: $userId) {\n      id\n    }\n  }\n': typeof types.GetPatientDocument;
  '\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      token\n      user {\n        id\n        username\n      }\n    }\n  }\n': typeof types.LoginDocument;
  '\n  mutation CreateAppointment($input: CreateAppointmentInput!) {\n    createAppointment(input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n': typeof types.CreateAppointmentDocument;
  '\n  mutation UpdateAppointment($id: ID!, $input: UpdateAppointmentInput!) {\n    updateAppointment(id: $id, input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n': typeof types.UpdateAppointmentDocument;
  '\n  query GetAppointments($patientId: ID!) {\n    appointments(patientId: $patientId) {\n      id\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n    }\n  }\n': typeof types.GetAppointmentsDocument;
  '\n  query JournalScreen_CalendarStrip($patientId: ID!, $from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(\n      patientId: $patientId\n      from: $from\n      to: $to\n    ) {\n      entryDate\n      overallFeeling\n    }\n  }\n': typeof types.JournalScreen_CalendarStripDocument;
  '\n  query JournalScreen_DayView($patientId: ID!, $date: Date!) {\n    dayView: journalDayView(patientId: $patientId, date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n      }\n      medications {\n        medication {\n          id\n          name\n          dosage\n        }\n        doses {\n          scheduleTimeId\n          timeOfDay\n          taken\n          date\n        }\n      }\n      appointments {\n        id\n        title\n        scheduledAt\n      }\n    }\n  }\n': typeof types.JournalScreen_DayViewDocument;
  '\n  mutation SaveJournalEntry($input: SaveJournalEntryInput!) {\n    saveJournalEntry(input: $input) {\n      id\n      entryDate\n      overallFeeling\n      notes\n      createdAt\n      updatedAt\n    }\n  }\n': typeof types.SaveJournalEntryDocument;
  '\n  query MedicationsScreen($patientId: ID!, $date: Date!) {\n    medicationsForDate(patientId: $patientId, date: $date) {\n      medication {\n        id\n        name\n        dosage\n        frequencyLabel\n        category\n        instructions\n        refillDate\n      }\n      doses {\n        scheduleTimeId\n        timeOfDay\n        date\n        taken\n        takenAt\n      }\n    }\n  }\n': typeof types.MedicationsScreenDocument;
  '\n  mutation SetDoseTaken($scheduleTimeId: ID!, $date: Date!, $taken: Boolean!) {\n    setDoseTaken(scheduleTimeId: $scheduleTimeId, date: $date, taken: $taken) {\n      scheduleTimeId\n      timeOfDay\n      date\n      taken\n      takenAt\n    }\n  }\n': typeof types.SetDoseTakenDocument;
  '\n  query ProfileScreen($userId: ID!, $patientId: ID!) {\n    patient(userId: $userId) {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosedDate\n      physicianName\n      careCenterName\n      physicianPhone\n    }\n    functionalAssessments(patientId: $patientId) {\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n    }\n    appointments(patientId: $patientId) {\n      title\n      scheduledAt\n    }\n  }\n': typeof types.ProfileScreenDocument;
};
const documents: Documents = {
  '\n  query RestoreSession {\n    me {\n      id\n      username\n    }\n  }\n':
    types.RestoreSessionDocument,
  '\n  query GetPatient($userId: ID!) {\n    patient(userId: $userId) {\n      id\n    }\n  }\n':
    types.GetPatientDocument,
  '\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      token\n      user {\n        id\n        username\n      }\n    }\n  }\n':
    types.LoginDocument,
  '\n  mutation CreateAppointment($input: CreateAppointmentInput!) {\n    createAppointment(input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n':
    types.CreateAppointmentDocument,
  '\n  mutation UpdateAppointment($id: ID!, $input: UpdateAppointmentInput!) {\n    updateAppointment(id: $id, input: $input) {\n      id\n      patientId\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n      createdAt\n      updatedAt\n    }\n  }\n':
    types.UpdateAppointmentDocument,
  '\n  query GetAppointments($patientId: ID!) {\n    appointments(patientId: $patientId) {\n      id\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n    }\n  }\n':
    types.GetAppointmentsDocument,
  '\n  query JournalScreen_CalendarStrip($patientId: ID!, $from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(\n      patientId: $patientId\n      from: $from\n      to: $to\n    ) {\n      entryDate\n      overallFeeling\n    }\n  }\n':
    types.JournalScreen_CalendarStripDocument,
  '\n  query JournalScreen_DayView($patientId: ID!, $date: Date!) {\n    dayView: journalDayView(patientId: $patientId, date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n      }\n      medications {\n        medication {\n          id\n          name\n          dosage\n        }\n        doses {\n          scheduleTimeId\n          timeOfDay\n          taken\n          date\n        }\n      }\n      appointments {\n        id\n        title\n        scheduledAt\n      }\n    }\n  }\n':
    types.JournalScreen_DayViewDocument,
  '\n  mutation SaveJournalEntry($input: SaveJournalEntryInput!) {\n    saveJournalEntry(input: $input) {\n      id\n      entryDate\n      overallFeeling\n      notes\n      createdAt\n      updatedAt\n    }\n  }\n':
    types.SaveJournalEntryDocument,
  '\n  query MedicationsScreen($patientId: ID!, $date: Date!) {\n    medicationsForDate(patientId: $patientId, date: $date) {\n      medication {\n        id\n        name\n        dosage\n        frequencyLabel\n        category\n        instructions\n        refillDate\n      }\n      doses {\n        scheduleTimeId\n        timeOfDay\n        date\n        taken\n        takenAt\n      }\n    }\n  }\n':
    types.MedicationsScreenDocument,
  '\n  mutation SetDoseTaken($scheduleTimeId: ID!, $date: Date!, $taken: Boolean!) {\n    setDoseTaken(scheduleTimeId: $scheduleTimeId, date: $date, taken: $taken) {\n      scheduleTimeId\n      timeOfDay\n      date\n      taken\n      takenAt\n    }\n  }\n':
    types.SetDoseTakenDocument,
  '\n  query ProfileScreen($userId: ID!, $patientId: ID!) {\n    patient(userId: $userId) {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosedDate\n      physicianName\n      careCenterName\n      physicianPhone\n    }\n    functionalAssessments(patientId: $patientId) {\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n    }\n    appointments(patientId: $patientId) {\n      title\n      scheduledAt\n    }\n  }\n':
    types.ProfileScreenDocument,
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
  source: '\n  query GetPatient($userId: ID!) {\n    patient(userId: $userId) {\n      id\n    }\n  }\n',
): (typeof documents)['\n  query GetPatient($userId: ID!) {\n    patient(userId: $userId) {\n      id\n    }\n  }\n'];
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
  source: '\n  query GetAppointments($patientId: ID!) {\n    appointments(patientId: $patientId) {\n      id\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n    }\n  }\n',
): (typeof documents)['\n  query GetAppointments($patientId: ID!) {\n    appointments(patientId: $patientId) {\n      id\n      title\n      providerName\n      modality\n      scheduledAt\n      location\n      notes\n      actionRequired\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query JournalScreen_CalendarStrip($patientId: ID!, $from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(\n      patientId: $patientId\n      from: $from\n      to: $to\n    ) {\n      entryDate\n      overallFeeling\n    }\n  }\n',
): (typeof documents)['\n  query JournalScreen_CalendarStrip($patientId: ID!, $from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(\n      patientId: $patientId\n      from: $from\n      to: $to\n    ) {\n      entryDate\n      overallFeeling\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query JournalScreen_DayView($patientId: ID!, $date: Date!) {\n    dayView: journalDayView(patientId: $patientId, date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n      }\n      medications {\n        medication {\n          id\n          name\n          dosage\n        }\n        doses {\n          scheduleTimeId\n          timeOfDay\n          taken\n          date\n        }\n      }\n      appointments {\n        id\n        title\n        scheduledAt\n      }\n    }\n  }\n',
): (typeof documents)['\n  query JournalScreen_DayView($patientId: ID!, $date: Date!) {\n    dayView: journalDayView(patientId: $patientId, date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n      }\n      medications {\n        medication {\n          id\n          name\n          dosage\n        }\n        doses {\n          scheduleTimeId\n          timeOfDay\n          taken\n          date\n        }\n      }\n      appointments {\n        id\n        title\n        scheduledAt\n      }\n    }\n  }\n'];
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
  source: '\n  query MedicationsScreen($patientId: ID!, $date: Date!) {\n    medicationsForDate(patientId: $patientId, date: $date) {\n      medication {\n        id\n        name\n        dosage\n        frequencyLabel\n        category\n        instructions\n        refillDate\n      }\n      doses {\n        scheduleTimeId\n        timeOfDay\n        date\n        taken\n        takenAt\n      }\n    }\n  }\n',
): (typeof documents)['\n  query MedicationsScreen($patientId: ID!, $date: Date!) {\n    medicationsForDate(patientId: $patientId, date: $date) {\n      medication {\n        id\n        name\n        dosage\n        frequencyLabel\n        category\n        instructions\n        refillDate\n      }\n      doses {\n        scheduleTimeId\n        timeOfDay\n        date\n        taken\n        takenAt\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation SetDoseTaken($scheduleTimeId: ID!, $date: Date!, $taken: Boolean!) {\n    setDoseTaken(scheduleTimeId: $scheduleTimeId, date: $date, taken: $taken) {\n      scheduleTimeId\n      timeOfDay\n      date\n      taken\n      takenAt\n    }\n  }\n',
): (typeof documents)['\n  mutation SetDoseTaken($scheduleTimeId: ID!, $date: Date!, $taken: Boolean!) {\n    setDoseTaken(scheduleTimeId: $scheduleTimeId, date: $date, taken: $taken) {\n      scheduleTimeId\n      timeOfDay\n      date\n      taken\n      takenAt\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query ProfileScreen($userId: ID!, $patientId: ID!) {\n    patient(userId: $userId) {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosedDate\n      physicianName\n      careCenterName\n      physicianPhone\n    }\n    functionalAssessments(patientId: $patientId) {\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n    }\n    appointments(patientId: $patientId) {\n      title\n      scheduledAt\n    }\n  }\n',
): (typeof documents)['\n  query ProfileScreen($userId: ID!, $patientId: ID!) {\n    patient(userId: $userId) {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosedDate\n      physicianName\n      careCenterName\n      physicianPhone\n    }\n    functionalAssessments(patientId: $patientId) {\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n    }\n    appointments(patientId: $patientId) {\n      title\n      scheduledAt\n    }\n  }\n'];

export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}

export type DocumentType<TDocumentNode extends DocumentNode<any, any>> =
  TDocumentNode extends DocumentNode<infer TType, any> ? TType : never;
