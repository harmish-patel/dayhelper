import { StyleSheet, useWindowDimensions } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AlsfrsCheckinSheet from '../../features/alsfrs/AlsfrsCheckinSheet';
import JournalReflection from '../../features/journal/JournalReflection';
import MedicationSheet, {
  type EditableMedication,
} from '../../features/medications/MedicationSheet';

// Issue #138, QA round 3 (iOS, Accessibility XXXL, iPhone SE): typing in a long Instructions note left the
// field under the keyboard with the sheet back at Prescriber. The cause: the edit sheet's summary line
// appears at the top on the first change, about 420 pt tall at that size, and pushed the field down. Layout
// cannot be measured in Jest, so these tests pin the props the fix depends on; QA checks the Simulator.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));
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
jest.mock('../../features/alsfrs/hooks/useAlsfrsVisits', () => ({
  useAlsfrsVisits: () => ({ visits: [], loading: false }),
}));
jest.mock('../../features/alsfrs/hooks/useCreateFunctionalAssessment', () => ({
  useCreateFunctionalAssessment: () => ({ create: jest.fn(), saving: false }),
}));
jest.mock('../../features/alsfrs/hooks/useUpdateFunctionalAssessment', () => ({
  useUpdateFunctionalAssessment: () => ({ update: jest.fn(), saving: false }),
}));
jest.mock('../../features/alsfrs/hooks/useDeleteFunctionalAssessment', () => ({
  useDeleteFunctionalAssessment: () => ({ remove: jest.fn(), removing: false }),
}));

const mockDims = useWindowDimensions as unknown as jest.Mock;
const METRICS = {
  frame: { x: 0, y: 0, width: 375, height: 667 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
// The font scale iOS reports at Accessibility XXXL.
const AX5 = 3.571;

function setScale(fontScale: number) {
  mockDims.mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
}

function style(node: { props: Record<string, unknown> }) {
  return StyleSheet.flatten(node.props.style as never) as Record<
    string,
    unknown
  >;
}

// The nearest ancestor that is a native view (the rendered tree also holds the components).
function hostParent(node: { parent: unknown }) {
  let parent = node.parent as {
    type: unknown;
    parent: unknown;
    props: Record<string, unknown>;
  } | null;
  while (parent && typeof parent.type !== 'string') {
    parent = parent.parent as typeof parent;
  }
  return parent;
}

const RILUZOLE = {
  __typename: 'Medication',
  id: 'm1',
  name: 'Riluzole',
  category: 'DISEASE_MODIFYING',
  dosage: '50 mg',
  frequencyLabel: 'Twice daily',
  scheduleTimes: ['08:00', '20:00'],
  startDate: '2026-01-05',
  instructions:
    'Take 1 hour before or 2 hours after meals. Swallow whole with water. Liver blood tests every month for the first three months.',
  refillDate: '2026-12-24',
  prescriber: 'Dr. Osei-Bonsu',
} as unknown as EditableMedication;

async function renderEditMedication() {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <MedicationSheet visible onClose={jest.fn()} medication={RILUZOLE} />
    </SafeAreaProvider>,
  );
  return screen.getByDisplayValue(RILUZOLE.instructions as string);
}

describe('iOS large text, QA round 3 (issue #138)', () => {
  it('criterion 4: at the largest text the sheet keeps what is in view when content appears above it (the summary line)', async () => {
    setScale(AX5);
    await renderEditMedication();
    expect(
      screen.getByTestId('sheet-body').props.maintainVisibleContentPosition,
    ).toEqual({ minIndexForVisible: 0 });
  });

  it('criterion 4: the form fields are direct children of the scroll content, so the field in view is what stays put', async () => {
    setScale(AX5);
    const field = await renderEditMedication();
    const content = hostParent(field);
    // No wrapping View between the field and the scroll content: the content's parent is the sheet body.
    expect(hostParent(content as never)).toBe(screen.getByTestId('sheet-body'));
    // The summary line above the fields is a sibling in the same content, not part of a block.
    expect(hostParent(screen.getByTestId('start-line'))).toBe(content);
  });

  it('criterion 4: Instructions keeps its large-text height while typed in, so the sheet does not shrink under the keyboard', async () => {
    setScale(AX5);
    const field = await renderEditMedication();
    expect(style(field).maxHeight).toBe(360);
    await fireEvent(field, 'focus');
    expect(style(field).maxHeight).toBe(360);
    await fireEvent.changeText(field, `${RILUZOLE.instructions} Store cool.`);
    expect(style(field).maxHeight).toBe(360);
  });

  it('criterion 4: at the normal text size the sheet is as before (no kept position, 160 cap)', async () => {
    setScale(1);
    const field = await renderEditMedication();
    expect(
      screen.getByTestId('sheet-body').props.maintainVisibleContentPosition,
    ).toBeUndefined();
    expect(style(field).maxHeight).toBe(160);
  });

  it('other finding: at the largest text the Update scores weight field takes its own line, so "128.5" is not cut to "1..."', async () => {
    setScale(AX5);
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <AlsfrsCheckinSheet visible onClose={jest.fn()} />
      </SafeAreaProvider>,
    );
    expect(style(screen.getByLabelText('Weight in pounds')).flexBasis).toBe(
      '100%',
    );
  });

  it('other finding: at the normal text size the weight field stays between "- 1 lb" and "+ 1 lb"', async () => {
    setScale(1);
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <AlsfrsCheckinSheet visible onClose={jest.fn()} />
      </SafeAreaProvider>,
    );
    expect(
      style(screen.getByLabelText('Weight in pounds')).flexBasis,
    ).toBeUndefined();
  });

  it('other finding: at the largest text the saved reflection card keeps little side padding, so "REFLECTION" fits an iPhone SE whole', async () => {
    setScale(AX5);
    await render(
      <JournalReflection
        date="2026-12-01"
        isToday
        entry={{
          overallFeeling: 'GOOD',
          energyLevel: 4,
          notes: 'A calm day.',
          symptoms: [],
          topics: [],
        }}
        onSave={jest.fn()}
      />,
    );
    // kicker -> header text -> header row -> card
    const card = hostParent(
      hostParent(
        hostParent(screen.getByText('WRITTEN REFLECTION')) as never,
      ) as never,
    );
    expect(style(card as never).paddingHorizontal).toBe(4);
  });

  it("review round 4: at the largest text the saved card's symptom and topic rows reach only through its 4 pt padding and 1 pt border, so the chips stay inside the card", async () => {
    setScale(AX5);
    await render(
      <JournalReflection
        date="2026-12-01"
        isToday
        entry={{
          overallFeeling: 'GOOD',
          energyLevel: 4,
          notes: 'A calm day.',
          symptoms: ['Fatigue'],
          topics: ['Family'],
        }}
        onSave={jest.fn()}
      />,
    );
    const card = hostParent(
      hostParent(
        hostParent(screen.getByText('WRITTEN REFLECTION')) as never,
      ) as never,
    );
    const cardStyle = style(card as never);
    const reach = -(
      (cardStyle.paddingHorizontal as number) +
      (cardStyle.borderWidth as number)
    );
    expect(reach).toBe(-5);
    // text -> chip -> row
    const symptomRow = hostParent(
      hostParent(screen.getByText('Fatigue')) as never,
    );
    const topicRow = hostParent(
      hostParent(screen.getByText('#Family')) as never,
    );
    expect(style(symptomRow as never).marginHorizontal).toBe(reach);
    expect(style(topicRow as never).marginHorizontal).toBe(reach);
  });
});
