import { dayDots } from './dayDots';

const base = {
  today: '2026-11-28',
  hasAppointment: false,
  hasRoutine: false,
  selected: false,
  loaded: true,
};
const keys = (dots: { key: string }[]) => dots.map((d) => d.key);

describe('dayDots', () => {
  it('criterion 1: a day with all three shows feeling, appointment, routine in order', () => {
    const dots = dayDots({
      ...base,
      date: '2026-11-27',
      feelingColor: '#2f7a5c',
      hasAppointment: true,
      hasRoutine: true,
    });
    expect(keys(dots)).toEqual(['feeling', 'appointment', 'routine']);
    expect(dots[0]?.color).toBe('#2f7a5c');
  });

  it('criterion 2: no feeling dot when there is no reflection', () => {
    const dots = dayDots({
      ...base,
      date: '2026-11-30',
      hasAppointment: true,
      hasRoutine: true,
    });
    expect(keys(dots)).toEqual(['appointment', 'routine']);
  });

  it('criterion 4: a past day with nothing shows one grey dot', () => {
    expect(keys(dayDots({ ...base, date: '2026-09-01' }))).toEqual(['none']);
  });

  it('today with nothing counts as past and shows the grey dot', () => {
    expect(keys(dayDots({ ...base, date: '2026-11-28' }))).toEqual(['none']);
  });

  it('while the strip has not loaded no day shows a dot', () => {
    expect(dayDots({ ...base, date: '2026-09-01', loaded: false })).toEqual([]);
  });

  it('a future day with nothing shows no dot', () => {
    expect(dayDots({ ...base, date: '2026-11-29' })).toEqual([]);
  });

  it('criterion 5: the selected day shows the same dots in light colours', () => {
    const args = {
      ...base,
      date: '2026-11-27',
      feelingColor: '#2f7a5c',
      hasAppointment: true,
      hasRoutine: true,
    };
    const normal = dayDots(args);
    const selected = dayDots({ ...args, selected: true });
    expect(keys(selected)).toEqual(keys(normal));
    for (const dot of selected) expect(dot.color).toMatch(/^rgba\(255,255,255/);
  });
});
