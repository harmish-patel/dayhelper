import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// True while the phone's "reduce motion" setting is on (Android: "Remove animations"). Starts false,
// reads the real value once, then follows changes while the app is open, so turning the setting off
// and coming back needs no restart.
export default function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) setReduced(value);
      })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}
