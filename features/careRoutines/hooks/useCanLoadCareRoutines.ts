// Whether the Tasks tab may read yet: the local app has no session, the database is ready before
// any screen shows.
export function useCanLoadCareRoutines(): boolean {
  return true;
}
