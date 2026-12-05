// Whether the Profile screen may read yet: the local app has no session, the database is ready
// before any screen shows.
export function useCanLoadProfile(): boolean {
  return true;
}
