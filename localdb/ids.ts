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

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Whether `id` looks like a row id. A malformed id is, to the data layer, just an unknown one
// (R-L34): the connected services' uuid columns say the same.
export function isUuid(id: string): boolean {
  return UUID_PATTERN.test(id);
}
