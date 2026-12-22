// The checks on GitHub (issue #8) run only when started by hand.
import fs from 'fs';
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
  it('criterion 1: a manual run does each of the four checks once', () => {
    const commands = workflows.flatMap(({ text }) =>
      [...text.matchAll(/\brun:\s*(.+)$/gm)].map((match) => match[1].trim()),
    );
    for (const check of [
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
