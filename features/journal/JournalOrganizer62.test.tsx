import { useWindowDimensions } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import JournalAppointmentsCard, {
  type JournalVisit,
} from './JournalAppointmentsCard';
import CareTasksCard, { type CareSession } from './CareTasksCard';
import JournalReflection from './JournalReflection';
import MedicationNoteEditor from './MedicationNoteEditor';

// The Journal of a personal organizer (issue #62): the entry, the tasks card and the appointments
// card.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));
const mockDims = useWindowDimensions as unknown as jest.Mock;
const setScale = (fontScale: number) =>
  mockDims.mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });

beforeEach(() => setScale(1));

const HINT = 'What happened today? What went well? Anything to remember?';
const GONE =
  /feeling|good day|moderate|difficult|energy|noticed|headache|fatigue|private care timeline/i;

const form = (entry: { notes: string; topics: string[] } | null = null) =>
  render(
    <JournalReflection
      date="2026-12-01"
      isToday
      entry={entry}
      onSave={jest.fn().mockResolvedValue(true)}
    />,
  );

describe('the journal entry (issue #62)', () => {
  it('criterion 8: an entry is a note and topics only, and Save needs a note but no topics', async () => {
    await form();

    expect(screen.queryByText(GONE)).toBeNull();
    expect(screen.queryByLabelText(GONE)).toBeNull();
    const save = () => screen.getByRole('button', { name: 'Save entry' });
    expect(save()).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Topics'), 'Walk');
    expect(save()).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Topics'), '');
    await fireEvent.changeText(
      screen.getByLabelText('Journal entry'),
      'A walk',
    );
    expect(save()).toBeEnabled();
  });

  it('criterion 8: reading an entry shows the note and topics only', async () => {
    await form({ notes: 'A walk', topics: ['Garden'] });

    expect(screen.getByText('A walk')).toBeOnTheScreen();
    expect(screen.getByText('#Garden')).toBeOnTheScreen();
    expect(screen.queryByText(GONE)).toBeNull();
  });

  it('criterion 9: the form says "NEW ENTRY" with the hint, and a saved entry says "JOURNAL ENTRY"', async () => {
    const view = await form();
    expect(screen.getByText('NEW ENTRY')).toBeOnTheScreen();
    expect(screen.getByPlaceholderText(HINT)).toBeOnTheScreen();
    await view.unmount();

    await form({ notes: 'A walk', topics: [] });
    expect(screen.getByText('JOURNAL ENTRY')).toBeOnTheScreen();
    expect(screen.queryByText(/reflection|daily log/i)).toBeNull();
  });

  it('criterion 9: at the largest text the hint stands above the field, where all of it can be read', async () => {
    setScale(3.571);
    await form();

    expect(screen.getByText(HINT)).toBeOnTheScreen();
    expect(screen.queryByPlaceholderText(HINT)).toBeNull();
    // It stays while typing, so the field does not jump up under the keyboard.
    await fireEvent.changeText(screen.getByLabelText('Journal entry'), 'A');
    expect(screen.getByText(HINT)).toBeOnTheScreen();
  });
});

const task = (done: boolean): CareSession =>
  ({
    id: 's1',
    date: '2026-12-01',
    timeOfDay: '09:00',
    durationMinutes: null,
    note: null,
    done,
    routine: { id: 'r1', title: 'Water the plants', category: 'HOME' },
  }) as unknown as CareSession;

const tasksCard = (sessions: CareSession[]) =>
  render(
    <CareTasksCard
      sessions={sessions}
      isFuture={false}
      isPast={false}
      onToggle={jest.fn()}
      onSaveNote={jest.fn()}
      onManageRoutines={jest.fn()}
    />,
  );

describe('the tasks and medication note wording (issue #62)', () => {
  it('criterion 10: the card says "Tasks", "No tasks scheduled." and "Manage tasks"', async () => {
    await tasksCard([]);

    for (const text of ['Tasks', 'No tasks scheduled.', 'Manage tasks']) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.queryByText(/care|routine|session/i)).toBeNull();
  });

  it('criterion 10: the quick choices for a task note are "Changed today" and "Skipped today"', async () => {
    await tasksCard([task(false)]);
    await fireEvent.press(
      screen.getByLabelText('Add note for Water the plants'),
    );

    for (const choice of ['Changed today', 'Skipped today']) {
      expect(screen.getByText(choice)).toBeOnTheScreen();
    }
    expect(screen.queryByText('Completed with help')).toBeNull();
  });

  it('criterion 10: the skip hint says "task"', async () => {
    await tasksCard([task(false)]);
    await fireEvent.press(
      screen.getByLabelText('Add note for Water the plants'),
    );

    expect(
      screen.getByPlaceholderText(
        'Note why this task was skipped, or what changed...',
      ),
    ).toBeOnTheScreen();
  });

  it('criterion 10: the medication note is labelled "NOTE"', async () => {
    await render(
      <MedicationNoteEditor
        note={null}
        onSave={jest.fn()}
        onCancel={jest.fn()}
      />,
    );

    expect(screen.getByText('NOTE')).toBeOnTheScreen();
    expect(screen.queryByText(/dose/i)).toBeNull();
    expect(screen.queryByPlaceholderText(/dose/i)).toBeNull();
  });
});

const visit = (over: Record<string, unknown>): JournalVisit =>
  ({
    id: 'v1',
    providerName: 'Sorrel Finch',
    timeOfDay: '11:30',
    outcome: null,
    visitSummary: null,
    logged: false,
    prepNotes: null,
    appointment: { id: 'a1', title: 'Piano Tuning', notes: null },
    ...over,
  }) as unknown as JournalVisit;

const appointmentsCard = (row: JournalVisit, isFuture: boolean) =>
  render(
    <JournalAppointmentsCard
      visits={[row]}
      summary={{ logged: row.logged ? 1 : 0, scheduled: 1 }}
      isFuture={isFuture}
      isToday={false}
      onLog={jest.fn()}
      onSavePrep={jest.fn()}
      onManageAppointments={jest.fn()}
    />,
  );

const OLD_APPOINTMENT_WORDS =
  /visit|prep|log outcome|logged|next steps|update medications|update routines/i;

describe('the appointments card (issue #62)', () => {
  it('criterion 11: an upcoming appointment offers "Add notes" and no old wording', async () => {
    await appointmentsCard(visit({}), true);

    expect(screen.getByText('Add notes')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Add notes'));
    expect(screen.getByText('NOTES BEFOREHAND')).toBeOnTheScreen();
    expect(screen.queryByText(OLD_APPOINTMENT_WORDS)).toBeNull();
  });

  it('criterion 11: a past appointment without a summary says "Not filled in yet" and "Add outcome"', async () => {
    await appointmentsCard(visit({}), false);

    for (const text of [
      'Not filled in yet',
      'Add outcome',
      '0/1 filled in',
      'Attended',
      'Cancelled',
      'Missed',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByText('Add outcome'));
    expect(screen.getByText('SUMMARY AND NOTES')).toBeOnTheScreen();
    expect(screen.queryByText(OLD_APPOINTMENT_WORDS)).toBeNull();
  });

  it('criterion 11: a past appointment with a summary says "SUMMARY AND NOTES" and "Edit outcome"', async () => {
    await appointmentsCard(
      visit({ visitSummary: 'All well', logged: true }),
      false,
    );

    expect(screen.getByText('SUMMARY AND NOTES')).toBeOnTheScreen();
    expect(screen.getByText('Edit outcome')).toBeOnTheScreen();
    expect(screen.queryByText(OLD_APPOINTMENT_WORDS)).toBeNull();
  });

  it('criterion 11: a marked outcome without a summary says "Edit outcome", as the Appts tab does', async () => {
    await appointmentsCard(visit({ outcome: 'ATTENDED', logged: true }), false);

    expect(screen.getByText('Edit outcome')).toBeOnTheScreen();
    expect(screen.queryByText('Add outcome')).toBeNull();
  });

  it('criterion 19: after an outcome is saved there is no "Next steps" line', async () => {
    await appointmentsCard(
      visit({ outcome: 'ATTENDED', visitSummary: 'All well', logged: true }),
      false,
    );

    expect(screen.getByText('Edit outcome')).toBeOnTheScreen();
    expect(
      screen.queryByText(/next steps|update medications|update routines/i),
    ).toBeNull();
  });
});
