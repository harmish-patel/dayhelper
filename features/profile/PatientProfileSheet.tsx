import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Touchable from '../../shared/ui/Touchable';
// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  assertPatientProfileDates,
  PATIENT_PROFILE_PHONE_MAX_LENGTH,
  PATIENT_PROFILE_TEXT_MAX_LENGTH,
} from '../../shared/rules/profile/patientProfile';
import { InvalidInputError } from '../../shared/rules/date/errors';

import { useSavePatientProfile } from './hooks/useSavePatientProfile';
import {
  toPatientProfileInput,
  type PatientProfileForm,
} from './hooks/patientProfileInput';
import { usePickPhoto } from './hooks/usePickPhoto';
import DateOfBirthField from './DateOfBirthField';
import PhotoSection from './PhotoSection';
import { getInitials } from './initials';
import type { CarePartnerRelation } from '../../shared/types';
import { RELATION_LABELS, relationOptions } from './relations';
import { toISODateString } from '../../shared/utils/date';
import {
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  labelText,
  radii,
  usePlaceholder,
  useWrapInput,
  oneLine,
  NumberInput,
} from '../../shared/ui';

const SAVE_ERROR = 'Could not save your profile. Try again.';

// The profile as the card shows it, which the sheet starts from.
export type EditablePatient = {
  name: string;
  dateOfBirth: string | null;
  physicianName: string | null;
  careCenterName: string | null;
  physicianPhone: string | null;
  carePartnerName: string | null;
  carePartnerRelation: CarePartnerRelation | null;
  // The saved photo's URI, shown in the photo section.
  avatarUrl?: string | null;
};

type Props = {
  visible: boolean;
  patient: EditablePatient;
  onClose: () => void;
};

// "Edit profile and care team": the whole profile in one sheet. The caller gives it a fresh
// `key` each time it opens, so it starts from the saved values and Cancel leaves nothing behind.
// A failed save keeps the sheet open with what was entered.
const DOB_FIX_FIRST = 'Fix the date of birth above first.';

export default function PatientProfileSheet({
  visible,
  patient,
  onClose,
}: Props) {
  const hint = usePlaceholder();
  // A name field wraps at large text instead of ending in "...".
  const wrap = useWrapInput();
  const { save, saving } = useSavePatientProfile();
  const { discard } = usePickPhoto();
  const savingRef = useRef(false);
  const now = new Date();
  const [form, setForm] = useState<PatientProfileForm>({
    name: patient.name,
    dateOfBirth: patient.dateOfBirth,
    physicianName: patient.physicianName ?? '',
    careCenterName: patient.careCenterName ?? '',
    physicianPhone: patient.physicianPhone ?? '',
    carePartnerName: patient.carePartnerName ?? '',
    carePartnerRelation: patient.carePartnerRelation ?? 'SPOUSE_PARTNER',
  });
  const relations = relationOptions(patient.carePartnerRelation);
  const [dobError, setDobError] = useState<string | null>(null);
  const [dobSubmitted, setDobSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof PatientProfileForm>(
    key: K,
    value: PatientProfileForm[K],
  ) {
    setError(null);
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  // What is on show in the photo section: the picked picture, none after "Remove photo", or the
  // saved one.
  const shownPhoto =
    form.photo?.kind === 'replace'
      ? form.photo.uri
      : form.photo?.kind === 'remove'
        ? null
        : (patient.avatarUrl ?? null);
  const pickedUri = form.photo?.kind === 'replace' ? form.photo.uri : null;

  async function handleSave() {
    if (savingRef.current || !form.name.trim()) return;
    if (dobError) {
      setDobSubmitted(true);
      setError(DOB_FIX_FIRST);
      return;
    }
    // The shared rules, with the phone's today, before anything is sent: the same refusal text in
    // the form (the data layer checks again).
    try {
      assertPatientProfileDates(
        toPatientProfileInput(form),
        toISODateString(new Date()),
      );
    } catch (caught) {
      setError(
        caught instanceof InvalidInputError ? caught.message : SAVE_ERROR,
      );
      return;
    }
    savingRef.current = true;
    setError(null);
    let result;
    try {
      result = await save(form);
    } finally {
      savingRef.current = false;
    }
    if (result === 'saved') onClose();
    // A rule's refusal the data layer made against its own today (it can differ from this
    // sheet's by a clock edge) shows that rule's message, like the check above.
    else if (result === 'failed') setError(SAVE_ERROR);
    else setError(result.message);
  }

  // Closing is ignored while a save runs, so a failure is never reported on a hidden sheet.
  function handleClose() {
    if (saving) return;
    void discard(pickedUri);
    onClose();
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      eyebrow="CARE PROFILE"
      title="Edit profile and care team"
      footer={
        <>
          <SheetButton label="Cancel" onPress={handleClose} disabled={saving} />
          <SheetButton
            label="Save profile"
            variant="primary"
            onPress={handleSave}
            disabled={saving || !form.name.trim()}
          >
            {saving ? (
              <ActivityIndicator color={colors.primaryForeground} />
            ) : undefined}
          </SheetButton>
        </>
      }
    >
      <PhotoSection
        initials={getInitials(form.name)}
        uri={shownPhoto}
        pickedUri={pickedUri}
        onPicked={(uri) => set('photo', { kind: 'replace', uri })}
        onRemove={() => set('photo', { kind: 'remove' })}
      />

      <Text style={[styles.label, styles.first]}>FULL NAME *</Text>
      <TextInput
        style={styles.input}
        value={form.name}
        onChangeText={(v) => set('name', oneLine(v))}
        {...wrap}
        maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
        accessibilityLabel="Full name"
      />

      <Text style={styles.label}>DATE OF BIRTH</Text>
      <DateOfBirthField
        initial={patient.dateOfBirth}
        now={now}
        showError={dobSubmitted}
        onChange={(value, problem) => {
          set('dateOfBirth', value);
          setDobError(problem);
        }}
      />

      <Text style={[styles.label, styles.divider]}>CARE TEAM</Text>
      <Text style={styles.fieldLabel}>Doctor or clinician</Text>
      <TextInput
        style={styles.input}
        value={form.physicianName}
        onChangeText={(v) => set('physicianName', oneLine(v))}
        {...wrap}
        maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
        placeholder={hint('Clinician name')}
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Doctor or clinician"
      />
      <Text style={styles.fieldLabel}>Clinic / center</Text>
      <TextInput
        style={styles.input}
        value={form.careCenterName}
        onChangeText={(v) => set('careCenterName', oneLine(v))}
        {...wrap}
        maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
        placeholder={hint('Clinic name')}
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Clinic / center"
      />
      <Text style={styles.fieldLabel}>Clinic phone</Text>
      <NumberInput
        style={styles.input}
        value={form.physicianPhone}
        onChangeText={(v) => set('physicianPhone', v)}
        maxLength={PATIENT_PROFILE_PHONE_MAX_LENGTH}
        keyboardType="phone-pad"
        placeholder={hint('Clinic phone number')}
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Clinic phone"
      />

      <Text style={[styles.label, styles.divider]}>
        PRIMARY CAREGIVER / CARE PARTNER (optional)
      </Text>
      <TextInput
        style={styles.input}
        value={form.carePartnerName}
        onChangeText={(v) => set('carePartnerName', oneLine(v))}
        {...wrap}
        maxLength={PATIENT_PROFILE_TEXT_MAX_LENGTH}
        placeholder={hint('Caregiver name (e.g. James Chen)')}
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Care partner name"
      />
      <View style={styles.chips}>
        {relations.map((relation) => {
          const selected = form.carePartnerRelation === relation;
          return (
            <Touchable
              key={relation}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => set('carePartnerRelation', relation)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.chipText, selected && styles.chipTextOn]}>
                {RELATION_LABELS[relation]}
              </Text>
            </Touchable>
          );
        })}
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
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  label: { ...labelText, marginBottom: 6, marginTop: 16 },
  first: { marginTop: 0 },
  divider: {
    marginTop: 24,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  fieldLabel: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 10,
    marginBottom: 4,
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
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
});
