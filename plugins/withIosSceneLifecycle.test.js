/* global describe, it, expect */
const plugin = require('./withIosSceneLifecycle');

const TEMPLATE = `internal import Expo
import React

@main
class AppDelegate: ExpoAppDelegate {
  var window: UIWindow?

  var reactNativeFactory: RCTReactNativeFactory?

  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    reactNativeFactory = factory

#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
#endif

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}
`;

describe('withIosSceneLifecycle', () => {
  it('criterion 1: Info.plist names the scene delegate, so iOS 27 sees the UIScene life cycle', () => {
    const plist = plugin.addSceneManifest({ CFBundleDisplayName: 'DayHelper' });
    expect(plist.CFBundleDisplayName).toBe('DayHelper');
    const config =
      plist.UIApplicationSceneManifest.UISceneConfigurations
        .UIWindowSceneSessionRoleApplication;
    expect(config).toHaveLength(1);
    expect(config[0].UISceneDelegateClassName).toBe('EXExpoAppSceneDelegate');
  });

  it('criterion 1: AppDelegate no longer creates the window and provides the factory', () => {
    const out = plugin.patchAppDelegate(TEMPLATE);
    expect(out).toContain(
      'class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {',
    );
    expect(out).not.toContain('UIWindow(frame');
    expect(out).not.toContain('startReactNative');
    expect(out).toContain('reactNativeFactory = factory');
    expect(out).toContain('return super.application(application');
  });

  it('is idempotent and fails loudly on an unexpected AppDelegate', () => {
    const once = plugin.patchAppDelegate(TEMPLATE);
    expect(plugin.patchAppDelegate(once)).toBe(once);
    expect(() => plugin.patchAppDelegate('class Other {}')).toThrow(
      /not in the shape/,
    );
  });
});
