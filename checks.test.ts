// How the checks run (issue #8): on GitHub only when started by hand, and on the Mac before
// every push, which also refuses a push to main.
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const WORKFLOWS = path.join(__dirname, '.github/workflows');

// Every workflow, without its comment lines and trailing comments.
const workflows = fs
  .readdirSync(WORKFLOWS)
  .filter((name) => /\.ya?ml$/.test(name))
  .map((name) => ({
    name,
    text: fs
      .readFileSync(path.join(WORKFLOWS, name), 'utf8')
      .replace(/(^|\s)#.*$/gm, '$1'),
  }));

// The events under a workflow's top-level `on:`, written inline (`on: push`, `on: [a, b]`) or
// as a block. A form this can't read comes out as something other than workflow_dispatch.
function triggers(text: string): string[] {
  const lines = text.split('\n').filter((line) => line.trim() !== '');
  const start = lines.findIndex((line) => /^["']?on["']?\s*:/.test(line));
  if (start < 0) return [];
  const inline = lines[start].slice(lines[start].indexOf(':') + 1).trim();
  if (inline) return inline.split(/[\s,[\]{}]+/).filter(Boolean);

  const block: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (!/^[\s-]/.test(line)) break;
    block.push(line);
  }
  const indent = block[0]?.search(/\S/);
  return block
    .filter((line) => line.search(/\S/) === indent)
    .map((line) => line.trim().replace(/^-\s*/, '').split(':')[0]);
}

describe('GitHub workflows (issue #8)', () => {
  it('criterion 1: a manual run does each of the five checks once', () => {
    const commands = workflows.flatMap(({ text }) =>
      [...text.matchAll(/\brun:\s*(.+)$/gm)].map((match) => match[1].trim()),
    );
    for (const check of [
      'npm run check:names',
      'npm run lint',
      'npm run format:check',
      'npm run typecheck',
      'npm test',
    ]) {
      expect(commands.filter((command) => command === check)).toHaveLength(1);
    }
  });

  it('criterion 2: no workflow starts on its own', () => {
    expect(workflows.length).toBeGreaterThan(0);
    for (const { name, text } of workflows) {
      expect({ name, triggers: triggers(text) }).toEqual({
        name,
        triggers: ['workflow_dispatch'],
      });
    }
  });

  it('criterion 4: no workflow builds the app or needs a secret', () => {
    const forbidden = [
      /\bsecrets\b/,
      /\bnpm run (ios|android)\b/,
      /\bexpo (run|prebuild)\b/,
      /\beas\b/,
      /\bxcodebuild\b/,
      /\bgradlew\b/,
    ];
    expect(workflows.length).toBeGreaterThan(0);
    for (const { name, text } of workflows) {
      expect({
        name,
        found: forbidden.filter((pattern) => pattern.test(text)).map(String),
      }).toEqual({ name, found: [] });
    }
  });
});

describe('the pre-push hook (issue #8)', () => {
  // A stand-in for npm, so the hook runs here without running the real checks.
  let bin: string;
  beforeAll(() => {
    bin = fs.mkdtempSync(path.join(os.tmpdir(), 'pre-push-'));
    fs.writeFileSync(
      path.join(bin, 'npm'),
      '#!/bin/sh\necho "npm $*"\n[ "$*" != "$FAIL" ]\n',
      { mode: 0o755 },
    );
  });
  afterAll(() => fs.rmSync(bin, { recursive: true, force: true }));

  // `refs` is what git writes to the hook: one line for each ref being pushed.
  function prePush(refs: string[], failingCommand = '') {
    return spawnSync('sh', [path.join(__dirname, '.githooks/pre-push')], {
      input: refs.map((ref) => `${ref}\n`).join(''),
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}${path.delimiter}${process.env.PATH}`,
        FAIL: failingCommand,
      },
    });
  }

  const branch = 'refs/heads/8-story aaa refs/heads/8-story bbb';

  it.each([
    ['main itself', ['refs/heads/main aaa refs/heads/main bbb']],
    [
      'another branch onto main',
      ['refs/heads/8-story aaa refs/heads/main bbb'],
    ],
    ['deleting main', ['(delete) 000 refs/heads/main bbb']],
    ['main among other branches', [branch, 'HEAD aaa refs/heads/main bbb']],
  ])('criterion 5: refuses %s before any check', (_, refs) => {
    const result = prePush(refs);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('direct pushes to main are not allowed');
    expect(result.stdout).toBe('');
  });

  it('criterion 6: lets a branch through when the checks pass', () => {
    const result = prePush([
      branch,
      'refs/heads/main aaa refs/heads/main-copy bbb',
    ]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('npm test');
  });

  it('criterion 6: refuses a branch with a failing test', () => {
    const result = prePush([branch], 'test -- --silent');
    expect(result.status).not.toBe(0);
    expect(result.stdout).not.toContain('all checks passed');
  });
});
