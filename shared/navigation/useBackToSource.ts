import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';

import type { TabName } from '../store/prefStore';
import { useBackStore } from '../store/backStore';

// For the header of `tab`: the tab a link brought the person from (null when this tab was opened
// from the tab bar, so no button), and the action that goes back there.
export function useBackToSource(tab: TabName | undefined): {
  source: TabName;
  goBack: () => void;
} | null {
  const navigation =
    useNavigation<BottomTabNavigationProp<Record<TabName, undefined>>>();
  const from = useBackStore((s) => s.from);
  const to = useBackStore((s) => s.to);
  if (!tab || !from || to !== tab) return null;
  return {
    source: from,
    goBack: () => {
      useBackStore.getState().clear();
      navigation.goBack();
    },
  };
}
