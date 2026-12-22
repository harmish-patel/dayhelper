import { useEffect, useRef, useState } from 'react';

import { KeyboardEvents } from './keyboardScroll';

// The height of the keyboard under a sheet, for placing its pinned footer on top of it.
// It starts at 0 and follows only the events that arrive while the sheet is on screen, so a sheet
// never opens with a keyboard left over from an earlier one (a hide event that did not come).
// While a finger is on the footer the height holds still, so a button is not moved away from under
// it: spread `touchProps` on the footer.
export default function useKeyboardUnderSheet(onScreen: boolean) {
  const [height, setHeight] = useState(0);
  const latest = useRef(0);
  const touched = useRef(false);

  useEffect(() => {
    if (!onScreen) return;
    const follow = (next: number) => {
      latest.current = next;
      if (!touched.current) setHeight(next);
    };
    const subscriptions = [
      KeyboardEvents.addListener('keyboardWillShow', (e) => follow(e.height)),
      KeyboardEvents.addListener('keyboardWillHide', () => follow(0)),
    ];
    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      latest.current = 0;
      touched.current = false;
      setHeight(0);
    };
  }, [onScreen]);

  const release = () => {
    touched.current = false;
    setHeight(latest.current);
  };
  const touchProps = {
    onTouchStart: () => {
      touched.current = true;
    },
    onTouchEnd: release,
    onTouchCancel: release,
  };

  return { height, touchProps };
}
