// Whether the Appointments tab may read yet: the local app has no session, the database is ready
// before any screen shows.
export function useCanLoadAppointments(): boolean {
  return true;
}
