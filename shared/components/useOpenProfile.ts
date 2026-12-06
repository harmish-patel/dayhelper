import type { TabName } from '../store/prefStore';
import { useJumpTo } from '../navigation/useJumpTo';
import { requestProfileScrollTop } from '../utils/profileScroll';

// What the header avatar does: open the Profile tab, scrolled to the top (also when already there).
// `tab` is the tab the header is on, so Profile can offer the way back.
export function useOpenProfile(tab: TabName = 'Profile'): () => void {
  const jumpTo = useJumpTo(tab);
  return () => {
    jumpTo('Profile');
    requestProfileScrollTop();
  };
}
