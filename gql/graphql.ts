/* eslint-disable */
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> =
  | T
  | {
      [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never;
    };
import { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';
export type AppointmentInput = {
  location: string;
  modality: Modality;
  notes?: string | null | undefined;
  providerName: string;
  repeat?: RepeatRuleInput | null | undefined;
  scheduleFrom: string;
  timeOfDay: string;
  title: string;
};

export type CarePartnerRelation =
  'CARE_PROFESSIONAL' | 'FAMILY_MEMBER' | 'FRIEND_ADVOCATE' | 'SPOUSE_PARTNER';

export type CareRoutineCategory =
  'BREATHING' | 'MOBILITY' | 'SELF_CARE' | 'SPEECH';

export type CareRoutineInput = {
  category: CareRoutineCategory;
  durationMinutes?: number | null | undefined;
  instructions?: string | null | undefined;
  repeat: RepeatRuleInput;
  scheduleFrom: string;
  timeOfDay: string;
  title: string;
};

export type DoseChange =
  'ADDED' | 'KEPT_LOGGED' | 'REMOVED' | 'REPLACED' | 'UNCHANGED';

export type FunctionalAssessmentInput = {
  appointmentDate?: string | null | undefined;
  appointmentId?: string | number | null | undefined;
  assessmentDate: string;
  bulbar: number;
  fineMotor: number;
  grossMotor: number;
  notes?: string | null | undefined;
  respiratory: number;
  visitLabel: string;
  weightLbs?: number | null | undefined;
};

export type LoginInput = {
  password: string;
  username: string;
};

export type MedicationCategory =
  'DISEASE_MODIFYING' | 'OTHER' | 'SLEEP' | 'SYMPTOM_MANAGEMENT';

export type MedicationInput = {
  category: MedicationCategory;
  dosage: string;
  frequencyLabel: string;
  instructions?: string | null | undefined;
  name: string;
  prescriber?: string | null | undefined;
  refillDate?: string | null | undefined;
  scheduleTimes: Array<string>;
  startDate: string;
};

export type Modality = 'IN_PERSON' | 'TELEHEALTH';

export type OccurrenceChange =
  'ADDED' | 'KEPT_LOGGED' | 'REMOVED' | 'REPLACED' | 'UNCHANGED';

export type OverallFeeling = 'DIFFICULT' | 'GOOD' | 'MODERATE';

export type PatientProfileInput = {
  careCenterName?: string | null | undefined;
  carePartnerName?: string | null | undefined;
  carePartnerRelation?: CarePartnerRelation | null | undefined;
  dateOfBirth?: string | null | undefined;
  diagnosisYearMonth?: string | null | undefined;
  name: string;
  physicianName?: string | null | undefined;
  physicianPhone?: string | null | undefined;
  underEvaluation: boolean;
};

export type RepeatFrequency = 'DAILY' | 'MONTHLY' | 'WEEKLY' | 'YEARLY';

export type RepeatRuleInput = {
  endsOn?: string | null | undefined;
  frequency: RepeatFrequency;
  interval: number;
  occurrenceCount?: number | null | undefined;
  weekdays?: Array<Weekday> | null | undefined;
};

export type SaveJournalEntryInput = {
  energyLevel?: number | null | undefined;
  entryDate: string;
  notes?: string | null | undefined;
  overallFeeling: OverallFeeling;
  symptoms?: Array<string> | null | undefined;
  topics?: Array<string> | null | undefined;
};

export type VisitOutcome = 'ATTENDED' | 'CANCELLED' | 'MISSED';

export type Weekday =
  | 'FRIDAY'
  | 'MONDAY'
  | 'SATURDAY'
  | 'SUNDAY'
  | 'THURSDAY'
  | 'TUESDAY'
  | 'WEDNESDAY';

export type AlsfrsVisitsQueryVariables = Exact<{
  today: string;
}>;

export type AlsfrsVisitsQuery = {
  todayVisits: Array<{
    id: string;
    date: string;
    timeOfDay: string;
    providerName: string;
    outcome: VisitOutcome | null;
    appointment: { id: string; title: string };
  }>;
  pastVisits: Array<{
    id: string;
    date: string;
    timeOfDay: string;
    providerName: string;
    outcome: VisitOutcome | null;
    appointment: { id: string; title: string };
  }>;
};

export type CreateFunctionalAssessmentMutationVariables = Exact<{
  input: FunctionalAssessmentInput;
}>;

export type CreateFunctionalAssessmentMutation = {
  createFunctionalAssessment: {
    id: string;
    assessmentDate: string;
    bulbar: number;
    fineMotor: number;
    grossMotor: number;
    respiratory: number;
    total: number;
    visitLabel: string;
    appointmentId: string | null;
    appointmentDate: string | null;
    notes: string | null;
    weightLbs: number | null;
  };
};

export type UpdateFunctionalAssessmentMutationVariables = Exact<{
  id: string | number;
  input: FunctionalAssessmentInput;
}>;

export type UpdateFunctionalAssessmentMutation = {
  updateFunctionalAssessment: {
    id: string;
    assessmentDate: string;
    bulbar: number;
    fineMotor: number;
    grossMotor: number;
    respiratory: number;
    total: number;
    visitLabel: string;
    appointmentId: string | null;
    appointmentDate: string | null;
    notes: string | null;
    weightLbs: number | null;
  };
};

export type DeleteFunctionalAssessmentMutationVariables = Exact<{
  id: string | number;
}>;

export type DeleteFunctionalAssessmentMutation = {
  deleteFunctionalAssessment: boolean;
};

export type LatestAlsfrsQueryVariables = Exact<{ [key: string]: never }>;

export type LatestAlsfrsQuery = {
  functionalAssessments: Array<{
    id: string;
    assessmentDate: string;
    bulbar: number;
    fineMotor: number;
    grossMotor: number;
    respiratory: number;
    weightLbs: number | null;
  }>;
};

export type CreateAppointmentMutationVariables = Exact<{
  today: string;
  input: AppointmentInput;
}>;

export type CreateAppointmentMutation = {
  createAppointment: {
    id: string;
    title: string;
    notes: string | null;
    scheduleFrom: string;
    timeOfDay: string;
    providerName: string;
    location: string;
    modality: Modality;
  };
};

export type LogAppointmentOutcomeMutationVariables = Exact<{
  occurrenceId: string | number;
  today: string;
  outcome?: VisitOutcome | null | undefined;
  visitSummary?: string | null | undefined;
}>;

export type LogAppointmentOutcomeMutation = {
  logAppointmentOutcome: {
    id: string;
    outcome: VisitOutcome | null;
    visitSummary: string | null;
    logged: boolean;
  };
};

export type SetAppointmentPrepNotesMutationVariables = Exact<{
  occurrenceId: string | number;
  prepNotes?: string | null | undefined;
}>;

export type SetAppointmentPrepNotesMutation = {
  setAppointmentPrepNotes: { id: string; prepNotes: string | null };
};

export type UpdateAppointmentMutationVariables = Exact<{
  id: string | number;
  today: string;
  input: AppointmentInput;
}>;

export type UpdateAppointmentMutation = {
  updateAppointment: {
    id: string;
    title: string;
    notes: string | null;
    scheduleFrom: string;
    timeOfDay: string;
    providerName: string;
    location: string;
    modality: Modality;
  };
};

export type PreviewAppointmentChangeQueryVariables = Exact<{
  id?: string | number | null | undefined;
  today: string;
  input: AppointmentInput;
}>;

export type PreviewAppointmentChangeQuery = {
  previewAppointmentChange: {
    firstChangedDate: string | null;
    backfillFrom: string | null;
    nextOccurrence: string | null;
    today: {
      date: string;
      timeOfDay: string;
      logged: boolean;
      change: OccurrenceChange;
    } | null;
    prepNotesMoves: Array<{ fromDate: string; toDate: string | null }>;
  };
};

export type UpcomingAppointmentsQueryVariables = Exact<{
  today: string;
}>;

export type UpcomingAppointmentsQuery = {
  upcomingAppointments: Array<{
    id: string;
    date: string;
    timeOfDay: string;
    providerName: string;
    location: string;
    modality: Modality;
    prepNotes: string | null;
    logged: boolean;
    appointment: {
      id: string;
      title: string;
      notes: string | null;
      scheduleFrom: string;
      startDate: string;
      visitsRemaining: number | null;
      repeat: {
        frequency: RepeatFrequency;
        interval: number;
        weekdays: Array<Weekday>;
        endsOn: string | null;
        occurrenceCount: number | null;
      } | null;
    };
  }>;
};

export type PastAppointmentsQueryVariables = Exact<{
  today: string;
}>;

export type PastAppointmentsQuery = {
  pastAppointmentOccurrences: Array<{
    id: string;
    date: string;
    timeOfDay: string;
    providerName: string;
    location: string;
    modality: Modality;
    outcome: VisitOutcome | null;
    visitSummary: string | null;
    prepNotes: string | null;
    logged: boolean;
    needsOutcome: boolean;
    appointment: {
      id: string;
      title: string;
      notes: string | null;
      repeat: { frequency: RepeatFrequency } | null;
    };
  }>;
};

export type VisitsNeedingOutcomeCountQueryVariables = Exact<{
  today: string;
}>;

export type VisitsNeedingOutcomeCountQuery = {
  visitsNeedingOutcomeCount: number;
};

export type SetCareRoutineDoneMutationVariables = Exact<{
  occurrenceId: string | number;
  today: string;
  done: boolean;
}>;

export type SetCareRoutineDoneMutation = {
  setCareRoutineDone: {
    id: string;
    date: string;
    timeOfDay: string;
    durationMinutes: number | null;
    done: boolean;
    note: string | null;
    routine: { id: string; title: string; category: CareRoutineCategory };
  };
};

export type SetCareRoutineNoteMutationVariables = Exact<{
  occurrenceId: string | number;
  today: string;
  note?: string | null | undefined;
}>;

export type SetCareRoutineNoteMutation = {
  setCareRoutineNote: {
    id: string;
    date: string;
    timeOfDay: string;
    durationMinutes: number | null;
    done: boolean;
    note: string | null;
    routine: { id: string; title: string; category: CareRoutineCategory };
  };
};

export type PreviewCareRoutineChangeQueryVariables = Exact<{
  id?: string | number | null | undefined;
  today: string;
  input: CareRoutineInput;
}>;

export type PreviewCareRoutineChangeQuery = {
  previewCareRoutineChange: {
    firstChangedDate: string | null;
    backfillFrom: string | null;
    nextOccurrence: string | null;
    today: {
      date: string;
      timeOfDay: string;
      logged: boolean;
      change: OccurrenceChange;
    } | null;
  };
};

export type CreateCareRoutineMutationVariables = Exact<{
  today: string;
  input: CareRoutineInput;
}>;

export type CreateCareRoutineMutation = {
  createCareRoutine: {
    id: string;
    title: string;
    category: CareRoutineCategory;
    timeOfDay: string;
    durationMinutes: number | null;
    instructions: string | null;
    repeat: {
      frequency: RepeatFrequency;
      interval: number;
      weekdays: Array<Weekday>;
    };
  };
};

export type UpdateCareRoutineMutationVariables = Exact<{
  id: string | number;
  today: string;
  input: CareRoutineInput;
}>;

export type UpdateCareRoutineMutation = {
  updateCareRoutine: {
    id: string;
    title: string;
    category: CareRoutineCategory;
    timeOfDay: string;
    durationMinutes: number | null;
    instructions: string | null;
    startDate: string;
    scheduleFrom: string;
    repeat: {
      frequency: RepeatFrequency;
      interval: number;
      weekdays: Array<Weekday>;
    };
  };
};

export type EndCareRoutineMutationVariables = Exact<{
  id: string | number;
  today: string;
}>;

export type EndCareRoutineMutation = {
  endCareRoutine: { id: string; endDate: string | null };
};

export type DeleteCareRoutineMutationVariables = Exact<{
  id: string | number;
}>;

export type DeleteCareRoutineMutation = { deleteCareRoutine: boolean };

export type CareRoutinesQueryVariables = Exact<{
  today: string;
}>;

export type CareRoutinesQuery = {
  careRoutines: Array<{
    id: string;
    title: string;
    category: CareRoutineCategory;
    timeOfDay: string;
    durationMinutes: number | null;
    instructions: string | null;
    startDate: string;
    hasLoggedSession: boolean;
    scheduleFrom: string;
    repeat: {
      frequency: RepeatFrequency;
      interval: number;
      weekdays: Array<Weekday>;
    };
  }>;
  careRoutinesForDate: Array<{ id: string; routine: { id: string } }>;
  careRoutineDaySummary: { date: string; scheduled: number; logged: number };
};

export type JournalScreen_CalendarStripQueryVariables = Exact<{
  from: string;
  to: string;
}>;

export type JournalScreen_CalendarStripQuery = {
  calendarStrip: Array<{ entryDate: string; overallFeeling: OverallFeeling }>;
  stripVisits: Array<{ id: string; date: string }>;
  stripRoutines: Array<{ id: string; date: string }>;
};

export type JournalScreen_DayViewQueryVariables = Exact<{
  date: string;
}>;

export type JournalScreen_DayViewQuery = {
  dayView: {
    journalEntry: {
      id: string;
      overallFeeling: OverallFeeling;
      notes: string | null;
      energyLevel: number | null;
      symptoms: Array<string>;
      topics: Array<string>;
    } | null;
    medications: Array<{
      id: string;
      note: string | null;
      medication: { id: string; name: string };
      doses: Array<{
        id: string;
        date: string;
        timeOfDay: string;
        dosage: string;
        taken: boolean;
        takenAt: string | null;
      }>;
    }>;
    appointments: Array<{
      id: string;
      timeOfDay: string;
      providerName: string;
      outcome: VisitOutcome | null;
      visitSummary: string | null;
      logged: boolean;
      prepNotes: string | null;
      appointment: { id: string; title: string; notes: string | null };
    }>;
    careRoutines: Array<{
      id: string;
      date: string;
      timeOfDay: string;
      durationMinutes: number | null;
      done: boolean;
      note: string | null;
      routine: { id: string; title: string; category: CareRoutineCategory };
    }>;
  };
  appointmentSummary: { date: string; scheduled: number; logged: number };
};

export type SaveJournalEntryMutationVariables = Exact<{
  input: SaveJournalEntryInput;
  today: string;
}>;

export type SaveJournalEntryMutation = {
  saveJournalEntry: {
    id: string;
    entryDate: string;
    overallFeeling: OverallFeeling;
    notes: string | null;
    energyLevel: number | null;
    symptoms: Array<string>;
    topics: Array<string>;
    createdAt: string;
    updatedAt: string;
  };
};

export type PreviewMedicationChangeQueryVariables = Exact<{
  today: string;
  id?: string | number | null | undefined;
  input: MedicationInput;
}>;

export type PreviewMedicationChangeQuery = {
  previewMedicationChange: {
    firstChangedDate: string | null;
    backfillFrom: string | null;
    today: Array<{
      timeOfDay: string;
      dosage: string;
      taken: boolean;
      change: DoseChange;
    }>;
  };
};

export type CreateMedicationMutationVariables = Exact<{
  today: string;
  input: MedicationInput;
}>;

export type CreateMedicationMutation = {
  createMedication: {
    id: string;
    name: string;
    category: MedicationCategory;
    dosage: string;
    frequencyLabel: string;
    scheduleTimes: Array<string>;
    startDate: string;
    instructions: string | null;
    refillDate: string | null;
    prescriber: string | null;
  };
};

export type MedicationsTab_PhysicianQueryVariables = Exact<{
  [key: string]: never;
}>;

export type MedicationsTab_PhysicianQuery = {
  myPatient: { id: string; physicianName: string | null } | null;
};

export type UpdateMedicationMutationVariables = Exact<{
  id: string | number;
  today: string;
  input: MedicationInput;
}>;

export type UpdateMedicationMutation = {
  updateMedication: {
    id: string;
    name: string;
    category: MedicationCategory;
    dosage: string;
    frequencyLabel: string;
    scheduleTimes: Array<string>;
    startDate: string;
    instructions: string | null;
    refillDate: string | null;
    prescriber: string | null;
  };
};

export type EndMedicationMutationVariables = Exact<{
  id: string | number;
  today: string;
}>;

export type EndMedicationMutation = {
  endMedication: { id: string; endDate: string | null };
};

export type DeleteMedicationMutationVariables = Exact<{
  id: string | number;
  today: string;
}>;

export type DeleteMedicationMutation = { deleteMedication: boolean };

export type MedicationsTab_ListQueryVariables = Exact<{
  activeOn?: string | null | undefined;
}>;

export type MedicationsTab_ListQuery = {
  medications: Array<{
    id: string;
    name: string;
    category: MedicationCategory;
    dosage: string;
    frequencyLabel: string;
    scheduleTimes: Array<string>;
    startDate: string;
    hasLoggedDose: boolean;
    instructions: string | null;
    refillDate: string | null;
    prescriber: string | null;
  }>;
};

export type MedicationsTab_DosesForDayQueryVariables = Exact<{
  date: string;
}>;

export type MedicationsTab_DosesForDayQuery = {
  medicationsForDate: Array<{
    id: string;
    doses: Array<{ id: string; taken: boolean }>;
  }>;
};

export type SetDoseTakenMutationVariables = Exact<{
  doseId: string | number;
  today: string;
  taken: boolean;
}>;

export type SetDoseTakenMutation = {
  setDoseTaken: {
    id: string;
    date: string;
    timeOfDay: string;
    dosage: string;
    taken: boolean;
    takenAt: string | null;
  };
};

export type SetMedicationNoteMutationVariables = Exact<{
  medicationId: string | number;
  date: string;
  today: string;
  note?: string | null | undefined;
}>;

export type SetMedicationNoteMutation = {
  setMedicationNote: { id: string; note: string | null };
};

export type HeaderPatientQueryVariables = Exact<{ [key: string]: never }>;

export type HeaderPatientQuery = {
  myPatient: { id: string; name: string } | null;
};

export type ProfileScreenQueryVariables = Exact<{
  today: string;
}>;

export type ProfileScreenQuery = {
  patient: {
    id: string;
    name: string;
    avatarUrl: string | null;
    dateOfBirth: string | null;
    condition: string;
    diagnosisYearMonth: string | null;
    underEvaluation: boolean;
    physicianName: string | null;
    careCenterName: string | null;
    physicianPhone: string | null;
    carePartnerName: string | null;
    carePartnerRelation: CarePartnerRelation | null;
  } | null;
  functionalAssessments: Array<{
    id: string;
    assessmentDate: string;
    bulbar: number;
    fineMotor: number;
    grossMotor: number;
    respiratory: number;
    total: number;
    visitLabel: string;
    appointmentId: string | null;
    appointmentDate: string | null;
    notes: string | null;
    weightLbs: number | null;
  }>;
  upcomingAppointments: Array<{ id: string; date: string }>;
};

export type UpdatePatientProfileMutationVariables = Exact<{
  input: PatientProfileInput;
}>;

export type UpdatePatientProfileMutation = {
  updatePatientProfile: {
    id: string;
    name: string;
    avatarUrl: string | null;
    dateOfBirth: string | null;
    condition: string;
    diagnosisYearMonth: string | null;
    underEvaluation: boolean;
    physicianName: string | null;
    careCenterName: string | null;
    physicianPhone: string | null;
    carePartnerName: string | null;
    carePartnerRelation: CarePartnerRelation | null;
  };
};

export type RestoreSessionQueryVariables = Exact<{ [key: string]: never }>;

export type RestoreSessionQuery = {
  me: { id: string; username: string } | null;
};

export type GetPatientQueryVariables = Exact<{ [key: string]: never }>;

export type GetPatientQuery = { myPatient: { id: string } | null };

export type LoginMutationVariables = Exact<{
  input: LoginInput;
}>;

export type LoginMutation = {
  login: { token: string; user: { id: string; username: string } };
};

export const AlsfrsVisitsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'AlsfrsVisits' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            alias: { kind: 'Name', value: 'todayVisits' },
            name: { kind: 'Name', value: 'appointmentsForDate' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'date' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'providerName' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'outcome' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'appointment' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: 'Field',
            alias: { kind: 'Name', value: 'pastVisits' },
            name: { kind: 'Name', value: 'pastAppointmentOccurrences' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'providerName' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'outcome' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'appointment' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<AlsfrsVisitsQuery, AlsfrsVisitsQueryVariables>;
export const CreateFunctionalAssessmentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'CreateFunctionalAssessment' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'FunctionalAssessmentInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'createFunctionalAssessment' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'assessmentDate' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'bulbar' } },
                { kind: 'Field', name: { kind: 'Name', value: 'fineMotor' } },
                { kind: 'Field', name: { kind: 'Name', value: 'grossMotor' } },
                { kind: 'Field', name: { kind: 'Name', value: 'respiratory' } },
                { kind: 'Field', name: { kind: 'Name', value: 'total' } },
                { kind: 'Field', name: { kind: 'Name', value: 'visitLabel' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'appointmentId' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'appointmentDate' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'notes' } },
                { kind: 'Field', name: { kind: 'Name', value: 'weightLbs' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateFunctionalAssessmentMutation,
  CreateFunctionalAssessmentMutationVariables
>;
export const UpdateFunctionalAssessmentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateFunctionalAssessment' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'FunctionalAssessmentInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateFunctionalAssessment' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'assessmentDate' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'bulbar' } },
                { kind: 'Field', name: { kind: 'Name', value: 'fineMotor' } },
                { kind: 'Field', name: { kind: 'Name', value: 'grossMotor' } },
                { kind: 'Field', name: { kind: 'Name', value: 'respiratory' } },
                { kind: 'Field', name: { kind: 'Name', value: 'total' } },
                { kind: 'Field', name: { kind: 'Name', value: 'visitLabel' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'appointmentId' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'appointmentDate' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'notes' } },
                { kind: 'Field', name: { kind: 'Name', value: 'weightLbs' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateFunctionalAssessmentMutation,
  UpdateFunctionalAssessmentMutationVariables
>;
export const DeleteFunctionalAssessmentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteFunctionalAssessment' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deleteFunctionalAssessment' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteFunctionalAssessmentMutation,
  DeleteFunctionalAssessmentMutationVariables
>;
export const LatestAlsfrsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'LatestAlsfrs' },
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'functionalAssessments' },
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'assessmentDate' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'bulbar' } },
                { kind: 'Field', name: { kind: 'Name', value: 'fineMotor' } },
                { kind: 'Field', name: { kind: 'Name', value: 'grossMotor' } },
                { kind: 'Field', name: { kind: 'Name', value: 'respiratory' } },
                { kind: 'Field', name: { kind: 'Name', value: 'weightLbs' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<LatestAlsfrsQuery, LatestAlsfrsQueryVariables>;
export const CreateAppointmentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'CreateAppointment' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'AppointmentInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'createAppointment' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                { kind: 'Field', name: { kind: 'Name', value: 'notes' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'scheduleFrom' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'providerName' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'location' } },
                { kind: 'Field', name: { kind: 'Name', value: 'modality' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateAppointmentMutation,
  CreateAppointmentMutationVariables
>;
export const LogAppointmentOutcomeDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'LogAppointmentOutcome' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'occurrenceId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'outcome' },
          },
          type: {
            kind: 'NamedType',
            name: { kind: 'Name', value: 'VisitOutcome' },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'visitSummary' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'logAppointmentOutcome' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'occurrenceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'occurrenceId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'outcome' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'outcome' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'visitSummary' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'visitSummary' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'outcome' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'visitSummary' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'logged' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  LogAppointmentOutcomeMutation,
  LogAppointmentOutcomeMutationVariables
>;
export const SetAppointmentPrepNotesDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'SetAppointmentPrepNotes' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'occurrenceId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'prepNotes' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'setAppointmentPrepNotes' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'occurrenceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'occurrenceId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'prepNotes' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'prepNotes' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'prepNotes' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SetAppointmentPrepNotesMutation,
  SetAppointmentPrepNotesMutationVariables
>;
export const UpdateAppointmentDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateAppointment' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'AppointmentInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateAppointment' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                { kind: 'Field', name: { kind: 'Name', value: 'notes' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'scheduleFrom' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'providerName' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'location' } },
                { kind: 'Field', name: { kind: 'Name', value: 'modality' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateAppointmentMutation,
  UpdateAppointmentMutationVariables
>;
export const PreviewAppointmentChangeDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'PreviewAppointmentChange' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'AppointmentInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'previewAppointmentChange' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'firstChangedDate' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'backfillFrom' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'nextOccurrence' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'today' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'timeOfDay' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'logged' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'change' },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'prepNotesMoves' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'fromDate' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'toDate' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  PreviewAppointmentChangeQuery,
  PreviewAppointmentChangeQueryVariables
>;
export const UpcomingAppointmentsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'UpcomingAppointments' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'upcomingAppointments' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'providerName' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'location' } },
                { kind: 'Field', name: { kind: 'Name', value: 'modality' } },
                { kind: 'Field', name: { kind: 'Name', value: 'prepNotes' } },
                { kind: 'Field', name: { kind: 'Name', value: 'logged' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'appointment' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'notes' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'scheduleFrom' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'startDate' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'visitsRemaining' },
                        arguments: [
                          {
                            kind: 'Argument',
                            name: { kind: 'Name', value: 'today' },
                            value: {
                              kind: 'Variable',
                              name: { kind: 'Name', value: 'today' },
                            },
                          },
                        ],
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'repeat' },
                        selectionSet: {
                          kind: 'SelectionSet',
                          selections: [
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'frequency' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'interval' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'weekdays' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'endsOn' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'occurrenceCount' },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpcomingAppointmentsQuery,
  UpcomingAppointmentsQueryVariables
>;
export const PastAppointmentsDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'PastAppointments' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'pastAppointmentOccurrences' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'providerName' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'location' } },
                { kind: 'Field', name: { kind: 'Name', value: 'modality' } },
                { kind: 'Field', name: { kind: 'Name', value: 'outcome' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'visitSummary' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'prepNotes' } },
                { kind: 'Field', name: { kind: 'Name', value: 'logged' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'needsOutcome' },
                  arguments: [
                    {
                      kind: 'Argument',
                      name: { kind: 'Name', value: 'today' },
                      value: {
                        kind: 'Variable',
                        name: { kind: 'Name', value: 'today' },
                      },
                    },
                  ],
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'appointment' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'notes' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'repeat' },
                        selectionSet: {
                          kind: 'SelectionSet',
                          selections: [
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'frequency' },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  PastAppointmentsQuery,
  PastAppointmentsQueryVariables
>;
export const VisitsNeedingOutcomeCountDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'VisitsNeedingOutcomeCount' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'visitsNeedingOutcomeCount' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  VisitsNeedingOutcomeCountQuery,
  VisitsNeedingOutcomeCountQueryVariables
>;
export const SetCareRoutineDoneDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'SetCareRoutineDone' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'occurrenceId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'done' } },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'Boolean' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'setCareRoutineDone' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'occurrenceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'occurrenceId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'done' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'done' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'durationMinutes' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'done' } },
                { kind: 'Field', name: { kind: 'Name', value: 'note' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'routine' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'category' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SetCareRoutineDoneMutation,
  SetCareRoutineDoneMutationVariables
>;
export const SetCareRoutineNoteDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'SetCareRoutineNote' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'occurrenceId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'note' } },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'setCareRoutineNote' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'occurrenceId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'occurrenceId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'note' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'note' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'durationMinutes' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'done' } },
                { kind: 'Field', name: { kind: 'Name', value: 'note' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'routine' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'category' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SetCareRoutineNoteMutation,
  SetCareRoutineNoteMutationVariables
>;
export const PreviewCareRoutineChangeDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'PreviewCareRoutineChange' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'CareRoutineInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'previewCareRoutineChange' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'firstChangedDate' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'backfillFrom' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'nextOccurrence' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'today' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'timeOfDay' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'logged' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'change' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  PreviewCareRoutineChangeQuery,
  PreviewCareRoutineChangeQueryVariables
>;
export const CreateCareRoutineDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'CreateCareRoutine' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'CareRoutineInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'createCareRoutine' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                { kind: 'Field', name: { kind: 'Name', value: 'category' } },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'durationMinutes' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'instructions' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'repeat' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'frequency' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'interval' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'weekdays' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateCareRoutineMutation,
  CreateCareRoutineMutationVariables
>;
export const UpdateCareRoutineDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateCareRoutine' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'CareRoutineInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateCareRoutine' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                { kind: 'Field', name: { kind: 'Name', value: 'category' } },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'durationMinutes' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'instructions' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'startDate' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'scheduleFrom' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'repeat' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'frequency' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'interval' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'weekdays' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateCareRoutineMutation,
  UpdateCareRoutineMutationVariables
>;
export const EndCareRoutineDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'EndCareRoutine' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'endCareRoutine' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'endDate' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  EndCareRoutineMutation,
  EndCareRoutineMutationVariables
>;
export const DeleteCareRoutineDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteCareRoutine' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deleteCareRoutine' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteCareRoutineMutation,
  DeleteCareRoutineMutationVariables
>;
export const CareRoutinesDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'CareRoutines' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'careRoutines' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'activeOn' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                { kind: 'Field', name: { kind: 'Name', value: 'category' } },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'durationMinutes' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'instructions' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'startDate' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'hasLoggedSession' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'scheduleFrom' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'repeat' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'frequency' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'interval' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'weekdays' },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'careRoutinesForDate' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'date' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'routine' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'careRoutineDaySummary' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'date' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                { kind: 'Field', name: { kind: 'Name', value: 'scheduled' } },
                { kind: 'Field', name: { kind: 'Name', value: 'logged' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<CareRoutinesQuery, CareRoutinesQueryVariables>;
export const JournalScreen_CalendarStripDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'JournalScreen_CalendarStrip' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'from' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'to' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            alias: { kind: 'Name', value: 'calendarStrip' },
            name: { kind: 'Name', value: 'journalEntriesInRange' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'from' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'from' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'to' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'to' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'entryDate' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'overallFeeling' },
                },
              ],
            },
          },
          {
            kind: 'Field',
            alias: { kind: 'Name', value: 'stripVisits' },
            name: { kind: 'Name', value: 'appointmentOccurrencesInRange' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'from' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'from' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'to' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'to' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
              ],
            },
          },
          {
            kind: 'Field',
            alias: { kind: 'Name', value: 'stripRoutines' },
            name: { kind: 'Name', value: 'careRoutineOccurrencesInRange' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'from' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'from' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'to' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'to' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  JournalScreen_CalendarStripQuery,
  JournalScreen_CalendarStripQueryVariables
>;
export const JournalScreen_DayViewDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'JournalScreen_DayView' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'date' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            alias: { kind: 'Name', value: 'dayView' },
            name: { kind: 'Name', value: 'journalDayView' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'date' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'date' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'journalEntry' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'overallFeeling' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'notes' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'energyLevel' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'symptoms' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'topics' },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'medications' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'medication' },
                        selectionSet: {
                          kind: 'SelectionSet',
                          selections: [
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'id' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'name' },
                            },
                          ],
                        },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'note' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'doses' },
                        selectionSet: {
                          kind: 'SelectionSet',
                          selections: [
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'id' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'date' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'timeOfDay' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'dosage' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'taken' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'takenAt' },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'appointments' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'timeOfDay' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'providerName' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'outcome' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'visitSummary' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'logged' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'prepNotes' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'appointment' },
                        selectionSet: {
                          kind: 'SelectionSet',
                          selections: [
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'id' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'title' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'notes' },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'careRoutines' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'timeOfDay' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'durationMinutes' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'done' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'note' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'routine' },
                        selectionSet: {
                          kind: 'SelectionSet',
                          selections: [
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'id' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'title' },
                            },
                            {
                              kind: 'Field',
                              name: { kind: 'Name', value: 'category' },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: 'Field',
            alias: { kind: 'Name', value: 'appointmentSummary' },
            name: { kind: 'Name', value: 'appointmentDaySummary' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'date' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'date' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                { kind: 'Field', name: { kind: 'Name', value: 'scheduled' } },
                { kind: 'Field', name: { kind: 'Name', value: 'logged' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  JournalScreen_DayViewQuery,
  JournalScreen_DayViewQueryVariables
>;
export const SaveJournalEntryDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'SaveJournalEntry' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'SaveJournalEntryInput' },
            },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'saveJournalEntry' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'entryDate' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'overallFeeling' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'notes' } },
                { kind: 'Field', name: { kind: 'Name', value: 'energyLevel' } },
                { kind: 'Field', name: { kind: 'Name', value: 'symptoms' } },
                { kind: 'Field', name: { kind: 'Name', value: 'topics' } },
                { kind: 'Field', name: { kind: 'Name', value: 'createdAt' } },
                { kind: 'Field', name: { kind: 'Name', value: 'updatedAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SaveJournalEntryMutation,
  SaveJournalEntryMutationVariables
>;
export const PreviewMedicationChangeDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'PreviewMedicationChange' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'MedicationInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'previewMedicationChange' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'firstChangedDate' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'backfillFrom' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'today' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'timeOfDay' },
                      },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'dosage' },
                      },
                      { kind: 'Field', name: { kind: 'Name', value: 'taken' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'change' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  PreviewMedicationChangeQuery,
  PreviewMedicationChangeQueryVariables
>;
export const CreateMedicationDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'CreateMedication' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'MedicationInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'createMedication' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'category' } },
                { kind: 'Field', name: { kind: 'Name', value: 'dosage' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'frequencyLabel' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'scheduleTimes' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'startDate' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'instructions' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'refillDate' } },
                { kind: 'Field', name: { kind: 'Name', value: 'prescriber' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  CreateMedicationMutation,
  CreateMedicationMutationVariables
>;
export const MedicationsTab_PhysicianDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'MedicationsTab_Physician' },
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'myPatient' },
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'physicianName' },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  MedicationsTab_PhysicianQuery,
  MedicationsTab_PhysicianQueryVariables
>;
export const UpdateMedicationDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdateMedication' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'MedicationInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updateMedication' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'category' } },
                { kind: 'Field', name: { kind: 'Name', value: 'dosage' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'frequencyLabel' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'scheduleTimes' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'startDate' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'instructions' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'refillDate' } },
                { kind: 'Field', name: { kind: 'Name', value: 'prescriber' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdateMedicationMutation,
  UpdateMedicationMutationVariables
>;
export const EndMedicationDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'EndMedication' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'endMedication' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'endDate' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  EndMedicationMutation,
  EndMedicationMutationVariables
>;
export const DeleteMedicationDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'DeleteMedication' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'id' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'deleteMedication' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'id' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'id' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  DeleteMedicationMutation,
  DeleteMedicationMutationVariables
>;
export const MedicationsTab_ListDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'MedicationsTab_List' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'activeOn' },
          },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'medications' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'activeOn' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'activeOn' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'category' } },
                { kind: 'Field', name: { kind: 'Name', value: 'dosage' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'frequencyLabel' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'scheduleTimes' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'startDate' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'hasLoggedDose' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'instructions' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'refillDate' } },
                { kind: 'Field', name: { kind: 'Name', value: 'prescriber' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  MedicationsTab_ListQuery,
  MedicationsTab_ListQueryVariables
>;
export const MedicationsTab_DosesForDayDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'MedicationsTab_DosesForDay' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'date' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'medicationsForDate' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'date' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'date' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'doses' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      { kind: 'Field', name: { kind: 'Name', value: 'taken' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  MedicationsTab_DosesForDayQuery,
  MedicationsTab_DosesForDayQueryVariables
>;
export const SetDoseTakenDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'SetDoseTaken' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'doseId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'taken' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'Boolean' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'setDoseTaken' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'doseId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'doseId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'taken' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'taken' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
                { kind: 'Field', name: { kind: 'Name', value: 'timeOfDay' } },
                { kind: 'Field', name: { kind: 'Name', value: 'dosage' } },
                { kind: 'Field', name: { kind: 'Name', value: 'taken' } },
                { kind: 'Field', name: { kind: 'Name', value: 'takenAt' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SetDoseTakenMutation,
  SetDoseTakenMutationVariables
>;
export const SetMedicationNoteDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'SetMedicationNote' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'medicationId' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'ID' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'date' } },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
        {
          kind: 'VariableDefinition',
          variable: { kind: 'Variable', name: { kind: 'Name', value: 'note' } },
          type: { kind: 'NamedType', name: { kind: 'Name', value: 'String' } },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'setMedicationNote' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'medicationId' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'medicationId' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'date' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'date' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'note' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'note' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'note' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  SetMedicationNoteMutation,
  SetMedicationNoteMutationVariables
>;
export const HeaderPatientDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'HeaderPatient' },
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'myPatient' },
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<HeaderPatientQuery, HeaderPatientQueryVariables>;
export const ProfileScreenDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'ProfileScreen' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'today' },
          },
          type: {
            kind: 'NonNullType',
            type: { kind: 'NamedType', name: { kind: 'Name', value: 'Date' } },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            alias: { kind: 'Name', value: 'patient' },
            name: { kind: 'Name', value: 'myPatient' },
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'avatarUrl' } },
                { kind: 'Field', name: { kind: 'Name', value: 'dateOfBirth' } },
                { kind: 'Field', name: { kind: 'Name', value: 'condition' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'diagnosisYearMonth' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'underEvaluation' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'physicianName' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'careCenterName' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'physicianPhone' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'carePartnerName' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'carePartnerRelation' },
                },
              ],
            },
          },
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'functionalAssessments' },
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'assessmentDate' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'bulbar' } },
                { kind: 'Field', name: { kind: 'Name', value: 'fineMotor' } },
                { kind: 'Field', name: { kind: 'Name', value: 'grossMotor' } },
                { kind: 'Field', name: { kind: 'Name', value: 'respiratory' } },
                { kind: 'Field', name: { kind: 'Name', value: 'total' } },
                { kind: 'Field', name: { kind: 'Name', value: 'visitLabel' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'appointmentId' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'appointmentDate' },
                },
                { kind: 'Field', name: { kind: 'Name', value: 'notes' } },
                { kind: 'Field', name: { kind: 'Name', value: 'weightLbs' } },
              ],
            },
          },
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'upcomingAppointments' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'today' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'today' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'date' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<ProfileScreenQuery, ProfileScreenQueryVariables>;
export const UpdatePatientProfileDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'UpdatePatientProfile' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'PatientProfileInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'updatePatientProfile' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'name' } },
                { kind: 'Field', name: { kind: 'Name', value: 'avatarUrl' } },
                { kind: 'Field', name: { kind: 'Name', value: 'dateOfBirth' } },
                { kind: 'Field', name: { kind: 'Name', value: 'condition' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'diagnosisYearMonth' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'underEvaluation' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'physicianName' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'careCenterName' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'physicianPhone' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'carePartnerName' },
                },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'carePartnerRelation' },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<
  UpdatePatientProfileMutation,
  UpdatePatientProfileMutationVariables
>;
export const RestoreSessionDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'RestoreSession' },
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'me' },
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                { kind: 'Field', name: { kind: 'Name', value: 'username' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<RestoreSessionQuery, RestoreSessionQueryVariables>;
export const GetPatientDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'query',
      name: { kind: 'Name', value: 'GetPatient' },
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'myPatient' },
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'id' } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<GetPatientQuery, GetPatientQueryVariables>;
export const LoginDocument = {
  kind: 'Document',
  definitions: [
    {
      kind: 'OperationDefinition',
      operation: 'mutation',
      name: { kind: 'Name', value: 'Login' },
      variableDefinitions: [
        {
          kind: 'VariableDefinition',
          variable: {
            kind: 'Variable',
            name: { kind: 'Name', value: 'input' },
          },
          type: {
            kind: 'NonNullType',
            type: {
              kind: 'NamedType',
              name: { kind: 'Name', value: 'LoginInput' },
            },
          },
        },
      ],
      selectionSet: {
        kind: 'SelectionSet',
        selections: [
          {
            kind: 'Field',
            name: { kind: 'Name', value: 'login' },
            arguments: [
              {
                kind: 'Argument',
                name: { kind: 'Name', value: 'input' },
                value: {
                  kind: 'Variable',
                  name: { kind: 'Name', value: 'input' },
                },
              },
            ],
            selectionSet: {
              kind: 'SelectionSet',
              selections: [
                { kind: 'Field', name: { kind: 'Name', value: 'token' } },
                {
                  kind: 'Field',
                  name: { kind: 'Name', value: 'user' },
                  selectionSet: {
                    kind: 'SelectionSet',
                    selections: [
                      { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                      {
                        kind: 'Field',
                        name: { kind: 'Name', value: 'username' },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<LoginMutation, LoginMutationVariables>;
