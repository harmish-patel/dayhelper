/* global describe, it, expect, jest */
const fs = require('fs');
const os = require('os');
const path = require('path');

const plugin = require('./withAndroidBackup');

const EXPECTED = [
  'SQLite/alsli-lite.db',
  'SQLite/alsli-lite.db-journal',
  'profile',
];

// The `path` of every <include> in a section of the XML, in order.
function includes(xml) {
  return [...xml.matchAll(/<include domain="file" path="([^"]+)"\/>/g)].map(
    (m) => m[1],
  );
}

function section(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? match[1] : '';
}

describe('withAndroidBackup', () => {
  it('criterion 2: backup rules name only the database, its journal and the photo folder', () => {
    const old = plugin.backupRulesXml();
    const modern = plugin.dataExtractionRulesXml();

    expect(includes(old)).toEqual(EXPECTED);
    expect(includes(section(modern, 'cloud-backup'))).toEqual(EXPECTED);
    expect(includes(section(modern, 'device-transfer'))).toEqual(EXPECTED);
    // Nothing else anywhere: the SQLite folder is never named, nothing is excluded or wildcarded.
    for (const xml of [old, modern]) {
      expect(includes(xml)).not.toContain('SQLite');
      expect(includes(xml)).not.toContain('SQLite/');
      expect(xml).not.toMatch(/<exclude/);
      expect(xml).not.toMatch(/pre-v|pre-import|failed-|cache|\*/);
    }
    expect(includes(modern)).toHaveLength(EXPECTED.length * 2);
  });

  it('criterion 5: the manifest allows backup and points to both rule files', () => {
    const manifest = {
      manifest: {
        application: [{ $: { 'android:allowBackup': 'false' } }],
      },
    };
    const out = plugin.applyBackupAttributes(manifest);
    expect(out.manifest.application[0].$).toMatchObject({
      'android:allowBackup': 'true',
      'android:fullBackupContent': '@xml/backup_rules',
      'android:dataExtractionRules': '@xml/data_extraction_rules',
    });
  });

  it('fails loudly when the manifest has no <application>', () => {
    expect(() => plugin.applyBackupAttributes({ manifest: {} })).toThrow(
      /withAndroidBackup/,
    );
  });

  it('writes both rule files into res/xml, and a second run changes nothing', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-plugin-'));
    const dir = path.join(root, 'android/app/src/main/res/xml');
    const read = (name) => fs.readFileSync(path.join(dir, name), 'utf8');

    plugin.writeRuleFiles(root);
    const first = [read('backup_rules.xml'), read('data_extraction_rules.xml')];
    plugin.writeRuleFiles(root);

    expect(first[0]).toBe(plugin.backupRulesXml());
    expect(first[1]).toBe(plugin.dataExtractionRulesXml());
    expect([
      read('backup_rules.xml'),
      read('data_extraction_rules.xml'),
    ]).toEqual(first);
    fs.rmSync(root, { recursive: true, force: true });
  });
});

describe('app.config.js backup plugin', () => {
  function pluginsFor(flavor) {
    const saved = process.env.APP_FLAVOR;
    process.env.APP_FLAVOR = flavor;
    try {
      let config;
      jest.isolateModules(() => {
        config = require('../app.config.js');
      });
      return config.plugins.map((p) => (Array.isArray(p) ? p[0] : p));
    } finally {
      if (saved === undefined) delete process.env.APP_FLAVOR;
      else process.env.APP_FLAVOR = saved;
    }
  }

  it('the local app has the backup plugin; the connected app does not', () => {
    expect(pluginsFor('local')).toContain('./plugins/withAndroidBackup');
    expect(pluginsFor('connected')).not.toContain(
      './plugins/withAndroidBackup',
    );
  });
});
