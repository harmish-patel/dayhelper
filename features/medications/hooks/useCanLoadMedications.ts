// Whether the Medications tab may read yet: the local app has no session, the database is ready
// before any screen shows.
export function useCanLoadMedications(): boolean {
  return true;
}
