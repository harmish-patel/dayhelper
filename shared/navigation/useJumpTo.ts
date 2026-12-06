import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';

import type { TabName } from '../store/prefStore';
import { useBackStore } from '../store/backStore';

// What every link that opens another tab calls: remembers where the person came from (so the
// destination can show "‹ <that tab>") and navigates. `from` is the tab the link is on. A jump to
// the tab you are already on records nothing.
export function useJumpTo(from: TabName): (to: TabName) => void {
  const navigation =
    useNavigation<BottomTabNavigationProp<Record<TabName, undefined>>>();
  return (to) => {
    if (to !== from) useBackStore.getState().setJump(from, to);
    navigation.navigate(to);
  };
}
