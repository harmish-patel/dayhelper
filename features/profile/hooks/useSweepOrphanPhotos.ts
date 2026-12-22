import { useEffect } from 'react';

import { photoFiles } from '../../../localdb/expoFiles';
import { reportError } from '../../../shared/utils/reportError';
import type { PatientGate } from './usePatientGate.local';

// Once per launch, deletes the photo files no profile row names (left by a save the app was
// killed in). It runs only after the patient read came back WITHOUT an error (a null patient, the
// first launch, counts): on an unreadable database `keep` would be wrong and the user's only photo
// would go. The app's gate shows the problem screens instead of this part in every failure state.
export function useSweepOrphanPhotos(
  patient: PatientGate | null | undefined,
  error: Error | undefined,
) {
  useEffect(() => {
    if (error || patient === undefined) return;
    photoFiles
      .sweepOnce(patient?.photoFile ?? null)
      .catch((caught) => reportError(caught, 'sweep profile photos'));
  }, [patient, error]);
}
