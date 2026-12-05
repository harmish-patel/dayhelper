// Typecheck only (tsconfig.twins.json): see features/profile/hooks/twins.typecheck.ts.
import { useCanLoadJournal as connectedUseCanLoadJournal } from './useCanLoadJournal.connected';
import { useCanLoadJournal as localUseCanLoadJournal } from './useCanLoadJournal.local';
import { useJournalDay as connectedUseJournalDay } from './useJournalDay.connected';
import { useJournalDay as localUseJournalDay } from './useJournalDay.local';
import { useJournalWeekStrip as connectedUseJournalWeekStrip } from './useJournalWeekStrip.connected';
import { useJournalWeekStrip as localUseJournalWeekStrip } from './useJournalWeekStrip.local';
import { useQuickCheckIn as connectedUseQuickCheckIn } from './useQuickCheckIn.connected';
import { useQuickCheckIn as localUseQuickCheckIn } from './useQuickCheckIn.local';
import { useSaveJournalEntry as connectedUseSaveJournalEntry } from './useSaveJournalEntry.connected';
import { useSaveJournalEntry as localUseSaveJournalEntry } from './useSaveJournalEntry.local';

export const twins = {
  useCanLoadJournalLocalAsConnected:
    localUseCanLoadJournal as typeof connectedUseCanLoadJournal,
  useCanLoadJournalConnectedAsLocal:
    connectedUseCanLoadJournal as typeof localUseCanLoadJournal,
  useJournalDayLocalAsConnected:
    localUseJournalDay as typeof connectedUseJournalDay,
  useJournalDayConnectedAsLocal:
    connectedUseJournalDay as typeof localUseJournalDay,
  useJournalWeekStripLocalAsConnected:
    localUseJournalWeekStrip as typeof connectedUseJournalWeekStrip,
  useJournalWeekStripConnectedAsLocal:
    connectedUseJournalWeekStrip as typeof localUseJournalWeekStrip,
  useQuickCheckInLocalAsConnected:
    localUseQuickCheckIn as typeof connectedUseQuickCheckIn,
  useQuickCheckInConnectedAsLocal:
    connectedUseQuickCheckIn as typeof localUseQuickCheckIn,
  useSaveJournalEntryLocalAsConnected:
    localUseSaveJournalEntry as typeof connectedUseSaveJournalEntry,
  useSaveJournalEntryConnectedAsLocal:
    connectedUseSaveJournalEntry as typeof localUseSaveJournalEntry,
};
