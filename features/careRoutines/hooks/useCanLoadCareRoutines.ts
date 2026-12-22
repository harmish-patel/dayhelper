// Whether the Tasks tab may read yet. Always true: the database is ready before any screen shows.
export function useCanLoadCareRoutines(): boolean {
  return true;
}
