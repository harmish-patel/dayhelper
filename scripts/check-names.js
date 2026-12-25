// Fails on any leftover reference to the app DayHelper was copied from.
//
//   npm run check:names              every file git tracks: contents and paths
//   npm run check:ipa -- <file.ipa>  everything inside a built iPhone app
//   npm run check:aab -- <file.aab>  everything inside a built Android app bundle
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

// The strings of a protobuf message, read without its schema: how an .aab stores its manifest,
// resources and compiled XML. Returns null when the bytes are not a message. A field of bytes
// that holds text is collected, and one that reads as a message is also looked into: without
// the schema the two can't always be told apart. Bytes that are neither, such as a binary string
// pool, give no string here, so the caller also searches the whole file as packed bytes.
function protobufStrings(data) {
  const strings = [];
  let at = 0;
  const varint = () => {
    let value = 0;
    for (let shift = 0; shift < 70; shift += 7) {
      if (at >= data.length) return null;
      const byte = data[at++];
      value += (byte & 0x7f) * 2 ** shift;
      if (byte < 0x80) return value;
    }
    return null;
  };
  while (at < data.length) {
    const key = varint();
    if (key === null || key < 8) return null;
    const type = key % 8;
    let length = null;
    if (type === 0) {
      if (varint() === null) return null;
      continue;
    }
    if (type === 1) length = 8;
    if (type === 5) length = 4;
    if (type === 2) length = varint();
    if (length === null || at + length > data.length) return null;
    if (type === 2 && length > 0) {
      const bytes = data.subarray(at, at + length);
      const text = asText(bytes);
      if (text !== null) strings.push(text);
      // One push for each: a resource table has too many strings to spread into one call.
      for (const value of protobufStrings(bytes) ?? []) strings.push(value);
    }
    at += length;
  }
  return strings;
}

// The string table of an Android .dex file, where the Java and Kotlin code keeps every name and
// text.
function dexStrings(data) {
  const count = data.readUInt32LE(0x38);
  const table = data.readUInt32LE(0x3c);
  return Array.from({ length: count }, (_, i) => {
    let at = data.readUInt32LE(table + i * 4);
    // Skip the length, a varint. The string itself ends at a zero byte.
    while (data[at++] >= 0x80);
    return data.toString('utf8', at, data.indexOf(0, at));
  });
}

// Names in the Android libraries that hold the letters by chance, each left out only when it is
// the whole string: Java reflection's `getRealSlicesOfParameters`.
const DEX_FALSE_HITS = new Set(['getRealSlicesOfParameters']);

// The files of an .aab that are protobuf. XML under res/raw is shipped as written.
const AAB_PROTOBUF =
  /^(BundleConfig\.pb|[^/]+\/(manifest\/AndroidManifest\.xml|(resources|assets|native)\.pb|res\/(?!raw)[^/]+\/.+\.xml))$/;

// The strings of a file that keeps them apart from each other, or null for any other file.
function separateStrings(file, data, aab) {
  if (data.subarray(0, 8).toString('latin1') === 'bplist00') {
    return binaryPlistStrings(data);
  }
  if (!aab) return null;
  if (data.subarray(0, 4).toString('latin1') === 'dex\n') {
    return dexStrings(data).filter((value) => !DEX_FALSE_HITS.has(value));
  }
  if (!AAB_PROTOBUF.test(file)) return null;
  const strings = protobufStrings(data);
  // Never pass on something that was not read.
  if (strings === null) throw new Error(`could not read ${file}`);
  return strings;
}

// The longer terms found in bytes that pack strings together with nothing between them, so where
// a word starts or ends can't be told. Text with a non-ASCII character may be UTF-16, at an even
// or an odd position.
function packedTerms(data) {
  return [
    data.toString('latin1'),
    data.toString('utf16le'),
    data.subarray(1).toString('utf16le'),
  ].flatMap((value) => termsIn(value, { packed: true }));
}

// Every problem in one file of a built app.
function builtFileProblems(file, data, { aab }) {
  const strings = separateStrings(file, data, aab);
  if (strings !== null) {
    const found = strings.flatMap((value) => termsIn(value));
    // Protobuf read without its schema can leave bytes that no string covers.
    if (aab && AAB_PROTOBUF.test(file)) found.push(...packedTerms(data));
    return [...new Set(found)].map((term) => `${file}: "${term}"`);
  }
  let text = asText(data);
  // A signed .aab lists a hash of every file in META-INF: random letters.
  if (text !== null && aab && file.startsWith('META-INF/')) {
    text = text.replace(/^([\w-]*Digest[\w-]*:) .*$/gm, '$1');
  }
  if (text !== null) return lineProblems(file, text);
  // The JavaScript bundle (Hermes bytecode) and native code: longer terms only.
  return [...new Set(packedTerms(data))].map((term) => `${file}: "${term}"`);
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

// What makes a zip an app, so that nothing else ever passes.
const APPS = {
  ipa: { entry: /^Payload\/[^/]+\.app$/, name: 'Payload/<name>.app' },
  aab: {
    entry: /^base\/manifest\/AndroidManifest\.xml$/,
    name: 'base/manifest/AndroidManifest.xml',
  },
};

// Every problem in a built app: names, property lists or protobuf, text, code, the JavaScript
// bundle and binaries.
function checkBuild(build, type) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `check-${type}-`));
  try {
    execFileSync('unzip', ['-qq', path.resolve(build), '-d', dir]);
    const entries = walk(dir);
    if (!entries.some((file) => APPS[type].entry.test(file))) {
      throw new Error(`no ${APPS[type].name} inside ${build}`);
    }
    return entries.flatMap((file) => {
      // Only the last part: a folder is reported once, not again for everything in it.
      const problems = termsIn(path.posix.basename(file)).map(
        (term) => `${file}: file name has "${term}"`,
      );
      const full = path.join(dir, file);
      if (!fs.lstatSync(full).isFile()) return problems;
      return problems.concat(
        builtFileProblems(file, fs.readFileSync(full), { aab: type === 'aab' }),
      );
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const checkIpa = (ipa) => checkBuild(ipa, 'ipa');
const checkAab = (aab) => checkBuild(aab, 'aab');

function main(args) {
  const type = { '--ipa': 'ipa', '--aab': 'aab' }[args[0]];
  if (type ? args.length !== 2 : args.length !== 0) {
    console.error(
      'usage: npm run check:names | npm run check:ipa -- <file.ipa> | npm run check:aab -- <file.aab>',
    );
    return 2;
  }
  const what = type ? args[1] : 'the files git tracks';
  const note = type
    ? ' (in the JavaScript bundle and binaries, the three letters alone are not looked for)'
    : '';
  const problems = type
    ? checkBuild(args[1], type)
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
  checkAab,
  envWithoutGit,
};
