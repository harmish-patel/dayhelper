// A React Native list (FlatList) hands its host ScrollView props that are whole React
// elements (`refreshControl`, `ListHeaderComponent`). An element carries a link to React's
// internal fiber graph, so serialising one makes Jest print the entire app until it runs out of
// string length ("RangeError: Invalid string length").
//
// This copies the rendered tree and swaps every such element prop for a short placeholder.
// Test-renderer nodes (the real rendered output, marked `react.test.json`) are kept as they are,
// so the snapshot still shows the screen's actual markup and styles.
const TEST_NODE = Symbol.for('react.test.json');

export function snapshotTree(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(snapshotTree);
  if (node === null || typeof node !== 'object') return node;

  const obj = node as Record<string, unknown>;
  if ('$$typeof' in obj && obj.$$typeof !== TEST_NODE) {
    return '[React element]';
  }
  return Object.fromEntries(
    Object.entries(obj).map(([key, value]) => [key, snapshotTree(value)]),
  );
}
