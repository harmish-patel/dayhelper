// Fails on any leftover reference to the app DayHelper was copied from.
//
//   npm run check:names              every file git tracks: contents and paths
//   npm run check:ipa -- <file.ipa>  everything inside a built app
//
// Plain Node, with `git` and `unzip`. It lives in scripts/ so Metro never sees it.
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// The only exempt paths (git history is never read). A trailing slash means the whole folder.
const EXEMPT = [
  'docs/',
  '.claude/',
  'scripts/check-names.js',
  'scripts/check-names.test.ts',
];

// The only allowed mentions elsewhere: these exact strings, each in its one file. The README says
// which project DayHelper was copied from and links to it.
const ALLOWED = {
  'README.md': '[ALS Ally Mobile](https://alsally.harmishpatel.com/)',
};

// The three letters alone, in capitals and not part of a longer word. `_`, `-`, digits and
// punctuation end a word, and so does a camelCase step (`isALS`, `ALSClinic`).
const WORD = /(?<!\p{Lu})ALS(?!\p{Ll}|\p{Lu}(?!\p{Ll}))/gu;
// The longer terms, in any capitals, anywhere.
const LONG =
  /alsli|als[ _-]*ally|alsfrs|amyotrophic|riluzole|rilutek|edaravone|radicava/gi;
// The old app's medical examples, for the tests that keep them out of the demo data and the
// fixtures. They are spelled here because this file is exempt. The check itself fails only on the
// drug names in LONG: the general words may be needed by an everyday health app.
const OLD_MEDICAL_EXAMPLES = /neurolog|riluzole|edaravone|baclofen/i;

const IMAGE = /\.(png|jpe?g|gif|webp|heic|icns|ico)$/i;

// True when the "als" only ends an ordinary word and another word starts after it, as in
// `goalsList` or "goals ally". Without this, such text would read as one of the terms. Only for
// text a person wrote: in packed strings the letter before usually ends an unrelated string.
function crossesWords(text, index, match) {
  const before = text[index - 1] ?? '';
  const start = match.slice(0, 3);
  const sameWord =
    (/^[a-z]+$/.test(start) && /[a-z]/.test(before)) ||
    (start === 'ALS' && /[A-Z]/.test(before));
  return sameWord && /^[ _\-A-Z]/.test(match.slice(3));
}

// True when this "alsli" is the middle of "modalslide": react-native-screens' option names
// `transparentModal` and `slide_from_right`, packed together in the built app.
const inModalSlide = (text, index) =>
  text.slice(Math.max(index - 3, 0), index + 7).toLowerCase() === 'modalslide';

// The terms found in one string. `packed` is for the bundle and binaries: there the longer
// terms count wherever they are, except the one false hit above, and the three letters alone
// are left out.
function termsIn(text, { packed = false } = {}) {
  const found = [];
  for (const match of text.matchAll(LONG)) {
    const ignored = packed
      ? inModalSlide(text, match.index)
      : crossesWords(text, match.index, match[0]);
    if (!ignored) found.push(match[0]);
  }
  if (!packed) found.push(...(text.match(WORD) ?? []));
  return [...new Set(found)];
}

function lineProblems(file, text) {
  return text
    .split('\n')
    .flatMap((line, index) =>
      termsIn(line).map((term) => `${file}:${index + 1}: "${term}"`),
    );
}

function nameProblems(file) {
  return termsIn(file).map((term) => `${file}: file name has "${term}"`);
}

const isExempt = (file) =>
  EXEMPT.some((entry) =>
    entry.endsWith('/') ? file.startsWith(entry) : file === entry,
  );

// A git hook hands its own repo down in GIT_DIR and friends, which would override `cwd`.
/** @returns {NodeJS.ProcessEnv} */
function envWithoutGit() {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
  );
}

// Every problem in the files git tracks under `root`.
function checkRepo(root) {
  const tracked = execFileSync('git', ['ls-files', '-z'], {
    cwd: root,
    env: envWithoutGit(),
    encoding: 'utf8',
  })
    .split('\0')
    .filter(Boolean);
  if (tracked.length === 0) throw new Error(`git tracks no files in ${root}`);
  const files = tracked.filter((file) => !isExempt(file));

  return files.flatMap((file) => {
    const problems = nameProblems(file);
    const full = path.join(root, file);
    // A file deleted but not yet committed, or a submodule, has nothing to read.
    if (
      IMAGE.test(file) ||
      !fs.statSync(full, { throwIfNoEntry: false })?.isFile()
    ) {
      return problems;
    }
    let text = fs.readFileSync(full, 'utf8');
    if (Object.hasOwn(ALLOWED, file)) {
      text = text.replaceAll(ALLOWED[file], '');
    }
    // Integrity hashes are random letters.
    if (file === 'package-lock.json') {
      text = text.replace(/("integrity": )"[^"]*"/g, '$1""');
    }
    return problems.concat(lineProblems(file, text));
  });
}

// The keys and string values of a binary property list. Each is read on its own, because in the
// raw file the byte before a string is often a letter.
function binaryPlistStrings(data) {
  const trailer = data.subarray(data.length - 32);
  const offsetSize = trailer[6];
  const count = Number(trailer.readBigUInt64BE(8));
  const table = Number(trailer.readBigUInt64BE(24));
  const uint = (at, size) =>
    size === 8 ? Number(data.readBigUInt64BE(at)) : data.readUIntBE(at, size);

  const strings = [];
  for (let i = 0; i < count; i += 1) {
    let at = uint(table + i * offsetSize, offsetSize);
    const type = data[at] >> 4;
    // 5 is an ASCII string, 6 is UTF-16 big-endian, 7 is UTF-8.
    if (type < 5 || type > 7) continue;
    let length = data[at] & 0x0f;
    at += 1;
    if (length === 0x0f) {
      const size = 1 << (data[at] & 0x0f);
      length = uint(at + 1, size);
      at += 1 + size;
    }
    if (type === 6) {
      const bytes = Buffer.from(data.subarray(at, at + length * 2));
      strings.push(bytes.swap16().toString('utf16le'));
    } else {
      strings.push(data.toString('utf8', at, at + length));
    }
  }
  return strings;
}

function asText(data) {
  if (data.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return null;
  }
}

// Every problem in one file of a built app.
function builtFileProblems(file, data) {
  if (data.subarray(0, 8).toString('latin1') === 'bplist00') {
    return binaryPlistStrings(data).flatMap((value) =>
      termsIn(value).map((term) => `${file}: "${term}"`),
    );
  }
  const text = asText(data);
  if (text !== null) return lineProblems(file, text);
  // The JavaScript bundle (Hermes bytecode) and native code pack strings together with nothing
  // between them, so where a word starts or ends can't be told: longer terms only. Text with a
  // non-ASCII character is stored as UTF-16, at an even or an odd position.
  const readings = [
    data.toString('latin1'),
    data.toString('utf16le'),
    data.subarray(1).toString('utf16le'),
  ];
  const terms = readings.flatMap((value) => termsIn(value, { packed: true }));
  return [...new Set(terms)].map((term) => `${file}: "${term}"`);
}

function walk(dir, under = '') {
  return fs
    .readdirSync(path.join(dir, under), { withFileTypes: true })
    .flatMap((entry) => {
      const file = path.posix.join(under, entry.name);
      if (entry.isDirectory()) return [file, ...walk(dir, file)];
      return [file];
    });
}

// Every problem in an .ipa: names, property lists, text, the JavaScript bundle and binaries.
function checkIpa(ipa) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-ipa-'));
  try {
    execFileSync('unzip', ['-qq', path.resolve(ipa), '-d', dir]);
    const entries = walk(dir);
    // Never pass on something that isn't an app.
    if (!entries.some((file) => /^Payload\/[^/]+\.app$/.test(file))) {
      throw new Error(`no Payload/<name>.app inside ${ipa}`);
    }
    return entries.flatMap((file) => {
      // Only the last part: a folder is reported once, not again for everything in it.
      const problems = termsIn(path.posix.basename(file)).map(
        (term) => `${file}: file name has "${term}"`,
      );
      const full = path.join(dir, file);
      if (!fs.lstatSync(full).isFile()) return problems;
      return problems.concat(builtFileProblems(file, fs.readFileSync(full)));
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function main(args) {
  const ipaMode = args[0] === '--ipa';
  if (ipaMode ? args.length !== 2 : args.length !== 0) {
    console.error(
      'usage: npm run check:names | npm run check:ipa -- <file.ipa>',
    );
    return 2;
  }
  const what = ipaMode ? args[1] : 'the files git tracks';
  const note = ipaMode
    ? ' (in the JavaScript bundle and binaries, the three letters alone are not looked for)'
    : '';
  const problems = ipaMode
    ? checkIpa(args[1])
    : checkRepo(path.join(__dirname, '..'));
  if (problems.length === 0) {
    console.log(`PASS: no leftover name in ${what}${note}`);
    return 0;
  }
  console.error(problems.join('\n'));
  console.error(`FAIL: ${problems.length} leftover name(s) in ${what}${note}`);
  return 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = {
  EXEMPT,
  OLD_MEDICAL_EXAMPLES,
  termsIn,
  checkRepo,
  checkIpa,
  envWithoutGit,
};
