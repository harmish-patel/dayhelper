import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';

import {
  BottomSheet,
  SheetButton,
  colors,
  fonts,
  radii,
} from '../../shared/ui';
import { useDeleteAllMyData } from './hooks/useDeleteAllMyData';
import { useExportMyData } from './hooks/useExportMyData';
import {
  CANT_IMPORT_TITLE,
  NEWER_FILE_TITLE,
  useImportMyData,
  type ChooseResult,
} from './hooks/useImportMyData';
import ImportConfirmSheet from './ImportConfirmSheet';
import { hasMedications } from '../../shared/platformFeatures';
import {
  HEALTH_DATA_NOTICE_URL,
  NOT_MEDICAL_ADVICE,
  PRIVACY_POLICY_URL,
  TERMS_OF_USE_URL,
} from '../../shared/privacyPolicy';
import Touchable from '../../shared/ui/Touchable';
import {
  HEALTH_DATA_FAILED,
  POLICY_FAILED,
  TERMS_FAILED,
  openLink,
} from './openLink';
import { useDataRecovery } from '../session/hooks/useDataRecovery';

const FAILED = 'Could not export your data. Try again.';
const UNAVAILABLE = 'Sharing is not available on this phone.';

// "Your data": export, import and delete what is on the phone.
const NOT_CHANGED = 'Nothing on this phone was changed.';
// A function, read when the delete is asked for, so the platform is not fixed at import.
const firstConfirmBody = () =>
  `Everything recorded in DayHelper on this phone will be removed: your profile and photo, ${hasMedications() ? 'medications, ' : ''}appointments, tasks and journal.`;
const LAST_CONFIRM_BODY =
  'This removes everything on this phone from DayHelper. This cannot be undone.';
// The phone's own backup: Android's (the app's backup rules name the records and the photo) or
// iOS's (the database and photo are in it; snapshots and preferences are flagged out). Static text.
// A function, read when the sheet draws, so the platform is not fixed at import.
const backupNote = () =>
  Platform.OS === 'ios'
    ? "iOS may back up your data (the records and your photo) with your iPhone's own backup."
    : "Android may back up your data (the records and your photo) with your phone's own backup.";
type Ready = Extract<ChooseResult, { status: 'ready' }>;

export default function YourDataSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { exportData, exporting } = useExportMyData();
  const { chooseFile, confirmImport, cancelImport, choosing, importing } =
    useImportMyData();
  const { deleteAll, deleting } = useDeleteAllMyData();
  const { sendReport } = useDataRecovery();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<Ready | null>(null);
  // iOS presents one modal at a time: a second one started while another is still sliding out or
  // in is dropped, and the screen is left covered. So the two sheets take turns. `pending` hands
  // the screen to the confirm step; the confirm shows (`confirmOpen`) only once "Your data" has
  // slid out, and "Your data" comes back only once the confirm has slid out.
  const [confirmOpen, setConfirmOpen] = useState(false);
  // What to show once the confirm has gone (an alert is a modal too).
  const afterConfirm = useRef<(() => void) | null>(null);
  // A sheet reports "dismissed" once at mount too (it slides "out" from nothing), so the confirm's
  // report counts only after it was shown.
  const confirmShown = useRef(false);
  // True from the moment the confirm starts sliding out (Replace or Cancel was chosen) until it is
  // gone: its buttons, the backdrop and Android back do nothing meanwhile, so a chosen Replace
  // cannot be cancelled and a second tap cannot start a second hand-off.
  const leaving = useRef(false);
  // Read after an await, where the `visible` of the render that started it is stale.
  const visibleRef = useRef(visible);
  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);
  // The links are at the foot, so a failure shows there, not under Export at the top. One message:
  // the last link that failed.
  const [policyMessage, setPolicyMessage] = useState<string | null>(null);
  const openingPolicy = useRef(false);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);

  // An old failure message must not greet the person when the sheet is opened again.
  function close() {
    setMessage(null);
    setPolicyMessage(null);
    onClose();
  }

  async function onExport() {
    if (exporting) return;
    setMessage(null);
    const result = await exportData();
    if (result === 'failed') setMessage(FAILED);
    if (result === 'unavailable') setMessage(UNAVAILABLE);
  }

  // The phone's browser opens the address; the app itself makes no network call.
  async function openPage(url: string, failed: string) {
    if (openingPolicy.current) return;
    openingPolicy.current = true;
    setPolicyMessage(null);
    try {
      const opened = await openLink(url);
      if (!opened) setPolicyMessage(failed);
    } finally {
      openingPolicy.current = false;
    }
  }
  const onOpenPolicy = () => openPage(PRIVACY_POLICY_URL, POLICY_FAILED);
  const onOpenTerms = () => openPage(TERMS_OF_USE_URL, TERMS_FAILED);
  const onOpenHealthData = () =>
    openPage(HEALTH_DATA_NOTICE_URL, HEALTH_DATA_FAILED);

  // One share presentation at a time: a second one from inside the modal would be refused.
  async function onSendReport() {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    try {
      await sendReport();
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  async function onImport() {
    if (choosing) return;
    setMessage(null);
    const result = await chooseFile();
    if (result.status === 'cancelled') return;
    if (!visibleRef.current) {
      // "Your data" was closed while the file was checked: no sheet is left to hand over from, and
      // the person walked away, so the checked file is dropped rather than confirmed unseen.
      if (result.status === 'ready') await cancelImport();
      return;
    }
    if (result.status === 'refused') {
      const why =
        result.title === NEWER_FILE_TITLE ? NEWER_FILE_TITLE : result.detail;
      Alert.alert(
        CANT_IMPORT_TITLE,
        [why, NOT_CHANGED].filter(Boolean).join('\n\n'),
      );
      return;
    }
    setPending(result);
  }

  // The export's failures show on this sheet's own message, which is hidden behind the confirm
  // step, so they come as dialogs here.
  async function onExportFirst() {
    if (exporting || leaving.current) return;
    const result = await exportData();
    if (result === 'failed') Alert.alert(FAILED);
    if (result === 'unavailable') Alert.alert(UNAVAILABLE);
  }

  // Delete: two dialogs. An Alert closes on any button, so "Export my data first" shows the
  // first one again once the export is over.
  function confirmDelete() {
    Alert.alert(
      'Delete all your data?',
      firstConfirmBody(),
      [
        { text: 'Export my data first', onPress: onExportThenConfirm },
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', onPress: confirmDeleteLast },
      ],
      { cancelable: true },
    );
  }

  async function onExportThenConfirm() {
    // A running export is waited for (`exportData` returns it), so the delete is never offered
    // before the export file has been written and shared.
    const result = await exportData();
    if (result !== 'shared') {
      // Back to the confirmation once the failure has been read.
      Alert.alert(result === 'failed' ? FAILED : UNAVAILABLE, undefined, [
        { text: 'OK', onPress: confirmDelete },
      ]);
      return;
    }
    confirmDelete();
  }

  function confirmDeleteLast() {
    Alert.alert(
      'Delete everything?',
      LAST_CONFIRM_BODY,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete everything', style: 'destructive', onPress: onDelete },
      ],
      { cancelable: true },
    );
  }

  async function onDelete() {
    if (deleting) return;
    const result = await deleteAll();
    if (result === 'deleted') {
      close();
    } else if (result === 'failed') {
      Alert.alert('Could not delete your data', NOT_CHANGED);
    } else if (result === 'not-ready') {
      // Nothing checked what was or was not changed, so nothing is claimed about it.
      Alert.alert('Could not delete your data', 'Please try again.');
    }
    // 'incomplete': the app's data problem screen is showing and offers "Try again".
  }

  // The swap remounts the screens under the sheets (the store changes), and iOS leaves a modal
  // that is unmounted while it is on screen behind as a dead layer. So both sheets are gone
  // before the swap starts, and the result (an alert is a modal too) comes after it. A sheet cannot
  // show the wait then, so a toast (not a modal, outside the remounted screens) does.
  function onReplace() {
    if (importing || leaving.current) return;
    leaving.current = true;
    afterConfirm.current = async () => {
      Toast.show({
        type: 'info',
        text1: 'Replacing your data',
        text2:
          'Keep the app open. If anything goes wrong, your data stays as it is.',
        autoHide: false,
      });
      let result: Awaited<ReturnType<typeof confirmImport>> = 'failed';
      try {
        result = await confirmImport();
      } catch {
        // Treated like a failed replace: the same alert below.
      } finally {
        Toast.hide();
      }
      if (result !== 'imported') {
        Alert.alert('Could not replace your data', NOT_CHANGED);
      }
    };
    // "Your data" is closed first (it is hidden behind the confirm), so when the confirm leaves it
    // does not slide back in under the swap.
    close();
    setConfirmOpen(false);
  }

  async function onCancelImport() {
    if (leaving.current) return;
    leaving.current = true;
    setConfirmOpen(false);
    await cancelImport();
  }

  // "Your data" is gone: now the confirm may come.
  function onYourDataDismissed() {
    if (pending === null) return;
    confirmShown.current = true;
    setConfirmOpen(true);
  }

  // The confirm is gone: "Your data" comes back, then whatever waited for the screen to be free.
  function onConfirmDismissed() {
    if (!confirmShown.current) return;
    confirmShown.current = false;
    leaving.current = false;
    setPending(null);
    const next = afterConfirm.current;
    afterConfirm.current = null;
    // A beat after the sheet's Modal unmounts, so it is gone before the swap or an alert starts.
    if (next) setTimeout(next, 100);
  }

  return (
    <>
      <BottomSheet
        visible={visible && pending === null}
        onDismissed={onYourDataDismissed}
        onClose={close}
        eyebrow="PROFILE"
        title="Your data"
      >
        <Text style={styles.heading}>Export my data</Text>
        <Text style={styles.body}>
          Save everything to one file, then share it to email, Files or another
          app.
        </Text>
        <SheetButton
          label="Export my data"
          variant="primary"
          disabled={exporting}
          onPress={onExport}
        >
          <View style={styles.buttonRow}>
            {exporting ? (
              <ActivityIndicator
                size="small"
                color={colors.primaryForeground}
              />
            ) : (
              <Ionicons
                name="download-outline"
                size={16}
                color={colors.primaryForeground}
              />
            )}
            <Text style={styles.buttonText}>
              {exporting ? 'Making your file...' : 'Export my data'}
            </Text>
          </View>
        </SheetButton>
        {message !== null && <Text style={styles.error}>{message}</Text>}
        <View style={styles.warning}>
          <Ionicons name="warning-outline" size={16} color={colors.warning} />
          <Text style={styles.warningText}>
            The file is not encrypted. Anyone who has it can read it, so keep it
            somewhere private.
          </Text>
        </View>
        <View style={styles.divider} />
        <Text style={styles.heading}>Import from a file</Text>
        <Text style={styles.body}>
          Replace what is on this phone with an export file, for example on a
          new phone.
        </Text>
        <SheetButton
          label="Import from a file"
          disabled={choosing}
          onPress={onImport}
        >
          <View style={styles.buttonRow}>
            {choosing ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons
                name="document-outline"
                size={16}
                color={colors.primary}
              />
            )}
            <Text style={styles.secondaryText}>
              {choosing ? 'Checking your file...' : 'Import from a file'}
            </Text>
          </View>
        </SheetButton>
        <View style={styles.divider} />
        <Text style={styles.heading}>Delete all my data</Text>
        <Text style={styles.body}>
          Remove everything DayHelper holds on this phone.
        </Text>
        <SheetButton
          label="Delete all my data"
          variant="danger"
          disabled={deleting}
          onPress={confirmDelete}
        />
        <Text style={styles.note}>{backupNote()}</Text>
        <View style={styles.divider} />
        <Text style={styles.heading}>Something wrong?</Text>
        <Text style={styles.body}>
          Send a report with the app version, no records. It names the support
          email.
        </Text>
        <SheetButton
          label="Send a problem report"
          disabled={sending}
          onPress={() => void onSendReport()}
        >
          <View style={styles.buttonRow}>
            <Ionicons name="flag-outline" size={16} color={colors.primary} />
            <Text style={styles.secondaryText}>Send a problem report</Text>
          </View>
        </SheetButton>
        <View style={styles.divider} />
        <View style={styles.links}>
          <Touchable
            style={styles.link}
            onPress={onOpenPolicy}
            accessibilityRole="link"
            accessibilityLabel="Privacy policy"
          >
            <Ionicons name="open-outline" size={16} color={colors.primary} />
            <Text style={styles.linkText}>Privacy policy</Text>
          </Touchable>
          <Touchable
            style={styles.link}
            onPress={onOpenTerms}
            accessibilityRole="link"
            accessibilityLabel="Terms of use"
          >
            <Ionicons name="open-outline" size={16} color={colors.primary} />
            <Text style={styles.linkText}>Terms of use</Text>
          </Touchable>
          <Touchable
            style={styles.link}
            onPress={onOpenHealthData}
            accessibilityRole="link"
            accessibilityLabel="Health data notice"
          >
            <Ionicons name="open-outline" size={16} color={colors.primary} />
            <Text style={styles.linkText}>Health data notice</Text>
          </Touchable>
        </View>
        {policyMessage !== null && (
          <Text style={styles.error}>{policyMessage}</Text>
        )}
        <Text style={styles.footLine}>{NOT_MEDICAL_ADVICE}</Text>
      </BottomSheet>
      <ImportConfirmSheet
        counts={confirmOpen ? (pending?.counts ?? null) : null}
        summary={pending?.summary ?? ''}
        replacing={importing}
        exporting={exporting}
        onExportFirst={onExportFirst}
        onReplace={onReplace}
        onCancel={onCancelImport}
        onDismissed={onConfirmDismissed}
      />
    </>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.foreground,
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 4,
    marginBottom: 12,
  },
  note: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 16,
  },
  // Side by side; where they do not fit they wrap onto more lines instead of squeezing.
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
  },
  linkText: {
    flexShrink: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.primary,
  },
  footLine: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.mutedForeground,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginVertical: 16,
  },
  secondaryText: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.primary,
  },
  buttonRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttonText: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: colors.primaryForeground,
  },
  error: {
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.destructive,
    marginTop: 8,
  },
  warning: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    padding: 12,
    borderRadius: radii.lg,
    backgroundColor: colors.warningTint,
  },
  warningText: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.warning,
  },
});
