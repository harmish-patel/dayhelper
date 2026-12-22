import { act, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { useLocalDb } from '../../../localdb/LocalDbProvider';
import {
  LocalDbHarness,
  resetLocalDataForTests,
  restoreLocalClock,
} from '../../../localdb/testing/localDbTestUtils';
import { usePatientInitials } from './usePatientInitials';

const INSERT =
  "INSERT INTO patient (id, name, created_at, updated_at) VALUES ('p', 'Margaret Chen', 'a', 'a')";

type Store = NonNullable<ReturnType<typeof useLocalDb>['store']>;

function Probe({ onStore }: { onStore: (store: Store) => void }) {
  const { store } = useLocalDb();
  useEffect(() => {
    if (store) onStore(store);
  }, [store, onStore]);
  return <Text>{`initials:[${usePatientInitials()}]`}</Text>;
}

// The store the probe sees, once the database is ready.
async function renderProbe(): Promise<Store> {
  let found: Store | undefined;
  await render(
    <LocalDbHarness>
      <Probe onStore={(store) => (found = store)} />
    </LocalDbHarness>,
  );
  await screen.findByText('initials:[]');
  return found!;
}

describe('usePatientInitials (local)', () => {
  beforeEach(() => resetLocalDataForTests());
  afterAll(restoreLocalClock);

  it('criterion 6: is empty before a profile exists and shows the initials after the write', async () => {
    const store = await renderProbe();

    await act(async () => {
      await store.write(['patient'], (db) => db.run(INSERT));
    });

    await waitFor(() =>
      expect(screen.getByText('initials:[MC]')).toBeOnTheScreen(),
    );
  });

  it('criterion 6: a later write to patient refreshes the initials, a failed write refreshes nothing', async () => {
    const store = await renderProbe();
    await act(async () => {
      await store.write(['patient'], (db) => db.run(INSERT));
    });
    await screen.findByText('initials:[MC]');

    await act(async () => {
      await store.write(['patient'], (db) =>
        db.run("UPDATE patient SET name = 'David Morales'"),
      );
    });
    await waitFor(() =>
      expect(screen.getByText('initials:[DM]')).toBeOnTheScreen(),
    );

    await act(async () => {
      await expect(
        store.write(['patient'], async (db) => {
          await db.run("UPDATE patient SET name = 'Zed Zed'");
          throw new Error('rolled back');
        }),
      ).rejects.toThrow('rolled back');
    });
    expect(screen.getByText('initials:[DM]')).toBeOnTheScreen();
  });
});
