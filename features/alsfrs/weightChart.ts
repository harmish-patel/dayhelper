// What the Profile chart needs to draw weight as a second, dashed line with its own right-hand
// axis. Presentation only (the rules about weights live in @alsli-lite/shared). Null when no
// entry has a weight: the chart then has no weight line, no right axis and no legend entry.

export const WEIGHT_AXIS_SECTIONS = 4;

export type WeightChart = {
  // One item per entry, oldest first, in the same order as the score line. An entry without a
  // weight has no value, so the chart draws no point there and the line skips across the gap.
  data: { value?: number }[];
  // The axis shows `low` at the bottom and `high` at the top, `step` apart.
  low: number;
  high: number;
  step: number;
};

export function buildWeightChart(
  entries: readonly { weightLbs?: number | null }[],
): WeightChart | null {
  const weights = entries
    .map((e) => e.weightLbs)
    .filter((w): w is number => typeof w === 'number');
  if (weights.length === 0) return null;

  // A pound of room under the lightest and over the heaviest weight, on whole-pound labels, with
  // a span that splits evenly into the axis sections.
  const low = Math.floor(Math.min(...weights)) - 1;
  const needed = Math.max(...weights) + 1 - low;
  const step = Math.ceil(needed / WEIGHT_AXIS_SECTIONS);
  const high = low + step * WEIGHT_AXIS_SECTIONS;

  return {
    data: entries.map((e) =>
      typeof e.weightLbs === 'number' ? { value: e.weightLbs } : {},
    ),
    low,
    high,
    step,
  };
}

// The text the tap box adds under the score; null for an entry with no weight.
export function weightBoxText(weightLbs: number | null | undefined) {
  return typeof weightLbs === 'number' ? `Weight ${weightLbs} lbs` : null;
}
