import { InvalidInputError } from '../date/today';
import { planMedicationEdit } from '../occurrence/occurrencePlan';
import { summarizeDosePlan } from '../occurrence/planSummary';
import {
  assertMedicationLabels,
  planMedicationSave,
  type MedicationSaveInput,
} from './planSave';

const now = new Date('2026-12-05T12:00:00Z');
const today = '2026-12-05';

const input: MedicationSaveInput = {
  name: 'Fish Oil',
  prescriber: 'Dr. Lee',
  refillDate: null,
  frequencyLabel: 'Twice daily',
  instructions: 'With food',
  scheduleTimes: ['08:00', '20:00'],
  startDate: today,
};

const medication = {
  startDate: '2026-11-20',
  endDate: null,
  generatedThrough: '2027-12-05',
};

function dose(
  id: string,
  date: string,
  timeOfDay: string,
  takenAt: string | null = null,
) {
  return {
    id,
    date,
    timeOfDay,
    instructions: 'With food',
    takenAt,
  };
}

const rows = [
  dose('before', '2026-12-04', '08:00', '2026-12-04T08:05:00Z'),
  dose('t8', today, '08:00', '2026-12-05T08:05:00Z'),
  dose('t20', today, '20:00'),
  dose('a8', '2026-12-06', '08:00'),
  dose('a20', '2026-12-06', '20:00'),
];

describe('planMedicationSave', () => {
  it('trims the text and stores an empty optional text as null', () => {
    const { template } = planMedicationSave({
      input: {
        ...input,
        name: '  Fish Oil ',
        frequencyLabel: ' Twice daily\t',
        prescriber: '   ',
        instructions: '',
      },
      stored: null,
      today,
      now,
    });
    expect(template.name).toBe('Fish Oil');
    expect(template.frequencyLabel).toBe('Twice daily');
    expect(template.prescriber).toBeNull();
    expect(template.instructions).toBeNull();
  });

  it('criterion 3: an empty schedule is planned as null, not as a stand-in text', () => {
    const { template } = planMedicationSave({
      input: { ...input, frequencyLabel: null },
      stored: null,
      today,
      now,
    });
    expect(template.frequencyLabel).toBeNull();
  });

  it('refuses a blank name, a tab-only name and no times', () => {
    for (const name of ['', '   ', '\t\t']) {
      expect(() =>
        planMedicationSave({
          input: { ...input, name },
          stored: null,
          today,
          now,
        }),
      ).toThrow(new InvalidInputError('The name must not be blank.'));
    }
    expect(() =>
      planMedicationSave({
        input: { ...input, frequencyLabel: ' ' },
        stored: null,
        today,
        now,
      }),
    ).toThrow('The schedule must not be blank.');
    expect(() =>
      planMedicationSave({
        input: { ...input, scheduleTimes: [] },
        stored: null,
        today,
        now,
      }),
    ).toThrow(
      new InvalidInputError(
        'A medication needs at least one time, each HH:MM and different.',
      ),
    );
  });

  it('refuses a missing text field as InvalidInputError and checks today first', () => {
    const bad = {
      ...input,
      frequencyLabel: undefined,
    } as unknown as MedicationSaveInput;
    expect(() =>
      planMedicationSave({ input: bad, stored: null, today, now }),
    ).toThrow(new InvalidInputError('The frequencyLabel must be text.'));
    expect(() =>
      planMedicationSave({
        input: bad,
        stored: null,
        today: '1999-01-01',
        now,
      }),
    ).toThrow(InvalidInputError);
    expect(() =>
      planMedicationSave({
        input: { ...input, name: null } as never,
        stored: null,
        today,
        now,
      }),
    ).toThrow(InvalidInputError);
    expect(() => assertMedicationLabels({ ...input, name: ' ' })).toThrow(
      'The name must not be blank.',
    );
    expect(() =>
      assertMedicationLabels({ ...input, frequencyLabel: '\t' }),
    ).toThrow('The schedule must not be blank.');
    expect(() => assertMedicationLabels(input)).not.toThrow();
  });

  it('refuses a start date over 365 days back for an add and a changed edit', () => {
    const old = { ...input, startDate: '2025-12-04' };
    const message = 'The start date can be at most one year before today.';
    expect(() =>
      planMedicationSave({ input: old, stored: null, today, now }),
    ).toThrow(message);
    expect(() =>
      planMedicationSave({
        input: old,
        stored: { medication, rows: [] },
        today,
        now,
      }),
    ).toThrow(message);
    expect(() =>
      planMedicationSave({
        input: { ...input, startDate: '2025-12-05' },
        stored: null,
        today,
        now,
      }),
    ).not.toThrow();
  });

  it('skips the start-date check when an edit leaves the start unchanged', () => {
    const old = {
      startDate: '2025-01-01',
      endDate: null,
      generatedThrough: '2027-12-05',
    };
    const { plan } = planMedicationSave({
      input: { ...input, startDate: '2025-01-01' },
      stored: { medication: old, rows: [] },
      today,
      now,
    });
    expect(plan.startDate).toBe('2025-01-01');
  });

  it('an edit of the times lists the replaced doses, only from today on', () => {
    const { plan } = planMedicationSave({
      input: {
        ...input,
        startDate: medication.startDate,
        scheduleTimes: ['09:00', '20:00'],
      },
      stored: { medication, rows },
      today,
      now,
    });
    // Same rows as the existing planner gets when it is handed only today and later.
    expect(plan.delete.map((row) => row.id).sort()).toEqual(['a8']);
    expect(plan.keep.map((row) => row.id)).toEqual(
      expect.arrayContaining(['t8', 't20', 'a20']),
    );
    expect(plan.insert.map((row) => `${row.date} ${row.timeOfDay}`)).toContain(
      '2026-12-06 09:00',
    );
    expect(plan.delete.map((row) => row.id)).not.toContain('before');
    expect(plan.keep.map((row) => row.id)).not.toContain('before');
  });

  it('the plan equals the existing edit planner on the rows from today on', () => {
    const edited = {
      ...input,
      startDate: medication.startDate,
      scheduleTimes: ['09:00', '20:00'],
    };
    const { plan } = planMedicationSave({
      input: edited,
      stored: { medication, rows },
      today,
      now,
    });
    expect(plan).toEqual(
      planMedicationEdit({
        today,
        stored: medication,
        regimen: {
          startDate: edited.startDate,
          times: edited.scheduleTimes,
          instructions: 'With food',
        },
        rows: rows.filter((row) => row.date >= today),
      }),
    );
  });

  it('the preview summary equals the plan', () => {
    const { plan } = planMedicationSave({
      input: {
        ...input,
        startDate: medication.startDate,
        scheduleTimes: ['09:00', '20:00'],
      },
      stored: { medication, rows },
      today,
      now,
    });
    const summary = summarizeDosePlan(plan);
    const deletedToday = plan.delete.filter((row) => row.date === today).length;
    const insertedToday = plan.insert.filter(
      (row) => row.date === today,
    ).length;
    expect(
      summary.today.filter((dose) => dose.change === 'removed'),
    ).toHaveLength(deletedToday);
    expect(
      summary.today.filter((dose) => dose.change === 'added'),
    ).toHaveLength(insertedToday);
    expect(summary.firstChangedDate).toBe(
      [...plan.delete, ...plan.insert].map((row) => row.date).sort()[0] ?? null,
    );
  });

  it('refuses an implausible today before anything else', () => {
    expect(() =>
      planMedicationSave({
        input: { ...input, name: '' },
        stored: null,
        today: '2020-01-01',
        now,
      }),
    ).toThrow("Today's date is not a valid current date.");
  });

  it('an add plans today and the horizon', () => {
    const { plan } = planMedicationSave({ input, stored: null, today, now });
    expect(plan.insert.filter((row) => row.date === today)).toHaveLength(2);
    expect(plan.delete).toEqual([]);
  });
});
