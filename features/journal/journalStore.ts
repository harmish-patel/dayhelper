import { create } from 'zustand';

// A request from another tab to show the Journal on a day. The Journal tab stays mounted and
// keeps the day it was left on, so "open on this day" has to be sent to it: each call bumps
// `request` and the Journal jumps to `date` ("YYYY-MM-DD", or today when null) whenever the
// number changes. A Journal not yet opened reads `date` when it first mounts.
type JournalState = {
  request: number;
  date: string | null;
  showToday: () => void;
  showDate: (date: string) => void;
};

export const useJournalRequests = create<JournalState>((set) => ({
  request: 0,
  date: null,
  showToday: () => set((s) => ({ request: s.request + 1, date: null })),
  showDate: (date) => set((s) => ({ request: s.request + 1, date })),
}));
