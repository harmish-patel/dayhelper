import { useEffect } from 'react';

import { useBackStore } from '../store/backStore';

// The tab navigator's screen listeners. Pressing any tab in the tab bar, or landing on
// a tab other than the jump's destination (Android back), ends the jump: the back button goes away.
export function backListeners({ route }: { route: { name: string } }) {
  return {
    tabPress: () => useBackStore.getState().clear(),
    focus: () => {
      if (useBackStore.getState().to !== route.name) {
        useBackStore.getState().clear();
      }
    },
  };
}

// The jump lives in module memory, so it must not outlive the tab navigator (or the
// session going to checking/error and back): clear it when the navigator mounts and unmounts.
export function useResetJumpWithNavigator() {
  useEffect(() => {
    useBackStore.getState().clear();
    return () => useBackStore.getState().clear();
  }, []);
}
