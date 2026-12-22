import { StyleSheet, Text, TextInput, useWindowDimensions } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppHeader from './AppHeader';
import JournalReflection from '../../features/journal/JournalReflection';
import BottomSheet, { SheetButton } from './BottomSheet';
import CareTasksCard, {
  type CareSession,
} from '../../features/journal/CareTasksCard';
import JournalAppointmentsCard, {
  type JournalVisit,
} from '../../features/journal/JournalAppointmentsCard';
import MedicationNoteEditor from '../../features/journal/MedicationNoteEditor';
import AlsfrsLog, { type LogEntry } from '../../features/alsfrs/AlsfrsLog';

// At the largest text size the sheet header and footer filled the whole screen and the
// header back link broke mid-word.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockDims = useWindowDimensions as unknown as jest.Mock;
const METRICS = {
  frame: { x: 0, y: 0, width: 375, height: 667 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function setScale(fontScale: number) {
  mockDims.mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
}

async function renderSheet() {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <BottomSheet
        visible
        onClose={jest.fn()}
        eyebrow="CARE CALENDAR"
        title="New appointment"
        footer={<SheetButton label="Save appointment" onPress={jest.fn()} />}
      >
        <Text>Body</Text>
      </BottomSheet>
    </SafeAreaProvider>,
  );
}

describe('large text layouts (issue #117)', () => {
  it('criterion 1: at the largest text the sheet header and footer scroll with the body', async () => {
    setScale(3);
    await renderSheet();
    const body = screen.getByTestId('sheet-body');
    expect(body).toHaveTextContent(/New appointment/);
    expect(body).toHaveTextContent(/Save appointment/);
    const footer = screen.getByTestId('sheet-footer');
    expect(StyleSheet.flatten(footer.props.style).flexDirection).toBe('column');
  });

  it('criterion 1: at the normal text size the header and footer stay pinned outside the scroll', async () => {
    setScale(1);
    await renderSheet();
    const body = screen.getByTestId('sheet-body');
    expect(body).not.toHaveTextContent(/New appointment/);
    expect(body).not.toHaveTextContent(/Save appointment/);
  });

  it('criterion 1: the header back link gets its own line at the largest text', async () => {
    setScale(3);
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <AppHeader initials="MC" backLabel="Journal" onBack={jest.fn()} />
      </SafeAreaProvider>,
    );
    const back = screen.getByTestId('header-back-button');
    const left = back.parent!;
    expect(StyleSheet.flatten(left.props.style).flexDirection).toBe('column');
  });

  it('criterion 1: at the largest text the Close button stays pinned outside the scrolling body', async () => {
    setScale(3);
    await renderSheet();
    const close = screen.getByLabelText('Close');
    let node = close.parent;
    while (node && node !== screen.getByTestId('sheet-body'))
      node = node.parent;
    expect(node).toBeNull();
  });

  it('criterion 2: at the largest text the feeling buttons stack and do not stretch, the energy buttons wrap', async () => {
    setScale(3);
    await render(
      <JournalReflection
        date="2026-12-01"
        isToday
        entry={null}
        onSave={jest.fn()}
      />,
    );
    const feeling = screen.getByRole('button', { name: 'Good Day' });
    expect(StyleSheet.flatten(feeling.parent!.props.style).flexDirection).toBe(
      'column',
    );
    expect(StyleSheet.flatten(feeling.props.style).flex).toBe(0);
    const energy = screen.getByLabelText('Energy level 1');
    expect(StyleSheet.flatten(energy.parent!.props.style).flexWrap).toBe(
      'wrap',
    );
  });

  it('criterion 2: at the normal text size the energy buttons share one row without wrapping', async () => {
    setScale(1);
    await render(
      <JournalReflection
        date="2026-12-01"
        isToday
        entry={null}
        onSave={jest.fn()}
      />,
    );
    const energy = screen.getByLabelText('Energy level 5');
    expect(
      StyleSheet.flatten(energy.parent!.props.style).flexWrap,
    ).toBeUndefined();
    expect(StyleSheet.flatten(energy.props.style).minWidth).not.toBe(56);
  });

  // Guards a fault seen on a phone: the routine name was squeezed next to its note button and broke mid-word.
  const SESSION: CareSession = {
    id: 's1',
    date: '2026-12-07',
    timeOfDay: '09:00',
    durationMinutes: 10,
    note: null,
    done: false,
    routine: {
      id: 'r1',
      title: 'Diaphragmatic breathing',
      category: 'BREATHING',
    },
  };

  async function renderCareTasks() {
    await render(
      <CareTasksCard
        sessions={[SESSION]}
        isFuture={false}
        isPast={false}
        onToggle={jest.fn()}
        onSaveNote={jest.fn()}
        onManageRoutines={jest.fn()}
      />,
    );
    return screen.getByLabelText('Add note for Diaphragmatic breathing');
  }

  it('criterion 1: at the largest text a care task title gets the row width below its circle and note button', async () => {
    setScale(3);
    const button = await renderCareTasks();
    const circle = screen.getByLabelText(
      'Mark Diaphragmatic breathing complete',
    );
    // The circle and the note button share the top line ...
    expect(button.parent).toBe(circle.parent);
    // ... and the title is not on it.
    const title = screen.getByText('Diaphragmatic breathing');
    let node = title.parent;
    while (node && node !== button.parent) node = node.parent;
    expect(node).toBeNull();
  });

  it('criterion 1: at the normal text size the note button stays beside the title', async () => {
    setScale(1);
    const button = await renderCareTasks();
    expect(StyleSheet.flatten(button.parent!.props.style).flexDirection).toBe(
      'row',
    );
  });

  // Guards a fault seen on a phone: the appointment title was laid out one letter per line next to its time.
  it('criterion 1: at the largest text a Journal visit puts its time under the title', async () => {
    setScale(3);
    const visit = {
      __typename: 'AppointmentOccurrence',
      id: 'v1',
      providerName: 'Elena Rostova, RD',
      timeOfDay: '11:30',
      outcome: null,
      visitSummary: null,
      logged: false,
      prepNotes: null,
      appointment: {
        __typename: 'Appointment',
        id: 'a1',
        title: 'Nutrition & Swallowing Check-in',
        notes: null,
      },
    } as unknown as JournalVisit;
    await render(
      <JournalAppointmentsCard
        visits={[visit]}
        summary={{ logged: 0, scheduled: 1 }}
        isFuture={false}
        isToday
        onLog={jest.fn()}
        onSavePrep={jest.fn()}
        onManageAppointments={jest.fn()}
        onUpdateMedications={jest.fn()}
        onUpdateRoutines={jest.fn()}
        onUpdateAlsfrs={jest.fn()}
      />,
    );
    const title = screen.getByText('Nutrition & Swallowing Check-in');
    // title -> chip row -> title block -> visit header
    const header = title.parent!.parent!.parent!;
    expect(StyleSheet.flatten(header.props.style).flexDirection).toBe('column');
  });

  // Guards a fault seen on a phone: the visit label ended in "…" and the score overlapped the CURRENT tag.
  const ENTRY: LogEntry = {
    id: 'f1',
    assessmentDate: '2026-11-11',
    bulbar: 6,
    fineMotor: 5,
    grossMotor: 6,
    respiratory: 5,
    total: 22,
    visitLabel: 'Multidisciplinary Clinic · Dr. Amara Osei-Bonsu',
  };

  it('criterion 1: at the largest text the ALSFRS-R log shows the whole visit label and stacks the score', async () => {
    setScale(3);
    await render(<AlsfrsLog assessments={[ENTRY]} onEdit={jest.fn()} />);
    const label = screen.getByText(ENTRY.visitLabel);
    expect(label.props.numberOfLines).toBeUndefined();
    const entry = label.parent!.parent!;
    expect(StyleSheet.flatten(entry.props.style).flexDirection).toBe('column');
  });

  it('criterion 1: at the normal text size the ALSFRS-R log keeps the label to one line', async () => {
    setScale(1);
    await render(<AlsfrsLog assessments={[ENTRY]} onEdit={jest.fn()} />);
    expect(screen.getByText(ENTRY.visitLabel).props.numberOfLines).toBe(1);
  });

  // Guards a fault seen on a phone: a field's example text was cut off at large text.
  it('criterion 3: at the largest text a labelled field leaves its example text out', async () => {
    setScale(3);
    await render(
      <MedicationNoteEditor
        note={null}
        onCancel={jest.fn()}
        onSave={jest.fn()}
      />,
    );
    const input = screen.getByDisplayValue('');
    expect(input.props.placeholder).toBeUndefined();
  });

  it('criterion 3: at the normal text size the field shows its example text', async () => {
    setScale(1);
    await render(
      <MedicationNoteEditor
        note={null}
        onCancel={jest.fn()}
        onSave={jest.fn()}
      />,
    );
    expect(screen.getByDisplayValue('').props.placeholder).toBeTruthy();
  });
});
