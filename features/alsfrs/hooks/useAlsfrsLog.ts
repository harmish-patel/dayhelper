import { useState } from 'react';

// How many entries the collapsed log shows.
export const RECENT_COUNT = 3;

// The "Post-visit ALSFRS-R log": the entries the data layer returns (oldest first) turned into the
// list the screen draws, newest first. The newest entry is the one tagged "CURRENT". The log
// shows three entries until the person asks for all of them, and offers that only when there
// are more than three.
export function useAlsfrsLog<T>(assessments: T[]) {
  const [expanded, setExpanded] = useState(false);
  const newestFirst = [...assessments].reverse();
  const count = newestFirst.length;
  const canExpand = count > RECENT_COUNT;
  const entries = expanded ? newestFirst : newestFirst.slice(0, RECENT_COUNT);
  return {
    entries,
    count,
    canExpand,
    expanded: canExpand && expanded,
    toggle: () => setExpanded((value) => !value),
  };
}
