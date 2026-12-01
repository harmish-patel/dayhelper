import { useState } from 'react';

import {
  computeChangeSincePrior,
  type AssessmentChange,
} from '../../utils/assessmentTrend';

// What the Profile chart card and the domain card show about the history, worked out from the
// entries the server returns (oldest first): the change since the prior visit, and which chart
// point is open in the details box (an entry id; none until a point is tapped).
export function useAlsfrsChart<T extends AssessmentChange & { id: string }>(
  assessments: T[],
) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = assessments.find((a) => a.id === selectedId) ?? null;
  return {
    change: computeChangeSincePrior(assessments),
    selected,
    select: setSelectedId,
    clear: () => setSelectedId(null),
  };
}
