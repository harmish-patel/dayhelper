// Build-time display flags.
//
// Literal constants on purpose: not read from the environment, APP_VARIANT, storage or any setting,
// so they are the same in development, preview and production builds and nothing at run time can turn
// them on. Showing either again is one edit here.
//
// What the flags hide is only what the app shows and asks for. The stored dose and category stay in
// the database and in the export file.
//
// Condition for the story that turns SHOW_MEDICATION_DOSE on: a stored dose equal to
// UNSPECIFIED_DOSAGE (medicationForm.ts) means "no dose entered": show an empty field and render
// nothing. Likewise a stored category of a new medicine (the form starts at SYMPTOM_MANAGEMENT while the
// picker is hidden) is not something the person chose, and that story decides how to show it.
export const SHOW_MEDICATION_DOSE = false;
export const SHOW_MEDICATION_CATEGORY = false;
