import { useCallback, useState } from 'react';

// Why a save failed, for BottomSheet's `error`. Each call makes a new value, so the same message a
// second time is announced again.
export type FormError = { message: string } | null;

export default function useFormError() {
  const [error, setError] = useState<FormError>(null);
  const show = useCallback(
    (message: string | null) => setError(message === null ? null : { message }),
    [],
  );
  return [error, show] as const;
}
