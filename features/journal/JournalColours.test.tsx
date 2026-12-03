import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { InMemoryCache } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';

import { colors } from '../../shared/ui/theme';
import JournalScreen from './JournalScreen';
import { GET_CALENDAR_STRIP, GET_DAY_VIEW } from './hooks/journalQueries';

jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));

const TODAY = '2026-11-28';

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(2026, 10, 28, 12, 0, 0),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  });
});
afterAll(() => jest.useRealTimers());

const mocks = [
  {
    request: { query: GET_CALENDAR_STRIP, variables: () => true },
    result: { data: { calendarStrip: [], stripVisits: [], stripRoutines: [] } },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
  {
    request: { query: GET_DAY_VIEW, variables: { date: TODAY } },
    result: {
      data: {
        dayView: {
          __typename: 'JournalDayView',
          journalEntry: null,
          medications: [],
          appointments: [],
          careRoutines: [],
        },
        appointmentSummary: {
          __typename: 'AppointmentDaySummary',
          date: TODAY,
          scheduled: 0,
          logged: 0,
        },
      },
    },
    maxUsageCount: Number.POSITIVE_INFINITY,
  },
];

const styleOf = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

describe('Journal colours (#62)', () => {
  it('criterion 2: the Manage medications link and the selected week-strip day use the accent', async () => {
    await render(
      <MockedProvider mocks={mocks as never} cache={new InMemoryCache()}>
        <JournalScreen />
      </MockedProvider>,
    );
    const link = await screen.findByText('Manage medications');
    expect(styleOf(link).color).toBe(colors.accent);
    // Today (28) is selected on open; its cell is the text's parent view.
    const day = screen.getByText('28');
    expect(styleOf(day.parent as never).backgroundColor).toBe(colors.accent);
  });

  it('criterion 3: tinted-chip and tint-box borders are at 60 percent of their tint', async () => {
    await render(
      <MockedProvider mocks={mocks as never} cache={new InMemoryCache()}>
        <JournalScreen />
      </MockedProvider>,
    );
    await screen.findByText('Manage medications');
    const borders: string[] = [];
    const walk = (n: unknown) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(walk);
      const node = n as { props?: { style?: unknown }; children?: unknown };
      const c = (
        StyleSheet.flatten(node.props?.style as never) as
          Record<string, unknown> | undefined
      )?.borderColor;
      if (typeof c === 'string') borders.push(c);
      walk(node.children);
    };
    walk(screen.toJSON());
    const tinted = borders.filter(
      (c) => c.startsWith(colors.accent) || c.startsWith(colors.primary),
    );
    expect(tinted.length).toBeGreaterThan(0);
    for (const c of tinted) expect(c.endsWith('99')).toBe(true);
  });

  it('criterion 7: no light grey literals (#666, #888, #999) are left in screens', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const root = path.join(__dirname, '..', '..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) {
          if (['node_modules', '__snapshots__', 'gql'].includes(e.name))
            continue;
          walk(p);
        } else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name)) {
          files.push(p);
        }
      }
    };
    walk(path.join(root, 'features'));
    walk(path.join(root, 'shared'));
    const offenders = files.filter((f) =>
      /['"]#(666|888|999)['"]/i.test(fs.readFileSync(f, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});
