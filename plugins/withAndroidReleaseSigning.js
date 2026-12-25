const { withAppBuildGradle } = require('expo/config-plugins');

// Signing, version number and variant of the store build made on the Mac (docs/RELEASE.md). The generated
// project signs release builds with the debug key; this gives them the upload key instead, read
// from Gradle properties kept outside the repo (~/.gradle/gradle.properties).
//
// The same generated project is built on EAS, which has none of these properties: its builder
// appends an `apply from:` line that fills signingConfigs.release and sets the version code.
// So nothing here is set when a property is absent, and whether a release build can be signed is
// judged after the whole script, EAS's line included, has run.
const MARKER = '// withAndroidReleaseSigning';
const SIGNING_PROPS = [
  'DAYHELPER_UPLOAD_STORE_FILE',
  'DAYHELPER_UPLOAD_STORE_PASSWORD',
  'DAYHELPER_UPLOAD_KEY_ALIAS',
  'DAYHELPER_UPLOAD_KEY_PASSWORD',
];
const VERSION_PROP = 'DAYHELPER_VERSION_CODE';

const SIGNING_CONFIG = `        release { ${MARKER}
            if (${JSON.stringify(SIGNING_PROPS)}.every { findProperty(it) }) {
                storeFile file(findProperty('DAYHELPER_UPLOAD_STORE_FILE'))
                storePassword findProperty('DAYHELPER_UPLOAD_STORE_PASSWORD')
                keyAlias findProperty('DAYHELPER_UPLOAD_KEY_ALIAS')
                keyPassword findProperty('DAYHELPER_UPLOAD_KEY_PASSWORD')
            }
        }
`;

// prebuild writes versionCode 1 into every project, and Google Play takes a number once. So a
// bundle (the file that is uploaded) needs its number given on the command line, each time: one
// saved in a properties file would be used again by the next bundle without any stop. An .apk for
// trying out needs none. EAS keeps its own counter.
const CHECKS = `
${MARKER}
def uploadVersionCode = findProperty('${VERSION_PROP}')
if (uploadVersionCode) {
    if (!(uploadVersionCode.toString() ==~ /[1-9][0-9]{0,8}/)) {
        throw new GradleException('${VERSION_PROP} must be a whole number from 1, not "' + uploadVersionCode + '"')
    }
    android.defaultConfig.versionCode = uploadVersionCode.toString().toInteger()
}

// Before any task runs: a release build that can't be signed or numbered stops here.
gradle.taskGraph.whenReady { graph ->
    def tasks = graph.allTasks.findAll { it.project == project }
    if (!tasks.any { it.name.contains('Release') }) return
    // Gradle runs app.config.js again to bundle the JavaScript, with the shell's APP_VARIANT.
    // Without it the store app would carry the dev build's config and code.
    if (System.getenv('APP_VARIANT') != 'production') {
        throw new GradleException('Set APP_VARIANT=production for a release build of this project')
    }
    def keystore = android.buildTypes.release.signingConfig?.storeFile
    def missing = []
    if (!keystore) {
        missing += ${JSON.stringify(SIGNING_PROPS)}.findAll { !findProperty(it) }
    }
    if (tasks.any { it.name == 'bundleRelease' } && !uploadVersionCode && System.getenv('EAS_BUILD') != 'true') {
        missing += '${VERSION_PROP}'
    }
    if (missing) {
        throw new GradleException('The release build is missing these Gradle properties: ' + missing.join(', ') + '. The signing properties go in ~/.gradle/gradle.properties only (on the command line the passwords would stay in the shell history). ${VERSION_PROP} is given only as -P${VERSION_PROP}=<n>, with each build.')
    }
    // startParameter holds only what came with -P.
    if (tasks.any { it.name == 'bundleRelease' } && uploadVersionCode && !gradle.startParameter.projectProperties.containsKey('${VERSION_PROP}')) {
        throw new GradleException('${VERSION_PROP} is saved in a properties file or the environment. Remove it there and give it as -P${VERSION_PROP}=<n>.')
    }
    if (!keystore.exists()) {
        throw new GradleException('The upload keystore does not exist: ' + keystore)
    }
}
`;

function replaceOnce(contents, pattern, replacement, what) {
  if (!pattern.test(contents)) {
    throw new Error(
      `[withAndroidReleaseSigning] could not find ${what} in build.gradle`,
    );
  }
  return contents.replace(pattern, replacement);
}

function applyReleaseSigning(contents) {
  if (contents.includes(MARKER)) return contents;

  // The debug build type has the same line, so anchor on `release {`. Only comments sit between
  // the two, so `[^}]*?` can't leave the release block.
  const signed = replaceOnce(
    contents,
    /(buildTypes \{[\s\S]*?release \{[^}]*?)signingConfig signingConfigs\.debug/,
    '$1signingConfig signingConfigs.release',
    "the release build type's signingConfig",
  );
  // A function, so `$` in the inserted text is not read as a replacement pattern.
  return (
    replaceOnce(
      signed,
      /signingConfigs \{\n/,
      (match) => match + SIGNING_CONFIG,
      '`signingConfigs {`',
    ) + CHECKS
  );
}

const withAndroidReleaseSigning = (config) =>
  withAppBuildGradle(config, (c) => {
    c.modResults.contents = applyReleaseSigning(c.modResults.contents);
    return c;
  });

module.exports = withAndroidReleaseSigning;
module.exports.SIGNING_PROPS = SIGNING_PROPS;
module.exports.VERSION_PROP = VERSION_PROP;
module.exports.applyReleaseSigning = applyReleaseSigning;
