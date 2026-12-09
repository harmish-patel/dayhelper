// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  weightSummary,
  type WeightedEntry,
} from '@alsli-lite/shared/dist/alsfrs/weight';

// The Profile card's weight line, e.g. "weight: 129.5 lbs (-12 lbs since first entry)". Null when no
// entry has a weight. The shared rule works out current and change; a zero change is left out.
export function weightLine(entries: readonly WeightedEntry[]): string | null {
  const { currentLbs, changeFromBaselineLbs } = weightSummary(entries);
  if (currentLbs === null) return null;
  const base = `weight: ${currentLbs} lbs`;
  if (!changeFromBaselineLbs) return base;
  const sign = changeFromBaselineLbs > 0 ? '+' : '';
  return `${base} (${sign}${changeFromBaselineLbs} lbs since first entry)`;
}
