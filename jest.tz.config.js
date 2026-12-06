// Jest for the two extra time-zone runs in the pre-push hook (TZ=America/Chicago and
// TZ=Pacific/Auckland, after the full run in UTC; .githooks/pre-push). A calendar date such as "2026-03-14" must not shift with the phone's zone
// (#35), and UTC is the one zone where that fault can't show.
//
// Only test files that can catch a time-zone fault run here; every other test runs once, in UTC.
// Which ones can was measured on 2026-12-02 by breaking shared/utils/date.ts on purpose (parsing
// date-only values as UTC, and building "YYYY-MM-DD" from toISOString) and running the suite in
// both zones: the files below passed every time, so they are left out. Anything not listed,
// including every new test file, runs in all three zones. Local-flavor tests (`*.local.test.*`)
// are not in this config: the pre-push hook runs all of them in both zones with
// jest.local.config.js (`npm run test:tz:local`).
const base = require('./jest.config');

const NOT_DATE_SENSITIVE = [
  'features/alsfrs/assessmentTrend.test.ts',
  'features/appointments/hooks/appointmentForm.test.ts',
  'features/appointments/LogVisitOutcome.test.tsx',
  'features/careRoutines/TasksScreen.test.tsx',
  'features/journal/dayDots.test.ts',
  'features/medications/StopMedication.test.tsx',
  'features/profile/initials.test.ts',
  'localdb/expoSqlite.test.ts',
  'features/session/LoginScreen.test.tsx',
  'appName.test.ts',
  'features/session/SessionContext.test.tsx',
  'shared/components/TabHeader.test.tsx',
  'shared/ui/AppHeader.test.tsx',
  'shared/ui/BottomSheet.test.tsx',
  'shared/ui/PrimaryAddButton.test.tsx',
  'shared/utils/chartLabels.test.ts',
  'shared/utils/installGlobalErrorHandler.test.ts',
  'shared/utils/reportError.test.ts',
];

module.exports = {
  ...base,
  testPathIgnorePatterns: [
    ...base.testPathIgnorePatterns,
    ...NOT_DATE_SENSITIVE.map((file) => `<rootDir>/${file}$`),
  ],
};
