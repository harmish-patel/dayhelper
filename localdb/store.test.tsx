import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { createQueue } from './queue';
import { createStore, DATA_REPLACED_MESSAGE } from './store';
import { useLiveQuery } from './live';
import { migrate } from './migrate';
import { openDatabase } from './expoSqlite';
import {
  LocalDbHarness,
  resetLocalDataForTests,
} from './testing/localDbTestUtils';
import { useLocalDb } from './LocalDbProvider';
import { photoFiles } from './expoFiles';
import {
  asideFileNames,
  profileFileNames,
  putProfileFile,
} from './testing/nodeFiles';

describe('a retired store', () => {
  it('fails the calls that were waiting behind the swap instead of running them on the closed connection', async () => {
    resetLocalDataForTests();
    const db = await openDatabase('retire.db');
    await migrate(db);
    const store = createStore(db);
    const swap = store.read(async () => {
      store.retire();
      await db.close();
    });
    const waiting = store.write(['profile'], (d) =>
      d.get('SELECT count(*) AS n FROM profile'),
    );
    await swap;
    await expect(waiting).rejects.toThrow(DATA_REPLACED_MESSAGE);
  });
});

describe('the serial queue', () => {
  it('runs calls one at a time, in order, and keeps going after a failure', async () => {
    const queue = createQueue();
    const log: string[] = [];
    const slow = queue(async () => {
      log.push('a start');
      await new Promise((r) => setTimeout(r, 20));
      log.push('a end');
    });
    const failing = queue(async () => {
      log.push('b');
      throw new Error('boom');
    });
    const after = queue(async () => {
      log.push('c');
      return 'ok';
    });

    await expect(failing).rejects.toThrow('boom');
    expect(await after).toBe('ok');
    await slow;
    expect(log).toEqual(['a start', 'a end', 'b', 'c']);
  });
});

describe('the store: refresh after a write', () => {
  beforeEach(() => resetLocalDataForTests());

  async function makeStore() {
    const db = await openDatabase('store.db');
    await migrate(db);
    return createStore(db);
  }

  it('a write re-runs the readers of its tables, and resolves after they settle', async () => {
    const store = await makeStore();
    const reran: string[] = [];
    store.subscribe(['profile'], async () => {
      await new Promise((r) => setTimeout(r, 10));
      reran.push('profile reader');
    });
    store.subscribe(['medications'], async () => {
      reran.push('medications reader');
    });

    await store.write(['profile'], async () => 'done');

    expect(reran).toEqual(['profile reader']);
  });

  it('a failed write refreshes nothing; a read never does', async () => {
    const store = await makeStore();
    const rerun = jest.fn(async () => {});
    store.subscribe(['profile'], rerun);

    await expect(
      store.write(['profile'], async () => {
        throw new Error('no');
      }),
    ).rejects.toThrow('no');
    await store.read(async () => 1);

    expect(rerun).not.toHaveBeenCalled();
  });

  it('a reader that fails to re-run does not fail the write', async () => {
    const store = await makeStore();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    store.subscribe(['profile'], async () => {
      throw new Error('reader broke');
    });

    await expect(store.write(['profile'], async () => 7)).resolves.toBe(7);
    jest.restoreAllMocks();
  });
});

describe('useLiveQuery', () => {
  beforeEach(() => resetLocalDataForTests());

  function Probe({ skip = false }: { skip?: boolean }) {
    const { store } = useLocalDb();
    const { data, loading } = useLiveQuery(
      'count',
      ['profile'],
      async (db) =>
        (await db.get<{ n: number }>('SELECT count(*) AS n FROM profile'))!.n,
      { skip },
    );
    return (
      <>
        <Text>{`loading:${loading} data:${data}`}</Text>
        <Text
          onPress={() =>
            void store?.write(['profile'], (db) =>
              db.run(
                "INSERT INTO profile (id, name, created_at, updated_at) VALUES ('p', 'Ann', 'a', 'a')",
              ),
            )
          }
        >
          add
        </Text>
      </>
    );
  }

  it('reads once ready, and re-runs by itself after a write to its table', async () => {
    await render(
      <LocalDbHarness>
        <Probe />
      </LocalDbHarness>,
    );
    expect(await screen.findByText('loading:false data:0')).toBeOnTheScreen();

    await act(async () => {
      screen.getByText('add').props.onPress();
    });

    await waitFor(() =>
      expect(screen.getByText('loading:false data:1')).toBeOnTheScreen(),
    );
  });

  it('skip: no data and not loading, and nothing is read', async () => {
    await render(
      <LocalDbHarness>
        <Probe skip />
      </LocalDbHarness>,
    );

    expect(
      await screen.findByText('loading:false data:undefined'),
    ).toBeOnTheScreen();
  });
});

describe('start over', () => {
  beforeEach(() => resetLocalDataForTests());

  it('moves the profile photos aside with the database, so the sweep cannot delete them', async () => {
    putProfileFile('photo-a.jpg');
    function StartOver() {
      const { status, startOver } = useLocalDb();
      return (
        <>
          <Text>{status.status}</Text>
          <Text onPress={() => void startOver()}>start over</Text>
        </>
      );
    }
    await render(
      <LocalDbHarness any>
        <StartOver />
      </LocalDbHarness>,
    );
    await screen.findByText('ready');

    await act(async () => {
      screen.getByText('start over').props.onPress();
    });
    await waitFor(() => expect(screen.getByText('ready')).toBeOnTheScreen());

    expect(profileFileNames()).toEqual([]);
    await photoFiles.sweepPhotos(null);
    expect(asideFileNames()).toEqual(['photo-a.jpg']);
  });
});
