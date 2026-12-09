import { Alert } from 'react-native';

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { ApolloClient, InMemoryCache } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { MockLink } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import MedicationsScreen from './MedicationsScreen';
import {
  DELETE_MEDICATION_MUTATION,
  END_MEDICATION_MUTATION,
} from './hooks/addMedication';
import {
  MEDICATION_DOSES_FOR_DAY_QUERY,
  MEDICATIONS_LIST_QUERY,
} from './hooks/medicationQueries';
import { expectPrimaryAddButton } from '../../shared/test-utils/primaryAddButton';
import { toISODateString } from '../../shared/utils/date';

// The release build hides the dose and the category (issue #142); this file covers the behaviour with them on.
jest.mock('../../shared/featureFlags', () => ({
  SHOW_MEDICATION_DOSE: true,
  SHOW_MEDICATION_CATEGORY: true,
}));

// Stop taking and Remove (issue #8) through the Medications tab: the screen and the sheet are
// real, the session, navigation, native date picker, the phone's dialog and the GraphQL server
// are fake.
jest.mock('../session/SessionContext', () => ({
  useSession: () => ({ patientId: 'p1' }),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const base = {
  __typename: 'Medication',
  category: 'SLEEP',
  frequencyLabel: 'At bedtime',
  scheduleTimes: ['21:30'],
  instructions: null,
  refillDate: null,
  prescriber: 'OTC',
  hasLoggedDose: false,
};
const MELATONIN = {
  ...base,
  id: 'm4',
  name: 'Melatonin',
  dosage: '5 mg',
  startDate: '2026-01-05',
};
const QA_REMOVE = {
  ...base,
  id: 'm9',
  name: 'QA Remove',
  dosage: '1 mg',
  startDate: toISODateString(new Date()),
};

const anyVariables = () => true;
const forever = { maxUsageCount: Number.POSITIVE_INFINITY };

let listed: (typeof MELATONIN)[];
let ended: { id: string; today: string }[];
let deleted: { id: string; today: string }[];
let writeFails: boolean;
let deleteRefusal: string | null;
let alertSpy: jest.SpyInstance;

function client() {
  const link = new MockLink([
    {
      request: { query: MEDICATIONS_LIST_QUERY, variables: anyVariables },
      result: () => ({ data: { medications: listed } }),
      ...forever,
    },
    {
      request: {
        query: MEDICATION_DOSES_FOR_DAY_QUERY,
        variables: anyVariables,
      },
      result: { data: { medicationsForDate: [] } },
      ...forever,
    },
    {
      request: { query: END_MEDICATION_MUTATION, variables: anyVariables },
      result: ({ id, today }: { id: string; today: string }) => {
        if (writeFails) return { errors: [new GraphQLError('Unavailable')] };
        ended.push({ id, today });
        listed = listed.filter((m) => m.id !== id);
        return {
          data: {
            endMedication: {
              __typename: 'Medication',
              id,
              endDate: '2026-01-01',
            },
          },
        };
      },
      ...forever,
    },
    {
      request: { query: DELETE_MEDICATION_MUTATION, variables: anyVariables },
      result: ({ id, today }: { id: string; today: string }) => {
        if (writeFails) return { errors: [new GraphQLError('Unavailable')] };
        if (deleteRefusal)
          return {
            errors: [
              new GraphQLError(deleteRefusal, {
                extensions: { code: 'BAD_USER_INPUT' },
              }),
            ],
          };
        deleted.push({ id, today });
        listed = listed.filter((m) => m.id !== id);
        return { data: { deleteMedication: true } };
      },
      ...forever,
    },
  ] as never);
  return new ApolloClient({ cache: new InMemoryCache(), link });
}

async function renderScreen(first: string) {
  await render(
    <ApolloProvider client={client()}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <MedicationsScreen />
      </SafeAreaProvider>
    </ApolloProvider>,
  );
  await screen.findByText(first);
}

async function openSheet(name: string) {
  await fireEvent.press(screen.getByRole('button', { name: `Edit ${name}` }));
  await screen.findByText('Save changes');
}

// Presses a button of the phone's dialog, as the person would.
async function pressDialog(text: string) {
  const buttons = alertSpy.mock.calls.at(-1)?.[2] as {
    text: string;
    onPress?: () => void;
  }[];
  await act(async () => {
    buttons.find((b) => b.text === text)?.onPress?.();
  });
}

beforeEach(() => {
  listed = [MELATONIN];
  ended = [];
  deleted = [];
  writeFails = false;
  deleteRefusal = null;
  jest.spyOn(console, 'error').mockImplementation(() => {});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('discontinue or remove a medication (issue #8)', () => {
  it('criterion 1: a medication with past days has Stop taking beside Cancel and Save changes', async () => {
    await renderScreen('Melatonin');
    await openSheet('Melatonin');

    expect(
      screen.getByRole('button', { name: 'Stop taking' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Save changes' }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  it('criterion 2: Stop taking asks first, Cancel sends nothing and leaves the sheet open', async () => {
    await renderScreen('Melatonin');
    await openSheet('Melatonin');
    await fireEvent.press(screen.getByRole('button', { name: 'Stop taking' }));

    expect(alertSpy).toHaveBeenCalledWith(
      'Stop taking Melatonin?',
      'It stops from today. Doses already taken today and past days stay in your Journal.',
      [
        expect.objectContaining({ text: 'Cancel' }),
        expect.objectContaining({ text: 'Stop taking' }),
      ],
    );
    await pressDialog('Cancel');
    expect(ended).toHaveLength(0);
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
    expect(screen.getByText('Melatonin')).toBeOnTheScreen();
  });

  it('criterion 3: confirming ends the medication for today, closes the sheet and drops the card', async () => {
    await renderScreen('Melatonin');
    await openSheet('Melatonin');
    await fireEvent.press(screen.getByRole('button', { name: 'Stop taking' }));
    await pressDialog('Stop taking');

    await waitFor(() => expect(ended).toHaveLength(1));
    expect(ended[0]).toEqual({
      id: 'm4',
      today: toISODateString(new Date()),
    });
    expect(deleted).toHaveLength(0);
    await waitFor(() =>
      expect(screen.queryByText('Save changes')).not.toBeOnTheScreen(),
    );
    await waitFor(() =>
      expect(screen.queryByText('5 mg · At bedtime')).not.toBeOnTheScreen(),
    );
  });

  it('criterion 6: a medication that starts today has Remove, not Stop taking', async () => {
    listed = [QA_REMOVE];
    await renderScreen('QA Remove');
    await openSheet('QA Remove');

    expect(screen.getByRole('button', { name: 'Remove' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Stop taking' })).toBeNull();
  });

  it('criterion 6: a medication that starts today with a ticked dose has Stop taking, not Remove', async () => {
    listed = [{ ...QA_REMOVE, hasLoggedDose: true }];
    await renderScreen('QA Remove');
    await openSheet('QA Remove');

    expect(
      screen.getByRole('button', { name: 'Stop taking' }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Stop taking' }));
    await pressDialog('Stop taking');
    await waitFor(() => expect(ended).toHaveLength(1));
    expect(deleted).toHaveLength(0);
  });

  it('criterion 2: a Remove the service refuses shows its message, not "Try again", and the card stays', async () => {
    listed = [QA_REMOVE];
    deleteRefusal = 'A medication with a logged dose cannot be removed.';
    await renderScreen('QA Remove');
    await openSheet('QA Remove');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    await pressDialog('Remove');

    expect(
      await screen.findByText(
        'A medication with a logged dose cannot be removed.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.queryByText('Could not stop this medication. Try again.'),
    ).not.toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
    expect(deleted).toHaveLength(0);
  });

  it('criterion 7: Remove asks with its own wording, then deletes by id and drops the card', async () => {
    listed = [QA_REMOVE];
    await renderScreen('QA Remove');
    await openSheet('QA Remove');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));

    expect(alertSpy).toHaveBeenCalledWith(
      'Remove QA Remove?',
      'It has no past doses and will be deleted.',
      [
        expect.objectContaining({ text: 'Cancel' }),
        expect.objectContaining({ text: 'Remove' }),
      ],
    );
    await pressDialog('Remove');

    // Issue #38 criterion 3: Remove sends today with the id, so the service can refuse past days.
    await waitFor(() =>
      expect(deleted).toEqual([
        { id: 'm9', today: toISODateString(new Date()) },
      ]),
    );
    expect(ended).toHaveLength(0);
    await waitFor(() =>
      expect(screen.queryByText('Save changes')).not.toBeOnTheScreen(),
    );
  });

  it('criterion 8: a failed write keeps the sheet open with the message, and the card stays', async () => {
    writeFails = true;
    await renderScreen('Melatonin');
    await openSheet('Melatonin');
    await fireEvent.press(screen.getByRole('button', { name: 'Stop taking' }));
    await pressDialog('Stop taking');

    expect(
      await screen.findByText('Could not stop this medication. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
    expect(screen.getByText('5 mg · At bedtime')).toBeOnTheScreen();
  });

  it('criterion 9: with no medication left the tab shows the empty card, and its button opens the add sheet', async () => {
    listed = [];
    await render(
      <ApolloProvider client={client()}>
        <SafeAreaProvider initialMetrics={METRICS}>
          <MedicationsScreen />
        </SafeAreaProvider>
      </ApolloProvider>,
    );

    expect(await screen.findByText('No medicines yet')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Add the medicines you take to tick them off in your Journal.',
      ),
    ).toBeOnTheScreen();
    // criterion 4: the empty-state button has the shared primary look.
    expectPrimaryAddButton('Add first medication');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Add first medication' }),
    );
    expect(await screen.findByText('Save medication')).toBeOnTheScreen();
  });
});
