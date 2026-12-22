import { usePatientGate } from './usePatientGate';

// The patient's name for the shared header's "Open profile" label ("" until it has loaded).
export function usePatientName(): string {
  const { data } = usePatientGate();
  return data?.name ?? '';
}
