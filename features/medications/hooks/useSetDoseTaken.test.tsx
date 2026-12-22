import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import Toast from 'react-native-toast-message';

import * as dayViewData from '../../../localdb/dayView';
import * as medicationData from '../../../localdb/medications';
import {
  fake,
  LocalDbHarness,
} from '../../../localdb/testing/localDbTestUtils';
import { useJournalDay } from '../../journal/hooks/useJournalDay';
import { useMedications } from './useMedications';
import { useMedicationsForDay } from './useMedicationsForDay';
import { useSetDoseTaken } from './useSetDoseTaken';

jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));

const DOSE = {
  id: 'dose-1',
  date: '2026-11-27',
  timeOfDay: '07:00',
  dosage: '5 mg',
};

function wrapper({ children }: { children: ReactNode }) {
  return <LocalDbHarness>{children}</LocalDbHarness>;
}

// The harness draws its children only once the database is open.
async function render<T>(hook: () => T) {
  const rendered = await renderHook(hook, { wrapper });
  await waitFor(() => expect(rendered.result.current).not.toBeNull());
  return rendered.result;
}

describe('useSetDoseTaken', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  it("sends the dose's id and returns true", async () => {
    const save = fake(medicationData, 'setDoseTaken', async () => {});
    const hook = await render(() => useSetDoseTaken());

    let saved: boolean | undefined;
    await act(async () => {
      saved = await hook.current.setDoseTaken({ dose: DOSE, taken: true });
    });

    expect(saved).toBe(true);
    expect(save).toHaveBeenCalledWith(expect.anything(), 'dose-1', true);
  });

  it('shows "Could not save this dose. Try again." and returns false when the request fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    fake(medicationData, 'setDoseTaken', async () => {
      throw new Error('Unavailable');
    });
    const hook = await render(() => useSetDoseTaken());

    let saved: boolean | undefined;
    await act(async () => {
      saved = await hook.current.setDoseTaken({ dose: DOSE, taken: true });
    });

    expect(saved).toBe(false);
    expect(Toast.show).toHaveBeenCalledWith({
      type: 'error',
      text1: 'Could not save this dose. Try again.',
    });
  });

  it('updates the one cached row the Journal and the Medications tab both show for today', async () => {
    let taken = false;
    const rows = () => [
      { id: 'm-bac:2026-11-28', doses: [{ id: DOSE.id, taken }] },
    ];
    fake(dayViewData, 'getJournalDayView', async () => ({
      medications: rows(),
      appointments: [],
    }));
    fake(medicationData, 'getMedicationsForDate', async () => rows());
    fake(medicationData, 'setDoseTaken', async () => {
      taken = true;
    });
    const hook = await render(() => ({
      journal: useJournalDay('2026-11-28', false),
      tab: useMedicationsForDay('2026-11-28', false),
      dose: useSetDoseTaken(),
    }));
    await waitFor(() => expect(hook.current.tab.counts?.taken).toBe(0));

    await act(async () => {
      await hook.current.dose.setDoseTaken({ dose: DOSE, taken: true });
    });

    await waitFor(() => expect(hook.current.tab.counts?.taken).toBe(1));
    expect(hook.current.journal.day?.medications[0].doses[0].taken).toBe(true);
  });

  it('criterion 3: reads the medications list again after a save, so hasLoggedDose is current', async () => {
    let hasLoggedDose = false;
    const list = fake(medicationData, 'getMedications', async () => [
      { id: 'm-bac', hasLoggedDose },
    ]);
    fake(medicationData, 'setDoseTaken', async () => {
      hasLoggedDose = true;
    });
    const hook = await render(() => ({
      list: useMedications('2026-11-28', false),
      dose: useSetDoseTaken(),
    }));
    await waitFor(() =>
      expect(hook.current.list.medications[0]?.hasLoggedDose).toBe(false),
    );

    await act(async () => {
      await hook.current.dose.setDoseTaken({ dose: DOSE, taken: true });
    });

    await waitFor(() =>
      expect(hook.current.list.medications[0].hasLoggedDose).toBe(true),
    );
    expect(list).toHaveBeenCalledTimes(2);
  });
});
