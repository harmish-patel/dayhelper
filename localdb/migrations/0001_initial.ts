import type { Migration } from './index';

// Schema version 1: the whole local model (ARCHITECTURE.md section 8.1; eleven STRICT tables,
// every CHECK, UNIQUE and cascade of the live Postgres schemas). An applied migration is never
// edited from the first merge on; a change is a new migration. Only `patient` is written by the
// first-launch story; the rest start empty. The printed result is `localdb/schema.sql`.
const SCHEMA_V1 = `
CREATE TABLE patient (
  id                    TEXT PRIMARY KEY,
  singleton             INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK (singleton = 1),
  name                  TEXT NOT NULL CHECK (trim(name) <> ''),
  photo_file            TEXT,
  date_of_birth         TEXT CHECK (date_of_birth IS date(date_of_birth)),
  condition             TEXT NOT NULL DEFAULT 'ALS',
  physician_name        TEXT,
  care_center_name      TEXT,
  physician_phone       TEXT,
  diagnosis_year_month  TEXT CHECK (diagnosis_year_month IS NULL OR (
                          diagnosis_year_month GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]'
                          AND substr(diagnosis_year_month, 6, 2) BETWEEN '01' AND '12')),
  under_evaluation      INTEGER NOT NULL DEFAULT 0 CHECK (under_evaluation IN (0, 1)),
  care_partner_name     TEXT,
  care_partner_relation TEXT CHECK (care_partner_relation IS NULL OR care_partner_relation IN
                          ('SPOUSE_PARTNER', 'FAMILY_MEMBER', 'CARE_PROFESSIONAL', 'FRIEND_ADVOCATE')),
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  CHECK (care_partner_relation IS NULL OR care_partner_name IS NOT NULL),
  CHECK (NOT under_evaluation OR diagnosis_year_month IS NULL)
) STRICT;

CREATE TABLE functional_assessments (
  id               TEXT PRIMARY KEY,
  assessment_date  TEXT NOT NULL UNIQUE CHECK (assessment_date IS date(assessment_date)),
  bulbar           INTEGER NOT NULL CHECK (bulbar BETWEEN 0 AND 12),
  fine_motor       INTEGER NOT NULL CHECK (fine_motor BETWEEN 0 AND 12),
  gross_motor      INTEGER NOT NULL CHECK (gross_motor BETWEEN 0 AND 12),
  respiratory      INTEGER NOT NULL CHECK (respiratory BETWEEN 0 AND 12),
  visit_label      TEXT NOT NULL CHECK (trim(visit_label) <> ''),
  appointment_id   TEXT,
  appointment_date TEXT CHECK (appointment_date IS date(appointment_date)),
  notes            TEXT,
  weight_lbs       REAL CHECK (weight_lbs IS NULL OR weight_lbs BETWEEN 40 AND 500),
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  CHECK ((appointment_id IS NULL) = (appointment_date IS NULL))
) STRICT;

CREATE TABLE medications (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL CHECK (trim(name, ' ' || char(9) || char(10)) <> ''),
  dosage            TEXT NOT NULL,
  frequency_label   TEXT NOT NULL CHECK (trim(frequency_label, ' ' || char(9) || char(10)) <> ''),
  category          TEXT NOT NULL CHECK (category IN
                      ('disease_modifying', 'symptom_management', 'sleep', 'other')),
  instructions      TEXT,
  refill_date       TEXT CHECK (refill_date IS date(refill_date)),
  prescriber        TEXT,
  start_date        TEXT NOT NULL CHECK (start_date IS date(start_date)),
  end_date          TEXT CHECK (end_date IS date(end_date)),
  generated_through TEXT NOT NULL CHECK (generated_through IS date(generated_through)),
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  CHECK (end_date IS NULL OR end_date >= date(start_date, '-1 day')),
  CHECK (generated_through >= date(start_date, '-1 day'))
) STRICT;

CREATE TABLE medication_schedule_times (
  medication_id TEXT NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
  time_of_day   TEXT NOT NULL CHECK (time_of_day GLOB '[0-2][0-9]:[0-5][0-9]' AND time_of_day <= '23:59'),
  PRIMARY KEY (medication_id, time_of_day)
) STRICT;

CREATE TABLE medication_doses (
  id            TEXT PRIMARY KEY,
  medication_id TEXT NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
  date          TEXT NOT NULL CHECK (date IS date(date)),
  time_of_day   TEXT NOT NULL CHECK (time_of_day GLOB '[0-2][0-9]:[0-5][0-9]' AND time_of_day <= '23:59'),
  dosage        TEXT NOT NULL,
  instructions  TEXT,
  taken_at      TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  UNIQUE (medication_id, date, time_of_day)
) STRICT;
CREATE INDEX medication_doses_date_index ON medication_doses (date);

CREATE TABLE medication_day_notes (
  medication_id TEXT NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
  date          TEXT NOT NULL CHECK (date IS date(date)),
  note          TEXT NOT NULL CHECK (trim(note) <> '' AND length(note) <= 1000),
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  PRIMARY KEY (medication_id, date)
) STRICT;

CREATE TABLE appointments (
  id                TEXT PRIMARY KEY,
  title             TEXT NOT NULL,
  provider_name     TEXT NOT NULL,
  modality          TEXT NOT NULL CHECK (modality IN ('in_person', 'telehealth')),
  location          TEXT NOT NULL,
  notes             TEXT,
  start_date        TEXT NOT NULL CHECK (start_date IS date(start_date)),
  schedule_from     TEXT NOT NULL CHECK (schedule_from IS date(schedule_from)),
  time_of_day       TEXT NOT NULL CHECK (time_of_day GLOB '[0-2][0-9]:[0-5][0-9]' AND time_of_day <= '23:59'),
  repeat_frequency  TEXT CHECK (repeat_frequency IN ('daily', 'weekly', 'monthly', 'yearly')),
  repeat_interval   INTEGER CHECK (repeat_interval >= 1),
  repeat_weekdays   INTEGER CHECK (repeat_weekdays BETWEEN 1 AND 127),
  repeat_ends_on    TEXT CHECK (repeat_ends_on IS date(repeat_ends_on)),
  repeat_count      INTEGER CHECK (repeat_count >= 1),
  generated_through TEXT NOT NULL CHECK (generated_through IS date(generated_through)),
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  CHECK (repeat_ends_on IS NULL OR repeat_ends_on >= schedule_from),
  CHECK (generated_through >= date(start_date, '-1 day')),
  CHECK (repeat_ends_on IS NULL OR repeat_count IS NULL),
  CHECK (repeat_frequency IS NOT NULL OR (repeat_ends_on IS NULL AND repeat_count IS NULL)),
  CHECK ((repeat_frequency IS NULL) = (repeat_interval IS NULL)),
  CHECK (repeat_weekdays IS NULL OR repeat_frequency = 'weekly'),
  CHECK (start_date <= schedule_from),
  CHECK (repeat_frequency <> 'weekly' OR repeat_weekdays IS NOT NULL)
) STRICT;

CREATE TABLE appointment_occurrences (
  id             TEXT PRIMARY KEY,
  appointment_id TEXT NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  date           TEXT NOT NULL CHECK (date IS date(date)),
  time_of_day    TEXT NOT NULL CHECK (time_of_day GLOB '[0-2][0-9]:[0-5][0-9]' AND time_of_day <= '23:59'),
  provider_name  TEXT NOT NULL,
  location       TEXT NOT NULL,
  modality       TEXT NOT NULL CHECK (modality IN ('in_person', 'telehealth')),
  outcome        TEXT CHECK (outcome IN ('attended', 'cancelled', 'missed')),
  visit_summary  TEXT,
  prep_notes     TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  UNIQUE (appointment_id, date)
) STRICT;
CREATE INDEX appointment_occurrences_date_index ON appointment_occurrences (date);

CREATE TABLE care_routines (
  id                TEXT PRIMARY KEY,
  title             TEXT NOT NULL,
  category          TEXT NOT NULL CHECK (category IN ('mobility', 'breathing', 'speech', 'self_care')),
  start_date        TEXT NOT NULL CHECK (start_date IS date(start_date)),
  end_date          TEXT CHECK (end_date IS date(end_date)),
  schedule_from     TEXT NOT NULL CHECK (schedule_from IS date(schedule_from)),
  time_of_day       TEXT NOT NULL CHECK (time_of_day GLOB '[0-2][0-9]:[0-5][0-9]' AND time_of_day <= '23:59'),
  duration_minutes  INTEGER CHECK (duration_minutes > 0),
  instructions      TEXT,
  repeat_frequency  TEXT NOT NULL CHECK (repeat_frequency IN ('daily', 'weekly', 'monthly')),
  repeat_interval   INTEGER NOT NULL DEFAULT 1 CHECK (repeat_interval >= 1),
  repeat_weekdays   INTEGER CHECK (repeat_weekdays BETWEEN 1 AND 127),
  generated_through TEXT NOT NULL CHECK (generated_through IS date(generated_through)),
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  CHECK (end_date IS NULL OR end_date >= date(start_date, '-1 day')),
  CHECK (generated_through >= date(start_date, '-1 day')),
  CHECK (repeat_weekdays IS NULL OR repeat_frequency = 'weekly'),
  CHECK (start_date <= schedule_from),
  CHECK (repeat_frequency <> 'weekly' OR repeat_weekdays IS NOT NULL)
) STRICT;

CREATE TABLE care_routine_occurrences (
  id               TEXT PRIMARY KEY,
  routine_id       TEXT NOT NULL REFERENCES care_routines(id) ON DELETE CASCADE,
  date             TEXT NOT NULL CHECK (date IS date(date)),
  time_of_day      TEXT NOT NULL CHECK (time_of_day GLOB '[0-2][0-9]:[0-5][0-9]' AND time_of_day <= '23:59'),
  duration_minutes INTEGER,
  instructions     TEXT,
  done             INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  note             TEXT,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  UNIQUE (routine_id, date)
) STRICT;
CREATE INDEX care_routine_occurrences_date_index ON care_routine_occurrences (date);

CREATE TABLE journal_entries (
  id              TEXT PRIMARY KEY,
  entry_date      TEXT NOT NULL UNIQUE CHECK (entry_date IS date(entry_date)),
  overall_feeling TEXT NOT NULL CHECK (overall_feeling IN ('good', 'moderate', 'difficult')),
  energy_level    INTEGER CHECK (energy_level BETWEEN 1 AND 5),
  symptoms        TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(symptoms) AND json_type(symptoms) = 'array'),
  topics          TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(topics) AND json_type(topics) = 'array'),
  notes           TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
) STRICT;
`;

export const initial: Migration = {
  version: 1,
  name: 'initial',
  up: async (tx) => {
    await tx.exec(SCHEMA_V1);
  },
};
