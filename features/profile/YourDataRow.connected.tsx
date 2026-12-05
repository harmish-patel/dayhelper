import type { ReactElement } from 'react';

// The connected app keeps nothing on the phone to export, so the Profile tab has no "Your data"
// row there. Same (no) props as YourDataRow.local.tsx.
export default function YourDataRow(): ReactElement | null {
  return null;
}
