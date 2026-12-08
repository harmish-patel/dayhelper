import { Text, StyleSheet, useWindowDimensions } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import BottomSheet, { SheetButton } from './BottomSheet';
import PrimaryAddButton from './PrimaryAddButton';
import { LABEL_MAX_SCALE, useDatePickerDisplay } from './useLargeText';
import JournalReflection from '../../features/journal/JournalReflection';
import JournalAppointmentsCard, {
  type JournalVisit,
} from '../../features/journal/JournalAppointmentsCard';
import DateOfBirthField from '../../features/profile/DateOfBirthField';
import MedicationSheet, {
  type EditableMedication,
} from '../../features/medications/MedicationSheet';
import PatientProfileSheet from '../../features/profile/PatientProfileSheet';

// Issue #138, QA round 1 (iOS, Accessibility XXXL): what still broke after the first fix. Layout cannot be
// measured in Jest, so these tests pin the props and styles each fix depends on; QA checks the rendered
// screens on the iOS Simulator.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));

// The native picker cannot run in Jest: the stand-in shows its display mode and "picks" a date on press.
jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text: RNText } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      display,
      onValueChange,
    }: {
      display: string;
      onValueChange: (e: unknown, d: Date) => void;
    }) => (
      <Pressable onPress={() => onValueChange({}, new Date(1958, 2, 14, 12))}>
        <RNText>{`picker:${display}`}</RNText>
      </Pressable>
    ),
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

// The sheets' data hooks are not what these tests are about: they are stand-ins that do nothing.
jest.mock('../../features/medications/hooks/useCreateMedication', () => ({
  useCreateMedication: () => ({ createMedication: jest.fn(), saving: false }),
}));
jest.mock('../../features/medications/hooks/useUpdateMedication', () => ({
  useUpdateMedication: () => ({ updateMedication: jest.fn(), saving: false }),
}));
jest.mock('../../features/medications/hooks/useStopMedication', () => ({
  useStopMedication: () => ({ stopMedication: jest.fn(), stopping: false }),
}));
jest.mock('../../features/medications/hooks/usePhysicianName', () => ({
  usePhysicianName: () => null,
}));
jest.mock(
  '../../features/medications/hooks/usePreviewMedicationChange',
  () => ({
    usePreviewMedicationChange: () => ({
      preview: null,
      error: null,
      pending: false,
    }),
  }),
);
jest.mock('../../features/profile/hooks/useSavePatientProfile', () => ({
  useSavePatientProfile: () => ({ save: jest.fn(), saving: false }),
}));

const mockDims = useWindowDimensions as unknown as jest.Mock;
const METRICS = {
  frame: { x: 0, y: 0, width: 375, height: 667 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
// The font scale the iOS Simulator reports at Accessibility XXXL.
const XXXL = 3.5;

function setScale(fontScale: number) {
  mockDims.mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
}

// A rendered node's style as one plain object.
function style(node: { props: Record<string, unknown> }) {
  return StyleSheet.flatten(node.props.style as never) as Record<
    string,
    unknown
  >;
}

const BACLOFEN = {
  __typename: 'Medication',
  id: 'm3',
  name: 'Baclofen',
  category: 'SYMPTOM_MANAGEMENT',
  dosage: '10 mg',
  frequencyLabel: 'Three times daily',
  scheduleTimes: ['07:00', '13:00', '19:00'],
  startDate: '2026-01-05',
  instructions: 'Take 1 hour before or 2 hours after meals.',
  refillDate: '2026-12-22',
  prescriber: 'Dr. Osei-Bonsu',
} as unknown as EditableMedication;

async function renderEditMedication() {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <MedicationSheet visible onClose={jest.fn()} medication={BACLOFEN} />
    </SafeAreaProvider>,
  );
}

describe('iOS large text, QA round 1 (issue #138)', () => {
  it('criterion 1: at the largest text the Add button has no side padding, so "appointment" gets the whole width', async () => {
    setScale(XXXL);
    await render(
      <PrimaryAddButton label="Add appointment" onPress={jest.fn()} />,
    );
    const button = screen.getByRole('button', { name: 'Add appointment' });
    expect(style(button).paddingHorizontal).toBe(0);
    expect(style(button).flexDirection).toBe('column');
  });

  it('criterion 1: at the largest text a sheet button has no side padding and the footer keeps little', async () => {
    setScale(XXXL);
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <BottomSheet
          visible
          onClose={jest.fn()}
          eyebrow="CARE CALENDAR"
          title="New appointment"
          footer={
            <SheetButton
              label="Save appointment"
              variant="primary"
              onPress={jest.fn()}
            />
          }
        >
          <Text>Body</Text>
        </BottomSheet>
      </SafeAreaProvider>,
    );
    const button = screen.getByRole('button', { name: 'Save appointment' });
    expect(style(button).paddingHorizontal).toBe(0);
    expect(style(screen.getByTestId('sheet-footer')).paddingHorizontal).toBe(
      12,
    );
  });

  it('criterion 1: at the largest text the Discontinue button puts its trash icon above the word', async () => {
    setScale(XXXL);
    await renderEditMedication();
    const word = screen.getByText('Discontinue');
    // label -> icon and label row
    expect(style(word.parent!).flexDirection).toBe('column');
  });

  it('criterion 1: at the normal text size the Discontinue button keeps its icon beside the word', async () => {
    setScale(1);
    await renderEditMedication();
    expect(style(screen.getByText('Discontinue').parent!).flexDirection).toBe(
      'row',
    );
  });

  it('criterion 4: at the largest text the edit sheet footer stacks without wrapping, so Save changes is not pushed into a second column', async () => {
    setScale(XXXL);
    await renderEditMedication();
    const footer = style(screen.getByTestId('sheet-footer'));
    expect(footer.flexDirection).toBe('column');
    expect(footer.flexWrap).toBe('nowrap');
    expect(
      screen.getByRole('button', { name: 'Save changes' }),
    ).toBeOnTheScreen();
  });

  it('criterion 2: at the largest text the Instructions field may grow past 160, so the whole note shows', async () => {
    setScale(XXXL);
    await renderEditMedication();
    const field = screen.getByDisplayValue(
      'Take 1 hour before or 2 hours after meals.',
    );
    expect(style(field).maxHeight).toBeGreaterThanOrEqual(360);
  });

  it('criterion 2: at the normal text size the Instructions field keeps its 160 cap', async () => {
    setScale(1);
    await renderEditMedication();
    const field = screen.getByDisplayValue(
      'Take 1 hour before or 2 hours after meals.',
    );
    expect(style(field).maxHeight).toBe(160);
  });

  it('criterion 2: at the largest text Edit profile\'s Full name wraps instead of ending in "..."', async () => {
    setScale(XXXL);
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PatientProfileSheet
          visible
          onClose={jest.fn()}
          patient={{
            name: 'Margaret Chen',
            dateOfBirth: '1958-03-14',
            diagnosisYearMonth: null,
            underEvaluation: false,
            physicianName: null,
            careCenterName: null,
            physicianPhone: null,
            carePartnerName: null,
            carePartnerRelation: null,
          }}
        />
      </SafeAreaProvider>,
    );
    const name = screen.getByLabelText('Full name');
    expect(name.props.multiline).toBe(true);
    expect(name.props.submitBehavior).toBe('submit');
    // A pasted line break becomes a space, so the saved name never holds one.
    await fireEvent.changeText(name, 'Margaret\nChen');
    expect(screen.getByLabelText('Full name').props.value).toBe(
      'Margaret Chen',
    );
  });

  it('criterion 4: at the largest text a date is picked on wheels, which stay open until "Close date picker"', async () => {
    setScale(XXXL);
    await render(
      <DateOfBirthField initial={null} now={new Date()} onChange={jest.fn()} />,
    );
    await fireEvent.press(screen.getByLabelText('Open date of birth calendar'));
    expect(screen.getByText('picker:spinner')).toBeOnTheScreen();
    // A wheel turn reports a value: the picker must not vanish under it.
    await fireEvent.press(screen.getByText('picker:spinner'));
    expect(screen.getByText('picker:spinner')).toBeOnTheScreen();
    expect(screen.getByLabelText('Date of birth year').props.value).toBe(
      '1958',
    );
    await fireEvent.press(screen.getByText('Close date picker'));
    expect(screen.queryByText('picker:spinner')).toBeNull();
  });

  it('criterion 4: at the normal text size the date picker is the calendar and closes on the pick', async () => {
    setScale(1);
    await render(
      <DateOfBirthField initial={null} now={new Date()} onChange={jest.fn()} />,
    );
    await fireEvent.press(screen.getByLabelText('Open date of birth calendar'));
    expect(screen.queryByText('Close date picker')).toBeNull();
    await fireEvent.press(screen.getByText('picker:inline'));
    expect(screen.queryByText('picker:inline')).toBeNull();
  });

  it('criterion 4: the date display switches to wheels exactly at the large-text scale', async () => {
    function Probe() {
      const { display, closeOnPick } = useDatePickerDisplay();
      return <Text>{`${display}/${closeOnPick}`}</Text>;
    }
    setScale(1.4);
    const view = await render(<Probe />);
    expect(screen.getByText('inline/true')).toBeOnTheScreen();
    setScale(1.5);
    await view.rerender(<Probe />);
    expect(screen.getByText('spinner/false')).toBeOnTheScreen();
  });

  it('criterion 1: at the largest text a symptom chip reaches the card edge, so "Breathlessness" fits whole on its own line', async () => {
    setScale(XXXL);
    await render(
      <JournalReflection
        date="2026-12-01"
        isToday
        entry={null}
        onSave={jest.fn()}
      />,
    );
    const chip = screen.getByRole('button', { name: '+ Breathlessness' });
    // A plain space: the + stays on the first line and the word wraps whole to the next.
    expect(screen.getByText('+ Breathlessness')).toBeOnTheScreen();
    expect(style(chip).paddingHorizontal).toBeLessThanOrEqual(2);
    expect(style(chip.parent!).marginHorizontal).toBe(-17);
  });

  it('other finding: at the largest text a Journal visit reaches into the card padding and its prep note sits under the icon', async () => {
    setScale(XXXL);
    const visit = {
      __typename: 'AppointmentOccurrence',
      id: 'v1',
      providerName: 'Elena Rostova, RD',
      timeOfDay: '11:30',
      outcome: null,
      visitSummary: null,
      logged: false,
      prepNotes: 'Ask about diet modifications',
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
        isFuture
        isToday={false}
        onLog={jest.fn()}
        onSavePrep={jest.fn()}
        onManageAppointments={jest.fn()}
        onUpdateMedications={jest.fn()}
        onUpdateRoutines={jest.fn()}
        onUpdateAlsfrs={jest.fn()}
      />,
    );
    const note = screen.getByText(/Ask about diet modifications/);
    const row = note.parent!;
    expect(style(row).flexDirection).toBe('column');
    const visitView = row.parent!;
    expect(style(visitView).marginHorizontal).toBe(-14);
  });
});

// QA round 2 (issue #138): "appointment" (iPhone SE) and "Breathlessness" (iPhone 17) were still one letter
// too wide, and on the iPhone SE the 360 pt notes field left the caret under the keyboard while typing.
describe('iOS large text, QA round 2 (issue #138)', () => {
  // The font scales iOS reports at its two largest Accessibility sizes.
  const AX5 = 3.571;
  const AX4 = 3.143;

  it('criterion 1: the label cap touches only the largest iOS size and leaves about 10% of room', () => {
    expect(LABEL_MAX_SCALE).toBeGreaterThan(AX4);
    expect(LABEL_MAX_SCALE).toBeLessThanOrEqual(AX5 * 0.9);
  });

  it('criterion 1: the Add button label stops growing at the label cap, so "appointment" fits an iPhone SE with room to spare', async () => {
    setScale(AX5);
    await render(
      <PrimaryAddButton label="Add appointment" onPress={jest.fn()} />,
    );
    expect(
      screen.getByText('Add appointment').props.maxFontSizeMultiplier,
    ).toBe(LABEL_MAX_SCALE);
  });

  it('criterion 1: symptom chip labels stop growing at the label cap, so "Breathlessness" fits an iPhone 17 with room to spare', async () => {
    setScale(AX5);
    await render(
      <JournalReflection
        date="2026-12-01"
        isToday
        entry={null}
        onSave={jest.fn()}
      />,
    );
    expect(
      screen.getByText('+ Breathlessness').props.maxFontSizeMultiplier,
    ).toBe(LABEL_MAX_SCALE);
  });

  it('criterion 2: while Instructions is typed in at the largest text it keeps the 160 cap (caret above the keyboard), and grows again after', async () => {
    setScale(AX5);
    await renderEditMedication();
    const field = screen.getByDisplayValue(
      'Take 1 hour before or 2 hours after meals.',
    );
    expect(style(field).maxHeight).toBeGreaterThanOrEqual(360);
    await fireEvent(field, 'focus');
    expect(style(field).maxHeight).toBe(160);
    await fireEvent(field, 'blur');
    expect(style(field).maxHeight).toBeGreaterThanOrEqual(360);
  });

  it('criterion 2: while the reflection note is typed in at the largest text it keeps the 160 cap', async () => {
    setScale(AX5);
    await render(
      <JournalReflection
        date="2026-12-01"
        isToday
        entry={null}
        onSave={jest.fn()}
      />,
    );
    const field = screen.getByPlaceholderText('Start writing…');
    expect(style(field).maxHeight).toBe(360);
    await fireEvent(field, 'focus');
    expect(style(field).maxHeight).toBe(160);
  });
});
