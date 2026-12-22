import * as alsfrsData from '../alsfrs';
import * as appointmentData from '../appointments';
import * as profileData from '../profile';
import { fake } from './localDbTestUtils';

// What the Profile tab reads and writes, held in memory and faked at the data layer's functions,
// for screen tests that need exact entries. A write changes what the next read returns. Every fake
// is returned, so a test can check what was sent or make it fail.
type Row = any;

type Held = {
  patient: Row;
  assessments?: Row[];
  upcoming?: Row[];
  todayVisits?: Row[];
  pastVisits?: Row[];
};

export function fakeProfile({
  patient,
  assessments = [],
  upcoming = [],
  todayVisits = [],
  pastVisits = [],
}: Held) {
  const held = { patient, assessments };

  return {
    getPatient: fake(profileData, 'getPatient', async () => ({
      photoFile: null,
      ...held.patient,
    })),
    getAssessments: fake(alsfrsData, 'getFunctionalAssessments', async () =>
      held.assessments.map((entry) => ({ ...entry })),
    ),
    getUpcoming: fake(
      appointmentData,
      'getUpcomingAppointments',
      async () => upcoming,
    ),
    getVisits: fake(alsfrsData, 'getAlsfrsVisits', async () => ({
      todayVisits,
      pastVisits,
    })),
    savePatient: fake(
      profileData,
      'savePatientProfile',
      async (_db, _files, input: Row) => {
        held.patient = { ...held.patient, ...input };
      },
    ),
    create: fake(
      alsfrsData,
      'createFunctionalAssessment',
      async (_db, input: Row) => {
        held.assessments = [...held.assessments, { ...input, id: 'new' }];
      },
    ),
    update: fake(
      alsfrsData,
      'updateFunctionalAssessment',
      async (_db, id: string, input: Row) => {
        held.assessments = held.assessments.map((entry) =>
          entry.id === id ? { ...entry, ...input } : entry,
        );
      },
    ),
    remove: fake(
      alsfrsData,
      'deleteFunctionalAssessment',
      async (_db, id: string) => {
        held.assessments = held.assessments.filter((entry) => entry.id !== id);
        return true;
      },
    ),
  };
}
