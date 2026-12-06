const { withAndroidManifest } = require('expo/config-plugins');

// Issue #107, criterion 2: in the store build only the main activity is exported (for the app's
// link). androidx.profileinstaller's ProfileInstallReceiver arrives through the manifest merge
// as exported="true" (guarded by the DUMP permission, which only adb holds); it is only there
// for `adb shell am broadcast` profile tooling, so the release says exported="false".
const RECEIVERS = ['androidx.profileinstaller.ProfileInstallReceiver'];

function applyUnexported(manifest) {
  const root = manifest?.manifest;
  const application = root?.application?.[0];
  if (!application) {
    throw new Error(
      '[withReleaseUnexported] could not find <application> in AndroidManifest.xml',
    );
  }
  root.$['xmlns:tools'] = 'http://schemas.android.com/tools';
  application.receiver = application.receiver ?? [];
  for (const name of RECEIVERS) {
    application.receiver = application.receiver.filter(
      (r) => r.$['android:name'] !== name,
    );
    application.receiver.push({
      $: {
        'android:name': name,
        'android:exported': 'false',
        'tools:node': 'merge',
        'tools:replace': 'android:exported',
      },
    });
  }
  return manifest;
}

const withReleaseUnexported = (config) =>
  withAndroidManifest(config, (c) => {
    c.modResults = applyUnexported(c.modResults);
    return c;
  });

module.exports = withReleaseUnexported;
module.exports.RECEIVERS = RECEIVERS;
module.exports.applyUnexported = applyUnexported;
