import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import Toast from 'react-native-toast-message';

import type { MedicationInput } from '../../shared/types';
import * as medicationsData from '../../localdb/medications';
import { setNowForTests } from '../../localdb/clock';
import { loadDevSeed } from '../../localdb/devSeed';
import { openDatabase } from '../../localdb/expoSqlite';
import { photoFiles } from '../../localdb/expoFiles';
import { buildExport, serializeExport } from '../../localdb/exportData';
import * as databases from '../../localdb/expoSqlite';
import { prepareImport, swapImport } from '../../localdb/importData';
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
import { importFiles } from '../../localdb/testing/nodeFiles';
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

    expect(await screen.findByText('No medicines yet')).toBeOnTheScreen();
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
      name: 'Juniper Fernsby',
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
        form({ instructions: 'With food' }),
      );
      const b = result.current.update.updateMedication(
        saved.id,
        form({ instructions: 'With water' }),
      );
      await Promise.all([a, b]);
      expect(b).toBe(a);
    });
    await waitFor(() =>
      expect(result.current.list.medications[0].instructions).toBe('With food'),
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

    // Removing one with history is refused, and the sheet hears about it.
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
      { timeOfDay: '08:00', taken: false, change: 'ADDED' },
      { timeOfDay: '20:00', taken: false, change: 'ADDED' },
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

describe('the schedule as typed (issue #41)', () => {
  const tab = () =>
    render(
      <LocalDbHarness>
        <MedicationsScreen />
      </LocalDbHarness>,
    );

  const scheduleField = () => screen.getByPlaceholderText('Optional');

  // Fills in the open sheet and saves it; Save waits for the preview line.
  async function saveSheet(button: string, schedule: string, name?: string) {
    if (name) {
      await fireEvent.changeText(
        screen.getByPlaceholderText('e.g. the name on the label'),
        name,
      );
    }
    await fireEvent.changeText(scheduleField(), schedule);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: button }).props.accessibilityState
          ?.disabled,
      ).not.toBe(true),
    );
    await fireEvent.press(screen.getByRole('button', { name: button }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: button })).toBeNull(),
    );
  }

  async function add(opener: string, name: string, schedule: string) {
    await fireEvent.press(await screen.findByText(opener));
    await screen.findByText('Save medication');
    await saveSheet('Save medication', schedule, name);
    await screen.findByText(name);
  }

  // The value of the Schedule field in a medication's edit sheet, which is closed again.
  async function editSheetSchedule(name: string): Promise<string> {
    await fireEvent.press(
      await screen.findByRole('button', { name: `Edit ${name}` }),
    );
    await screen.findByText('Save changes');
    const value = scheduleField().props.value as string;
    await fireEvent.press(screen.getByText('Cancel'));
    await waitFor(() => expect(screen.queryByText('Save changes')).toBeNull());
    return value;
  }

  const storedSchedules = async (db: LocalDb) =>
    Object.fromEntries(
      (await getMedications(db, TODAY)).map((m) => [m.name, m.frequencyLabel]),
    );

  it('criterion 1: "Once daily" typed for a new medication is saved and shown on its card and edit sheet, also after a relaunch', async () => {
    const db = await openDb();
    const first = await tab();
    await add('Add first medication', 'Ibuprofen', 'Once daily');

    expect(await storedSchedules(db)).toEqual({ Ibuprofen: 'Once daily' });
    expect(screen.getByTestId('medication-schedule')).toHaveTextContent(
      'Once daily',
    );
    expect(await editSheetSchedule('Ibuprofen')).toBe('Once daily');

    await first.unmount();
    await tab();
    expect(await screen.findByTestId('medication-schedule')).toHaveTextContent(
      'Once daily',
    );
    expect(await editSheetSchedule('Ibuprofen')).toBe('Once daily');
  });

  it('criterion 2: a medication added with no schedule has no schedule line on its card and an empty field in its edit sheet', async () => {
    await openDb();
    await tab();
    await add('Add first medication', 'Vitamin D3', '');

    expect(screen.queryByTestId('medication-schedule')).toBeNull();
    expect(screen.queryByText('Once daily')).toBeNull();
    expect(await editSheetSchedule('Vitamin D3')).toBe('');
  });

  it('criterion 3: an empty or cleared schedule is stored as NULL, and export then import keeps it apart from "Once daily"', async () => {
    const db = await openDb();
    await createPatientProfile(db, photoFiles, { name: 'Juniper Fernsby' });
    const view = await tab();
    await add('Add first medication', 'Vitamin D3', '   ');
    await add('Add medication', 'Ibuprofen', 'Once daily');
    await add('Add medication', 'Cetirizine', 'At bedtime');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Edit Cetirizine' }),
    );
    await screen.findByText('Save changes');
    await saveSheet('Save changes', '');
    const expected = {
      'Vitamin D3': null,
      Ibuprofen: 'Once daily',
      Cetirizine: null,
    };
    await waitFor(async () =>
      expect(await storedSchedules(db)).toEqual(expected),
    );
    await view.unmount();

    const text = serializeExport(
      await buildExport(
        db,
        { readBase64: async () => null },
        { appVersion: '1.0.0', now: '2026-12-05T12:00:00.000Z' },
      ),
    );
    // Onto a phone that has since lost these medications.
    await db.run('DELETE FROM medications');
    const prepared = await prepareImport(text, TODAY, { databases });
    if (!prepared.ok) throw new Error(JSON.stringify(prepared.refusal));
    await swapImport(prepared, {
      databases,
      files: importFiles,
      oldPhotoFile: null,
      closeLive: async () => {},
      openLive: async () => {
        await openDb();
      },
    });

    const imported = await openDb();
    expect(await storedSchedules(imported)).toEqual(expected);
  });
});

describe('the prescriber as typed (issue #43)', () => {
  const tab = () =>
    render(
      <LocalDbHarness>
        <MedicationsScreen />
      </LocalDbHarness>,
    );

  const prescriberField = () => screen.getByPlaceholderText('Prescriber name');

  async function save(button: string) {
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: button }).props.accessibilityState
          ?.disabled,
      ).not.toBe(true),
    );
    await fireEvent.press(screen.getByRole('button', { name: button }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: button })).toBeNull(),
    );
  }

  // Adds the first medication; without a profile the prescriber field starts empty.
  async function addFirst(name: string, prescriber: string) {
    await fireEvent.press(await screen.findByText('Add first medication'));
    await screen.findByText('Save medication');
    await fireEvent.changeText(
      screen.getByPlaceholderText('e.g. the name on the label'),
      name,
    );
    await fireEvent.changeText(prescriberField(), prescriber);
    await save('Save medication');
    await screen.findByText(name);
  }

  async function openEditSheet(name: string) {
    await fireEvent.press(
      await screen.findByRole('button', { name: `Edit ${name}` }),
    );
    await screen.findByText('Save changes');
  }

  async function closeEditSheet() {
    await fireEvent.press(screen.getByText('Cancel'));
    await waitFor(() => expect(screen.queryByText('Save changes')).toBeNull());
  }

  const storedPrescribers = async (db: LocalDb) =>
    (await getMedications(db, TODAY)).map((m) => m.prescriber);

  it('criterion 1: the prescriber "Care team" shows on the card and in the edit sheet, after saving again and after a relaunch', async () => {
    const db = await openDb();
    const first = await tab();
    await addFirst('Ibuprofen', 'Care team');

    expect(screen.getByText('Prescriber: Care team')).toBeOnTheScreen();
    await openEditSheet('Ibuprofen');
    expect(prescriberField().props.value).toBe('Care team');
    // Nothing to save as opened; a save of another field must keep the prescriber.
    expect(
      screen.getByRole('button', { name: 'Save changes' }).props
        .accessibilityState?.disabled,
    ).toBe(true);
    await fireEvent.changeText(
      screen.getByPlaceholderText('Anything you want to remember...'),
      'With food',
    );
    await save('Save changes');
    expect(await storedPrescribers(db)).toEqual(['Care team']);

    await first.unmount();
    await tab();
    expect(await screen.findByText('Prescriber: Care team')).toBeOnTheScreen();
    await openEditSheet('Ibuprofen');
    expect(prescriberField().props.value).toBe('Care team');
    await closeEditSheet();
  });

  it('criterion 2: a medication saved with no prescriber has none on its card and an empty field in its edit sheet', async () => {
    const db = await openDb();
    await tab();
    await addFirst('Vitamin D3', '');

    expect(await storedPrescribers(db)).toEqual([null]);
    expect(screen.queryByText(/Prescriber:|Care team/)).toBeNull();
    await openEditSheet('Vitamin D3');
    expect(prescriberField().props.value).toBe('');
    await closeEditSheet();
  });
});
