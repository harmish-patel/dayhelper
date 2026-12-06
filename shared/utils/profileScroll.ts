import { useEffect } from 'react';

// The header avatar asks the Profile screen to scroll back to the top. A tiny subscription list
// (no library) because the header and the screen are siblings in the navigator.
const listeners = new Set<() => void>();

export function requestProfileScrollTop(): void {
  listeners.forEach((listener) => listener());
}

export function useOnProfileScrollTop(handler: () => void): void {
  useEffect(() => {
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, [handler]);
}
