// Whether the Appointments tab may read yet. Always true: the database is ready before any screen shows.
export function useCanLoadAppointments(): boolean {
  return true;
}
