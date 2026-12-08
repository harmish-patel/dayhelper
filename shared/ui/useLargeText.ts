import { useWindowDimensions } from 'react-native';

// From this phone text scale up (iOS Accessibility sizes, Android's largest font scales), layouts
// stop sharing one row between several buttons and let the sheet's header and footer scroll.
export const LARGE_TEXT_SCALE = 1.5;

// Headings are already 16 pt or more, so they stop growing here: at 3x a single word like
// "Appointments" is wider than the screen and would break mid-word. Body text is never capped.
export const HEADING_MAX_SCALE = 1.6;

export default function useLargeText(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
}

// A field's example text ("e.g. Dextromethorphan-quinidine") cannot wrap in a one-line field, and
// at large text it is cut off. Every field that uses this has a visible label above it, so at large
// text the example is left out and the empty field sits under its label.
export function usePlaceholder(): (example: string) => string | undefined {
  const largeText = useLargeText();
  return (example) => (largeText ? undefined : example);
}

// A one-line field cannot wrap what the person typed ("Dr. Amara Osei-Bonsu"), and at large text it is
// cut off with "...". Spread on such a field: at large text it becomes a field that wraps and grows
// with its text. `submitBehavior: 'submit'` (from NEXT_KEY) keeps the Return key moving to the next
// field instead of adding a new line.
export function useWrapInput(): {
  multiline?: boolean;
  scrollEnabled?: boolean;
  submitBehavior?: 'submit';
} {
  const largeText = useLargeText();
  return largeText
    ? { multiline: true, scrollEnabled: false, submitBehavior: 'submit' }
    : {};
}
