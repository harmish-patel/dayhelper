import * as appointmentData from '../appointments';
import * as profileData from '../profile';
import { fake } from './localDbTestUtils';

// What the Profile tab reads and writes, held in memory and faked at the data layer's functions,
// for screen tests that need exact entries. A write changes what the next read returns. Every fake
// is returned, so a test can check what was sent or make it fail.
type Row = any;

type Held = {
  patient: Row;
  upcoming?: Row[];
};

export function fakeProfile({ patient, upcoming = [] }: Held) {
  const held = { patient };

  return {
    getPatient: fake(profileData, 'getPatient', async () => ({
      photoFile: null,
      ...held.patient,
    })),
    getUpcoming: fake(
      appointmentData,
      'getUpcomingAppointments',
      async () => upcoming,
    ),
    savePatient: fake(
      profileData,
      'savePatientProfile',
      async (_db, _files, input: Row) => {
        held.patient = { ...held.patient, ...input };
      },
    ),
  };
}
