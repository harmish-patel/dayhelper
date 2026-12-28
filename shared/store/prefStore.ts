import AsyncStorage from '@react-native-async-storage/async-storage';
import { create, type StateCreator } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { hasMedications } from '../platformFeatures';

export const TAB_NAMES = [
  'Journal',
  'Medications',
  'Tasks',
  'Appointments',
  'Profile',
] as const;
export type TabName = (typeof TAB_NAMES)[number];

// The tabs this platform shows, in order.
export function shownTabs(): TabName[] {
  return TAB_NAMES.filter((tab) => tab !== 'Medications' || hasMedications());
}

// A remembered tab that is no longer shown is ignored, so the app opens on the Journal.
function isShownTab(value: unknown): value is TabName {
  return shownTabs().includes(value as TabName);
}

type PrefState = {
  lastTab: TabName;
  hydrated: boolean;
  setLastTab: (tab: TabName) => void;
};

const prefsCreator: StateCreator<PrefState> = (set) => ({
  lastTab: 'Journal',
  hydrated: false,
  setLastTab: (tab) => set({ lastTab: tab }),
});

export const usePrefs = create<PrefState>()(
  persist(prefsCreator, {
    name: 'dayhelper-prefs',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (state) => ({ lastTab: state.lastTab }),
    merge: (persisted, current) => {
      const tab = (persisted as { lastTab?: unknown } | undefined)?.lastTab;
      return isShownTab(tab) ? { ...current, lastTab: tab } : current;
    },
    onRehydrateStorage: () => () => {
      usePrefs.setState({ hydrated: true });
    },
  }),
);
