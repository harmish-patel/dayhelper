// Whether the Profile screen may read yet. Always true: the database is ready before any screen shows.
export function useCanLoadProfile(): boolean {
  return true;
}
