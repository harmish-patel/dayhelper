import {
  formFromStored,
  toAppointmentInput,
  type StoredAppointment,
} from './appointmentForm';

const oneOff: StoredAppointment = {
  id: 'a1',
  title: 'Far future',
  providerName: '',
  modality: 'IN_PERSON',
  location: '',
  notes: null,
  date: '2100-12-01',
  timeOfDay: '09:00',
  scheduleFrom: '2100-12-01',
  startDate: '2100-12-01',
  visitsRemaining: null,
  repeat: null,
};

const TODAY = '2026-12-01';

describe('edit a one-off into a series (issue #56)', () => {
  it('a future one-off made daily keeps its date as the first occurrence', () => {
    const form = { ...formFromStored(oneOff), frequency: 'DAILY' as const };
    const input = toAppointmentInput(form, TODAY, {
      stored: oneOff,
      todayLogged: false,
      pickedDate: null,
    });
    expect(input?.scheduleFrom).toBe('2100-12-01');
    expect(input?.repeat?.frequency).toBe('DAILY');
  });

  it('a picked date still wins over the stored date', () => {
    const form = { ...formFromStored(oneOff), frequency: 'DAILY' as const };
    const input = toAppointmentInput(form, TODAY, {
      stored: oneOff,
      todayLogged: false,
      pickedDate: '2100-12-10',
    });
    expect(input?.scheduleFrom).toBe('2100-12-10');
  });

  it('a one-off due today made daily still starts today', () => {
    const stored = { ...oneOff, date: TODAY, scheduleFrom: TODAY };
    const form = { ...formFromStored(stored), frequency: 'DAILY' as const };
    const input = toAppointmentInput(form, TODAY, {
      stored,
      todayLogged: false,
      pickedDate: null,
    });
    expect(input?.scheduleFrom).toBe(TODAY);
  });

  it('a series whose repeat changes still restarts today', () => {
    const series: StoredAppointment = {
      ...oneOff,
      date: '2026-12-04',
      scheduleFrom: '2026-11-06',
      startDate: '2026-11-06',
      repeat: { frequency: 'WEEKLY', interval: 1, weekdays: ['FRIDAY'] },
    };
    const form = { ...formFromStored(series), frequency: 'DAILY' as const };
    const input = toAppointmentInput(form, TODAY, {
      stored: series,
      todayLogged: false,
      pickedDate: null,
    });
    expect(input?.scheduleFrom).toBe(TODAY);
  });
});
