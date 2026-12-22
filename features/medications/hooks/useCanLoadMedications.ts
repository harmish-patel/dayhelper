// Whether the Medications tab may read yet. Always true: the database is ready before any screen shows.
export function useCanLoadMedications(): boolean {
  return true;
}
