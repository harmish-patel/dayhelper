import { LocalDataError } from '../../../localdb/errors';

// Whether a failed save was refused because an entry for that day exists (the data layer's code).
export function isDuplicate(error: unknown): boolean {
  return (
    error instanceof LocalDataError && error.code === 'DUPLICATE_ASSESSMENT'
  );
}
