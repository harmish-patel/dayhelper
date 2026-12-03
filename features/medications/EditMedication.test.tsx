import { StyleSheet } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { ApolloClient, InMemoryCache } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { MockLink } from '@apollo/client/testing';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import MedicationsScreen from './MedicationsScreen';
import {
  PREVIEW_MEDICATION_CHANGE_QUERY,
  UPDATE_MEDICATION_MUTATION,
} from './hooks/addMedication';
import {
  MEDICATION_DOSES_FOR_DAY_QUERY,
  MEDICATIONS_LIST_QUERY,
} from './hooks/medicationQueries';

// The edit-medication sheet (issue #7) through the Medications tab: the screen and the sheet are
// real, the session, navigation, native date picker and GraphQL server are fake.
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

type Input = {
  name: string;
  dosage: string;
  scheduleTimes: string[];
  startDate: string;
};

const BACLOFEN = {
  __typename: 'Medication',
  id: 'm3',
  name: 'Baclofen',
  category: 'SYMPTOM_MANAGEMENT',
  dosage: '10 mg',
  frequencyLabel: 'Three times daily',
  scheduleTimes: ['07:00', '13:00', '19:00'],
  startDate: '2026-01-05',
  instructions: 'For spasticity.',
  refillDate: '2026-12-22',
  prescriber: 'Dr. Osei-Bonsu',
};

let saved: { id: string; input: Input }[];
let previews: { id: string | null; input: Input }[];

const anyVariables = () => true;
const forever = { maxUsageCount: Number.POSITIVE_INFINITY };

// The server's dry run, as far as these tests need: a different dose replaces all three of
// today's doses; anything else changes no doses.
function plan(input: Input) {
  const replaced = input.dosage !== BACLOFEN.dosage;
  return {
    __typename: 'MedicationChangePreview',
    firstChangedDate: null,
    backfillFrom: null,
    today: input.scheduleTimes.map((timeOfDay) => ({
      __typename: 'PlannedDose',
      timeOfDay,
      dosage: input.dosage,
      taken: false,
      change: replaced ? 'REPLACED' : 'UNCHANGED',
    })),
  };
}

function client() {
  const link = new MockLink([
    {
      request: { query: MEDICATIONS_LIST_QUERY, variables: anyVariables },
      result: { data: { medications: [BACLOFEN] } },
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
      request: {
        query: PREVIEW_MEDICATION_CHANGE_QUERY,
        variables: anyVariables,
      },
      result: ({ id, input }: { id: string | null; input: Input }) => {
        previews.push({ id, input });
        return { data: { previewMedicationChange: plan(input) } };
      },
      ...forever,
    },
    {
      request: { query: UPDATE_MEDICATION_MUTATION, variables: anyVariables },
      result: ({ id, input }: { id: string; input: Input }) => {
        saved.push({ id, input });
        return { data: { updateMedication: { ...BACLOFEN, ...input } } };
      },
      ...forever,
    },
  ] as never);
  return new ApolloClient({ cache: new InMemoryCache(), link });
}

async function renderScreen() {
  await render(
    <ApolloProvider client={client()}>
      <SafeAreaProvider initialMetrics={METRICS}>
        <MedicationsScreen />
      </SafeAreaProvider>
    </ApolloProvider>,
  );
  await screen.findByText('Baclofen');
}

async function openSheet() {
  await fireEvent.press(screen.getByRole('button', { name: 'Edit Baclofen' }));
  await screen.findByText('Save changes');
}

const doseField = () => screen.getByDisplayValue('10 mg');
const timesField = () => screen.getByDisplayValue('7:00 AM, 1:00 PM, 7:00 PM');
const saveButton = () => screen.getByRole('button', { name: 'Save changes' });
const isDisabled = (el: unknown) =>
  (el as { props: { accessibilityState?: { disabled?: boolean } } }).props
    .accessibilityState?.disabled === true;

const NO_CHANGE_YET =
  'No change to doses or times yet. Past days in your Journal keep the doses that applied then.';

beforeEach(() => {
  saved = [];
  previews = [];
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('edit medication (issue #7)', () => {
  it('criterion 1: the sheet opens filled in, with "From today" and the footer', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.getByText('PRESCRIPTION REGIMEN')).toBeOnTheScreen();
    expect(screen.getByText('Edit prescription')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Baclofen')).toBeOnTheScreen();
    expect(doseField()).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Symptom management',
        selected: true,
      }),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Three times daily')).toBeOnTheScreen();
    expect(timesField()).toBeOnTheScreen();
    expect(screen.getByText('Dec 22, 2026')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Dr. Osei-Bonsu')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('For spasticity.')).toBeOnTheScreen();
    // Baclofen started before today: a fixed label, no start date picker.
    expect(screen.getByText('From today')).toBeOnTheScreen();
    expect(screen.queryByText('STARTS')).not.toBeOnTheScreen();
    expect(screen.getByText('Cancel')).toBeOnTheScreen();
    expect(screen.getByText('Save changes')).toBeOnTheScreen();
  });

  it('criterion 2: a sheet just opened says nothing changes yet, and asks nothing', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.getByTestId('start-line')).toHaveTextContent(NO_CHANGE_YET);
    expect(previews).toHaveLength(0);
  });

  it('criterion 3: a changed dose is asked of the server by id, and saved with it', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(doseField(), '20 mg');

    expect(
      await screen.findByText(
        'Takes effect today: 7:00 AM, 1:00 PM and 7:00 PM today change to 20 mg.',
      ),
    ).toBeOnTheScreen();
    expect(previews.at(-1)?.id).toBe('m3');

    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));
    await fireEvent.press(saveButton());
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].id).toBe('m3');
    expect(saved[0].input).toMatchObject({
      dosage: '20 mg',
      scheduleTimes: ['07:00', '13:00', '19:00'],
      startDate: '2026-01-05',
    });
  });

  it('criterion 10: changing the dose back shows the "no change yet" line again', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(doseField(), '20 mg');
    await screen.findByText(/Takes effect today/);

    await fireEvent.changeText(screen.getByDisplayValue('20 mg'), '10 mg');

    expect(screen.getByTestId('start-line')).toHaveTextContent(NO_CHANGE_YET);
  });

  it('criterion 11: Cancel closes the sheet, saves nothing, and Edit opens the old values', async () => {
    await renderScreen();
    await openSheet();
    await fireEvent.changeText(doseField(), '20 mg');

    await fireEvent.press(screen.getByText('Cancel'));
    await waitFor(() =>
      expect(screen.queryByText('Save changes')).not.toBeOnTheScreen(),
    );
    expect(saved).toHaveLength(0);
    expect(screen.getByText('10 mg · Three times daily')).toBeOnTheScreen();

    await openSheet();
    expect(doseField()).toBeOnTheScreen();
    expect(screen.getByTestId('start-line')).toHaveTextContent(NO_CHANGE_YET);
  });

  it('criterion 12: a blank name, no times or a word that is not a time block saving', async () => {
    await renderScreen();
    await openSheet();

    await fireEvent.changeText(screen.getByDisplayValue('Baclofen'), '');
    expect(isDisabled(saveButton())).toBe(true);
    await fireEvent.changeText(
      screen.getByPlaceholderText(/Dextromethorphan/),
      'Baclofen',
    );

    await fireEvent.changeText(timesField(), '');
    expect(screen.getByText('Add at least one dose time')).toBeOnTheScreen();
    expect(isDisabled(saveButton())).toBe(true);

    await fireEvent.changeText(
      screen.getByPlaceholderText('8:00 AM, 8:00 PM'),
      '8:00 AM, lunchtime',
    );
    expect(screen.getByText(/lunchtime/)).toBeOnTheScreen();
    expect(isDisabled(saveButton())).toBe(true);
    await fireEvent.press(saveButton());
    expect(saved).toHaveLength(0);
  });

  it('criterion 14: a failed save keeps the sheet open with what was typed', async () => {
    const failing = new MockLink([
      {
        request: { query: MEDICATIONS_LIST_QUERY, variables: anyVariables },
        result: { data: { medications: [BACLOFEN] } },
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
        request: {
          query: PREVIEW_MEDICATION_CHANGE_QUERY,
          variables: anyVariables,
        },
        error: new Error('Network request failed'),
        ...forever,
      },
      {
        request: { query: UPDATE_MEDICATION_MUTATION, variables: anyVariables },
        error: new Error('Network request failed'),
        ...forever,
      },
    ] as never);
    await render(
      <ApolloProvider
        client={new ApolloClient({ cache: new InMemoryCache(), link: failing })}
      >
        <SafeAreaProvider initialMetrics={METRICS}>
          <MedicationsScreen />
        </SafeAreaProvider>
      </ApolloProvider>,
    );
    await screen.findByText('Baclofen');
    await openSheet();
    await fireEvent.changeText(doseField(), '20 mg');

    expect(
      await screen.findByText('Could not check when this change takes effect.'),
    ).toBeOnTheScreen();

    await waitFor(() => expect(isDisabled(saveButton())).toBe(false));
    await fireEvent.press(saveButton());
    expect(
      await screen.findByText('Could not save these changes. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.getByDisplayValue('20 mg')).toBeOnTheScreen();
  });
});

const isBox = (field: { props: { style?: unknown } }) => {
  const style = StyleSheet.flatten(field.props.style as never) as Record<
    string,
    unknown
  >;
  return style.backgroundColor !== undefined && !style.borderBottomWidth;
};

describe('visible form labels (issue #65)', () => {
  it('criterion 5: the edit sheet shows the name and instructions labels', async () => {
    await renderScreen();
    await openSheet();

    expect(screen.getByText('MEDICATION NAME')).toBeOnTheScreen();
    expect(screen.getByText('INSTRUCTIONS')).toBeOnTheScreen();
    expect(isBox(screen.getByDisplayValue('Baclofen'))).toBe(true);
  });
});
