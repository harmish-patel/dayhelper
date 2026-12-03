// The app's look: colours, fonts and radii from the Figma Make design (design/make-v3 theme.css
// and fonts.css). Nothing in ui/ imports app code, so this folder can be lifted into a package.

export const colors = {
  background: '#F4F1EC',
  foreground: '#1A1F2E',
  card: '#FFFFFF',
  primary: '#2D5A6B',
  primaryForeground: '#FFFFFF',
  secondary: '#EAF0EE',
  muted: '#E6E2DA',
  mutedForeground: '#525866',
  accent: '#2E7264',
  destructive: '#C0392B',
  border: 'rgba(26, 31, 46, 0.24)',
  inputBackground: '#EEEAE3',
  backdrop: 'rgba(26, 31, 46, 0.45)',
  // Orange for "needs attention" chips, and soft tints of the colours above for chip and
  // selected-option backgrounds.
  warning: '#9A582C',
  warningTint: 'rgba(232, 168, 124, 0.2)',
  primaryTint: 'rgba(45, 90, 107, 0.1)',
  accentTint: 'rgba(46, 114, 100, 0.1)',
  destructiveTint: 'rgba(192, 57, 43, 0.1)',
  mutedTint: 'rgba(230, 226, 218, 0.35)',
} as const;

// Loaded by useAppFonts (ui/fonts.ts); the keys are the registered font family names.
export const fonts = {
  serif: 'LibreBaskerville_400Regular',
  serifBold: 'LibreBaskerville_700Bold',
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemiBold: 'Inter_600SemiBold',
  mono: 'DMMono_400Regular',
  monoMedium: 'DMMono_500Medium',
} as const;

export const radii = {
  sm: 4,
  md: 6,
  lg: 8,
  xl: 12,
  card: 16,
  sheet: 20,
} as const;

// Small monospace capitals used for labels such as "SCHEDULED TIMES".
export const labelText = {
  fontFamily: fonts.mono,
  fontSize: 11,
  letterSpacing: 1.2,
  textTransform: 'uppercase',
  color: colors.mutedForeground,
} as const;
