import { create } from 'zustand';

// A request from another tab to show the Journal on today. The Journal tab stays mounted and
// keeps the day it was left on, so "open on today" has to be sent to it: each call bumps
// `todayRequest` and the Journal jumps to today whenever the number changes.
type JournalState = {
  todayRequest: number;
  showToday: () => void;
};

export const useJournalRequests = create<JournalState>((set) => ({
  todayRequest: 0,
  showToday: () => set((s) => ({ todayRequest: s.todayRequest + 1 })),
}));
