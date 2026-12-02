import { labelStep, showsLabel } from './chartLabels';

describe('labelStep', () => {
  it('shows every label when each has room', () => {
    expect(labelStep(60, 44)).toBe(1);
  });

  it('skips points until a label fits', () => {
    expect(labelStep(20, 44)).toBe(3);
  });

  it('falls back to every label for a non-positive spacing', () => {
    expect(labelStep(0, 44)).toBe(1);
  });
});

describe('showsLabel', () => {
  it('always labels the newest point and counts back from it', () => {
    const shown = Array.from({ length: 12 }, (_, i) => showsLabel(i, 12, 3));
    expect(shown[11]).toBe(true);
    expect(shown.filter(Boolean)).toHaveLength(4);
    expect(shown[8]).toBe(true);
    expect(shown[10]).toBe(false);
  });
});
