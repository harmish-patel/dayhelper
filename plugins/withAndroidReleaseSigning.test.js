/* global describe, it, expect */
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const plugin = require('./withAndroidReleaseSigning');

// The build.gradle prebuild starts from: the template of the installed Expo.
function templateGradle() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'signing-plugin-'));
  try {
    execFileSync('tar', [
      'xzf',
      require.resolve('expo/template.tgz'),
      '-C',
      dir,
      'package/android/app/build.gradle',
    ]);
    return fs.readFileSync(
      path.join(dir, 'package/android/app/build.gradle'),
      'utf8',
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// What is between the braces that follow `opening`.
function block(text, opening) {
  const start = text.indexOf(opening) + opening.length;
  expect(start).toBeGreaterThan(opening.length - 1);
  let depth = 1;
  let at = start;
  for (; depth > 0; at += 1) {
    if (text[at] === '{') depth += 1;
    if (text[at] === '}') depth -= 1;
  }
  return text.slice(start, at - 1);
}

const template = templateGradle();
const changed = plugin.applyReleaseSigning(template);
const buildTypes = block(changed, 'buildTypes {');

describe('withAndroidReleaseSigning', () => {
  it('criterion 3: the release build takes the upload key and the debug build keeps the debug key', () => {
    expect(block(buildTypes, 'release {')).toContain(
      'signingConfig signingConfigs.release',
    );
    expect(block(buildTypes, 'release {')).not.toContain(
      'signingConfigs.debug',
    );
    expect(block(buildTypes, 'debug {')).toContain(
      'signingConfig signingConfigs.debug',
    );
  });

  it('criterion 3: the key comes from Gradle properties only, and nothing is set without all four', () => {
    const release = block(block(changed, 'signingConfigs {'), 'release {');
    expect(release).toContain(
      `if (${JSON.stringify(plugin.SIGNING_PROPS)}.every { findProperty(it) })`,
    );
    const values = [
      ...release.matchAll(
        /(storeFile|storePassword|keyAlias|keyPassword) (.+)/g,
      ),
    ].map((m) => m[2]);
    expect(values).toEqual([
      "file(findProperty('DAYHELPER_UPLOAD_STORE_FILE'))",
      "findProperty('DAYHELPER_UPLOAD_STORE_PASSWORD')",
      "findProperty('DAYHELPER_UPLOAD_KEY_ALIAS')",
      "findProperty('DAYHELPER_UPLOAD_KEY_PASSWORD')",
    ]);
  });

  it('criterion 3: a release build with no key stops before any task, judged on the key in effect so that EAS can set its own', () => {
    const check = block(changed, 'gradle.taskGraph.whenReady {');
    expect(check).toContain(
      'def keystore = android.buildTypes.release.signingConfig?.storeFile',
    );
    expect(block(check, 'if (!keystore) {')).toContain(
      `missing += ${JSON.stringify(plugin.SIGNING_PROPS)}.findAll { !findProperty(it) }`,
    );
    expect(block(check, 'if (missing) {')).toContain(
      'throw new GradleException(',
    );
    expect(block(check, 'if (!keystore.exists()) {')).toContain(
      'throw new GradleException(',
    );
    // The properties alone never decide it: EAS has none of them.
    expect(check.match(/findProperty/g)).toHaveLength(1);
  });

  it('criterion 2: the version code is set only when given, and a bundle built off EAS needs it', () => {
    expect(changed).toContain('versionCode 1\n');
    expect(block(changed, 'if (uploadVersionCode) {')).toContain(
      'android.defaultConfig.versionCode = uploadVersionCode.toString().toInteger()',
    );
    const unnumbered = block(
      changed,
      "if (tasks.any { it.name == 'bundleRelease' } && !uploadVersionCode && System.getenv('EAS_BUILD') != 'true') {",
    );
    expect(unnumbered).toContain("missing += 'DAYHELPER_VERSION_CODE'");
    expect(block(changed, 'if (missing) {')).toContain(
      'throw new GradleException(',
    );
  });

  it('criterion 2: a bundle stops when the version code is saved in a properties file', () => {
    const saved = block(
      changed,
      "if (tasks.any { it.name == 'bundleRelease' } && uploadVersionCode && !gradle.startParameter.projectProperties.containsKey('DAYHELPER_VERSION_CODE')) {",
    );
    expect(saved).toContain('throw new GradleException(');
  });

  it('criterion 3: the stop says where the passwords go and how the version code is given', () => {
    const message = block(changed, 'if (missing) {');
    expect(message).toContain(
      'The signing properties go in ~/.gradle/gradle.properties only',
    );
    expect(message).toContain(
      'DAYHELPER_VERSION_CODE is given only as -PDAYHELPER_VERSION_CODE=<n>',
    );
    expect(message).not.toContain('-P<name>');
  });

  it('a release build without APP_VARIANT=production stops', () => {
    expect(
      block(changed, "if (System.getenv('APP_VARIANT') != 'production') {"),
    ).toContain('throw new GradleException');
  });

  it('keeps the rest of the file, and a second run changes nothing', () => {
    expect(plugin.applyReleaseSigning(changed)).toBe(changed);
    const added = changed.split('\n').length - template.split('\n').length;
    expect(added).toBeGreaterThan(0);
    for (const line of template.split('\n')) {
      expect(changed).toContain(line);
    }
  });

  it.each([
    [
      "the release build type's signingConfig",
      (t) => t.replace(/signingConfigs\.debug/g, 'x'),
    ],
    ['`signingConfigs {`', (t) => t.replace('signingConfigs {', 'other {')],
  ])('throws when %s is missing', (what, broken) => {
    expect(() => plugin.applyReleaseSigning(broken(template))).toThrow(
      `could not find ${what}`,
    );
  });
});
