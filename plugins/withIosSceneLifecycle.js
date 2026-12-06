const fs = require('fs');
const path = require('path');
const { withInfoPlist, withDangerousMod } = require('expo/config-plugins');

// Issue #116: iOS 27 stops an app at launch (EXC_BREAKPOINT in UIKit) unless it has adopted the
// UIScene life cycle. Expo SDK 57 ships the pieces (ExpoAppSceneDelegate, which creates the window
// and starts React Native, and ExpoReactNativeFactoryProvider), but the generated project still
// uses the old life cycle. This plugin makes two changes:
//   1. Info.plist gets a UIApplicationSceneManifest naming Expo's scene delegate.
//   2. AppDelegate.swift stops creating the window itself (the scene delegate does it) and
//      conforms to ExpoReactNativeFactoryProvider, so the scene delegate can find the factory.
// It does not depend on the flavor; app.config.js decides which flavor uses it.
const SCENE_DELEGATE_CLASS = 'EXExpoAppSceneDelegate';

function addSceneManifest(plist) {
  plist.UIApplicationSceneManifest = {
    UIApplicationSupportsMultipleScenes: false,
    UISceneConfigurations: {
      UIWindowSceneSessionRoleApplication: [
        {
          UISceneConfigurationName: 'Default Configuration',
          UISceneDelegateClassName: SCENE_DELEGATE_CLASS,
        },
      ],
    },
  };
  return plist;
}

const CLASS_DECL = 'class AppDelegate: ExpoAppDelegate {';
const CLASS_DECL_NEW =
  'class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {';
// The block that creates the window and starts React Native in the old life cycle.
const WINDOW_BLOCK =
  /#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\(\n[^#]*?\)\n#endif\n\n?/;

function patchAppDelegate(source) {
  if (source.includes('ExpoReactNativeFactoryProvider')) return source;
  if (!source.includes(CLASS_DECL) || !WINDOW_BLOCK.test(source)) {
    throw new Error(
      'withIosSceneLifecycle: AppDelegate.swift is not in the shape this plugin expects. ' +
        'Check the Expo template and update the plugin.',
    );
  }
  return source
    .replace(CLASS_DECL, CLASS_DECL_NEW)
    .replace(
      WINDOW_BLOCK,
      '    // The window is created by ExpoAppSceneDelegate (UIScene life cycle, issue #116).\n\n',
    );
}

const withIosSceneLifecycle = (config) => {
  config = withInfoPlist(config, (c) => {
    c.modResults = addSceneManifest(c.modResults);
    return c;
  });
  return withDangerousMod(config, [
    'ios',
    (c) => {
      const dir = path.join(
        c.modRequest.platformProjectRoot,
        c.modRequest.projectName,
      );
      const file = path.join(dir, 'AppDelegate.swift');
      fs.writeFileSync(file, patchAppDelegate(fs.readFileSync(file, 'utf8')));
      return c;
    },
  ]);
};

module.exports = withIosSceneLifecycle;
module.exports.addSceneManifest = addSceneManifest;
module.exports.patchAppDelegate = patchAppDelegate;
