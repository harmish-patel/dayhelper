// The shapes the data layer (localdb/) returns and takes, shared by it and the screens.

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

export type CalendarStripData = {
  calendarStrip: Array<{ entryDate: string; overallFeeling: OverallFeeling }>;
  stripVisits: Array<{ id: string; date: string }>;
  stripRoutines: Array<{ id: string; date: string }>;
};

export type DayViewData = {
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

export type LatestAlsfrsData = {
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

export type MedicationListData = {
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

export type Modality = 'IN_PERSON' | 'TELEHEALTH';

export type OccurrenceChange =
  'ADDED' | 'KEPT_LOGGED' | 'REMOVED' | 'REPLACED' | 'UNCHANGED';

export type OverallFeeling = 'DIFFICULT' | 'GOOD' | 'MODERATE';

export type PastAppointmentsData = {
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

export type AppointmentChangeData = {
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

export type CareRoutineChangeData = {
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

export type MedicationChangeData = {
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

export type ProfileData = {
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

export type UpcomingAppointmentsData = {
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

export type VisitOutcome = 'ATTENDED' | 'CANCELLED' | 'MISSED';

export type Weekday =
  | 'FRIDAY'
  | 'MONDAY'
  | 'SATURDAY'
  | 'SUNDAY'
  | 'THURSDAY'
  | 'TUESDAY'
  | 'WEDNESDAY';
