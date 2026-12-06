const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withDangerousMod,
} = require('expo/config-plugins');

// Android's backup for the local app (ARCHITECTURE.md section 8.5, issue #86). Android backs up
// only what an <include> list names, so a snapshot (`pre-v*`, `pre-import`), a `failed-*` file,
// a cache or an import file can never slip in. Paths are under the app's `files/` directory
// (domain "file"). The database is named as one file, never the `SQLite/` folder. Its journal is
// named too: with `journal_mode = DELETE` a hot journal exists only when a transaction died
// mid-commit, and restoring it beside the database lets SQLite roll the pair back on first open.
// An include that names a missing file is ignored, so an ordinary backup holds the database and
// the photo folder. No BackupAgent: Android runs full backups while the app is idle.
const INCLUDES = [
  { domain: 'file', path: 'SQLite/alsli-lite.db' },
  { domain: 'file', path: 'SQLite/alsli-lite.db-journal' },
  { domain: 'file', path: 'profile' },
];

const includeLines = (indent) =>
  INCLUDES.map(
    (i) => `${indent}<include domain="${i.domain}" path="${i.path}"/>`,
  ).join('\n');

// Android 11 and earlier (android:fullBackupContent).
function backupRulesXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
${includeLines('  ')}
</full-backup-content>
`;
}

// Android 12 and later (android:dataExtractionRules): cloud backup and device transfer.
function dataExtractionRulesXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${includeLines('    ')}
  </cloud-backup>
  <device-transfer>
${includeLines('    ')}
  </device-transfer>
</data-extraction-rules>
`;
}

// Sets the three attributes on <application>. Throws when it is missing, so a changed template
// fails the prebuild instead of silently shipping without backup rules.
function applyBackupAttributes(manifest) {
  const application = manifest?.manifest?.application?.[0];
  if (!application) {
    throw new Error(
      '[withAndroidBackup] could not find <application> in AndroidManifest.xml',
    );
  }
  application.$['android:allowBackup'] = 'true';
  application.$['android:fullBackupContent'] = '@xml/backup_rules';
  application.$['android:dataExtractionRules'] = '@xml/data_extraction_rules';
  return manifest;
}

// Idempotent: writing the same files again changes nothing.
function writeRuleFiles(projectRoot) {
  const dir = path.join(
    projectRoot,
    'android',
    'app',
    'src',
    'main',
    'res',
    'xml',
  );
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'backup_rules.xml'), backupRulesXml());
  fs.writeFileSync(
    path.join(dir, 'data_extraction_rules.xml'),
    dataExtractionRulesXml(),
  );
}

const withAndroidBackup = (config) => {
  config = withAndroidManifest(config, (c) => {
    c.modResults = applyBackupAttributes(c.modResults);
    return c;
  });
  return withDangerousMod(config, [
    'android',
    (c) => {
      writeRuleFiles(c.modRequest.projectRoot);
      return c;
    },
  ]);
};

module.exports = withAndroidBackup;
module.exports.INCLUDES = INCLUDES;
module.exports.backupRulesXml = backupRulesXml;
module.exports.dataExtractionRulesXml = dataExtractionRulesXml;
module.exports.applyBackupAttributes = applyBackupAttributes;
module.exports.writeRuleFiles = writeRuleFiles;
