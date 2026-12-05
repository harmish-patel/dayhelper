// Deep paths on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  assertAssessmentDates,
  normalizeFunctionalAssessmentInput,
} from '@alsli-lite/shared/dist/alsfrs/assessment';
import {
  addDays,
  toDayNumber,
  weekdayOf,
} from '@alsli-lite/shared/dist/date/calendar';
import {
  normalizeJournalEntryInput,
  type JournalEntryInput,
} from '@alsli-lite/shared/dist/journal/reflection';
import { normalizeMedicationNote } from '@alsli-lite/shared/dist/medication/dayNote';
import {
  planMedicationSave,
  type MedicationSaveInput,
} from '@alsli-lite/shared/dist/medication/planSave';
import {
  generationHorizon,
  nextDoseDate,
} from '@alsli-lite/shared/dist/occurrence/generation';
import type { ExistingDose } from '@alsli-lite/shared/dist/occurrence/occurrencePlan';
import { normalizePrepNotes } from '@alsli-lite/shared/dist/occurrence/prepNotes';
import {
  planAppointmentSave,
  planCareRoutineSave,
  routineRuleOf,
  type AppointmentSaveInput,
  type CareRoutineSaveInput,
} from '@alsli-lite/shared/dist/occurrence/planSave';
import { normalizeSessionNote } from '@alsli-lite/shared/dist/occurrence/sessionNote';
import {
  planAppointmentTopUp,
  planCareRoutineTopUp,
  planDoseTopUp,
} from '@alsli-lite/shared/dist/occurrence/topUp';
import { normalizeVisitSummary } from '@alsli-lite/shared/dist/occurrence/visitSummary';
import {
  assertPatientProfileDates,
  normalizePatientProfileInput,
} from '@alsli-lite/shared/dist/profile/patientProfile';

import { currentDate, nowIso } from './clock';
import { newId } from './ids';
import type { LocalDb, SqlParam } from './sqlite';
import type { TableName } from './store';

// The dev seed: the design's demo patient (Margaret Chen) with her history, loaded into an EMPTY
// app by the link alslilite://dev/seed in the dev and preview builds (ARCHITECTURE.md section 8.5,
// decision L-D3: users never get it). It writes the way the app would have: every rule is shared's
// (the normalisers, the save plans, the top-up), and only the LOGS (taken, attended, done,
// skipped, notes) are written straight onto rows, all dated before today. Everything is dated
// relative to `today`.
//
// The demo content is copied here as data (decision of the Architect, #78): mirror a later change
// of the connected demo by hand. Sources: alsli-profile-service src/scripts/demoAssessments.ts,
// alsli-medications-service src/scripts/demoMedications.ts, alsli-appointments-service
// src/scripts/demoAppointments.ts and demoCareRoutines.ts.

export type DevSeedResult = { status: 'loaded' } | { status: 'refused' };

export const DEV_SEED_TABLES: readonly TableName[] = [
  'patient',
  'functional_assessments',
  'medications',
  'medication_schedule_times',
  'medication_doses',
  'medication_day_notes',
  'appointments',
  'appointment_occurrences',
  'care_routines',
  'care_routine_occurrences',
  'journal_entries',
];

type Row = SqlParam[];

// Inserts `rows` in chunks (one statement per chunk keeps a few thousand dose rows quick).
async function insertRows(
  tx: LocalDb,
  table: string,
  columns: string[],
  rows: Row[],
): Promise<void> {
  const chunk = 40;
  const one = `(${columns.map(() => '?').join(', ')})`;
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk);
    await tx.run(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${part.map(() => one).join(', ')}`,
      part.flat(),
    );
  }
}

// ---- patient and ALSFRS-R ----

const PATIENT = {
  name: 'Margaret Chen',
  dateOfBirth: '1958-03-14',
  diagnosisYearMonth: '2025-05',
  underEvaluation: false,
  physicianName: 'Dr. Amara Osei-Bonsu',
  careCenterName: 'Stanford ALS Center',
  physicianPhone: '+1 (650) 723-4000',
  carePartnerName: 'James Chen',
  carePartnerRelation: 'SPOUSE_PARTNER',
};

async function seedPatient(tx: LocalDb, today: string): Promise<void> {
  const profile = normalizePatientProfileInput(PATIENT);
  assertPatientProfileDates(profile, today);
  const now = nowIso();
  await insertRows(
    tx,
    'patient',
    [
      'id',
      'name',
      'photo_file',
      'date_of_birth',
      'diagnosis_year_month',
      'under_evaluation',
      'physician_name',
      'care_center_name',
      'physician_phone',
      'care_partner_name',
      'care_partner_relation',
      'created_at',
      'updated_at',
    ],
    [
      [
        newId(),
        profile.name,
        null,
        profile.dateOfBirth,
        profile.diagnosisYearMonth,
        profile.underEvaluation ? 1 : 0,
        profile.physicianName,
        profile.careCenterName,
        profile.physicianPhone,
        profile.carePartnerName,
        profile.carePartnerRelation,
        now,
        now,
      ],
    ],
  );
}

const NEUROLOGY = 'Neurology — ALS Clinic · Dr. Amara Osei-Bonsu';
const MULTI = 'Multidisciplinary ALS Clinic · Stanford ALS Center';
const BASELINE = 'Baseline Diagnostic Clinic · Dr. Amara Osei-Bonsu';

// Newest first: ten entries about two months apart. Totals oldest first: 42, 40, 37, 35, 33, 30,
// 28, 26, 24, 22. Weights oldest first: 141.5 ... 129.5 (one entry has none).
export const DEMO_ASSESSMENTS: {
  daysBefore: number;
  scores: [bulbar: number, fine: number, gross: number, resp: number];
  label: string;
  notes: string | null;
  weightLbs: number | null;
}[] = [
  {
    daysBefore: 26,
    scores: [6, 5, 6, 5],
    label: NEUROLOGY,
    notes: 'Pureed dinner consistency recommended; started nightly BiPAP.',
    weightLbs: 129.5,
  },
  {
    daysBefore: 86,
    scores: [6, 6, 6, 6],
    label: MULTI,
    notes: 'Reached 24/48 threshold; referred for pulmonary BiPAP baseline.',
    weightLbs: 131,
  },
  {
    daysBefore: 146,
    scores: [7, 6, 6, 7],
    label: NEUROLOGY,
    notes: null,
    weightLbs: 132.5,
  },
  {
    daysBefore: 206,
    scores: [8, 6, 7, 7],
    label: MULTI,
    notes: null,
    weightLbs: null,
  },
  {
    daysBefore: 266,
    scores: [8, 7, 7, 8],
    label: NEUROLOGY,
    notes: null,
    weightLbs: 135,
  },
  {
    daysBefore: 326,
    scores: [9, 8, 7, 9],
    label: MULTI,
    notes: null,
    weightLbs: 136.5,
  },
  {
    daysBefore: 386,
    scores: [9, 8, 8, 10],
    label: NEUROLOGY,
    notes: null,
    weightLbs: 138,
  },
  {
    daysBefore: 446,
    scores: [10, 9, 8, 10],
    label: MULTI,
    notes: null,
    weightLbs: 139,
  },
  {
    daysBefore: 506,
    scores: [10, 10, 9, 11],
    label: NEUROLOGY,
    notes: null,
    weightLbs: 140.5,
  },
  {
    daysBefore: 566,
    scores: [11, 10, 10, 11],
    label: BASELINE,
    notes: null,
    weightLbs: 141.5,
  },
];

async function seedAssessments(tx: LocalDb, today: string): Promise<void> {
  const now = nowIso();
  const rows: Row[] = DEMO_ASSESSMENTS.map((demo) => {
    const entry = normalizeFunctionalAssessmentInput({
      assessmentDate: addDays(today, -demo.daysBefore),
      bulbar: demo.scores[0],
      fineMotor: demo.scores[1],
      grossMotor: demo.scores[2],
      respiratory: demo.scores[3],
      visitLabel: demo.label,
      notes: demo.notes,
      weightLbs: demo.weightLbs,
    });
    assertAssessmentDates(entry, today);
    return [
      newId(),
      entry.assessmentDate,
      entry.bulbar,
      entry.fineMotor,
      entry.grossMotor,
      entry.respiratory,
      entry.visitLabel,
      entry.appointmentId,
      entry.appointmentDate,
      entry.notes,
      entry.weightLbs,
      now,
      now,
    ];
  });
  await insertRows(
    tx,
    'functional_assessments',
    [
      'id',
      'assessment_date',
      'bulbar',
      'fine_motor',
      'gross_motor',
      'respiratory',
      'visit_label',
      'appointment_id',
      'appointment_date',
      'notes',
      'weight_lbs',
      'created_at',
      'updated_at',
    ],
    rows,
  );
}

// ---- medications ----

type DemoMedication = {
  name: string;
  category: string;
  prescriber: string;
  frequencyLabel: string;
  dosage: string;
  instructions: string | null;
  scheduleTimes: string[];
  startOffset: number;
  refillOffset: number;
  // The one past dose change: rows before `untilOffset` were made at this dosage.
  earlierDose?: { dosage: string; untilOffset: number };
};

export const DEMO_MEDICATIONS: DemoMedication[] = [
  {
    name: 'Riluzole',
    category: 'disease_modifying',
    prescriber: 'Dr. Osei-Bonsu',
    frequencyLabel: 'Twice daily',
    dosage: '50 mg',
    instructions: 'Take 1 hour before or 2 hours after meals.',
    scheduleTimes: ['08:00', '20:00'],
    startOffset: -548,
    refillOffset: 17,
  },
  {
    name: 'Edaravone',
    category: 'disease_modifying',
    prescriber: 'Dr. Osei-Bonsu',
    frequencyLabel: 'IV infusion, 10-day cycles',
    dosage: '60 mg/day',
    instructions: 'The next cycle begins after a 14-day break.',
    scheduleTimes: ['09:00'],
    startOffset: -182,
    refillOffset: 30,
  },
  {
    name: 'Baclofen',
    category: 'symptom_management',
    prescriber: 'Dr. Osei-Bonsu',
    frequencyLabel: 'Three times daily',
    dosage: '10 mg',
    instructions: 'For spasticity. Do not stop suddenly.',
    scheduleTimes: ['07:00', '13:00', '19:00'],
    startOffset: -90,
    refillOffset: 24,
    earlierDose: { dosage: '5 mg', untilOffset: -14 },
  },
  {
    name: 'Melatonin',
    category: 'sleep',
    prescriber: 'OTC',
    frequencyLabel: 'At bedtime',
    dosage: '5 mg',
    instructions: null,
    scheduleTimes: ['21:30'],
    startOffset: -30,
    refillOffset: 22,
  },
];

// Doses left unticked in the last two weeks: [name, offset, time].
export const MISSED_DOSES: [string, number, string][] = [
  ['Baclofen', -2, '13:00'],
  ['Riluzole', -4, '20:00'],
  ['Melatonin', -6, '21:30'],
  ['Baclofen', -9, '19:00'],
  ['Edaravone', -12, '09:00'],
];

// A day note written on a past dose day: [name, offset, note].
export const DEMO_DAY_NOTES: [string, number, string][] = [
  ['Baclofen', -3, 'A little drowsy after the midday dose.'],
];

// A save replayed on a past day: the planner checks `today` against the clock it is given, so it is
// given that day's noon (UTC) as the moment of the save.
function noonOf(day: string): Date {
  return new Date(`${day}T12:00:00Z`);
}

// The UTC instant of a dose time on the phone's own clock (the app writes taken_at as a real UTC
// instant; the date and time here are local).
function localInstant(date: string, time: string): string {
  return new Date(`${date}T${time}:00`).toISOString();
}

async function seedMedication(
  tx: LocalDb,
  demo: DemoMedication,
  today: string,
): Promise<void> {
  const startDay = addDays(today, demo.startOffset);
  const base: MedicationSaveInput = {
    name: demo.name,
    category: demo.category,
    prescriber: demo.prescriber,
    refillDate: addDays(today, demo.refillOffset),
    frequencyLabel: demo.frequencyLabel,
    dosage: demo.earlierDose?.dosage ?? demo.dosage,
    instructions: demo.instructions,
    scheduleTimes: demo.scheduleTimes,
    startDate: startDay,
  };

  // 1. The add, as made on the start day (a dated save, so the rows run from the start).
  const added = planMedicationSave({
    input: base,
    stored: null,
    today: startDay,
    now: noonOf(startDay),
  });
  let template = added.template;
  let startDate = added.plan.startDate;
  let generatedThrough = added.plan.generatedThrough;
  let rows: ExistingDose[] = added.plan.insert.map((dose) => ({
    id: newId(),
    ...dose,
    takenAt: null,
  }));

  // 2. The past dose change, saved on its day: the edit rule keeps the rows before it as they were.
  if (demo.earlierDose) {
    const changeDay = addDays(today, demo.earlierDose.untilOffset);
    const edited = planMedicationSave({
      input: { ...base, dosage: demo.dosage },
      stored: {
        medication: { startDate, generatedThrough },
        rows: rows.filter((row) => row.date >= changeDay),
      },
      today: changeDay,
      now: noonOf(changeDay),
    });
    const removed = new Set(edited.plan.delete.map((row) => row.id));
    rows = [
      ...rows.filter((row) => !removed.has(row.id)),
      ...edited.plan.insert.map((dose) => ({
        id: newId(),
        ...dose,
        takenAt: null,
      })),
    ];
    template = edited.template;
    startDate = edited.plan.startDate;
    generatedThrough = edited.plan.generatedThrough;
  }

  // 3. Brought to the real today, the way a read tops up.
  const horizon = generationHorizon(
    today,
    nextDoseDate(
      { startDate, endDate: null, times: template.scheduleTimes },
      addDays(today, 1),
    ),
  );
  const topUp = planDoseTopUp({
    medication: {
      startDate,
      endDate: null,
      times: template.scheduleTimes,
      dosage: template.dosage,
      instructions: template.instructions,
      generatedThrough,
    },
    through: horizon,
    today,
    existing: rows.map((row) => ({ date: row.date, timeOfDay: row.timeOfDay })),
  });
  if (topUp) {
    rows = [
      ...rows,
      ...topUp.rows.map((dose) => ({ id: newId(), ...dose, takenAt: null })),
    ];
    generatedThrough = topUp.generatedThrough;
  }

  // 4. The logs: every dose before today is taken, except the missed ones. Nothing from today on.
  const missed = new Set(
    MISSED_DOSES.filter(([name]) => name === demo.name).map(
      ([, offset, time]) => `${addDays(today, offset)} ${time}`,
    ),
  );
  const now = nowIso();
  const medicationId = newId();
  await insertRows(
    tx,
    'medications',
    [
      'id',
      'name',
      'dosage',
      'frequency_label',
      'category',
      'instructions',
      'refill_date',
      'prescriber',
      'start_date',
      'end_date',
      'generated_through',
      'created_at',
      'updated_at',
    ],
    [
      [
        medicationId,
        template.name,
        template.dosage,
        template.frequencyLabel,
        template.category,
        template.instructions,
        template.refillDate,
        template.prescriber,
        startDate,
        null,
        generatedThrough,
        now,
        now,
      ],
    ],
  );
  await insertRows(
    tx,
    'medication_schedule_times',
    ['medication_id', 'time_of_day'],
    template.scheduleTimes.map((time) => [medicationId, time]),
  );
  await insertRows(
    tx,
    'medication_doses',
    [
      'id',
      'medication_id',
      'date',
      'time_of_day',
      'dosage',
      'instructions',
      'taken_at',
      'created_at',
      'updated_at',
    ],
    rows.map((row) => [
      row.id,
      medicationId,
      row.date,
      row.timeOfDay,
      row.dosage,
      row.instructions ?? null,
      row.date < today && !missed.has(`${row.date} ${row.timeOfDay}`)
        ? localInstant(row.date, row.timeOfDay)
        : null,
      now,
      now,
    ]),
  );
  const notes: Row[] = [];
  for (const [name, offset, text] of DEMO_DAY_NOTES) {
    const note = normalizeMedicationNote(text);
    if (name === demo.name && note) {
      notes.push([medicationId, addDays(today, offset), note, now, now]);
    }
  }
  await insertRows(
    tx,
    'medication_day_notes',
    ['medication_id', 'date', 'note', 'created_at', 'updated_at'],
    notes,
  );
}

// ---- appointments ----

type DemoVisit = {
  input: Omit<AppointmentSaveInput, 'scheduleFrom' | 'repeat'>;
  offset: number;
};

const ONE_OFFS: DemoVisit[] = [
  {
    offset: 0,
    input: {
      title: 'Nutrition & Swallowing Check-in',
      timeOfDay: '11:30',
      modality: 'telehealth',
      providerName: 'Elena Rostova, RD',
      location: 'Telehealth — Stanford MyHealth Video',
      notes:
        'Review pureed dinner modifications and high-calorie smoothie tolerance.',
    },
  },
  {
    offset: 13,
    input: {
      title: 'Neurology — ALS Clinic',
      timeOfDay: '14:00',
      modality: 'in_person',
      providerName: 'Dr. Amara Osei-Bonsu',
      location: 'Stanford Health Care, Lane 4B',
      notes: 'Bring updated symptom log. Discuss NIV settings.',
    },
  },
  {
    offset: 17,
    input: {
      title: 'Speech & Language Pathology',
      timeOfDay: '10:30',
      modality: 'telehealth',
      providerName: 'Dr. Keiko Tanaka',
      location: 'Telehealth — Zoom link in email',
      notes: 'Swallowing reassessment and AAC device check-in.',
    },
  },
  {
    offset: 23,
    input: {
      title: 'Respiratory Therapy',
      timeOfDay: '15:00',
      modality: 'in_person',
      providerName: 'Mark Herrera, RRT',
      location: 'Stanford Health Care, Pulmonary Wing',
      notes: 'FVC measurement. Bring BiPAP machine.',
    },
  },
  {
    offset: -10,
    input: {
      title: 'Lab Work — Liver Function Panel',
      timeOfDay: '08:30',
      modality: 'in_person',
      providerName: 'Stanford Lab Services',
      location: 'Stanford Medical Center, Lab B',
      notes: 'Fasting required. Monitoring Riluzole hepatotoxicity.',
    },
  },
  {
    offset: -16,
    input: {
      title: 'Pulmonary Baseline & BiPAP Fitting',
      timeOfDay: '13:30',
      modality: 'in_person',
      providerName: 'Mark Herrera, RRT',
      location: 'Stanford Health Care, Pulmonary Wing',
      notes: 'Bring current mask cushion sizes and sleep comfort notes.',
    },
  },
];

const LAB_SUMMARY =
  'ALT and AST within normal limits. Cleared to continue Riluzole 50 mg twice daily; repeat liver panel in 3 months.';
const PT_SUMMARY =
  'Reviewed seated transfer mechanics and ankle ROM stretches; completed all afternoon exercises despite fatigue.';
const PT_PREP = 'Have the exercise log and the resistance band ready.';
const FRIDAY = 5;

function fridayOnOrBefore(date: string): string {
  return addDays(date, -((weekdayOf(toDayNumber(date)) - FRIDAY + 7) % 7));
}

type SeededVisit = {
  date: string;
  timeOfDay: string;
  prepNotes: string | null;
  outcome: 'attended' | null;
  summary: string | null;
};

async function seedAppointment(
  tx: LocalDb,
  today: string,
  input: AppointmentSaveInput,
  log: (visits: SeededVisit[]) => void,
): Promise<void> {
  const saved = planAppointmentSave({
    input,
    stored: null,
    today,
    now: currentDate(),
  });
  const { plan } = saved;
  const visits = plan.insert.map((visit) => ({ ...visit }));
  // The read's top-up: nothing is missing right after a save, but a plan is applied if it is.
  const topUp = planAppointmentTopUp({
    appointment: {
      scheduleFrom: plan.scheduleFrom,
      rule: plan.rule,
      timeOfDay: input.timeOfDay,
      providerName: input.providerName,
      location: input.location,
      modality: input.modality,
      generatedThrough: plan.generatedThrough,
    },
    through: plan.generatedThrough,
    today,
    existing: visits.map((visit) => visit.date),
  });
  if (topUp) visits.push(...topUp.rows);

  const seeded: SeededVisit[] = visits.map((visit) => ({
    date: visit.date,
    timeOfDay: visit.timeOfDay,
    prepNotes: normalizePrepNotes(visit.prepNotes),
    outcome: null,
    summary: null,
  }));
  log(seeded);

  const now = nowIso();
  const appointmentId = newId();
  await insertRows(
    tx,
    'appointments',
    [
      'id',
      'title',
      'provider_name',
      'modality',
      'location',
      'notes',
      'start_date',
      'schedule_from',
      'time_of_day',
      'repeat_frequency',
      'repeat_interval',
      'repeat_weekdays',
      'repeat_ends_on',
      'repeat_count',
      'generated_through',
      'created_at',
      'updated_at',
    ],
    [
      [
        appointmentId,
        input.title,
        input.providerName,
        input.modality,
        input.location,
        input.notes ?? null,
        plan.startDate,
        plan.scheduleFrom,
        input.timeOfDay,
        plan.rule?.frequency ?? null,
        plan.rule?.interval ?? null,
        plan.rule?.weekdays ?? null,
        plan.rule?.endsOn ?? null,
        plan.rule?.occurrenceCount ?? null,
        topUp?.generatedThrough ?? plan.generatedThrough,
        now,
        now,
      ],
    ],
  );
  await insertRows(
    tx,
    'appointment_occurrences',
    [
      'id',
      'appointment_id',
      'date',
      'time_of_day',
      'provider_name',
      'location',
      'modality',
      'outcome',
      'visit_summary',
      'prep_notes',
      'created_at',
      'updated_at',
    ],
    visits.map((visit, index) => {
      const log = seeded[index]!;
      return [
        newId(),
        appointmentId,
        visit.date,
        visit.timeOfDay,
        visit.providerName,
        visit.location,
        visit.modality,
        log.outcome,
        log.summary,
        log.prepNotes,
        now,
        now,
      ];
    }),
  );
}

async function seedAppointments(tx: LocalDb, today: string): Promise<void> {
  for (const { input, offset } of ONE_OFFS) {
    const date = addDays(today, offset);
    await seedAppointment(
      tx,
      today,
      { ...input, scheduleFrom: date, repeat: null },
      (visits) => {
        if (offset !== -10) return;
        // The one logged past one-off: the lab visit, attended.
        for (const visit of visits) {
          visit.outcome = 'attended';
          visit.summary = normalizeVisitSummary(LAB_SUMMARY);
        }
      },
    );
  }

  // Weekly on Fridays from five weeks back, ending on the last Friday on or before today + 84.
  await seedAppointment(
    tx,
    today,
    {
      title: 'Physical Therapy',
      timeOfDay: '14:00',
      modality: 'telehealth',
      providerName: 'Sarah Kim, PT, DPT',
      location: 'Telehealth',
      notes: 'Home exercise program review.',
      scheduleFrom: addDays(today, -35),
      repeat: {
        frequency: 'weekly',
        interval: 1,
        weekdays: [FRIDAY],
        endsOn: fridayOnOrBefore(addDays(today, 84)),
      },
    },
    (visits) => {
      // The past Fridays are attended (the latest with a summary); the next two have prep notes.
      const past = visits.filter((visit) => visit.date < today);
      for (const visit of past) visit.outcome = 'attended';
      const latest = past[past.length - 1];
      if (latest) latest.summary = normalizeVisitSummary(PT_SUMMARY);
      const upcoming = visits.filter((visit) => visit.date >= today);
      for (const visit of upcoming.slice(0, 2)) {
        visit.prepNotes = normalizePrepNotes(PT_PREP);
      }
    },
  );
}

// ---- care routines ----

type DemoRoutine = {
  title: string;
  category: string;
  timeOfDay: string;
  durationMinutes: number;
  weekdays: number[] | null;
  instructions: string;
};

const ROUTINES: DemoRoutine[] = [
  {
    title: 'Diaphragmatic breathing',
    category: 'breathing',
    timeOfDay: '09:00',
    durationMinutes: 10,
    weekdays: null,
    instructions: 'Five slow cycles, resting between each set.',
  },
  {
    title: 'Physiotherapy home program',
    category: 'mobility',
    timeOfDay: '10:30',
    durationMinutes: 20,
    weekdays: [1, 3, 5],
    instructions:
      'Assisted range-of-motion for shoulders, wrists, hips, and ankles. Stop if there is pain.',
  },
  {
    title: 'Speech and voice exercises',
    category: 'speech',
    timeOfDay: '14:00',
    durationMinutes: 15,
    weekdays: [2, 4],
    instructions:
      'Use the pacing board and finish with voice banking practice.',
  },
  {
    title: 'Evening calf stretch',
    category: 'mobility',
    timeOfDay: '19:00',
    durationMinutes: 10,
    weekdays: null,
    instructions: 'Caregiver-assisted; hold each stretch for 20 seconds.',
  },
];

const STARTED_DAYS_BEFORE = 60;
const SKIP_REASONS = [
  'Too tired after the clinic visit.',
  'Felt short of breath, rested instead.',
];

async function seedRoutines(tx: LocalDb, today: string): Promise<void> {
  let skipsLeft = SKIP_REASONS.length;
  const now = nowIso();
  for (const demo of ROUTINES) {
    const input: CareRoutineSaveInput = {
      title: demo.title,
      category: demo.category,
      scheduleFrom: addDays(today, -STARTED_DAYS_BEFORE),
      timeOfDay: demo.timeOfDay,
      durationMinutes: demo.durationMinutes,
      instructions: demo.instructions,
      repeat: {
        frequency: demo.weekdays ? 'weekly' : 'daily',
        interval: 1,
        weekdays: demo.weekdays,
      },
    };
    const saved = planCareRoutineSave({
      input,
      stored: null,
      today,
      now: currentDate(),
    });
    const { plan, template } = saved;
    const rule = plan.rule!;
    const sessions = plan.insert.map((session) => ({ ...session }));
    const topUp = planCareRoutineTopUp({
      routine: {
        scheduleFrom: plan.scheduleFrom,
        endDate: null,
        rule: routineRuleOf({
          frequency: rule.frequency as 'daily' | 'weekly' | 'monthly',
          interval: rule.interval,
          weekdays: rule.weekdays ?? null,
        }),
        timeOfDay: template.timeOfDay,
        durationMinutes: template.durationMinutes ?? null,
        instructions: template.instructions,
        generatedThrough: plan.generatedThrough,
      },
      through: plan.generatedThrough,
      today,
      existing: sessions.map((session) => session.date),
    });
    if (topUp) sessions.push(...topUp.rows);

    const routineId = newId();
    await insertRows(
      tx,
      'care_routines',
      [
        'id',
        'title',
        'category',
        'start_date',
        'end_date',
        'schedule_from',
        'time_of_day',
        'duration_minutes',
        'instructions',
        'repeat_frequency',
        'repeat_interval',
        'repeat_weekdays',
        'generated_through',
        'created_at',
        'updated_at',
      ],
      [
        [
          routineId,
          template.title,
          template.category,
          plan.startDate,
          null,
          plan.scheduleFrom,
          template.timeOfDay,
          template.durationMinutes ?? null,
          template.instructions,
          rule.frequency,
          rule.interval,
          rule.weekdays ?? null,
          topUp?.generatedThrough ?? plan.generatedThrough,
          now,
          now,
        ],
      ],
    );

    // The logs: most past sessions done, every seventh left undone, two skipped with a reason.
    let pastIndex = 0;
    const rows: Row[] = sessions.map((session) => {
      let done = 0;
      let note: string | null = null;
      if (session.date < today) {
        const index = pastIndex++;
        if (index % 7 === 3) {
          // left undone, nothing noted
        } else if (index % 11 === 5 && skipsLeft > 0) {
          skipsLeft -= 1;
          note = normalizeSessionNote(SKIP_REASONS[skipsLeft]);
        } else {
          done = 1;
        }
      }
      return [
        newId(),
        routineId,
        session.date,
        session.timeOfDay,
        session.durationMinutes,
        session.instructions,
        done,
        note,
        now,
        now,
      ];
    });
    await insertRows(
      tx,
      'care_routine_occurrences',
      [
        'id',
        'routine_id',
        'date',
        'time_of_day',
        'duration_minutes',
        'instructions',
        'done',
        'note',
        'created_at',
        'updated_at',
      ],
      rows,
    );
  }
}

// ---- journal ----

export const DEMO_REFLECTIONS: { offset: number; entry: JournalEntryInput }[] =
  [
    {
      offset: -1,
      entry: {
        feeling: 'GOOD',
        note: 'A calm day. Managed the whole breathing routine and a short walk to the garden.',
        energy: 4,
        symptoms: ['Good energy'],
        topics: ['Breathing routine', 'Garden'],
      },
    },
    {
      offset: -4,
      entry: {
        feeling: 'MODERATE',
        note: 'Tired after the clinic visit, rested most of the afternoon.',
        energy: 3,
        symptoms: ['Fatigue'],
        topics: ['Clinic visit'],
      },
    },
    {
      offset: -9,
      entry: {
        feeling: 'DIFFICULT',
        note: 'Cramps in the calves overnight. James helped with the stretches.',
        energy: 2,
        symptoms: ['Cramps', 'Fatigue'],
        topics: ['Sleep', 'Stretching'],
      },
    },
    {
      offset: -16,
      entry: {
        feeling: 'GOOD',
        note: null,
        energy: 4,
        symptoms: [],
        topics: [],
      },
    },
  ];

async function seedJournal(tx: LocalDb, today: string): Promise<void> {
  const now = nowIso();
  const rows: Row[] = DEMO_REFLECTIONS.map(({ offset, entry }) => {
    const reflection = normalizeJournalEntryInput(entry);
    return [
      newId(),
      addDays(today, offset),
      reflection.feeling.toLowerCase(),
      reflection.energy,
      JSON.stringify(reflection.symptoms),
      JSON.stringify(reflection.topics),
      reflection.note,
      now,
      now,
    ];
  });
  await insertRows(
    tx,
    'journal_entries',
    [
      'id',
      'entry_date',
      'overall_feeling',
      'energy_level',
      'symptoms',
      'topics',
      'notes',
      'created_at',
      'updated_at',
    ],
    rows,
  );
}

// ---- the load ----

// Loads the demo record into an empty app, in ONE transaction: a patient row already there means
// nothing is written ('refused'); any throw rolls everything back. `today` is the phone's today
// (the only caller passes localToday()).
export async function loadDevSeed(
  db: LocalDb,
  today: string,
): Promise<DevSeedResult> {
  return db.transaction(async (tx): Promise<DevSeedResult> => {
    // Empty means every table the seed writes is empty, not just the patient.
    for (const table of DEV_SEED_TABLES) {
      if (await tx.get(`SELECT 1 AS present FROM ${table} LIMIT 1`)) {
        return { status: 'refused' };
      }
    }
    await seedPatient(tx, today);
    await seedAssessments(tx, today);
    for (const demo of DEMO_MEDICATIONS) await seedMedication(tx, demo, today);
    await seedAppointments(tx, today);
    await seedRoutines(tx, today);
    await seedJournal(tx, today);
    return { status: 'loaded' };
  });
}
