import AsyncStorage from '@react-native-async-storage/async-storage';
import { create, type StateCreator } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const TAB_NAMES = [
  'Profile',
  'Journal',
  'Medications',
  'Tasks',
  'Appointments',
] as const;
export type TabName = (typeof TAB_NAMES)[number];

function isTabName(value: unknown): value is TabName {
  return TAB_NAMES.includes(value as TabName);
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
      return isTabName(tab) ? { ...current, lastTab: tab } : current;
    },
    onRehydrateStorage: () => () => {
      usePrefs.setState({ hydrated: true });
    },
  }),
);
