// The app's look: colours, fonts and radii from the Figma Make design (design/make-v2 theme.css
// and fonts.css). Nothing in ui/ imports app code, so this folder can be lifted into a package.

export const colors = {
  background: '#F4F1EC',
  foreground: '#1A1F2E',
  card: '#FFFFFF',
  primary: '#2D5A6B',
  primaryForeground: '#FFFFFF',
  secondary: '#EAF0EE',
  muted: '#E6E2DA',
  mutedForeground: '#6B7280',
  accent: '#4A9B8A',
  destructive: '#C0392B',
  border: 'rgba(26, 31, 46, 0.12)',
  inputBackground: '#EEEAE3',
  backdrop: 'rgba(26, 31, 46, 0.45)',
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
