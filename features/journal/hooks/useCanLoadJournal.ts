// Whether the Journal may read yet: the local app has no session, the database is ready before
// any screen shows.
export function useCanLoadJournal(): boolean {
  return true;
}
