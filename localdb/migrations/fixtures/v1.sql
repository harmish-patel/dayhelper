-- Frozen fixture for schema version 1: one realistic row in each of the eleven tables, valid
-- under every CHECK and foreign key. Never edited. The next migration's test loads it into a
-- version-1 file, migrates, and checks that nothing was lost (ARCHITECTURE.md section 8.2).
INSERT INTO patient (id, name, photo_file, date_of_birth, condition, physician_name, care_center_name,
  physician_phone, diagnosis_year_month, under_evaluation, care_partner_name, care_partner_relation,
  created_at, updated_at)
VALUES ('11111111-1111-4111-8111-111111111111', 'Margaret Chen', 'photo-aaaa.jpg', '1958-03-14', 'ALS',
  'Dr. Amara Osei-Bonsu', 'Stanford ALS Center', '+1 (650) 723-4000', '2024-06', 0, 'James Chen',
  'SPOUSE_PARTNER', '2026-01-05T09:00:00.000Z', '2026-01-05T09:00:00.000Z');

INSERT INTO functional_assessments (id, assessment_date, bulbar, fine_motor, gross_motor, respiratory,
  visit_label, appointment_id, appointment_date, notes, weight_lbs, created_at, updated_at)
VALUES ('22222222-2222-4222-8222-222222222222', '2026-02-10', 10, 8, 7, 11, 'Clinic visit',
  '77777777-7777-4777-8777-777777777777', '2026-02-10', 'Walking is slower.', 148.5,
  '2026-02-10T15:00:00.000Z', '2026-02-10T15:00:00.000Z');

INSERT INTO medications (id, name, dosage, frequency_label, category, instructions, refill_date,
  prescriber, start_date, end_date, generated_through, created_at, updated_at)
VALUES ('33333333-3333-4333-8333-333333333333', 'Riluzole', '50 mg', 'Twice daily', 'disease_modifying',
  'Take with water.', '2026-03-01', 'Dr. Osei-Bonsu', '2026-01-01', NULL, '2026-03-31',
  '2026-01-01T08:00:00.000Z', '2026-01-01T08:00:00.000Z');

INSERT INTO medication_schedule_times (medication_id, time_of_day)
VALUES ('33333333-3333-4333-8333-333333333333', '08:00'),
       ('33333333-3333-4333-8333-333333333333', '20:00');

INSERT INTO medication_doses (id, medication_id, date, time_of_day, dosage, instructions, taken_at,
  created_at, updated_at)
VALUES ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333333', '2026-02-01',
  '08:00', '50 mg', 'Take with water.', '2026-02-01T08:05:00.000Z', '2026-02-01T00:00:00.000Z',
  '2026-02-01T08:05:00.000Z');

INSERT INTO medication_day_notes (medication_id, date, note, created_at, updated_at)
VALUES ('33333333-3333-4333-8333-333333333333', '2026-02-01', 'Felt queasy after the morning dose.',
  '2026-02-01T09:00:00.000Z', '2026-02-01T09:00:00.000Z');

INSERT INTO appointments (id, title, provider_name, modality, location, notes, start_date, schedule_from,
  time_of_day, repeat_frequency, repeat_interval, repeat_weekdays, repeat_ends_on, repeat_count,
  generated_through, created_at, updated_at)
VALUES ('77777777-7777-4777-8777-777777777777', 'Neurology follow-up', 'Dr. Amara Osei-Bonsu',
  'in_person', 'Stanford ALS Center', 'Bring the symptom log.', '2026-02-10', '2026-02-10', '10:30',
  'monthly', 1, NULL, NULL, 6, '2026-07-10', '2026-01-20T12:00:00.000Z', '2026-01-20T12:00:00.000Z');

INSERT INTO appointment_occurrences (id, appointment_id, date, time_of_day, provider_name, location,
  modality, outcome, visit_summary, prep_notes, created_at, updated_at)
VALUES ('88888888-8888-4888-8888-888888888888', '77777777-7777-4777-8777-777777777777', '2026-02-10',
  '10:30', 'Dr. Amara Osei-Bonsu', 'Stanford ALS Center', 'in_person', 'attended',
  'Stable; keep the current plan.', 'Ask about the breathing test.', '2026-01-20T12:00:00.000Z',
  '2026-02-10T12:00:00.000Z');

INSERT INTO care_routines (id, title, category, start_date, end_date, schedule_from, time_of_day,
  duration_minutes, instructions, repeat_frequency, repeat_interval, repeat_weekdays, generated_through,
  created_at, updated_at)
VALUES ('99999999-9999-4999-8999-999999999999', 'Morning stretches', 'mobility', '2026-01-01', NULL,
  '2026-01-01', '09:00', 15, 'Gentle, seated.', 'weekly', 1, 62, '2026-03-31',
  '2026-01-01T08:00:00.000Z', '2026-01-01T08:00:00.000Z');

INSERT INTO care_routine_occurrences (id, routine_id, date, time_of_day, duration_minutes, instructions,
  done, note, created_at, updated_at)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '99999999-9999-4999-8999-999999999999', '2026-02-02',
  '09:00', 15, 'Gentle, seated.', 1, 'Did all of it.', '2026-02-02T00:00:00.000Z',
  '2026-02-02T09:20:00.000Z');

INSERT INTO journal_entries (id, entry_date, overall_feeling, energy_level, symptoms, topics, notes,
  created_at, updated_at)
VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '2026-02-02', 'moderate', 3, '["fatigue","cramps"]',
  '["medication","sleep"]', 'A quiet day.', '2026-02-02T21:00:00.000Z', '2026-02-02T21:00:00.000Z');
