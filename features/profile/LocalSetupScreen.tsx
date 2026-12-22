import { useRef, useState } from 'react';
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
import { RELATION_LABELS, relationOptions } from './relations';
import { calculateAge } from '../../shared/utils/date';
import Touchable from '../../shared/ui/Touchable';
import {
  colors,
  fonts,
  labelText,
  largeTextStyles,
  radii,
  useLargeText,
  usePlaceholder,
  useWrapInput,
  oneLine,
} from '../../shared/ui';
import {
  KeyboardAwareScrollView,
  useRemeasureAboveNumberPad,
  type KeyboardAwareScrollViewRef,
  keyboardScrollProps,
} from '../../shared/ui/keyboardScroll';
import MedicalNotice from '../../shared/components/MedicalNotice';

const RELATIONS = relationOptions(null);

const NAME_HINT = 'Please enter a name to continue';

type Role = 'myself' | 'someone';

// First launch: "Create your care profile".
// Writes the patient and nothing else; the app's gate then shows the start screen. "For
// myself" or "With or for someone" is not stored, it only shows the care partner boxes.
const DOB_FIX_FIRST = 'Fix the date of birth above first.';

export default function LocalSetupScreen() {
  const hint = usePlaceholder();
  // A name field wraps at large text instead of ending in "...".
  const wrap = useWrapInput();
  const largeText = useLargeText();
  const insets = useSafeAreaInsets();
  const { create, saving } = useCreatePatient();
  const now = currentDate();
  const [role, setRole] = useState<Role>('myself');
  const [form, setForm] = useState<CreatePatientForm>({
    name: '',
    dateOfBirth: null,
    carePartnerName: '',
    carePartnerRelation: 'SPOUSE_PARTNER',
  });
  const [dobError, setDobError] = useState<string | null>(null);
  const [dobSubmitted, setDobSubmitted] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [nameHint, setNameHint] = useState(false);
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  useRemeasureAboveNumberPad(scrollRef);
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
    const result = await create({
      ...form,
      // "For myself" has no care partner.
      carePartnerName: role === 'someone' ? form.carePartnerName : '',
      photoUri,
    });
    if (result !== 'created') setError(result.message);
  }

  const age = form.dateOfBirth ? calculateAge(form.dateOfBirth, now) : null;
  const nameMissing = nameHint && !form.name.trim();

  return (
    <KeyboardAwareScrollView
      ref={scrollRef}
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 },
      ]}
      {...keyboardScrollProps}
    >
      <Text style={styles.eyebrow}>WELCOME TO DAYHELPER</Text>
      <Text style={styles.title} accessibilityRole="header">
        Create your care profile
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

      <Text style={[styles.label, styles.sectionTop]}>
        WHO IS SETTING UP DAYHELPER?
      </Text>
      <RoleCard
        icon="person-outline"
        title="For myself"
        body="I am keeping my own record"
        selected={role === 'myself'}
        onPress={() => setRole('myself')}
      />
      <RoleCard
        icon="people-outline"
        title="With or for someone"
        body="Partner, family member, or caregiver"
        selected={role === 'someone'}
        onPress={() => setRole('someone')}
      />

      {role === 'someone' && (
        <View style={styles.carePartner}>
          <Text style={styles.label}>
            YOUR NAME <Text style={styles.optional}>(optional)</Text>
          </Text>
          <TextInput
            style={styles.input}
            value={form.carePartnerName}
            onChangeText={(v) => set('carePartnerName', oneLine(v))}
            {...wrap}
            maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
            placeholder={hint('e.g. Elena Morales')}
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel="Your name"
          />
          {/* One long word: at the largest text it shrinks to fit rather than break in two. */}
          <Text
            style={[styles.label, styles.fieldGap]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            RELATIONSHIP
          </Text>
          <View style={styles.chips}>
            {RELATIONS.map((relation) => {
              const selected = form.carePartnerRelation === relation;
              return (
                <Touchable
                  key={relation}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => set('carePartnerRelation', relation)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text
                    style={[styles.chipText, selected && styles.chipTextOn]}
                  >
                    {RELATION_LABELS[relation]}
                  </Text>
                </Touchable>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.card}>
        <PhotoSection
          initials={getInitials(form.name)}
          uri={photoUri}
          pickedUri={photoUri}
          onPicked={setPhotoUri}
          onRemove={() => setPhotoUri(null)}
        />
        <View style={[styles.labelRow, styles.fieldGap]}>
          <Text style={styles.labelPlain}>
            {role === 'someone' ? 'THEIR FULL NAME *' : 'FULL NAME *'}
          </Text>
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

function RoleCard({
  icon,
  title,
  body,
  selected,
  onPress,
}: {
  icon: 'person-outline' | 'people-outline';
  title: string;
  body: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Touchable
      style={[styles.role, selected && styles.roleSelected]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={title}
    >
      <View style={[styles.roleIcon, selected && styles.roleIconOn]}>
        <Ionicons
          name={icon}
          size={18}
          color={selected ? colors.primaryForeground : colors.mutedForeground}
        />
      </View>
      <View style={styles.grow}>
        <Text style={styles.roleTitle}>{title}</Text>
        <Text style={styles.roleBody}>{body}</Text>
      </View>
    </Touchable>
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
  label: { ...labelText, marginBottom: 6 },
  labelPlain: { ...labelText },
  sectionTop: { marginTop: 24, marginBottom: 10 },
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
  grow: { flex: 1 },
  off: { opacity: 0.4 },
  role: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    marginBottom: 10,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.mutedTint,
  },
  roleSelected: {
    backgroundColor: colors.card,
    borderColor: colors.primary,
    borderWidth: 2,
  },
  roleIcon: {
    width: 32,
    height: 32,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.muted,
  },
  roleIconOn: { backgroundColor: colors.primary },
  roleTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.foreground,
  },
  roleBody: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 2,
  },
  carePartner: {
    padding: 16,
    marginBottom: 10,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.card,
  },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    backgroundColor: colors.inputBackground,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  chipSelected: { backgroundColor: colors.primary },
  chipText: {
    fontFamily: fonts.mono,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  chipTextOn: { color: colors.primaryForeground },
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
