import { randomUUID } from 'expo-crypto';

// Row ids are lowercase UUID v4, made here (the schema has no default), so they look like the
// connected app's ids. Tests replace the source to get predictable ids.
let source: () => string = () => randomUUID().toLowerCase();

export function newId(): string {
  return source();
}

export function setIdSourceForTests(next: (() => string) | null): void {
  source = next ?? (() => randomUUID().toLowerCase());
}
