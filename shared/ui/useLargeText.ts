import { useWindowDimensions } from 'react-native';

// From this phone text scale up (iOS Accessibility sizes, Android's largest font scales), layouts
// stop sharing one row between several buttons and let the sheet's header and footer scroll.
export const LARGE_TEXT_SCALE = 1.5;

// Headings are already 20 sp or more, so they stop growing here: at 3x a single word like
// "Appointments" is wider than the screen and would break mid-word. Body text is never capped.
export const HEADING_MAX_SCALE = 1.6;

export default function useLargeText(): boolean {
  return useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
}
