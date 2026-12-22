import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Modal,
  Platform,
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
  KeyboardAwareScrollView,
  keyboardScrollProps,
  useRemeasureAboveNumberPad,
  type KeyboardAwareScrollViewRef,
} from './keyboardScroll';
import type { FormError } from './useFormError';
import useKeyboardUnderSheet from './useKeyboardUnderSheet';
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
  // Why the last save failed (useFormError). Shown under the header, outside the scroller, so the
  // keyboard and the footer never cover it, and read out by screen readers.
  error?: FormError;
  // Called once the closing animation has finished and the sheet is gone from the screen.
  onDismissed?: () => void;
};

const SLIDE_MS = 250;

// The pinned footer goes up onto the keyboard only when this leaves a field and its label in view.
// The keyboard's height has to be known before it shows, or the footer would change its place in the
// tree under the person's finger: these are the iPhone keyboards' heights (with the number pad's
// "Done" bar), with and without a home indicator.
const KEYBOARD_HEIGHT = { homeIndicator: 346, homeButton: 260 };
// The gap under the field, and the field with its label at text scale 1.
const FIELD_GAP = 24;
const FIELD_WITH_LABEL = 68;

// iOS, large text: when content appears above the part of the sheet in view, the sheet scrolls by the
// same amount, so what the person is looking at (and typing in) stays where it is. The edit sheets
// show a summary line at the top once a value changes ("From today: ..."); at the largest text size
// on an iPhone SE that line is about 420 pt tall, and the first letter typed in Instructions pushed
// the field down under the keyboard and left the sheet showing Prescriber.
// The anchor is the first child of the scroll content that is in view, so the form's fields are its
// direct children (no wrapping View). Not on Android, where the large-text sheets passed as they are.
const KEEP_VISIBLE_CONTENT = { minIndexForVisible: 0 };

// A form sheet that slides up from the bottom over a dimmed backdrop. Tapping the backdrop, the
// X button or the Android back button calls onClose; the caller decides what closing means.
export default function BottomSheet({
  visible,
  onClose,
  eyebrow,
  title,
  children,
  footer,
  error,
  onDismissed,
}: Props) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  // At the largest text sizes the header and footer would fill the whole screen and leave no room for
  // the form, so they scroll with the body instead (the footer buttons stay reachable at its end).
  const largeText = useLargeText();
  const { height, fontScale } = useWindowDimensions();
  const maxHeight = Math.min(height * 0.92, height - insets.top);
  const [progress] = useState(() => new Animated.Value(0));
  // Stays true while the closing animation runs, so the sheet slides out instead of vanishing.
  const [mounted, setMounted] = useState(visible);
  // Opening: mount in the same render (the documented way to adjust state to a prop), then the
  // effect below runs the slide-in.
  if (visible && !mounted) setMounted(true);

  // The keyboard covers the sheet's lower part, so the pinned footer slides up onto it, where Save can
  // be reached. It stays the same view in the same place in the tree: moving it into the body would
  // remount its buttons (a press in progress is lost) and grow the content (a second scroll).
  const keyboard = useKeyboardUnderSheet(mounted);
  const [headerHeight, setHeaderHeight] = useState(0);
  // The tallest it has been: a spinner in Save must not move the footer back and forth.
  const [footerHeight, setFooterHeight] = useState(0);
  const roomAboveKeyboard =
    maxHeight -
    (insets.bottom > 0
      ? KEYBOARD_HEIGHT.homeIndicator
      : KEYBOARD_HEIGHT.homeButton) -
    headerHeight -
    footerHeight;
  // At large text, and where the sheet is too short for a lifted footer (a small phone), the footer
  // is at the end of the body and is scrolled to. Decided from the layout alone, never by the
  // keyboard showing or hiding.
  const footerInBody =
    largeText ||
    roomAboveKeyboard < FIELD_GAP + FIELD_WITH_LABEL * Math.max(1, fontScale);
  const footerLift = footerInBody
    ? 0
    : Math.max(0, keyboard.height - insets.bottom);
  // The room the body keeps under the focused field for the footer that covers it. It depends on the
  // footer's height only, not on the keyboard: a change while a field has focus scrolls a second time.
  const bottomOffset =
    keyboardScrollProps.bottomOffset +
    (footer && !footerInBody ? footerHeight : 0);

  const bodyRef = useRef<KeyboardAwareScrollViewRef>(null);
  useRemeasureAboveNumberPad(bodyRef);
  const lastContentHeight = useRef(0);
  // A note that grows by a line: the library reads the caret's position from the selection event,
  // which arrives before the field has grown, so the new line ended up under the keyboard.
  // When the form gets taller, ask the library to measure the field again and bring the
  // caret above the keyboard. It scrolls only if the caret is hidden, so it is not a second mover.
  const onBodyContentSizeChange = (_width: number, contentHeight: number) => {
    const grew = contentHeight > lastContentHeight.current;
    lastContentHeight.current = contentHeight;
    if (grew) bodyRef.current?.assureFocusedInputVisible();
  };

  useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(error.message);
  }, [error]);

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
    <View
      testID="sheet-header"
      onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}
      style={[styles.header, largeText && styles.headerInBody]}
    >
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
      {...keyboard.touchProps}
      onLayout={(e) => {
        const measured = e.nativeEvent.layout.height;
        setFooterHeight((tallest) => Math.max(tallest, measured));
      }}
      style={[
        styles.footer,
        largeText && styles.footerStacked,
        footerInBody && styles.footerInBody,
        { transform: [{ translateY: -footerLift }] },
      ]}
      testID="sheet-footer"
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
        {/* One keyboard mover: the sheet itself never moves or shrinks for the keyboard,
            which covers its lower part while it is open (only the footer slides up onto it). Only the
            body's KeyboardAwareScrollView reacts: it adds the keyboard's height as room below the form and
            scrolls the focused field (and the caret of a growing note) just above the keyboard. A second
            mover (a KeyboardAvoidingView lift, or shrinking the sheet by the keyboard's height) moves the
            field after the library has measured it, so it scrolls too far on focus and back on the next
            keystroke: the typing bounce. */}
        <View style={styles.sheetWrap}>
          <Animated.View
            testID="sheet"
            style={[
              styles.sheet,
              {
                maxHeight,
                paddingBottom: insets.bottom,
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
            {error ? (
              // It takes its height from the body, which can leave the focused field under the
              // footer: once it is laid out, bring the field back into view.
              <Text
                style={styles.error}
                accessibilityRole="alert"
                onLayout={() => bodyRef.current?.assureFocusedInputVisible()}
              >
                {error.message}
              </Text>
            ) : null}
            <KeyboardAwareScrollView
              ref={bodyRef}
              onContentSizeChange={onBodyContentSizeChange}
              style={styles.body}
              testID="sheet-body"
              contentContainerStyle={styles.bodyContent}
              maintainVisibleContentPosition={
                largeText && Platform.OS === 'ios'
                  ? KEEP_VISIBLE_CONTENT
                  : undefined
              }
              keyboardShouldPersistTaps={
                keyboardScrollProps.keyboardShouldPersistTaps
              }
              keyboardDismissMode={keyboardScrollProps.keyboardDismissMode}
              bottomOffset={bottomOffset}
            >
              {largeText && headerView}
              {children}
              {footerInBody && footerView}
            </KeyboardAwareScrollView>
            {!footerInBody && footerView}
          </Animated.View>
        </View>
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
  // instead of breaking a long word such as "appointment".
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
  error: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  body: { flexGrow: 0, flexShrink: 1 },
  bodyContent: { padding: 20 },
  // When the header and footer scroll inside bodyContent: these undo its padding around them,
  // so they look as they do when pinned, and keep the 20 pt gap to the form.
  headerInBody: { marginHorizontal: -20, marginTop: -20, marginBottom: 20 },
  footerInBody: { marginHorizontal: -20, marginBottom: -20, marginTop: 20 },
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
    // It lies over the body while it is up on the keyboard.
    backgroundColor: colors.card,
  },
  // At large text every button takes the full width, one under the other, so no label shares a row.
  // No wrap: a wrapping column put "Save changes" in a second, 19 px wide column at the right edge.
  // Less side padding, so a long word such as "appointment" fits the button whole.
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
  // No side padding at large text: the label gets the button's whole width.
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
  // The trash icon goes above "Stop taking" or "Remove", so the word keeps the button's full width.
  buttonRowLarge: { flexDirection: 'column', gap: 2, alignSelf: 'stretch' },
});
