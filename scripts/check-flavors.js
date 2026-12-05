// Flavored modules come in pairs: name.local.ts(x) and name.connected.ts(x),
// with no plain name.ts(x) next to them. A missing half would let one flavor silently fall back
// to the plain file (for the local app, a GraphQL hook), so this fails the pre-push hook and CI.
// A `.local` file with NO `.connected` twin is allowed: it is a feature that exists in the local
// app only (first launch's setup, the data-problem screens), so nothing can fall back to anything,
// and the connected typecheck fails if a connected file imports it. The reverse is not allowed: a
// lone `.connected` file would let a local build silently lose its half. A plain file next to any
// flavored one still fails either way.
// Test files (`*.test.*`) are not modules and are skipped.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SKIP = new Set([
  'node_modules',
  'android',
  'ios',
  'dist',
  '.expo',
  '.git',
]);
const FLAVORED = /^(.*)\.(local|connected)\.(tsx?|jsx?)$/;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const files = new Set(walk(ROOT).map((f) => path.relative(ROOT, f)));
const problems = [];

for (const file of files) {
  const match = FLAVORED.exec(file);
  if (!match || /\.test$/.test(match[1])) continue;
  const [, stem, flavor] = match;
  const other = flavor === 'local' ? 'connected' : 'local';
  const hasOther = ['ts', 'tsx', 'js', 'jsx'].some((ext) =>
    files.has(`${stem}.${other}.${ext}`),
  );
  if (!hasOther && flavor === 'connected') {
    problems.push(`${file}: no ${stem}.${other}.* next to it`);
  }
  for (const ext of ['ts', 'tsx', 'js', 'jsx']) {
    if (files.has(`${stem}.${ext}`)) {
      problems.push(
        `${stem}.${ext}: a plain file next to flavored ${stem}.*; remove it`,
      );
    }
  }
}

const unique = [...new Set(problems)];
if (unique.length) {
  console.error(`Flavor pairs are incomplete:\n  ${unique.join('\n  ')}`);
  process.exit(1);
}
console.log('Flavor pairs: ok');
