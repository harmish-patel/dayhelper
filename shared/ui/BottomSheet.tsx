import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, labelText, radii } from './theme';
import {
  KeyboardAvoidingView,
  KeyboardAwareScrollView,
  keyboardScrollProps,
  useKeyboardState,
} from './keyboardScroll';
import useLargeText, { HEADING_MAX_SCALE } from './useLargeText';
import useReducedMotion from './useReducedMotion';

type Props = {
  visible: boolean;
  onClose: () => void;
  // Small monospace label above the title, e.g. "CARE CALENDAR".
  eyebrow: string;
  title: string;
  // The form body; scrolls when it is taller than the sheet.
  children: ReactNode;
  // Pinned below the body, e.g. Cancel and Save buttons.
  footer?: ReactNode;
  // Called once the closing animation has finished and the sheet is gone from the screen.
  onDismissed?: () => void;
};

const SLIDE_MS = 250;

// A form sheet that slides up from the bottom over a dimmed backdrop. Tapping the backdrop, the
// X button or the Android back button calls onClose; the caller decides what closing means.
export default function BottomSheet({
  visible,
  onClose,
  eyebrow,
  title,
  children,
  footer,
  onDismissed,
}: Props) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  // At the largest text sizes the header and footer would fill the whole screen and leave no room for
  // the form, so they scroll with the body instead (the footer buttons stay reachable at its end).
  const largeText = useLargeText();
  const { height } = useWindowDimensions();
  // The keyboard's height while it is open, else 0. The sheet is lifted by that much (padding), so it
  // must also shrink by it, and its bottom safe-area inset is not needed while the keyboard covers it.
  const keyboardHeight = useKeyboardState((s) => (s.isVisible ? s.height : 0));
  // The footer sits between the scrolling body and the keyboard, so the library (which keeps the focused
  // field above the keyboard) must also keep it above the footer.
  const [footerHeight, setFooterHeight] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));
  // Stays true while the closing animation runs, so the sheet slides out instead of vanishing.
  const [mounted, setMounted] = useState(visible);
  // Opening: mount in the same render (the documented way to adjust state to a prop), then the
  // effect below runs the slide-in.
  if (visible && !mounted) setMounted(true);

  const onDismissedRef = useRef(onDismissed);
  useEffect(() => {
    onDismissedRef.current = onDismissed;
  });

  useEffect(() => {
    if (visible) {
      Animated.timing(progress, {
        toValue: 1,
        duration: reduceMotion ? 0 : SLIDE_MS,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(progress, {
        toValue: 0,
        duration: reduceMotion ? 0 : SLIDE_MS,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          setMounted(false);
          onDismissedRef.current?.();
        }
      });
    }
  }, [visible, progress, reduceMotion]);

  const closeButton = (
    <Pressable
      onPress={onClose}
      accessibilityRole="button"
      accessibilityLabel="Close"
      style={styles.closeButton}
    >
      <Ionicons name="close" size={24} color={colors.mutedForeground} />
    </Pressable>
  );
  const headerView = (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <Text maxFontSizeMultiplier={HEADING_MAX_SCALE} style={styles.title}>
          {title}
        </Text>
      </View>
      {!largeText && closeButton}
    </View>
  );
  const footerView = footer ? (
    <View
      style={[styles.footer, largeText && styles.footerStacked]}
      testID="sheet-footer"
      onLayout={
        largeText
          ? undefined
          : (e) => setFooterHeight(e.nativeEvent.layout.height)
      }
    >
      {footer}
    </View>
  ) : null;

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      // Makes the Modal's window edge-to-edge like the app's, so the keyboard library can measure the
      // keyboard in it. Do not remove.
      navigationBarTranslucent
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityLabel="Close sheet"
            testID="sheet-backdrop"
          />
        </Animated.View>
        <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap}>
          <Animated.View
            style={[
              styles.sheet,
              {
                maxHeight: Math.min(
                  height * 0.92,
                  height - keyboardHeight - insets.top,
                ),
                paddingBottom: keyboardHeight > 0 ? 0 : insets.bottom,
                transform: [
                  {
                    translateY: progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [height, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            {largeText ? (
              // The Close button stays pinned (the header scrolls away) so the sheet can always be dismissed.
              <View style={styles.pinnedClose}>{closeButton}</View>
            ) : (
              headerView
            )}
            <KeyboardAwareScrollView
              style={styles.body}
              testID="sheet-body"
              contentContainerStyle={largeText ? undefined : styles.bodyContent}
              keyboardShouldPersistTaps={
                keyboardScrollProps.keyboardShouldPersistTaps
              }
              keyboardDismissMode={keyboardScrollProps.keyboardDismissMode}
              bottomOffset={
                keyboardScrollProps.bottomOffset +
                (largeText ? 0 : footerHeight)
              }
            >
              {largeText && headerView}
              {largeText ? (
                <View style={styles.bodyContent}>{children}</View>
              ) : (
                children
              )}
              {largeText && footerView}
            </KeyboardAwareScrollView>
            {!largeText && footerView}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

// Sheet-sized buttons for the footer, so every form sheet looks the same.
export function SheetButton({
  label,
  onPress,
  variant = 'secondary',
  disabled,
  children,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  children?: ReactNode;
}) {
  const primary = variant === 'primary';
  const danger = variant === 'danger';
  // At large text the label takes the button's width (little side padding) and wraps between words
  // instead of breaking a long word such as "appointment" (issue #138).
  const largeText = useLargeText();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        largeText && styles.buttonLarge,
        disabled && styles.buttonDisabled,
      ]}
    >
      {children ?? (
        <View style={[styles.buttonRow, largeText && styles.buttonRowLarge]}>
          {danger ? (
            <Ionicons
              name="trash-outline"
              size={16}
              color={colors.destructive}
            />
          ) : null}
          <Text
            style={[
              styles.buttonText,
              largeText && styles.buttonTextLarge,
              primary && styles.buttonTextPrimary,
              danger && styles.buttonTextDanger,
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.backdrop,
  },
  sheetWrap: { justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerText: { flexShrink: 1 },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -10,
    marginRight: -10,
  },
  pinnedClose: { alignItems: 'flex-end', paddingHorizontal: 20, paddingTop: 8 },
  eyebrow: { ...labelText, color: colors.accent },
  title: {
    fontFamily: fonts.serif,
    fontSize: 22,
    color: colors.foreground,
    marginTop: 2,
  },
  body: { flexGrow: 0, flexShrink: 1 },
  bodyContent: { padding: 20 },
  footer: {
    flexDirection: 'row',
    // Three buttons (Remove, Cancel, Save) do not fit side by side on a narrow phone or at a large
    // text size: the last one drops to a second line instead of running off the screen edge.
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  // At large text every button takes the full width, one under the other, so no label shares a row.
  // No wrap: a wrapping column put "Save changes" in a second, 19 px wide column at the right edge
  // (issue #138). Less side padding, so a long word such as "appointment" fits the button whole.
  footerStacked: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    alignItems: 'stretch',
    paddingHorizontal: 12,
  },
  button: {
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // No side padding at large text: the label gets the button's whole width (issue #138, QA round 1).
  buttonLarge: { paddingHorizontal: 0, paddingVertical: 8 },
  buttonTextLarge: { flexShrink: 1, textAlign: 'center' },
  buttonPrimary: { backgroundColor: colors.primary, flexGrow: 1 },
  buttonSecondary: { backgroundColor: 'transparent' },
  buttonDisabled: { opacity: 0.6 },
  buttonText: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.foreground,
  },
  buttonTextPrimary: { color: colors.primaryForeground },
  buttonTextDanger: { color: colors.destructive },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 6,
  },
  // The trash icon goes above "Discontinue" or "Remove", so the word keeps the button's full width.
  buttonRowLarge: { flexDirection: 'column', gap: 2, alignSelf: 'stretch' },
});
