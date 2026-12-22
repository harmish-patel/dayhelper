// Whether the Journal may read yet. Always true: the database is ready before any screen shows.
export function useCanLoadJournal(): boolean {
  return true;
}
