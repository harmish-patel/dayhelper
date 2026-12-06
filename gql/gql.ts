/* eslint-disable */
import * as types from './graphql';
import { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';

/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
  '\n  query AlsfrsVisits($today: Date!) {\n    todayVisits: appointmentsForDate(date: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      outcome\n      appointment {\n        id\n        title\n      }\n    }\n    pastVisits: pastAppointmentOccurrences(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      outcome\n      appointment {\n        id\n        title\n      }\n    }\n  }\n': typeof types.AlsfrsVisitsDocument;
  '\n  mutation CreateFunctionalAssessment($input: FunctionalAssessmentInput!) {\n    createFunctionalAssessment(input: $input) {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n  }\n': typeof types.CreateFunctionalAssessmentDocument;
  '\n  mutation UpdateFunctionalAssessment(\n    $id: ID!\n    $input: FunctionalAssessmentInput!\n  ) {\n    updateFunctionalAssessment(id: $id, input: $input) {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n  }\n': typeof types.UpdateFunctionalAssessmentDocument;
  '\n  mutation DeleteFunctionalAssessment($id: ID!) {\n    deleteFunctionalAssessment(id: $id)\n  }\n': typeof types.DeleteFunctionalAssessmentDocument;
  '\n  query LatestAlsfrs {\n    functionalAssessments {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      weightLbs\n    }\n  }\n': typeof types.LatestAlsfrsDocument;
  '\n  mutation CreateAppointment($today: Date!, $input: AppointmentInput!) {\n    createAppointment(today: $today, input: $input) {\n      id\n      title\n      notes\n      scheduleFrom\n      timeOfDay\n      providerName\n      location\n      modality\n    }\n  }\n': typeof types.CreateAppointmentDocument;
  '\n  mutation LogAppointmentOutcome(\n    $occurrenceId: ID!\n    $today: Date!\n    $outcome: VisitOutcome\n    $visitSummary: String\n  ) {\n    logAppointmentOutcome(\n      occurrenceId: $occurrenceId\n      today: $today\n      outcome: $outcome\n      visitSummary: $visitSummary\n    ) {\n      id\n      outcome\n      visitSummary\n      logged\n    }\n  }\n': typeof types.LogAppointmentOutcomeDocument;
  '\n  mutation SetAppointmentPrepNotes($occurrenceId: ID!, $prepNotes: String) {\n    setAppointmentPrepNotes(\n      occurrenceId: $occurrenceId\n      prepNotes: $prepNotes\n    ) {\n      id\n      prepNotes\n    }\n  }\n': typeof types.SetAppointmentPrepNotesDocument;
  '\n  mutation UpdateAppointment(\n    $id: ID!\n    $today: Date!\n    $input: AppointmentInput!\n  ) {\n    updateAppointment(id: $id, today: $today, input: $input) {\n      id\n      title\n      notes\n      scheduleFrom\n      timeOfDay\n      providerName\n      location\n      modality\n    }\n  }\n': typeof types.UpdateAppointmentDocument;
  '\n  query PreviewAppointmentChange(\n    $id: ID\n    $today: Date!\n    $input: AppointmentInput!\n  ) {\n    previewAppointmentChange(id: $id, today: $today, input: $input) {\n      firstChangedDate\n      backfillFrom\n      nextOccurrence\n      today {\n        date\n        timeOfDay\n        logged\n        change\n      }\n      prepNotesMoves {\n        fromDate\n        toDate\n      }\n    }\n  }\n': typeof types.PreviewAppointmentChangeDocument;
  '\n  query UpcomingAppointments($today: Date!) {\n    upcomingAppointments(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      location\n      modality\n      prepNotes\n      logged\n      appointment {\n        id\n        title\n        notes\n        scheduleFrom\n        startDate\n        visitsRemaining(today: $today)\n        repeat {\n          frequency\n          interval\n          weekdays\n          endsOn\n          occurrenceCount\n        }\n      }\n    }\n  }\n': typeof types.UpcomingAppointmentsDocument;
  '\n  query PastAppointments($today: Date!) {\n    pastAppointmentOccurrences(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      location\n      modality\n      outcome\n      visitSummary\n      prepNotes\n      logged\n      needsOutcome(today: $today)\n      appointment {\n        id\n        title\n        notes\n        repeat {\n          frequency\n        }\n      }\n    }\n  }\n': typeof types.PastAppointmentsDocument;
  '\n  query VisitsNeedingOutcomeCount($today: Date!) {\n    visitsNeedingOutcomeCount(today: $today)\n  }\n': typeof types.VisitsNeedingOutcomeCountDocument;
  '\n  mutation SetCareRoutineDone(\n    $occurrenceId: ID!\n    $today: Date!\n    $done: Boolean!\n  ) {\n    setCareRoutineDone(\n      occurrenceId: $occurrenceId\n      today: $today\n      done: $done\n    ) {\n      id\n      date\n      timeOfDay\n      durationMinutes\n      done\n      note\n      routine {\n        id\n        title\n        category\n      }\n    }\n  }\n': typeof types.SetCareRoutineDoneDocument;
  '\n  mutation SetCareRoutineNote(\n    $occurrenceId: ID!\n    $today: Date!\n    $note: String\n  ) {\n    setCareRoutineNote(\n      occurrenceId: $occurrenceId\n      today: $today\n      note: $note\n    ) {\n      id\n      date\n      timeOfDay\n      durationMinutes\n      done\n      note\n      routine {\n        id\n        title\n        category\n      }\n    }\n  }\n': typeof types.SetCareRoutineNoteDocument;
  '\n  query PreviewCareRoutineChange(\n    $id: ID\n    $today: Date!\n    $input: CareRoutineInput!\n  ) {\n    previewCareRoutineChange(id: $id, today: $today, input: $input) {\n      firstChangedDate\n      backfillFrom\n      nextOccurrence\n      today {\n        date\n        timeOfDay\n        logged\n        change\n      }\n    }\n  }\n': typeof types.PreviewCareRoutineChangeDocument;
  '\n  mutation CreateCareRoutine($today: Date!, $input: CareRoutineInput!) {\n    createCareRoutine(today: $today, input: $input) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n  }\n': typeof types.CreateCareRoutineDocument;
  '\n  mutation UpdateCareRoutine(\n    $id: ID!\n    $today: Date!\n    $input: CareRoutineInput!\n  ) {\n    updateCareRoutine(id: $id, today: $today, input: $input) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      startDate\n      scheduleFrom\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n  }\n': typeof types.UpdateCareRoutineDocument;
  '\n  mutation EndCareRoutine($id: ID!, $today: Date!) {\n    endCareRoutine(id: $id, today: $today) {\n      id\n      endDate\n    }\n  }\n': typeof types.EndCareRoutineDocument;
  '\n  mutation DeleteCareRoutine($id: ID!) {\n    deleteCareRoutine(id: $id)\n  }\n': typeof types.DeleteCareRoutineDocument;
  '\n  query CareRoutines($today: Date!) {\n    careRoutines(activeOn: $today) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      startDate\n      hasLoggedSession\n      scheduleFrom\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n    careRoutinesForDate(date: $today) {\n      id\n      routine {\n        id\n      }\n    }\n    careRoutineDaySummary(date: $today) {\n      date\n      scheduled\n      logged\n    }\n  }\n': typeof types.CareRoutinesDocument;
  '\n  query JournalScreen_CalendarStrip($from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(from: $from, to: $to) {\n      entryDate\n      overallFeeling\n    }\n    stripVisits: appointmentOccurrencesInRange(from: $from, to: $to) {\n      id\n      date\n    }\n    stripRoutines: careRoutineOccurrencesInRange(from: $from, to: $to) {\n      id\n      date\n    }\n  }\n': typeof types.JournalScreen_CalendarStripDocument;
  '\n  query JournalScreen_DayView($date: Date!) {\n    dayView: journalDayView(date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n        energyLevel\n        symptoms\n        topics\n      }\n      medications {\n        id\n        medication {\n          id\n          name\n        }\n        note\n        doses {\n          id\n          date\n          timeOfDay\n          dosage\n          taken\n          takenAt\n        }\n      }\n      appointments {\n        id\n        timeOfDay\n        providerName\n        outcome\n        visitSummary\n        logged\n        prepNotes\n        appointment {\n          id\n          title\n          notes\n        }\n      }\n      careRoutines {\n        id\n        date\n        timeOfDay\n        durationMinutes\n        done\n        note\n        routine {\n          id\n          title\n          category\n        }\n      }\n    }\n    appointmentSummary: appointmentDaySummary(date: $date) {\n      date\n      scheduled\n      logged\n    }\n  }\n': typeof types.JournalScreen_DayViewDocument;
  '\n  mutation SaveJournalEntry($input: SaveJournalEntryInput!, $today: Date!) {\n    saveJournalEntry(input: $input, today: $today) {\n      id\n      entryDate\n      overallFeeling\n      notes\n      energyLevel\n      symptoms\n      topics\n      createdAt\n      updatedAt\n    }\n  }\n': typeof types.SaveJournalEntryDocument;
  '\n  query PreviewMedicationChange(\n    $today: Date!\n    $id: ID\n    $input: MedicationInput!\n  ) {\n    previewMedicationChange(today: $today, id: $id, input: $input) {\n      firstChangedDate\n      backfillFrom\n      today {\n        timeOfDay\n        dosage\n        taken\n        change\n      }\n    }\n  }\n': typeof types.PreviewMedicationChangeDocument;
  '\n  mutation CreateMedication($today: Date!, $input: MedicationInput!) {\n    createMedication(today: $today, input: $input) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n': typeof types.CreateMedicationDocument;
  '\n  query MedicationsTab_Physician {\n    myPatient {\n      id\n      physicianName\n    }\n  }\n': typeof types.MedicationsTab_PhysicianDocument;
  '\n  mutation UpdateMedication($id: ID!, $today: Date!, $input: MedicationInput!) {\n    updateMedication(id: $id, today: $today, input: $input) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n': typeof types.UpdateMedicationDocument;
  '\n  mutation EndMedication($id: ID!, $today: Date!) {\n    endMedication(id: $id, today: $today) {\n      id\n      endDate\n    }\n  }\n': typeof types.EndMedicationDocument;
  '\n  mutation DeleteMedication($id: ID!, $today: Date!) {\n    deleteMedication(id: $id, today: $today)\n  }\n': typeof types.DeleteMedicationDocument;
  '\n  query MedicationsTab_List($activeOn: Date) {\n    medications(activeOn: $activeOn) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      hasLoggedDose\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n': typeof types.MedicationsTab_ListDocument;
  '\n  query MedicationsTab_DosesForDay($date: Date!) {\n    medicationsForDate(date: $date) {\n      id\n      doses {\n        id\n        taken\n      }\n    }\n  }\n': typeof types.MedicationsTab_DosesForDayDocument;
  '\n  mutation SetDoseTaken($doseId: ID!, $today: Date!, $taken: Boolean!) {\n    setDoseTaken(doseId: $doseId, today: $today, taken: $taken) {\n      id\n      date\n      timeOfDay\n      dosage\n      taken\n      takenAt\n    }\n  }\n': typeof types.SetDoseTakenDocument;
  '\n  mutation SetMedicationNote(\n    $medicationId: ID!\n    $date: Date!\n    $today: Date!\n    $note: String\n  ) {\n    setMedicationNote(\n      medicationId: $medicationId\n      date: $date\n      today: $today\n      note: $note\n    ) {\n      id\n      note\n    }\n  }\n': typeof types.SetMedicationNoteDocument;
  '\n  query HeaderPatient {\n    myPatient {\n      id\n      name\n    }\n  }\n': typeof types.HeaderPatientDocument;
  '\n  query ProfileScreen($today: Date!) {\n    patient: myPatient {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosisYearMonth\n      underEvaluation\n      physicianName\n      careCenterName\n      physicianPhone\n      carePartnerName\n      carePartnerRelation\n    }\n    functionalAssessments {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n    upcomingAppointments(today: $today) {\n      id\n      date\n    }\n  }\n': typeof types.ProfileScreenDocument;
  '\n  mutation UpdatePatientProfile($input: PatientProfileInput!) {\n    updatePatientProfile(input: $input) {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosisYearMonth\n      underEvaluation\n      physicianName\n      careCenterName\n      physicianPhone\n      carePartnerName\n      carePartnerRelation\n    }\n  }\n': typeof types.UpdatePatientProfileDocument;
  '\n  query RestoreSession {\n    me {\n      id\n      username\n    }\n  }\n': typeof types.RestoreSessionDocument;
  '\n  query GetPatient {\n    myPatient {\n      id\n    }\n  }\n': typeof types.GetPatientDocument;
  '\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      token\n      user {\n        id\n        username\n      }\n    }\n  }\n': typeof types.LoginDocument;
};
const documents: Documents = {
  '\n  query AlsfrsVisits($today: Date!) {\n    todayVisits: appointmentsForDate(date: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      outcome\n      appointment {\n        id\n        title\n      }\n    }\n    pastVisits: pastAppointmentOccurrences(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      outcome\n      appointment {\n        id\n        title\n      }\n    }\n  }\n':
    types.AlsfrsVisitsDocument,
  '\n  mutation CreateFunctionalAssessment($input: FunctionalAssessmentInput!) {\n    createFunctionalAssessment(input: $input) {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n  }\n':
    types.CreateFunctionalAssessmentDocument,
  '\n  mutation UpdateFunctionalAssessment(\n    $id: ID!\n    $input: FunctionalAssessmentInput!\n  ) {\n    updateFunctionalAssessment(id: $id, input: $input) {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n  }\n':
    types.UpdateFunctionalAssessmentDocument,
  '\n  mutation DeleteFunctionalAssessment($id: ID!) {\n    deleteFunctionalAssessment(id: $id)\n  }\n':
    types.DeleteFunctionalAssessmentDocument,
  '\n  query LatestAlsfrs {\n    functionalAssessments {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      weightLbs\n    }\n  }\n':
    types.LatestAlsfrsDocument,
  '\n  mutation CreateAppointment($today: Date!, $input: AppointmentInput!) {\n    createAppointment(today: $today, input: $input) {\n      id\n      title\n      notes\n      scheduleFrom\n      timeOfDay\n      providerName\n      location\n      modality\n    }\n  }\n':
    types.CreateAppointmentDocument,
  '\n  mutation LogAppointmentOutcome(\n    $occurrenceId: ID!\n    $today: Date!\n    $outcome: VisitOutcome\n    $visitSummary: String\n  ) {\n    logAppointmentOutcome(\n      occurrenceId: $occurrenceId\n      today: $today\n      outcome: $outcome\n      visitSummary: $visitSummary\n    ) {\n      id\n      outcome\n      visitSummary\n      logged\n    }\n  }\n':
    types.LogAppointmentOutcomeDocument,
  '\n  mutation SetAppointmentPrepNotes($occurrenceId: ID!, $prepNotes: String) {\n    setAppointmentPrepNotes(\n      occurrenceId: $occurrenceId\n      prepNotes: $prepNotes\n    ) {\n      id\n      prepNotes\n    }\n  }\n':
    types.SetAppointmentPrepNotesDocument,
  '\n  mutation UpdateAppointment(\n    $id: ID!\n    $today: Date!\n    $input: AppointmentInput!\n  ) {\n    updateAppointment(id: $id, today: $today, input: $input) {\n      id\n      title\n      notes\n      scheduleFrom\n      timeOfDay\n      providerName\n      location\n      modality\n    }\n  }\n':
    types.UpdateAppointmentDocument,
  '\n  query PreviewAppointmentChange(\n    $id: ID\n    $today: Date!\n    $input: AppointmentInput!\n  ) {\n    previewAppointmentChange(id: $id, today: $today, input: $input) {\n      firstChangedDate\n      backfillFrom\n      nextOccurrence\n      today {\n        date\n        timeOfDay\n        logged\n        change\n      }\n      prepNotesMoves {\n        fromDate\n        toDate\n      }\n    }\n  }\n':
    types.PreviewAppointmentChangeDocument,
  '\n  query UpcomingAppointments($today: Date!) {\n    upcomingAppointments(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      location\n      modality\n      prepNotes\n      logged\n      appointment {\n        id\n        title\n        notes\n        scheduleFrom\n        startDate\n        visitsRemaining(today: $today)\n        repeat {\n          frequency\n          interval\n          weekdays\n          endsOn\n          occurrenceCount\n        }\n      }\n    }\n  }\n':
    types.UpcomingAppointmentsDocument,
  '\n  query PastAppointments($today: Date!) {\n    pastAppointmentOccurrences(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      location\n      modality\n      outcome\n      visitSummary\n      prepNotes\n      logged\n      needsOutcome(today: $today)\n      appointment {\n        id\n        title\n        notes\n        repeat {\n          frequency\n        }\n      }\n    }\n  }\n':
    types.PastAppointmentsDocument,
  '\n  query VisitsNeedingOutcomeCount($today: Date!) {\n    visitsNeedingOutcomeCount(today: $today)\n  }\n':
    types.VisitsNeedingOutcomeCountDocument,
  '\n  mutation SetCareRoutineDone(\n    $occurrenceId: ID!\n    $today: Date!\n    $done: Boolean!\n  ) {\n    setCareRoutineDone(\n      occurrenceId: $occurrenceId\n      today: $today\n      done: $done\n    ) {\n      id\n      date\n      timeOfDay\n      durationMinutes\n      done\n      note\n      routine {\n        id\n        title\n        category\n      }\n    }\n  }\n':
    types.SetCareRoutineDoneDocument,
  '\n  mutation SetCareRoutineNote(\n    $occurrenceId: ID!\n    $today: Date!\n    $note: String\n  ) {\n    setCareRoutineNote(\n      occurrenceId: $occurrenceId\n      today: $today\n      note: $note\n    ) {\n      id\n      date\n      timeOfDay\n      durationMinutes\n      done\n      note\n      routine {\n        id\n        title\n        category\n      }\n    }\n  }\n':
    types.SetCareRoutineNoteDocument,
  '\n  query PreviewCareRoutineChange(\n    $id: ID\n    $today: Date!\n    $input: CareRoutineInput!\n  ) {\n    previewCareRoutineChange(id: $id, today: $today, input: $input) {\n      firstChangedDate\n      backfillFrom\n      nextOccurrence\n      today {\n        date\n        timeOfDay\n        logged\n        change\n      }\n    }\n  }\n':
    types.PreviewCareRoutineChangeDocument,
  '\n  mutation CreateCareRoutine($today: Date!, $input: CareRoutineInput!) {\n    createCareRoutine(today: $today, input: $input) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n  }\n':
    types.CreateCareRoutineDocument,
  '\n  mutation UpdateCareRoutine(\n    $id: ID!\n    $today: Date!\n    $input: CareRoutineInput!\n  ) {\n    updateCareRoutine(id: $id, today: $today, input: $input) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      startDate\n      scheduleFrom\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n  }\n':
    types.UpdateCareRoutineDocument,
  '\n  mutation EndCareRoutine($id: ID!, $today: Date!) {\n    endCareRoutine(id: $id, today: $today) {\n      id\n      endDate\n    }\n  }\n':
    types.EndCareRoutineDocument,
  '\n  mutation DeleteCareRoutine($id: ID!) {\n    deleteCareRoutine(id: $id)\n  }\n':
    types.DeleteCareRoutineDocument,
  '\n  query CareRoutines($today: Date!) {\n    careRoutines(activeOn: $today) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      startDate\n      hasLoggedSession\n      scheduleFrom\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n    careRoutinesForDate(date: $today) {\n      id\n      routine {\n        id\n      }\n    }\n    careRoutineDaySummary(date: $today) {\n      date\n      scheduled\n      logged\n    }\n  }\n':
    types.CareRoutinesDocument,
  '\n  query JournalScreen_CalendarStrip($from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(from: $from, to: $to) {\n      entryDate\n      overallFeeling\n    }\n    stripVisits: appointmentOccurrencesInRange(from: $from, to: $to) {\n      id\n      date\n    }\n    stripRoutines: careRoutineOccurrencesInRange(from: $from, to: $to) {\n      id\n      date\n    }\n  }\n':
    types.JournalScreen_CalendarStripDocument,
  '\n  query JournalScreen_DayView($date: Date!) {\n    dayView: journalDayView(date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n        energyLevel\n        symptoms\n        topics\n      }\n      medications {\n        id\n        medication {\n          id\n          name\n        }\n        note\n        doses {\n          id\n          date\n          timeOfDay\n          dosage\n          taken\n          takenAt\n        }\n      }\n      appointments {\n        id\n        timeOfDay\n        providerName\n        outcome\n        visitSummary\n        logged\n        prepNotes\n        appointment {\n          id\n          title\n          notes\n        }\n      }\n      careRoutines {\n        id\n        date\n        timeOfDay\n        durationMinutes\n        done\n        note\n        routine {\n          id\n          title\n          category\n        }\n      }\n    }\n    appointmentSummary: appointmentDaySummary(date: $date) {\n      date\n      scheduled\n      logged\n    }\n  }\n':
    types.JournalScreen_DayViewDocument,
  '\n  mutation SaveJournalEntry($input: SaveJournalEntryInput!, $today: Date!) {\n    saveJournalEntry(input: $input, today: $today) {\n      id\n      entryDate\n      overallFeeling\n      notes\n      energyLevel\n      symptoms\n      topics\n      createdAt\n      updatedAt\n    }\n  }\n':
    types.SaveJournalEntryDocument,
  '\n  query PreviewMedicationChange(\n    $today: Date!\n    $id: ID\n    $input: MedicationInput!\n  ) {\n    previewMedicationChange(today: $today, id: $id, input: $input) {\n      firstChangedDate\n      backfillFrom\n      today {\n        timeOfDay\n        dosage\n        taken\n        change\n      }\n    }\n  }\n':
    types.PreviewMedicationChangeDocument,
  '\n  mutation CreateMedication($today: Date!, $input: MedicationInput!) {\n    createMedication(today: $today, input: $input) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n':
    types.CreateMedicationDocument,
  '\n  query MedicationsTab_Physician {\n    myPatient {\n      id\n      physicianName\n    }\n  }\n':
    types.MedicationsTab_PhysicianDocument,
  '\n  mutation UpdateMedication($id: ID!, $today: Date!, $input: MedicationInput!) {\n    updateMedication(id: $id, today: $today, input: $input) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n':
    types.UpdateMedicationDocument,
  '\n  mutation EndMedication($id: ID!, $today: Date!) {\n    endMedication(id: $id, today: $today) {\n      id\n      endDate\n    }\n  }\n':
    types.EndMedicationDocument,
  '\n  mutation DeleteMedication($id: ID!, $today: Date!) {\n    deleteMedication(id: $id, today: $today)\n  }\n':
    types.DeleteMedicationDocument,
  '\n  query MedicationsTab_List($activeOn: Date) {\n    medications(activeOn: $activeOn) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      hasLoggedDose\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n':
    types.MedicationsTab_ListDocument,
  '\n  query MedicationsTab_DosesForDay($date: Date!) {\n    medicationsForDate(date: $date) {\n      id\n      doses {\n        id\n        taken\n      }\n    }\n  }\n':
    types.MedicationsTab_DosesForDayDocument,
  '\n  mutation SetDoseTaken($doseId: ID!, $today: Date!, $taken: Boolean!) {\n    setDoseTaken(doseId: $doseId, today: $today, taken: $taken) {\n      id\n      date\n      timeOfDay\n      dosage\n      taken\n      takenAt\n    }\n  }\n':
    types.SetDoseTakenDocument,
  '\n  mutation SetMedicationNote(\n    $medicationId: ID!\n    $date: Date!\n    $today: Date!\n    $note: String\n  ) {\n    setMedicationNote(\n      medicationId: $medicationId\n      date: $date\n      today: $today\n      note: $note\n    ) {\n      id\n      note\n    }\n  }\n':
    types.SetMedicationNoteDocument,
  '\n  query HeaderPatient {\n    myPatient {\n      id\n      name\n    }\n  }\n':
    types.HeaderPatientDocument,
  '\n  query ProfileScreen($today: Date!) {\n    patient: myPatient {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosisYearMonth\n      underEvaluation\n      physicianName\n      careCenterName\n      physicianPhone\n      carePartnerName\n      carePartnerRelation\n    }\n    functionalAssessments {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n    upcomingAppointments(today: $today) {\n      id\n      date\n    }\n  }\n':
    types.ProfileScreenDocument,
  '\n  mutation UpdatePatientProfile($input: PatientProfileInput!) {\n    updatePatientProfile(input: $input) {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosisYearMonth\n      underEvaluation\n      physicianName\n      careCenterName\n      physicianPhone\n      carePartnerName\n      carePartnerRelation\n    }\n  }\n':
    types.UpdatePatientProfileDocument,
  '\n  query RestoreSession {\n    me {\n      id\n      username\n    }\n  }\n':
    types.RestoreSessionDocument,
  '\n  query GetPatient {\n    myPatient {\n      id\n    }\n  }\n':
    types.GetPatientDocument,
  '\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      token\n      user {\n        id\n        username\n      }\n    }\n  }\n':
    types.LoginDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 *
 *
 * @example
 * ```ts
 * const query = graphql(`query GetUser($id: ID!) { user(id: $id) { name } }`);
 * ```
 *
 * The query argument is unknown!
 * Please regenerate the types.
 */
export function graphql(source: string): unknown;

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query AlsfrsVisits($today: Date!) {\n    todayVisits: appointmentsForDate(date: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      outcome\n      appointment {\n        id\n        title\n      }\n    }\n    pastVisits: pastAppointmentOccurrences(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      outcome\n      appointment {\n        id\n        title\n      }\n    }\n  }\n',
): (typeof documents)['\n  query AlsfrsVisits($today: Date!) {\n    todayVisits: appointmentsForDate(date: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      outcome\n      appointment {\n        id\n        title\n      }\n    }\n    pastVisits: pastAppointmentOccurrences(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      outcome\n      appointment {\n        id\n        title\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation CreateFunctionalAssessment($input: FunctionalAssessmentInput!) {\n    createFunctionalAssessment(input: $input) {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n  }\n',
): (typeof documents)['\n  mutation CreateFunctionalAssessment($input: FunctionalAssessmentInput!) {\n    createFunctionalAssessment(input: $input) {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation UpdateFunctionalAssessment(\n    $id: ID!\n    $input: FunctionalAssessmentInput!\n  ) {\n    updateFunctionalAssessment(id: $id, input: $input) {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n  }\n',
): (typeof documents)['\n  mutation UpdateFunctionalAssessment(\n    $id: ID!\n    $input: FunctionalAssessmentInput!\n  ) {\n    updateFunctionalAssessment(id: $id, input: $input) {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation DeleteFunctionalAssessment($id: ID!) {\n    deleteFunctionalAssessment(id: $id)\n  }\n',
): (typeof documents)['\n  mutation DeleteFunctionalAssessment($id: ID!) {\n    deleteFunctionalAssessment(id: $id)\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query LatestAlsfrs {\n    functionalAssessments {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      weightLbs\n    }\n  }\n',
): (typeof documents)['\n  query LatestAlsfrs {\n    functionalAssessments {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      weightLbs\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation CreateAppointment($today: Date!, $input: AppointmentInput!) {\n    createAppointment(today: $today, input: $input) {\n      id\n      title\n      notes\n      scheduleFrom\n      timeOfDay\n      providerName\n      location\n      modality\n    }\n  }\n',
): (typeof documents)['\n  mutation CreateAppointment($today: Date!, $input: AppointmentInput!) {\n    createAppointment(today: $today, input: $input) {\n      id\n      title\n      notes\n      scheduleFrom\n      timeOfDay\n      providerName\n      location\n      modality\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation LogAppointmentOutcome(\n    $occurrenceId: ID!\n    $today: Date!\n    $outcome: VisitOutcome\n    $visitSummary: String\n  ) {\n    logAppointmentOutcome(\n      occurrenceId: $occurrenceId\n      today: $today\n      outcome: $outcome\n      visitSummary: $visitSummary\n    ) {\n      id\n      outcome\n      visitSummary\n      logged\n    }\n  }\n',
): (typeof documents)['\n  mutation LogAppointmentOutcome(\n    $occurrenceId: ID!\n    $today: Date!\n    $outcome: VisitOutcome\n    $visitSummary: String\n  ) {\n    logAppointmentOutcome(\n      occurrenceId: $occurrenceId\n      today: $today\n      outcome: $outcome\n      visitSummary: $visitSummary\n    ) {\n      id\n      outcome\n      visitSummary\n      logged\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation SetAppointmentPrepNotes($occurrenceId: ID!, $prepNotes: String) {\n    setAppointmentPrepNotes(\n      occurrenceId: $occurrenceId\n      prepNotes: $prepNotes\n    ) {\n      id\n      prepNotes\n    }\n  }\n',
): (typeof documents)['\n  mutation SetAppointmentPrepNotes($occurrenceId: ID!, $prepNotes: String) {\n    setAppointmentPrepNotes(\n      occurrenceId: $occurrenceId\n      prepNotes: $prepNotes\n    ) {\n      id\n      prepNotes\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation UpdateAppointment(\n    $id: ID!\n    $today: Date!\n    $input: AppointmentInput!\n  ) {\n    updateAppointment(id: $id, today: $today, input: $input) {\n      id\n      title\n      notes\n      scheduleFrom\n      timeOfDay\n      providerName\n      location\n      modality\n    }\n  }\n',
): (typeof documents)['\n  mutation UpdateAppointment(\n    $id: ID!\n    $today: Date!\n    $input: AppointmentInput!\n  ) {\n    updateAppointment(id: $id, today: $today, input: $input) {\n      id\n      title\n      notes\n      scheduleFrom\n      timeOfDay\n      providerName\n      location\n      modality\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query PreviewAppointmentChange(\n    $id: ID\n    $today: Date!\n    $input: AppointmentInput!\n  ) {\n    previewAppointmentChange(id: $id, today: $today, input: $input) {\n      firstChangedDate\n      backfillFrom\n      nextOccurrence\n      today {\n        date\n        timeOfDay\n        logged\n        change\n      }\n      prepNotesMoves {\n        fromDate\n        toDate\n      }\n    }\n  }\n',
): (typeof documents)['\n  query PreviewAppointmentChange(\n    $id: ID\n    $today: Date!\n    $input: AppointmentInput!\n  ) {\n    previewAppointmentChange(id: $id, today: $today, input: $input) {\n      firstChangedDate\n      backfillFrom\n      nextOccurrence\n      today {\n        date\n        timeOfDay\n        logged\n        change\n      }\n      prepNotesMoves {\n        fromDate\n        toDate\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query UpcomingAppointments($today: Date!) {\n    upcomingAppointments(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      location\n      modality\n      prepNotes\n      logged\n      appointment {\n        id\n        title\n        notes\n        scheduleFrom\n        startDate\n        visitsRemaining(today: $today)\n        repeat {\n          frequency\n          interval\n          weekdays\n          endsOn\n          occurrenceCount\n        }\n      }\n    }\n  }\n',
): (typeof documents)['\n  query UpcomingAppointments($today: Date!) {\n    upcomingAppointments(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      location\n      modality\n      prepNotes\n      logged\n      appointment {\n        id\n        title\n        notes\n        scheduleFrom\n        startDate\n        visitsRemaining(today: $today)\n        repeat {\n          frequency\n          interval\n          weekdays\n          endsOn\n          occurrenceCount\n        }\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query PastAppointments($today: Date!) {\n    pastAppointmentOccurrences(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      location\n      modality\n      outcome\n      visitSummary\n      prepNotes\n      logged\n      needsOutcome(today: $today)\n      appointment {\n        id\n        title\n        notes\n        repeat {\n          frequency\n        }\n      }\n    }\n  }\n',
): (typeof documents)['\n  query PastAppointments($today: Date!) {\n    pastAppointmentOccurrences(today: $today) {\n      id\n      date\n      timeOfDay\n      providerName\n      location\n      modality\n      outcome\n      visitSummary\n      prepNotes\n      logged\n      needsOutcome(today: $today)\n      appointment {\n        id\n        title\n        notes\n        repeat {\n          frequency\n        }\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query VisitsNeedingOutcomeCount($today: Date!) {\n    visitsNeedingOutcomeCount(today: $today)\n  }\n',
): (typeof documents)['\n  query VisitsNeedingOutcomeCount($today: Date!) {\n    visitsNeedingOutcomeCount(today: $today)\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation SetCareRoutineDone(\n    $occurrenceId: ID!\n    $today: Date!\n    $done: Boolean!\n  ) {\n    setCareRoutineDone(\n      occurrenceId: $occurrenceId\n      today: $today\n      done: $done\n    ) {\n      id\n      date\n      timeOfDay\n      durationMinutes\n      done\n      note\n      routine {\n        id\n        title\n        category\n      }\n    }\n  }\n',
): (typeof documents)['\n  mutation SetCareRoutineDone(\n    $occurrenceId: ID!\n    $today: Date!\n    $done: Boolean!\n  ) {\n    setCareRoutineDone(\n      occurrenceId: $occurrenceId\n      today: $today\n      done: $done\n    ) {\n      id\n      date\n      timeOfDay\n      durationMinutes\n      done\n      note\n      routine {\n        id\n        title\n        category\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation SetCareRoutineNote(\n    $occurrenceId: ID!\n    $today: Date!\n    $note: String\n  ) {\n    setCareRoutineNote(\n      occurrenceId: $occurrenceId\n      today: $today\n      note: $note\n    ) {\n      id\n      date\n      timeOfDay\n      durationMinutes\n      done\n      note\n      routine {\n        id\n        title\n        category\n      }\n    }\n  }\n',
): (typeof documents)['\n  mutation SetCareRoutineNote(\n    $occurrenceId: ID!\n    $today: Date!\n    $note: String\n  ) {\n    setCareRoutineNote(\n      occurrenceId: $occurrenceId\n      today: $today\n      note: $note\n    ) {\n      id\n      date\n      timeOfDay\n      durationMinutes\n      done\n      note\n      routine {\n        id\n        title\n        category\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query PreviewCareRoutineChange(\n    $id: ID\n    $today: Date!\n    $input: CareRoutineInput!\n  ) {\n    previewCareRoutineChange(id: $id, today: $today, input: $input) {\n      firstChangedDate\n      backfillFrom\n      nextOccurrence\n      today {\n        date\n        timeOfDay\n        logged\n        change\n      }\n    }\n  }\n',
): (typeof documents)['\n  query PreviewCareRoutineChange(\n    $id: ID\n    $today: Date!\n    $input: CareRoutineInput!\n  ) {\n    previewCareRoutineChange(id: $id, today: $today, input: $input) {\n      firstChangedDate\n      backfillFrom\n      nextOccurrence\n      today {\n        date\n        timeOfDay\n        logged\n        change\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation CreateCareRoutine($today: Date!, $input: CareRoutineInput!) {\n    createCareRoutine(today: $today, input: $input) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n  }\n',
): (typeof documents)['\n  mutation CreateCareRoutine($today: Date!, $input: CareRoutineInput!) {\n    createCareRoutine(today: $today, input: $input) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation UpdateCareRoutine(\n    $id: ID!\n    $today: Date!\n    $input: CareRoutineInput!\n  ) {\n    updateCareRoutine(id: $id, today: $today, input: $input) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      startDate\n      scheduleFrom\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n  }\n',
): (typeof documents)['\n  mutation UpdateCareRoutine(\n    $id: ID!\n    $today: Date!\n    $input: CareRoutineInput!\n  ) {\n    updateCareRoutine(id: $id, today: $today, input: $input) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      startDate\n      scheduleFrom\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation EndCareRoutine($id: ID!, $today: Date!) {\n    endCareRoutine(id: $id, today: $today) {\n      id\n      endDate\n    }\n  }\n',
): (typeof documents)['\n  mutation EndCareRoutine($id: ID!, $today: Date!) {\n    endCareRoutine(id: $id, today: $today) {\n      id\n      endDate\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation DeleteCareRoutine($id: ID!) {\n    deleteCareRoutine(id: $id)\n  }\n',
): (typeof documents)['\n  mutation DeleteCareRoutine($id: ID!) {\n    deleteCareRoutine(id: $id)\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query CareRoutines($today: Date!) {\n    careRoutines(activeOn: $today) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      startDate\n      hasLoggedSession\n      scheduleFrom\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n    careRoutinesForDate(date: $today) {\n      id\n      routine {\n        id\n      }\n    }\n    careRoutineDaySummary(date: $today) {\n      date\n      scheduled\n      logged\n    }\n  }\n',
): (typeof documents)['\n  query CareRoutines($today: Date!) {\n    careRoutines(activeOn: $today) {\n      id\n      title\n      category\n      timeOfDay\n      durationMinutes\n      instructions\n      startDate\n      hasLoggedSession\n      scheduleFrom\n      repeat {\n        frequency\n        interval\n        weekdays\n      }\n    }\n    careRoutinesForDate(date: $today) {\n      id\n      routine {\n        id\n      }\n    }\n    careRoutineDaySummary(date: $today) {\n      date\n      scheduled\n      logged\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query JournalScreen_CalendarStrip($from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(from: $from, to: $to) {\n      entryDate\n      overallFeeling\n    }\n    stripVisits: appointmentOccurrencesInRange(from: $from, to: $to) {\n      id\n      date\n    }\n    stripRoutines: careRoutineOccurrencesInRange(from: $from, to: $to) {\n      id\n      date\n    }\n  }\n',
): (typeof documents)['\n  query JournalScreen_CalendarStrip($from: Date!, $to: Date!) {\n    calendarStrip: journalEntriesInRange(from: $from, to: $to) {\n      entryDate\n      overallFeeling\n    }\n    stripVisits: appointmentOccurrencesInRange(from: $from, to: $to) {\n      id\n      date\n    }\n    stripRoutines: careRoutineOccurrencesInRange(from: $from, to: $to) {\n      id\n      date\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query JournalScreen_DayView($date: Date!) {\n    dayView: journalDayView(date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n        energyLevel\n        symptoms\n        topics\n      }\n      medications {\n        id\n        medication {\n          id\n          name\n        }\n        note\n        doses {\n          id\n          date\n          timeOfDay\n          dosage\n          taken\n          takenAt\n        }\n      }\n      appointments {\n        id\n        timeOfDay\n        providerName\n        outcome\n        visitSummary\n        logged\n        prepNotes\n        appointment {\n          id\n          title\n          notes\n        }\n      }\n      careRoutines {\n        id\n        date\n        timeOfDay\n        durationMinutes\n        done\n        note\n        routine {\n          id\n          title\n          category\n        }\n      }\n    }\n    appointmentSummary: appointmentDaySummary(date: $date) {\n      date\n      scheduled\n      logged\n    }\n  }\n',
): (typeof documents)['\n  query JournalScreen_DayView($date: Date!) {\n    dayView: journalDayView(date: $date) {\n      journalEntry {\n        id\n        overallFeeling\n        notes\n        energyLevel\n        symptoms\n        topics\n      }\n      medications {\n        id\n        medication {\n          id\n          name\n        }\n        note\n        doses {\n          id\n          date\n          timeOfDay\n          dosage\n          taken\n          takenAt\n        }\n      }\n      appointments {\n        id\n        timeOfDay\n        providerName\n        outcome\n        visitSummary\n        logged\n        prepNotes\n        appointment {\n          id\n          title\n          notes\n        }\n      }\n      careRoutines {\n        id\n        date\n        timeOfDay\n        durationMinutes\n        done\n        note\n        routine {\n          id\n          title\n          category\n        }\n      }\n    }\n    appointmentSummary: appointmentDaySummary(date: $date) {\n      date\n      scheduled\n      logged\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation SaveJournalEntry($input: SaveJournalEntryInput!, $today: Date!) {\n    saveJournalEntry(input: $input, today: $today) {\n      id\n      entryDate\n      overallFeeling\n      notes\n      energyLevel\n      symptoms\n      topics\n      createdAt\n      updatedAt\n    }\n  }\n',
): (typeof documents)['\n  mutation SaveJournalEntry($input: SaveJournalEntryInput!, $today: Date!) {\n    saveJournalEntry(input: $input, today: $today) {\n      id\n      entryDate\n      overallFeeling\n      notes\n      energyLevel\n      symptoms\n      topics\n      createdAt\n      updatedAt\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query PreviewMedicationChange(\n    $today: Date!\n    $id: ID\n    $input: MedicationInput!\n  ) {\n    previewMedicationChange(today: $today, id: $id, input: $input) {\n      firstChangedDate\n      backfillFrom\n      today {\n        timeOfDay\n        dosage\n        taken\n        change\n      }\n    }\n  }\n',
): (typeof documents)['\n  query PreviewMedicationChange(\n    $today: Date!\n    $id: ID\n    $input: MedicationInput!\n  ) {\n    previewMedicationChange(today: $today, id: $id, input: $input) {\n      firstChangedDate\n      backfillFrom\n      today {\n        timeOfDay\n        dosage\n        taken\n        change\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation CreateMedication($today: Date!, $input: MedicationInput!) {\n    createMedication(today: $today, input: $input) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n',
): (typeof documents)['\n  mutation CreateMedication($today: Date!, $input: MedicationInput!) {\n    createMedication(today: $today, input: $input) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query MedicationsTab_Physician {\n    myPatient {\n      id\n      physicianName\n    }\n  }\n',
): (typeof documents)['\n  query MedicationsTab_Physician {\n    myPatient {\n      id\n      physicianName\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation UpdateMedication($id: ID!, $today: Date!, $input: MedicationInput!) {\n    updateMedication(id: $id, today: $today, input: $input) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n',
): (typeof documents)['\n  mutation UpdateMedication($id: ID!, $today: Date!, $input: MedicationInput!) {\n    updateMedication(id: $id, today: $today, input: $input) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation EndMedication($id: ID!, $today: Date!) {\n    endMedication(id: $id, today: $today) {\n      id\n      endDate\n    }\n  }\n',
): (typeof documents)['\n  mutation EndMedication($id: ID!, $today: Date!) {\n    endMedication(id: $id, today: $today) {\n      id\n      endDate\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation DeleteMedication($id: ID!, $today: Date!) {\n    deleteMedication(id: $id, today: $today)\n  }\n',
): (typeof documents)['\n  mutation DeleteMedication($id: ID!, $today: Date!) {\n    deleteMedication(id: $id, today: $today)\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query MedicationsTab_List($activeOn: Date) {\n    medications(activeOn: $activeOn) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      hasLoggedDose\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n',
): (typeof documents)['\n  query MedicationsTab_List($activeOn: Date) {\n    medications(activeOn: $activeOn) {\n      id\n      name\n      category\n      dosage\n      frequencyLabel\n      scheduleTimes\n      startDate\n      hasLoggedDose\n      instructions\n      refillDate\n      prescriber\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query MedicationsTab_DosesForDay($date: Date!) {\n    medicationsForDate(date: $date) {\n      id\n      doses {\n        id\n        taken\n      }\n    }\n  }\n',
): (typeof documents)['\n  query MedicationsTab_DosesForDay($date: Date!) {\n    medicationsForDate(date: $date) {\n      id\n      doses {\n        id\n        taken\n      }\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation SetDoseTaken($doseId: ID!, $today: Date!, $taken: Boolean!) {\n    setDoseTaken(doseId: $doseId, today: $today, taken: $taken) {\n      id\n      date\n      timeOfDay\n      dosage\n      taken\n      takenAt\n    }\n  }\n',
): (typeof documents)['\n  mutation SetDoseTaken($doseId: ID!, $today: Date!, $taken: Boolean!) {\n    setDoseTaken(doseId: $doseId, today: $today, taken: $taken) {\n      id\n      date\n      timeOfDay\n      dosage\n      taken\n      takenAt\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation SetMedicationNote(\n    $medicationId: ID!\n    $date: Date!\n    $today: Date!\n    $note: String\n  ) {\n    setMedicationNote(\n      medicationId: $medicationId\n      date: $date\n      today: $today\n      note: $note\n    ) {\n      id\n      note\n    }\n  }\n',
): (typeof documents)['\n  mutation SetMedicationNote(\n    $medicationId: ID!\n    $date: Date!\n    $today: Date!\n    $note: String\n  ) {\n    setMedicationNote(\n      medicationId: $medicationId\n      date: $date\n      today: $today\n      note: $note\n    ) {\n      id\n      note\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query HeaderPatient {\n    myPatient {\n      id\n      name\n    }\n  }\n',
): (typeof documents)['\n  query HeaderPatient {\n    myPatient {\n      id\n      name\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query ProfileScreen($today: Date!) {\n    patient: myPatient {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosisYearMonth\n      underEvaluation\n      physicianName\n      careCenterName\n      physicianPhone\n      carePartnerName\n      carePartnerRelation\n    }\n    functionalAssessments {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n    upcomingAppointments(today: $today) {\n      id\n      date\n    }\n  }\n',
): (typeof documents)['\n  query ProfileScreen($today: Date!) {\n    patient: myPatient {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosisYearMonth\n      underEvaluation\n      physicianName\n      careCenterName\n      physicianPhone\n      carePartnerName\n      carePartnerRelation\n    }\n    functionalAssessments {\n      id\n      assessmentDate\n      bulbar\n      fineMotor\n      grossMotor\n      respiratory\n      total\n      visitLabel\n      appointmentId\n      appointmentDate\n      notes\n      weightLbs\n    }\n    upcomingAppointments(today: $today) {\n      id\n      date\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation UpdatePatientProfile($input: PatientProfileInput!) {\n    updatePatientProfile(input: $input) {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosisYearMonth\n      underEvaluation\n      physicianName\n      careCenterName\n      physicianPhone\n      carePartnerName\n      carePartnerRelation\n    }\n  }\n',
): (typeof documents)['\n  mutation UpdatePatientProfile($input: PatientProfileInput!) {\n    updatePatientProfile(input: $input) {\n      id\n      name\n      avatarUrl\n      dateOfBirth\n      condition\n      diagnosisYearMonth\n      underEvaluation\n      physicianName\n      careCenterName\n      physicianPhone\n      carePartnerName\n      carePartnerRelation\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query RestoreSession {\n    me {\n      id\n      username\n    }\n  }\n',
): (typeof documents)['\n  query RestoreSession {\n    me {\n      id\n      username\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  query GetPatient {\n    myPatient {\n      id\n    }\n  }\n',
): (typeof documents)['\n  query GetPatient {\n    myPatient {\n      id\n    }\n  }\n'];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(
  source: '\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      token\n      user {\n        id\n        username\n      }\n    }\n  }\n',
): (typeof documents)['\n  mutation Login($input: LoginInput!) {\n    login(input: $input) {\n      token\n      user {\n        id\n        username\n      }\n    }\n  }\n'];

export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}

export type DocumentType<TDocumentNode extends DocumentNode<any, any>> =
  TDocumentNode extends DocumentNode<infer TType, any> ? TType : never;
