import { colors } from './theme';
import { tabBarOptions } from './tabBar';

// Contrast ratio of two #RRGGBB colours (WCAG).
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('darker, higher-contrast colours (#62)', () => {
  it('criterion 1: secondary text is the darker grey #525866', () => {
    expect(colors.mutedForeground).toBe('#525866');
  });

  it('criterion 2: accent is #2E7264 and the selected tab uses it', () => {
    expect(colors.accent).toBe('#2E7264');
    expect(tabBarOptions.tabBarActiveTintColor).toBe(colors.accent);
  });

  it('criterion 3: card borders are 24 percent opaque', () => {
    expect(colors.border).toBe('rgba(26, 31, 46, 0.24)');
  });

  it('criterion 7: secondary text and accent stay readable on the card and page backgrounds', () => {
    for (const bg of [colors.card, colors.background]) {
      expect(contrast(colors.mutedForeground, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.accent, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('criterion 7: text on a tinted chip stays readable (tint composited over the card)', () => {
    // Blend an rgba(r, g, b, a) tint over a #RRGGBB background.
    const over = (tint: string, bg: string) => {
      const [r, g, b, a] = tint.match(/[\d.]+/g)!.map(Number);
      const base = [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16));
      const mix = [r, g, b].map((c, i) =>
        Math.round(c * a + base[i] * (1 - a)),
      );
      return '#' + mix.map((c) => c.toString(16).padStart(2, '0')).join('');
    };
    expect(
      contrast(colors.accent, over(colors.accentTint, colors.card)),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrast(colors.primary, over(colors.primaryTint, colors.card)),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrast(colors.mutedForeground, over(colors.mutedTint, colors.card)),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
