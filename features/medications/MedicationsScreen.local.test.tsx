import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import Toast from 'react-native-toast-message';

import type { MedicationInput } from '../../gql/graphql';
import * as medicationsData from '../../localdb/medications';
import { setNowForTests } from '../../localdb/clock';
import { loadDevSeed } from '../../localdb/devSeed';
import { openDatabase } from '../../localdb/expoSqlite';
import { photoFiles } from '../../localdb/expoFiles';
import { migrate } from '../../localdb/migrate';
import {
  createMedication,
  getMedications,
  getMedicationsForDate,
} from '../../localdb/medications';
import { createPatientProfile } from '../../localdb/profile';
import { DATABASE_FILE, type LocalDb } from '../../localdb/sqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../localdb/testing/localDbTestUtils';
import { DOSE_SAVE_ERROR } from './hooks/medicationHookTypes';
import { useCreateMedication } from './hooks/useCreateMedication';
import { useMedications } from './hooks/useMedications';
import { useMedicationsForDay } from './hooks/useMedicationsForDay';
import { usePhysicianName } from './hooks/usePhysicianName';
import { usePreviewMedicationChange } from './hooks/usePreviewMedicationChange';
import { useSetDoseTaken } from './hooks/useSetDoseTaken';
import { useSetMedicationNote } from './hooks/useSetMedicationNote';
import { useStopMedication } from './hooks/useStopMedication';
import { useUpdateMedication } from './hooks/useUpdateMedication';
import MedicationsScreen from './MedicationsScreen';

jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

// 5 December 2026 (TEST_NOW).
const TODAY = '2026-12-05';

function form(overrides: Partial<MedicationInput> = {}): MedicationInput {
  return {
    name: 'Gabapentin',
    category: 'SYMPTOM_MANAGEMENT',
    dosage: '300 mg',
    frequencyLabel: 'Twice daily',
    scheduleTimes: ['08:00', '20:00'],
    startDate: TODAY,
    prescriber: null,
    instructions: null,
    refillDate: null,
    ...overrides,
  };
}

async function openDb(): Promise<LocalDb> {
  const db = await openDatabase(DATABASE_FILE);
  await migrate(db);
  return db;
}

function wrapper({ children }: { children: ReactNode }) {
  return <LocalDbHarness>{children}</LocalDbHarness>;
}

beforeEach(() => {
  resetLocalDataForTests();
  jest.clearAllMocks();
});
afterAll(restoreLocalClock);

describe('Local Medications tab', () => {
  it('criterion 1: first launch with no medications shows the empty state and a way to add one, with no error', async () => {
    await openDb();
    await render(
      <LocalDbHarness>
        <MedicationsScreen />
      </LocalDbHarness>,
    );

    expect(
      await screen.findByText('No active prescriptions added yet'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Add first medication')).toBeOnTheScreen();
    expect(
      screen.queryByText('Something went wrong. Please try again.'),
    ).toBeNull();
  });

  it('criterion 10: medications saved stay after the app is closed and opened again, and the list shows them', async () => {
    const db = await openDb();
    await createMedication(db, form());

    const first = await render(
      <LocalDbHarness>
        <MedicationsScreen />
      </LocalDbHarness>,
    );
    expect(await screen.findByText('Gabapentin')).toBeOnTheScreen();
    await first.unmount();

    // A relaunch: the same database file opened again.
    await render(
      <LocalDbHarness>
        <MedicationsScreen />
      </LocalDbHarness>,
    );
    expect(await screen.findByText('Gabapentin')).toBeOnTheScreen();
    expect(screen.getByText('0/2 logged today')).toBeOnTheScreen();
  });

  it('criterion 10: the prescriber box starts as the profile physician', async () => {
    const db = await openDb();
    await createPatientProfile(db, photoFiles, {
      name: 'Margaret Chen',
      physicianName: 'Dr. Amara Osei-Bonsu',
    });

    const { result } = await renderHook(() => usePhysicianName(false), {
      wrapper,
    });

    await waitFor(() => expect(result.current).toBe('Dr. Amara Osei-Bonsu'));
  });
});

describe('Local medication hooks', () => {
  it('criterion 9: tapping Save twice quickly saves once, and the list is right', async () => {
    await openDb();
    const { result } = await renderHook(
      () => ({
        create: useCreateMedication(),
        update: useUpdateMedication(),
        list: useMedications(TODAY, false),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.loading).toBe(false));

    let first!: Promise<void>;
    let second!: Promise<void>;
    await act(async () => {
      first = result.current.create.createMedication(form());
      second = result.current.create.createMedication(form());
      await Promise.all([first, second]);
    });

    expect(second).toBe(first);
    await waitFor(() =>
      expect(result.current.list.medications).toHaveLength(1),
    );
    const [saved] = result.current.list.medications;
    const db = await openDatabase(DATABASE_FILE);
    expect(
      (await db.get<{ n: number }>('SELECT count(*) AS n FROM medications'))!.n,
    ).toBe(1);
    expect(
      (await db.get<{ n: number }>(
        `SELECT count(*) AS n FROM medication_doses WHERE date = '${TODAY}'`,
      ))!.n,
    ).toBe(2);

    // The same on the edit sheet.
    await act(async () => {
      const a = result.current.update.updateMedication(
        saved.id,
        form({ dosage: '600 mg' }),
      );
      const b = result.current.update.updateMedication(
        saved.id,
        form({ dosage: '900 mg' }),
      );
      await Promise.all([a, b]);
      expect(b).toBe(a);
    });
    await waitFor(() =>
      expect(result.current.list.medications[0].dosage).toBe('600 mg'),
    );
  });

  it('criterion 4: a tick moves the day count at once, a dose after today is refused with the toast', async () => {
    const db = await openDb();
    await loadDevSeed(db, TODAY);
    const { result } = await renderHook(
      () => ({
        day: useMedicationsForDay(TODAY, false),
        tick: useSetDoseTaken(),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.day.counts?.total).toBe(7));
    expect(result.current.day.counts?.taken).toBe(0);
    const [today] = await getMedicationsForDate(db, TODAY);
    const tomorrow = (await getMedicationsForDate(db, '2026-12-06'))[0]
      .doses[0];

    let saved = false;
    await act(async () => {
      saved = await result.current.tick.setDoseTaken({
        dose: today.doses[0],
        taken: true,
      });
    });
    expect(saved).toBe(true);
    expect(result.current.day.counts).toEqual({ taken: 1, total: 7 });

    await act(async () => {
      saved = await result.current.tick.setDoseTaken({
        dose: tomorrow,
        taken: true,
      });
    });
    expect(saved).toBe(false);
    expect(Toast.show).toHaveBeenCalledWith({
      type: 'error',
      text1: DOSE_SAVE_ERROR,
    });
    expect(result.current.day.counts).toEqual({ taken: 1, total: 7 });
  });

  it('criterion 8: stopping one with history ends it, removing a gone one is not an error, and the list follows', async () => {
    const db = await openDb();
    await loadDevSeed(db, TODAY);
    const { result } = await renderHook(
      () => ({ stop: useStopMedication(), list: useMedications(TODAY, false) }),
      { wrapper },
    );
    await waitFor(() =>
      expect(result.current.list.medications).toHaveLength(4),
    );
    const melatonin = result.current.list.medications.find(
      (m) => m.name === 'Melatonin',
    )!;

    await act(async () => {
      await result.current.stop.stopMedication(melatonin.id, false);
    });
    await waitFor(() =>
      expect(result.current.list.medications).toHaveLength(3),
    );
    expect((await getMedications(db, TODAY)).map((m) => m.name)).not.toContain(
      'Melatonin',
    );

    // Already gone: no throw.
    await act(async () => {
      await result.current.stop.stopMedication(
        '11111111-1111-4111-8111-111111111111',
        true,
      );
    });

    // Removing one with history is refused, and the sheet hears about it (as with the connected app).
    let failed: unknown;
    await act(async () => {
      await result.current.stop
        .stopMedication(result.current.list.medications[0].id, true)
        .catch((error) => (failed = error));
    });
    expect(failed).toMatchObject({
      message: 'A medication that has already started cannot be removed.',
    });
    expect(result.current.list.medications).toHaveLength(3);
  });

  it('criterion 6: a start date over a year back is refused by the preview with the connected message, and the save too', async () => {
    await openDb();
    const input = form({ startDate: '2025-01-01' });
    const { result } = await renderHook(
      () => ({
        preview: usePreviewMedicationChange(input),
        create: useCreateMedication(),
      }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.preview.error).toBeDefined());
    expect(result.current.preview.error?.message).toBe(
      'The start date can be at most one year before today.',
    );
    expect(result.current.preview.pending).toBe(false);
    await expect(
      act(() => result.current.create.createMedication(input)),
    ).rejects.toMatchObject({
      message: 'The start date can be at most one year before today.',
    });
  });

  it('criterion 5: the preview shows what the save adds, and nothing before the sheet is open', async () => {
    await openDb();
    const input = form();
    const { result, rerender } = await renderHook(
      ({ skip }: { skip: boolean }) => usePreviewMedicationChange(input, skip),
      { wrapper, initialProps: { skip: true } },
    );
    expect(result.current.preview).toBeUndefined();

    await rerender({ skip: false });

    await waitFor(() => expect(result.current.preview).toBeDefined());
    expect(result.current.preview?.today).toEqual([
      { timeOfDay: '08:00', dosage: '300 mg', taken: false, change: 'ADDED' },
      { timeOfDay: '20:00', dosage: '300 mg', taken: false, change: 'ADDED' },
    ]);
    expect(result.current.pending).toBe(false);
  });

  it('criterion 5: a re-render after midnight asks the preview again (the local date is part of the question)', async () => {
    await openDb();
    const spy = jest.spyOn(medicationsData, 'previewMedicationChange');
    const input = form();
    const { result, rerender } = await renderHook(
      () => usePreviewMedicationChange(input),
      { wrapper },
    );
    await waitFor(() => expect(result.current.preview).toBeDefined());
    expect(spy).toHaveBeenCalledTimes(1);

    setNowForTests(() => new Date(2026, 11, 6, 0, 5, 0));
    await rerender({});

    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    spy.mockRestore();
  });

  it('a day note saves, clears and reports a refusal', async () => {
    const db = await openDb();
    const saved = await createMedication(db, form());
    const { result } = await renderHook(() => useSetMedicationNote(), {
      wrapper,
    });
    const call = (date: string, note: string) =>
      act(() =>
        result.current.setMedicationNote({
          medicationId: saved.id,
          date,
          note,
        }),
      );

    expect(await call(TODAY, ' tolerated well ')).toBe('saved');
    expect((await getMedicationsForDate(db, TODAY))[0].note).toBe(
      'tolerated well',
    );
    expect(await call(TODAY, '')).toBe('saved');
    expect((await getMedicationsForDate(db, TODAY))[0].note).toBeNull();
    expect(await call('2026-12-06', 'x')).toBe('refused');
  });
});
