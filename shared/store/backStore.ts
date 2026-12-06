import { create } from 'zustand';

import type { TabName } from './prefStore';

// Where the person jumped from, after a link on one tab opened another tab. In memory only (never
// persisted), so a relaunch never shows a stale back button. `to` is the tab that shows the button.
type BackState = {
  from: TabName | null;
  to: TabName | null;
  setJump: (from: TabName, to: TabName) => void;
  clear: () => void;
};

export const useBackStore = create<BackState>()((set) => ({
  from: null,
  to: null,
  setJump: (from, to) => set({ from, to }),
  clear: () => set({ from: null, to: null }),
}));
