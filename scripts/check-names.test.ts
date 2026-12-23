// The check for leftover names (issue #15). This file is exempt from it, so it can spell them.
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { envWithoutGit } from './check-names';

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(__dirname, 'check-names.js');

const TERMS = [
  'ALS',
  'alsli',
  'ALSLI',
  'Alsli',
  'ALS Ally',
  'als-ally',
  'Als_Ally',
  'AlsAlly',
  'alsally',
  'ALSFRS',
  'alsFrs',
  'amyotrophic',
  'Amyotrophic',
];

// Every kind of place criterion 1 names: app code, configuration, a test and a test flow.
const PLACES = [
  'features/journal/Screen.tsx',
  'app.config.js',
  'features/journal/Screen.test.tsx',
  'e2e/flow.yaml',
];

let temp: string;
beforeEach(() => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-names-'));
});
afterEach(() => fs.rmSync(temp, { recursive: true, force: true }));

function write(file: string, content: string | Buffer) {
  const full = path.join(temp, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

// Jest gives each test file its own copy of `process.env`, so it is handed over: otherwise a
// variable set in a test never reaches the check.
function run(script: string, ...args: string[]) {
  const result = spawnSync('node', [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env },
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

// A throwaway repo holding a copy of the check and these files, all tracked by git.
function checkRepo(files: Record<string, string>) {
  write('scripts/check-names.js', fs.readFileSync(SCRIPT, 'utf8'));
  for (const [file, content] of Object.entries(files)) write(file, content);
  // Without this, a test run from a git hook would write into the real repo, not the
  // throwaway one.
  const env = envWithoutGit();
  for (const args of [
    ['init', '-q'],
    ['add', '-A'],
  ]) {
    expect(spawnSync('git', args, { cwd: temp, env }).status).toBe(0);
  }
  return run(path.join(temp, 'scripts/check-names.js'));
}

describe('npm run check:names', () => {
  it('criterion 1: passes on this repo', () => {
    expect(run(SCRIPT)).toMatchObject({ status: 0 });
  });

  it.each(TERMS)(
    'criterion 2: "%s" in text fails and names the file and line',
    (term) => {
      const files = Object.fromEntries(
        PLACES.map((file) => [file, `first line\nTitle: '${term}'\n`]),
      );
      const { status, output } = checkRepo(files);

      expect(status).toBe(1);
      for (const file of PLACES) {
        expect(output).toContain(`${file}:2: "`);
      }
    },
  );

  it.each(TERMS)('criterion 2: "%s" in a file name fails', (term) => {
    const file = `assets/${term}.png`;
    const { status, output } = checkRepo({ [file]: '' });

    expect(status).toBe(1);
    expect(output).toContain(`${file}: file name has`);
  });

  it.each(['isALS', 'ALSClinic', 'ALS_SCORE', 'als ALS2', "ALS's", 'x.ALS'])(
    'criterion 2: the three letters as a word of their own in "%s" fail',
    (text) => {
      expect(checkRepo({ 'a.ts': text })).toMatchObject({ status: 1 });
    },
  );

  // Issue #44.
  it.each(
    ['riluzole', 'rilutek', 'edaravone', 'radicava'].flatMap((name) => [
      name,
      name.toUpperCase(),
      name[0].toUpperCase() + name.slice(1),
      [...name].map((c, i) => (i % 2 ? c.toUpperCase() : c)).join(''),
    ]),
  )(
    'criterion 2: the drug name "%s" in a tracked file fails and names the file',
    (name) => {
      const { status, output } = checkRepo({
        'features/medications/list.test.ts': `first line\nname: '${name}',\n`,
      });

      expect(status).toBe(1);
      expect(output).toContain(
        `features/medications/list.test.ts:2: "${name}"`,
      );
    },
  );

  it('criterion 3: ordinary words that contain the letters pass', () => {
    const text = [
      'also false goals signals journals ALSO FALSE GOALS SIGNALS',
      'const isFalse = goalsList.length; // goals, also, False',
      'goalsLimit totalsLine goalsAllYear "Goals ally with habits"',
      'JournalScreen Also alsoDone',
    ].join('\n');
    const { status, output } = checkRepo({
      'features/goals/goalsList.ts': text,
      'assets/false-also-goals.png': '',
    });

    expect({ status, output }).toMatchObject({ status: 0 });
  });

  it('criterion 6: the exempt paths pass', () => {
    expect(
      checkRepo({
        'docs/history.md': 'ALS Ally',
        '.claude/agents/alsli.md': 'ALSFRS',
        'scripts/check-names.test.ts': 'amyotrophic',
      }),
    ).toMatchObject({ status: 0 });
  });

  it.each([
    'README.md',
    'features/docs/a.md',
    'scripts/other.js',
    'tools/check-names.js',
  ])('criterion 6: the same term in %s fails', (file) => {
    const { status, output } = checkRepo({ [file]: 'ALS Ally' });
    expect(status).toBe(1);
    expect(output).toContain(file);
  });

  it('allows the README its one link to the project this was copied from, and nothing else', () => {
    const link = '[ALS Ally Mobile](https://alsally.harmishpatel.com/)';
    expect(
      checkRepo({ 'README.md': `A copy of ${link}, another project.` }),
    ).toMatchObject({ status: 0 });

    const other = checkRepo({
      'README.md': [
        `A copy of ${link}.`,
        'ALS Ally again.',
        '[ALS Ally Mobile](https://alsally.harmishpatel.com/other)',
        'https://alsally.harmishpatel.com/',
      ].join('\n'),
      'app.config.js': link,
    });
    expect(other.status).toBe(1);
    for (const at of ['README.md:2', 'README.md:3', 'README.md:4']) {
      expect(other.output).toContain(at);
    }
    expect(other.output).not.toContain('README.md:1:');
    expect(other.output).toContain('app.config.js:1');

    const app = path.join(temp, 'ipa', 'Payload', 'DayHelper.app');
    write(path.relative(temp, path.join(app, 'README.md')), link);
    const ipa = path.join(temp, 'app.ipa');
    expect(
      spawnSync('zip', ['-qr', ipa, 'Payload'], { cwd: path.join(temp, 'ipa') })
        .status,
    ).toBe(0);
    const built = run(SCRIPT, '--ipa', ipa);
    expect(built.status).toBe(1);
    expect(built.output).toContain('Payload/DayHelper.app/README.md:1');
  });

  it('skips the hashes in the lockfile and nothing else in it', () => {
    const hash = '"integrity": "sha512-ab+ALS/cd"';
    expect(checkRepo({ 'package-lock.json': hash })).toMatchObject({
      status: 0,
    });
    expect(
      checkRepo({ 'package-lock.json': `${hash}\n"name": "alsli"` }).output,
    ).toContain('package-lock.json:2: "alsli"');
  });

  it('reads its own folder and writes to no other repo when a git hook runs it', () => {
    // A stand-in for the repo being pushed, which git names in GIT_DIR.
    const decoy = fs.mkdtempSync(path.join(os.tmpdir(), 'check-names-hook-'));
    const git = (...args: string[]) =>
      spawnSync('git', args, {
        cwd: decoy,
        env: envWithoutGit(),
        encoding: 'utf8',
      }).stdout;
    git('init', '-q');
    const config = path.join(decoy, '.git/config');
    const before = fs.readFileSync(config, 'utf8');
    const previous = process.env.GIT_DIR;
    process.env.GIT_DIR = path.join(decoy, '.git');
    try {
      expect(checkRepo({ 'a.ts': 'ALS' }).output).toContain('a.ts:1: "ALS"');
      expect(fs.readFileSync(config, 'utf8')).toBe(before);
      expect(git('ls-files')).toBe('');
    } finally {
      if (previous === undefined) delete process.env.GIT_DIR;
      else process.env.GIT_DIR = previous;
      fs.rmSync(decoy, { recursive: true, force: true });
    }
  });

  it('criterion 4: the pre-push hook and the GitHub run both run it', () => {
    const read = (file: string) =>
      fs.readFileSync(path.join(ROOT, file), 'utf8');
    expect(read('.githooks/pre-push')).toMatch(/^npm run -s check:names$/m);
    expect(read('.github/workflows/checks.yml')).toMatch(
      /^ +- run: npm run check:names$/m,
    );
    expect(JSON.parse(read('package.json')).scripts['check:names']).toBe(
      'node scripts/check-names.js',
    );
  });
});

// A binary property list: a header, the objects, their offsets and the trailer.
function binaryPlist(strings: (string | { utf16: string })[]) {
  const objects = strings.map((value) => {
    const wide = typeof value !== 'string';
    const text = typeof value === 'string' ? value : value.utf16;
    const bytes = Buffer.from(text, wide ? 'utf16le' : 'ascii');
    if (wide) bytes.swap16();
    const type = wide ? 0x60 : 0x50;
    const head =
      text.length < 15 ? [type | text.length] : [type | 15, 0x10, text.length];
    return Buffer.concat([Buffer.from(head), bytes]);
  });
  const offsets: number[] = [];
  let at = 8;
  for (const object of objects) {
    offsets.push(at);
    at += object.length;
  }
  const trailer = Buffer.alloc(32);
  trailer[6] = 2;
  trailer[7] = 1;
  trailer.writeBigUInt64BE(BigInt(objects.length), 8);
  trailer.writeBigUInt64BE(BigInt(at), 24);
  const table = Buffer.alloc(offsets.length * 2);
  offsets.forEach((offset, i) => table.writeUInt16BE(offset, i * 2));
  return Buffer.concat([Buffer.from('bplist00'), ...objects, table, trailer]);
}

// Bytecode-like content: strings packed together, with zero bytes around.
const packed = (...parts: Buffer[]) =>
  Buffer.concat([Buffer.from([0xc6, 0x1f, 0, 0]), ...parts, Buffer.from([0])]);

function checkIpa(files: Record<string, string | Buffer>) {
  for (const [file, content] of Object.entries(files)) {
    write(`build/${file}`, content);
  }
  const ipa = path.join(temp, 'app.ipa');
  const zip = spawnSync('zip', ['-qr', ipa, '.'], {
    cwd: path.join(temp, 'build'),
  });
  expect(zip.status).toBe(0);
  return run(SCRIPT, '--ipa', ipa);
}

const APP = 'Payload/DayHelper.app';

describe('npm run check:ipa', () => {
  const clean = {
    [`${APP}/Info.plist`]: binaryPlist(['CFBundleName', 'DayHelper']),
    [`${APP}/main.jsbundle`]: packed(Buffer.from('goalsalsoALSfalse')),
    [`${APP}/app.config`]: '{"name":"DayHelper"}',
  };

  it('criterion 5: passes a clean app and says what it leaves out', () => {
    const { status, output } = checkIpa(clean);
    expect({ status, output }).toMatchObject({ status: 0 });
    expect(output).toContain('PASS');
    expect(output).toContain('three letters alone');
  });

  it.each<[string, string, string | Buffer]>([
    ['a text file', 'app.config', '{"name":"ALS"}'],
    ['a file name', 'alsli-icon.png', ''],
    ['a binary property list', 'a.plist', binaryPlist(['ALS'])],
    [
      'a long string in a binary property list',
      'a.plist',
      binaryPlist(['Shown to people with ALS every day']),
    ],
    [
      'a UTF-16 string in a binary property list',
      'a.plist',
      binaryPlist([{ utf16: 'ALS – care' }]),
    ],
    [
      'a plain string in the bundle',
      'main.jsbundle',
      packed(Buffer.from('titleALS Allyvalue')),
    ],
    [
      'a UTF-16 string in the bundle',
      'main.jsbundle',
      packed(Buffer.from('ALS Ally – care', 'utf16le')),
    ],
    [
      'a UTF-16 string at an odd position',
      'main.jsbundle',
      packed(Buffer.from([7]), Buffer.from('amyotrophic', 'utf16le')),
    ],
    ['a native binary', 'DayHelper', packed(Buffer.from('xxALSFRSyy'))],
  ])(
    'criterion 5: fails on a term in %s and names the file',
    (_, file, data) => {
      const { status, output } = checkIpa({
        ...clean,
        [`${APP}/${file}`]: data,
      });
      expect(status).toBe(1);
      expect(output).toContain(`${APP}/${file}`);
    },
  );

  // Packed with no gaps, so the letter before a term ends an unrelated string.
  it.each(
    ['main.jsbundle', 'DayHelper'].flatMap((file) =>
      [
        'als-ally',
        'als_ally',
        'als ally',
        'alsAlly',
        'ALS Ally',
        'ALSLI',
        'ALSFRS',
      ].map((term) => [term, file]),
    ),
  )(
    'criterion 5: fails on "%s" right after another string in %s',
    (term, file) => {
      const before = term.startsWith('ALS') ? 'TITLE' : 'title';
      const { status, output } = checkIpa({
        ...clean,
        [`${APP}/${file}`]: packed(Buffer.from(`${before}${term}value`)),
      });
      expect(status).toBe(1);
      expect(output).toContain(`${APP}/${file}: "`);
    },
  );

  it.each(['main.jsbundle', 'DayHelper'])(
    'criterion 5: "Modalslide" alone in %s passes',
    (file) => {
      const { status, output } = checkIpa({
        ...clean,
        [`${APP}/${file}`]: packed(Buffer.from('transparentModalslide_from')),
      });
      expect({ status, output }).toMatchObject({ status: 0 });
    },
  );

  it.each(['main.jsbundle', 'DayHelper'])(
    'criterion 5: "alslilite" beside "Modalslide" in %s still fails',
    (file) => {
      const { status, output } = checkIpa({
        ...clean,
        [`${APP}/${file}`]: packed(Buffer.from('Modalslide alslilite')),
      });
      expect(status).toBe(1);
      expect(output).toContain(`${APP}/${file}: "alsli"`);
    },
  );

  it('criterion 5: does not pass a zip that holds no app', () => {
    const { status, output } = checkIpa({ 'notes.txt': 'DayHelper' });
    expect(status).not.toBe(0);
    expect(output).not.toContain('PASS');
  });
});
