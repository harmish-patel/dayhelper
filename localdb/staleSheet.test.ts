import {
  createAppointment,
  getAppointmentsForDate,
  getUpcomingAppointments,
  logAppointmentOutcome,
  previewAppointmentChange,
  setAppointmentPrepNotes,
  updateAppointment,
} from './appointments';
import {
  createCareRoutine,
  getCareRoutinesForDate,
  previewCareRoutineChange,
  setCareRoutineDone,
  setCareRoutineNote,
  updateCareRoutine,
} from './careRoutines';
import { setNowForTests } from './clock';
import {
  createMedication,
  getMedicationsForDate,
  previewMedicationChange,
  setDoseTaken,
  setMedicationNote,
  updateMedication,
} from './medications';
import { openTestDb } from './testing/midnight';
import {
  resetLocalDataForTests,
  restoreLocalClock,
} from './testing/localDbTestUtils';

// A sheet opened on D and saved four days later: what was logged in between stays, and no day gets
// anything twice.
const D = '2026-12-05';
const DAYS = [D, '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09'];
const at = (day: number) =>
  setNowForTests(() => new Date(2026, 11, day, 9, 0, 0));

beforeEach(() => {
  resetLocalDataForTests();
  at(5);
});
afterAll(restoreLocalClock);

const MEDICATION = {
  name: 'Aspirin',
  refillDate: null,
  frequencyLabel: null,
  instructions: null,
  scheduleTimes: ['08:00'],
  startDate: D,
};

it('criterion 4: changed medicine times saved days later keep ticks and notes, with no day dosed twice', async () => {
  const db = await openTestDb();
  const { id } = await createMedication(db, MEDICATION);
  await setMedicationNote(db, id, D, 'Skipped');
  at(9);
  for (const date of [D, DAYS[2]!]) {
    const [medication] = await getMedicationsForDate(db, date);
    await setDoseTaken(db, medication!.doses[0]!.id, true);
  }
  await setMedicationNote(db, id, DAYS[3]!, 'Late');

  const input = { ...MEDICATION, scheduleTimes: ['21:00'] };
  await previewMedicationChange(db, id, input, D);
  await updateMedication(db, id, input, D);

  const days = [];
  for (const date of DAYS) {
    const [medication] = await getMedicationsForDate(db, date);
    days.push([
      medication!.doses.map((d) => `${d.timeOfDay}${d.taken ? ' taken' : ''}`),
      medication!.note,
    ]);
  }
  expect(days).toEqual([
    [['08:00 taken'], 'Skipped'],
    [['21:00'], null],
    [['08:00 taken'], null],
    [['21:00'], 'Late'],
    [['21:00'], null],
  ]);
});

const ROUTINE = {
  title: 'Stretch',
  category: 'HEALTH' as const,
  scheduleFrom: D,
  timeOfDay: '10:00',
  durationMinutes: 15,
  instructions: null,
  repeat: { frequency: 'DAILY' as const, interval: 1 },
};

it('criterion 4: a task edit saved days later keeps done sessions and notes, one session a day', async () => {
  const db = await openTestDb();
  const { id } = await createCareRoutine(db, ROUTINE, D);
  at(9);
  const session = async (date: string) =>
    (await getCareRoutinesForDate(db, date))[0]!;
  await setCareRoutineDone(db, (await session(D)).id, true);
  await setCareRoutineNote(db, (await session(DAYS[2]!)).id, 'Sore');

  const input = { ...ROUTINE, timeOfDay: '18:00' };
  await previewCareRoutineChange(db, id, input, D);
  await updateCareRoutine(db, id, input, D);

  const days = [];
  for (const date of DAYS) {
    days.push(
      (await getCareRoutinesForDate(db, date)).map((s) => [
        s.timeOfDay,
        s.done,
        s.note,
      ]),
    );
  }
  expect(days).toEqual([
    [['10:00', true, null]],
    [['18:00', false, null]],
    [['10:00', false, 'Sore']],
    [['18:00', false, null]],
    [['18:00', false, null]],
  ]);
});

const APPOINTMENT = {
  title: 'Physio',
  providerName: '',
  modality: 'IN_PERSON' as const,
  scheduleFrom: D,
  timeOfDay: '10:00',
  location: 'Old',
  notes: null,
  repeat: { frequency: 'DAILY' as const, interval: 1 },
};

it('criterion 4: an appointment edit saved days later keeps outcomes and notes, one visit a day', async () => {
  const db = await openTestDb();
  const { id } = await createAppointment(db, APPOINTMENT, D);
  at(9);
  await getUpcomingAppointments(db);
  const visit = async (date: string) =>
    (await getAppointmentsForDate(db, date))[0]!;
  await logAppointmentOutcome(db, (await visit(D)).id, 'ATTENDED', null);
  await logAppointmentOutcome(db, (await visit(DAYS[2]!)).id, null, 'Went');
  await setAppointmentPrepNotes(db, (await visit(DAYS[3]!)).id, 'Ask');

  const input = { ...APPOINTMENT, location: 'New' };
  await previewAppointmentChange(db, id, input, D);
  await updateAppointment(db, id, input, D);

  const days = [];
  for (const date of DAYS) {
    days.push(
      (await getAppointmentsForDate(db, date)).map((v) => [
        v.location,
        v.outcome,
        v.visitSummary,
        v.prepNotes,
      ]),
    );
  }
  expect(days).toEqual([
    [['Old', 'ATTENDED', null, null]],
    [['New', null, null, null]],
    [['Old', null, 'Went', null]],
    [['New', null, null, 'Ask']],
    [['New', null, null, null]],
  ]);
});

it("criterion 4: a save is refused when its date is after the phone's", async () => {
  const db = await openTestDb();
  await expect(createMedication(db, MEDICATION, '2026-12-06')).rejects.toThrow(
    "Today's date is not a valid current date.",
  );
  await expect(
    createAppointment(db, APPOINTMENT, '2026-12-06'),
  ).rejects.toThrow("Today's date is not a valid current date.");
  await expect(createCareRoutine(db, ROUTINE, '2026-12-06')).rejects.toThrow(
    "Today's date is not a valid current date.",
  );
});
