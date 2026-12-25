import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
// Deep path on purpose: the package root pulls in Node-only code Metro cannot bundle.
import {
  assertPatientProfileDates,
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
import { toISODateString } from '../../shared/utils/date';
import {
  useFormError,
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  labelText,
  radii,
  useWrapInput,
  oneLine,
} from '../../shared/ui';

const SAVE_ERROR = 'Could not save your profile. Try again.';

// The profile as the card shows it, which the sheet starts from.
export type EditablePatient = {
  name: string;
  dateOfBirth: string | null;
  // The saved photo's URI, shown in the photo section.
  avatarUrl?: string | null;
};

type Props = {
  visible: boolean;
  patient: EditablePatient;
  onClose: () => void;
};

// "Edit profile": the photo, name and date of birth. The caller gives it a fresh
// `key` each time it opens, so it starts from the saved values and Cancel leaves nothing behind.
// A failed save keeps the sheet open with what was entered.
const DOB_FIX_FIRST = 'Fix the date of birth above first.';

export default function PatientProfileSheet({
  visible,
  patient,
  onClose,
}: Props) {
  // A name field wraps at large text instead of ending in "...".
  const wrap = useWrapInput();
  const { save, saving } = useSavePatientProfile();
  const { discard } = usePickPhoto();
  const savingRef = useRef(false);
  const now = new Date();
  const [form, setForm] = useState<PatientProfileForm>({
    name: patient.name,
    dateOfBirth: patient.dateOfBirth,
  });
  const [dobError, setDobError] = useState<string | null>(null);
  const [dobSubmitted, setDobSubmitted] = useState(false);
  const [error, setError] = useFormError();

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
      eyebrow="PROFILE"
      title="Edit profile"
      // The sheet of this short form would be so low that the keyboard and the buttons on it leave
      // only a strip for the field being typed in.
      tall
      error={error}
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

      {/* The photo comes last, so the date boxes sit high enough to stay in view above the number
          pad and the buttons. */}
      <View style={styles.photo}>
        <PhotoSection
          initials={getInitials(form.name)}
          uri={shownPhoto}
          pickedUri={pickedUri}
          onPicked={(uri) => set('photo', { kind: 'replace', uri })}
          onRemove={() => set('photo', { kind: 'remove' })}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  label: { ...labelText, marginBottom: 6, marginTop: 16 },
  first: { marginTop: 0 },
  photo: { marginTop: 24 },
  input: {
    minHeight: 44,
    backgroundColor: colors.inputBackground,
    borderRadius: radii.lg,
    padding: 12,
    fontFamily: fonts.sans,
    fontSize: 15,
    color: colors.foreground,
  },
});
