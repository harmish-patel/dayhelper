import { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import { PATIENT_PROFILE_TEXT_MAX_LENGTH } from '../../shared/rules/profile/patientProfile';

import {
  useCreatePatient,
  type CreatePatientForm,
} from './hooks/useCreatePatient';
import { currentDate } from '../../localdb/clock';
import DateOfBirthField from './DateOfBirthField';
import PhotoSection from './PhotoSection';
import { getInitials } from './initials';
import { calculateAge } from '../../shared/utils/date';
import Touchable from '../../shared/ui/Touchable';
import {
  colors,
  fonts,
  labelText,
  largeTextStyles,
  radii,
  useLargeText,
  useWrapInput,
  oneLine,
} from '../../shared/ui';
import {
  KeyboardAwareScrollView,
  keyboardScrollProps,
} from '../../shared/ui/keyboardScroll';
import MedicalNotice from '../../shared/components/MedicalNotice';

const NAME_HINT = 'Please enter a name to continue';

// First launch: "Create your profile".
// Writes the profile and nothing else; the app's gate then shows the start screen.
const DOB_FIX_FIRST = 'Fix the date of birth above first.';

export default function LocalSetupScreen() {
  // A name field wraps at large text instead of ending in "...".
  const wrap = useWrapInput();
  const largeText = useLargeText();
  const insets = useSafeAreaInsets();
  const { create, saving } = useCreatePatient();
  const now = currentDate();
  const [form, setForm] = useState<CreatePatientForm>({
    name: '',
    dateOfBirth: null,
  });
  const [dobError, setDobError] = useState<string | null>(null);
  const [dobSubmitted, setDobSubmitted] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [nameHint, setNameHint] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof CreatePatientForm>(
    key: K,
    value: CreatePatientForm[K],
  ) {
    setError(null);
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleCreate() {
    if (saving) return;
    // A UI gate, like the edit sheet's disabled Save; the rule itself is shared's
    // normalizePatientProfileInput, run again when the profile is written.
    if (!form.name.trim()) {
      setNameHint(true);
      return;
    }
    if (dobError) {
      setDobSubmitted(true);
      setError(DOB_FIX_FIRST);
      return;
    }
    setError(null);
    const result = await create({ ...form, photoUri });
    if (result !== 'created') setError(result.message);
  }

  const age = form.dateOfBirth ? calculateAge(form.dateOfBirth, now) : null;
  const nameMissing = nameHint && !form.name.trim();

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 },
      ]}
      {...keyboardScrollProps}
    >
      <Text style={styles.eyebrow}>WELCOME TO DAYHELPER</Text>
      <Text style={styles.title} accessibilityRole="header">
        Create your profile
      </Text>
      <Text style={styles.lead}>
        Just a few basics to get started — everything else can wait until you
        need it.
      </Text>
      <Text style={styles.lead}>
        What you enter stays on your phone, unless you export it or your phone
        backs it up.
      </Text>
      <MedicalNotice />

      <View style={styles.card}>
        <PhotoSection
          initials={getInitials(form.name)}
          uri={photoUri}
          pickedUri={photoUri}
          onPicked={setPhotoUri}
          onRemove={() => setPhotoUri(null)}
        />
        <View style={[styles.labelRow, styles.fieldGap]}>
          <Text style={styles.labelPlain}>FULL NAME *</Text>
          {nameMissing && (
            <Text
              style={styles.hint}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            >
              {NAME_HINT}
            </Text>
          )}
        </View>
        <TextInput
          style={[styles.input, nameMissing && styles.inputInvalid]}
          value={form.name}
          onChangeText={(v) => {
            set('name', oneLine(v));
            if (v.trim()) setNameHint(false);
          }}
          {...wrap}
          maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
          // Shown at every text size: the field wraps at large text, so the example is not cut off.
          placeholder="e.g. David Morales"
          placeholderTextColor={colors.mutedForeground}
          accessibilityLabel="Full name"
        />

        <View style={[styles.labelRow, styles.fieldGap]}>
          <Text style={styles.labelPlain}>
            DATE OF BIRTH <Text style={styles.optional}>(optional)</Text>
          </Text>
          {age !== null && age >= 0 && (
            <Text style={styles.age}>{age} yrs</Text>
          )}
        </View>
        <DateOfBirthField
          initial={form.dateOfBirth}
          now={now}
          showError={dobSubmitted}
          onChange={(value, problem) => {
            set('dateOfBirth', value);
            setDobError(problem);
          }}
        />
      </View>

      {error && (
        <Text
          style={styles.error}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      )}

      <View
        style={[
          styles.row,
          styles.submitRow,
          largeText && largeTextStyles.column,
        ]}
      >
        <Text style={styles.required}>* Required field</Text>
        <Touchable
          style={[
            styles.create,
            largeText && largeTextStyles.item,
            saving && styles.off,
          ]}
          onPress={handleCreate}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Create profile"
        >
          {saving ? (
            <ActivityIndicator color={colors.primaryForeground} />
          ) : (
            <>
              <Text
                style={[styles.createText, largeText && largeTextStyles.label]}
              >
                Create profile
              </Text>
              <Ionicons
                name="arrow-forward"
                size={16}
                color={colors.primaryForeground}
              />
            </>
          )}
        </Touchable>
      </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20 },
  eyebrow: {
    fontFamily: fonts.mono,
    fontSize: 14,
    letterSpacing: 2,
    color: colors.accent,
    marginBottom: 8,
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 28,
    color: colors.foreground,
    marginBottom: 8,
  },
  lead: {
    fontFamily: fonts.sans,
    fontSize: 16,
    lineHeight: 24,
    color: colors.mutedForeground,
    marginBottom: 4,
  },
  labelPlain: { ...labelText },
  optional: { textTransform: 'lowercase', opacity: 0.75 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  hint: { fontFamily: fonts.mono, fontSize: 14, color: colors.destructive },
  age: { fontFamily: fonts.mono, fontSize: 14, color: colors.accent },
  fieldGap: { marginTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  off: { opacity: 0.4 },
  card: {
    marginTop: 14,
    padding: 16,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  input: {
    minHeight: 44,
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.foreground,
  },
  inputInvalid: { borderWidth: 2, borderColor: colors.destructive },
  error: {
    marginTop: 16,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
  },
  // Wraps, so the button is never pushed past the screen edge by the text beside it.
  submitRow: {
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  required: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  create: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: radii.lg,
    backgroundColor: colors.primary,
  },
  createText: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.primaryForeground,
  },
});
