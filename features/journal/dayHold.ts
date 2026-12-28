import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
} from 'react';

// While a field on the Journal holds unsaved text, the screen stays on the day it is on when
// midnight passes: moving on would drop the text with the day's cards.

// Holds the day; the returned function lets go.
type Hold = () => () => void;

export const DayHoldContext = createContext<Hold>(() => () => {});

// For a field's owner: holds the day for as long as `unsaved` is true and it is on screen.
export function useHoldDay(unsaved: boolean) {
  const hold = useContext(DayHoldContext);
  useLayoutEffect(() => (unsaved ? hold() : undefined), [unsaved, hold]);
}

// For the screen: whether any field holds the day, and what to put in DayHoldContext.
export function useDayHolds(): { held: boolean; hold: Hold } {
  const [count, setCount] = useState(0);
  const hold = useCallback(() => {
    setCount((n) => n + 1);
    return () => setCount((n) => n - 1);
  }, []);
  return { held: count > 0, hold };
}
