import { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { largeTextStyles } from './largeTextStyles';

// From this phone text scale up (iOS Accessibility sizes, Android's largest font scales), layouts
// stop sharing one row between several buttons and let the sheet's header and footer scroll.
export const LARGE_TEXT_SCALE = 1.5;

// Headings are already 16 pt or more, so they stop growing here: at 3x a single word like
// "Appointments" is wider than the screen and would break mid-word. Body text is never capped.
export const HEADING_MAX_SCALE = 1.6;

// A button or chip label whose single word is about as wide as the screen at the largest iOS size
// ("appointment" on the Add appointment button of an iPhone SE, "Breathlessness" on a symptom chip of an
// iPhone 17) broke one letter short of fitting (issue #138, QA rounds 1-2). These labels stop growing at
// 3.2x: iOS's largest Accessibility size is about 3.57x and the one below it about 3.14x, so only the
// largest size is affected, and there the word is about 10% narrower (about 30 pt of room to spare
// instead of none). Android's largest font scale (2.0) is unaffected. Body text is never capped.
export const LABEL_MAX_SCALE = 3.2;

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

// A multiline field keeps line breaks that arrive by paste or dictation. Fields that use useWrapInput
// pass what was typed through this, so a value never holds a line break: each one becomes a space.
export function oneLine(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, ' ');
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
  // Read once when the sheet mounts: if the text size changes while a sheet is open, the fields must not
  // remount (the focused field would lose focus and the Next-key chain would break).
  const [largeText] = useState(useLargeText());
  return largeText
    ? { multiline: true, scrollEnabled: false, submitBehavior: 'submit' }
    : {};
}

// iOS's inline calendar does not shrink to the screen: at the largest text sizes its Saturday column and
// next-month arrow run off the right edge (issue #138). There a date is picked on wheels instead, which
// fit, as the time picker's wheels do. Wheels report every turn, so a picker on wheels must stay open
// until its close button is tapped: `closeOnPick` is false then.
export function useDatePickerDisplay(): {
  display: 'inline' | 'spinner';
  closeOnPick: boolean;
} {
  const largeText = useLargeText();
  return largeText
    ? { display: 'spinner', closeOnPick: false }
    : { display: 'inline', closeOnPick: true };
}

// A multi-line notes field shows only about two lines under its 160 cap at the largest text sizes, so
// there the cap grows to 360 and the whole note is visible. But while the field is being typed in, the
// 160 cap from issue #136 is what keeps the caret above the keyboard: on an iPhone SE a 360 pt field is
// about as tall as the room left above the keyboard, and the sheet scrolled back up and left the caret
// under it (issue #138, QA round 2). So the field grows only while it is not focused. Spread `style` last
// in the field's style and pass `onFocus` and `onBlur` to it.
export function useLongField(): {
  style: typeof largeTextStyles.longField | undefined;
  onFocus: () => void;
  onBlur: () => void;
} {
  const largeText = useLargeText();
  const [focused, setFocused] = useState(false);
  return {
    style: largeText && !focused ? largeTextStyles.longField : undefined,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  };
}
