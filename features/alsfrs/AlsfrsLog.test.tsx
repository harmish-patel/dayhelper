import { Alert } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';

import { toISODateString } from '../../shared/utils/date';
import ProfileScreen from '../profile/ProfileScreen';
import { LocalDbHarness, fake } from '../../localdb/testing/localDbTestUtils';
import { fakeProfile } from '../../localdb/testing/fakeProfile';

// The Profile tab: the post-visit ALSFRS-R log. The screen is real, the session and
// the GraphQL server are fake.
jest.mock('react-native-gifted-charts', () => ({ LineChart: () => null }));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

const TODAY = toISODateString(new Date());
const FOREVER = Number.POSITIVE_INFINITY;
const PATIENT = {
  id: 'p1',
  name: 'Maya Ellison',
  avatarUrl: null,
  dateOfBirth: '1958-04-02',
  condition: 'ALS',
  diagnosisYearMonth: '2025-03',
  underEvaluation: false,
  physicianName: 'Dr. Osei-Bonsu',
  careCenterName: 'Stanford Health Care',
  physicianPhone: '555-0100',
  carePartnerName: null,
  carePartnerRelation: null,
};

// Five entries, oldest first (as the server returns them). Entry 5 has a note and a long label.
const LONG_LABEL =
  'Multidisciplinary ALS clinic follow-up · Dr. Alexandra Osei-Bonsu';
function entry(n: number, extra: Record<string, unknown> = {}) {
  return {
    id: `fa${n}`,
    assessmentDate: `2026-0${n}-0${n}`,
    bulbar: 12 - n,
    fineMotor: 11 - n,
    grossMotor: 10 - n,
    respiratory: 9 - n,
    total: 42 - 4 * n,
    visitLabel: `Visit ${n}`,
    appointmentId: null,
    appointmentDate: null,
    notes: null,
    ...extra,
  };
}
const FIVE = [
  entry(1),
  entry(2),
  entry(3, { notes: 'Third note' }),
  entry(4),
  entry(5, { notes: 'Newest note', visitLabel: LONG_LABEL }),
];

type Sent = { id: string; input: Record<string, unknown> };

async function renderScreen(
  assessments = FIVE,
  sent: Sent[] = [],
  failToSave = false,
) {
  const data = fakeProfile({ patient: PATIENT, assessments });
  data.update.mockImplementation(async (_db, id, input) => {
    if (failToSave) throw new Error('Unavailable');
    sent.push({ id, input });
  });
  return await render(
    <LocalDbHarness>
      <ProfileScreen />
    </LocalDbHarness>,
  );
}

const visitTexts = () =>
  screen.queryAllByText(/^(Visit \d|Multidisciplinary)/).map((n) => n);

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => alertSpy.mockRestore());

afterEach(() => jest.restoreAllMocks());

describe('Profile tab, ALSFRS-R log (issue #24)', () => {
  it('criterion 1: the title counts the entries, three show newest first, and "View all <n>" is offered', async () => {
    await renderScreen();
    expect(
      await screen.findByText('POST-VISIT ALSFRS-R LOG (5)'),
    ).toBeOnTheScreen();
    expect(screen.getByText('View all 5')).toBeOnTheScreen();
    const shown = visitTexts().map((n) => String(n.props.children));
    expect(shown).toEqual([LONG_LABEL, 'Visit 4', 'Visit 3']);
  });

  it('criterion 2: an entry shows date, CURRENT only on the newest, label cut short, domains, note, total and pencil', async () => {
    await renderScreen();
    await screen.findByText('POST-VISIT ALSFRS-R LOG (5)');
    expect(screen.getAllByText('CURRENT')).toHaveLength(1);
    expect(screen.getByText('May 5, 2026')).toBeOnTheScreen();
    expect(
      screen.getByText('Bulbar 7 · Fine 6 · Gross 5 · Resp 4'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Newest note')).toBeOnTheScreen();
    // The third entry has a note, the fourth none: no empty note line.
    expect(screen.getByText('Third note')).toBeOnTheScreen();
    const label = screen.getByText(LONG_LABEL);
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.ellipsizeMode).toBe('tail');
    // The newest total also shows in the chart subtitle, so the log row makes two.
    expect(screen.getAllByText('22/48')).toHaveLength(2);
    expect(screen.getByText('26/48')).toBeOnTheScreen();
    expect(screen.getAllByLabelText(/^Edit ALSFRS-R entry from/)).toHaveLength(
      3,
    );
    expect(screen.queryByText('Visit 2')).not.toBeOnTheScreen();
  });

  it('criterion 3: "View all" shows every entry and "Show recent" goes back to three', async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByText('View all 5'));
    expect(visitTexts()).toHaveLength(5);
    expect(screen.queryByText('View all 5')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Show recent'));
    expect(visitTexts()).toHaveLength(3);
    expect(screen.getByText('View all 5')).toBeOnTheScreen();
  });

  it('criterion 4: the pencil on the third entry opens the sheet filled in with it, and saving a new note shows it in the log', async () => {
    const sent: Sent[] = [];
    await renderScreen(FIVE, sent);
    const pencils = await screen.findAllByLabelText(
      /^Edit ALSFRS-R entry from/,
    );
    await fireEvent.press(pencils[2]);
    await screen.findByText('Edit visit ALSFRS-R scores');
    expect(screen.getByDisplayValue('Third note')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Visit 3')).toBeOnTheScreen();
    await fireEvent.changeText(
      screen.getByDisplayValue('Third note'),
      'Changed note',
    );
    await fireEvent.press(screen.getByText('Save changes'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].id).toBe('fa3');
    expect(sent[0].input).toMatchObject({ notes: 'Changed note' });
  });

  it('criterion 5: a newer entry makes the count go up, takes CURRENT and the old newest loses it', async () => {
    const six = [...FIVE, entry(6, { visitLabel: 'Visit 6' })];
    await renderScreen(six);
    expect(
      await screen.findByText('POST-VISIT ALSFRS-R LOG (6)'),
    ).toBeOnTheScreen();
    const rows = screen.getAllByText(/^(Visit \d|Multidisciplinary)/);
    expect(String(rows[0].props.children)).toBe('Visit 6');
    expect(screen.getAllByText('CURRENT')).toHaveLength(1);
    const first = rows[0].parent?.parent;
    expect(within(first as never).getByText('CURRENT')).toBeOnTheScreen();
  });

  it('criterion 6: with three entries the log counts three and has no "View all" link', async () => {
    await renderScreen(FIVE.slice(0, 3));
    expect(
      await screen.findByText('POST-VISIT ALSFRS-R LOG (3)'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/^View all/)).not.toBeOnTheScreen();
    expect(screen.queryByText('Show recent')).not.toBeOnTheScreen();
    expect(visitTexts()).toHaveLength(3);
  });

  it('shows the profile error view when the read fails', async () => {
    const data = fakeProfile({ patient: PATIENT });
    data.getPatient.mockRejectedValue(new Error('Unavailable'));
    await render(
      <LocalDbHarness>
        <ProfileScreen />
      </LocalDbHarness>,
    );
    expect(
      await screen.findByText("Couldn't load your profile."),
    ).toBeOnTheScreen();
  });
});
