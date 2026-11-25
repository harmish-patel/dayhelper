const { withAppBuildGradle } = require('expo/config-plugins');

// Signs the production flavor's release build with our own keystore. The path and passwords
// come from ~/.gradle/gradle.properties (never from the repo). Debug builds keep the debug key.
const MARKER = '// withReleaseSigning';
const PROPS = [
  'ALSLI_RELEASE_STORE_FILE',
  'ALSLI_RELEASE_STORE_PASSWORD',
  'ALSLI_RELEASE_KEY_ALIAS',
  'ALSLI_RELEASE_KEY_PASSWORD',
];

// A `release` entry beside `debug` inside signingConfigs.
const RELEASE_ENTRY = `        release { ${MARKER}
            if (findProperty('ALSLI_RELEASE_STORE_FILE')) {
                storeFile file(findProperty('ALSLI_RELEASE_STORE_FILE'))
                storePassword findProperty('ALSLI_RELEASE_STORE_PASSWORD')
                keyAlias findProperty('ALSLI_RELEASE_KEY_ALIAS')
                keyPassword findProperty('ALSLI_RELEASE_KEY_PASSWORD')
            }
        }
`;

// Runs once Gradle knows which tasks it will execute: a release task without the keystore
// properties fails with a clear message, while a debug build of the same flavor is untouched.
const RELEASE_CHECK = `
${MARKER}: fail a release build early if the keystore properties are missing.
gradle.taskGraph.whenReady { graph ->
    def required = ${JSON.stringify(PROPS)}
    def missing = required.findAll { !findProperty(it) }
    def releasing = graph.allTasks.any { it.project == project && it.name.toLowerCase().contains('release') }
    if (releasing && missing) {
        throw new GradleException("Production release build needs these in ~/.gradle/gradle.properties: " + missing.join(', '))
    }
}
`;

function applyReleaseSigning(contents) {
  // Idempotent: prebuild can run again on a build.gradle we already changed.
  if (contents.includes(MARKER)) return contents;

  // 1. Point the release build type at the new config. `signingConfig signingConfigs.debug`
  //    appears twice (debug and release build types), so anchor on `release {`. Only comments
  //    sit between that line and the signingConfig, so `[^}]*?` stays inside the release block.
  const withReleaseType = contents.replace(
    /(release \{[^}]*?)signingConfig signingConfigs\.debug/,
    '$1signingConfig signingConfigs.release',
  );
  if (withReleaseType === contents) {
    throw new Error(
      '[withReleaseSigning] could not find the release build type signingConfig in build.gradle',
    );
  }

  // 2. Add the `release` entry right after `signingConfigs {` (a replacer function, so `$`
  //    in the inserted text is not treated as a replacement pattern).
  const withEntry = withReleaseType.replace(
    /signingConfigs \{\n/,
    (match) => match + RELEASE_ENTRY,
  );
  if (withEntry === withReleaseType) {
    throw new Error(
      '[withReleaseSigning] could not find `signingConfigs {` in build.gradle',
    );
  }

  // 3. Check that the result says what we intended, not only that something matched.
  if (!withEntry.includes('signingConfig signingConfigs.release')) {
    throw new Error(
      '[withReleaseSigning] release build type is not using signingConfigs.release',
    );
  }

  return withEntry + RELEASE_CHECK;
}

module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    c.modResults.contents = applyReleaseSigning(c.modResults.contents);
    return c;
  });
