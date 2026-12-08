import { StyleSheet } from 'react-native';

// Layout for buttons and chips at the largest text sizes (issue #138). Spread these next to a control's
// normal style only when useLargeText() is true; at normal text size nothing changes.
//
// The rule (the PO's ruling on #138): a word is never broken because its container was made narrow. So a
// row of buttons or chips becomes a column and each control takes the full content width, with little
// side padding, and its label may wrap between words. A single word wider than the whole width may still
// break at the edge, never clip.
export const largeTextStyles = StyleSheet.create({
  // The row that held several buttons or chips: one control per line, full width.
  column: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    alignItems: 'stretch',
  },
  // The control itself (the pressable): full width, not sharing a row, small side padding.
  item: {
    flex: 0,
    flexGrow: 0,
    flexShrink: 1,
    alignSelf: 'stretch',
    paddingHorizontal: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // The label inside it: wraps inside the control instead of running past its edge.
  label: { flexShrink: 1, textAlign: 'center' },
  // A multi-line notes field: its 160 cap shows only about two lines at 3x text, hiding the rest behind
  // an inner scroll, so at large text the cap grows (it still scrolls inside itself past this, issue #136).
  // Applied through useLongField(), only while the field is not being typed in.
  longField: { maxHeight: 360 },
});
