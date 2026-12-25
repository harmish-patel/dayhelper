# Releasing DayHelper for iPhone

There are two ways to make the release build. Both start from the same commit on `main` and get the same check. The Xcode build is the one that is submitted; EAS is the backup. Both were run on 2026-12-25 from commit f36a8d8.

|            | Way 1: Xcode on the Mac                            | Way 2: EAS                                       |
| ---------- | -------------------------------------------------- | ------------------------------------------------ |
| Builds on  | the Mac                                            | Expo's servers                                   |
| Signs with | the Apple Distribution certificate in the keychain | its own certificate and profile, stored with EAS |
| Needs      | Xcode, Apple                                       | Expo, Apple                                      |
| Use it     | by default                                         | when the Mac or Xcode can't build                |

## Before either build

1. For Way 1 the Mac has the Xcode version that `eas.json` names, CocoaPods and Node. Way 2 needs only Node and an Expo account with access to the project.
2. Everything for the release is merged. `git switch main && git pull`, and `git status` is clean.
3. `npm ci`, then `npm test`, `npm run test:tz` and `npm run check:names` pass.
4. Pick the build number and tag the commit, as below.

## Build numbers

Apple refuses a build number that was already uploaded for the same version, whichever way it was built. So both ways share one series, kept as git tags named `v<version>-build.<number>`.

1. See the numbers in use: `git ls-remote --tags origin 'v*-build.*'`.
2. Take the highest number plus one. Never use a number twice, also not for a build that failed or was not uploaded.
3. Tag before building: `git tag v1.0.0-build.<number>` and `git push origin v1.0.0-build.<number>`.

Neither way reads the tag, so each has to be told the number:

- **Xcode:** step 2 of Way 1 writes it into the generated project.
- **EAS** keeps its own counter and adds one before each production build. It doesn't know about Xcode builds. Before every EAS build, also when trying again after a failed one, run `npx eas-cli@latest build:version:set --platform ios --profile production` and enter **your number minus one**. For build 5, enter 4. The build's page shows the number it got; it must match the tag.

Numbers 1 (EAS) and 2 (Xcode) were used on 2026-12-25 to prove both ways.

## Way 1: Xcode on the Mac

Use the terminal, not Product > Archive in Xcode: Xcode started from the Dock doesn't know `APP_VARIANT`.

1. Make a fresh project and empty the bundler's cache, so nothing from a development build is left:

   ```sh
   export APP_VARIANT=production
   npx expo prebuild --clean --platform ios
   rm -rf "${TMPDIR:-/tmp}/metro-cache"
   ```

2. Set the build number. The generated `Info.plist` always says 1, and `CURRENT_PROJECT_VERSION` on the command line does not change it:

   ```sh
   /usr/libexec/PlistBuddy -c "Set :CFBundleVersion <number>" ios/DayHelper/Info.plist
   ```

3. Build the archive without signing. A signed archive needs a development profile, and Apple only makes one when the account has a registered test device:

   ```sh
   xcodebuild archive -workspace ios/DayHelper.xcworkspace -scheme DayHelper \
     -configuration Release -destination 'generic/platform=iOS' \
     -archivePath ios/build/DayHelper.xcarchive CODE_SIGNING_ALLOWED=NO
   ```

   The app has no entitlements of its own. If it ever gets one, check that it is still in the exported app.

4. Save this as `ios/build/ExportOptions.plist`, with your team ID (developer.apple.com/account, under Membership details). Git ignores `ios/`, so it stays out of the repo:

   ```xml
   <?xml version="1.0" encoding="UTF-8"?>
   <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
   <plist version="1.0"><dict>
   <key>method</key><string>app-store-connect</string>
   <key>destination</key><string>export</string>
   <key>signingStyle</key><string>automatic</string>
   <key>teamID</key><string>TEAM_ID</string>
   <key>manageAppVersionAndBuildNumber</key><false/>
   </dict></plist>
   ```

5. Sign it for the App Store. Xcode must be signed in to the Apple account (Settings > Accounts); it makes the App Store profile itself:

   ```sh
   xcodebuild -exportArchive -archivePath ios/build/DayHelper.xcarchive \
     -exportPath ios/build/export -allowProvisioningUpdates \
     -exportOptionsPlist ios/build/ExportOptions.plist
   ```

6. Check `ios/build/export/DayHelper.ipa` (below), then copy it and the archive somewhere outside `ios/`, which the next prebuild empties. The archive holds the symbols for crash reports.

## Way 2: EAS

1. Set the counter (see Build numbers).
2. Run this in a terminal of its own, because it asks questions:

   ```sh
   EXPO_NO_KEYCHAIN=1 npx eas-cli@latest build --platform ios --profile production
   ```

   It sends the source code to Expo. Sign in to Apple when it asks; `EXPO_NO_KEYCHAIN=1` keeps the password from being saved on the Mac. Never let it revoke a certificate: it could be the one Way 1 uses.

3. Download the `.ipa` from the build's page and check it (below).

`eas.json` pins the Xcode version of the cloud build. Change it when the Mac's Xcode changes, so that both ways use the same one. The images are listed at https://docs.expo.dev/build-reference/infrastructure/. The free plan has a monthly limit on builds; see https://expo.dev/pricing.

## Check the build

1. `npm run check:ipa -- <file.ipa>` passes.
2. Unpack it with `unzip -q <file.ipa> -d <empty folder>` and look at `Payload/DayHelper.app`:

   | Command                                              | What it must show                                                                                  |
   | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
   | `plutil -p DayHelper.app/Info.plist`                 | `com.harmishpatel.dayhelper`, the version, the build number, `ITSAppUsesNonExemptEncryption` false |
   | the same                                             | `NSCameraUsageDescription` as the only usage text, and no `NSBonjourServices`                      |
   | `codesign --verify --deep --strict -v DayHelper.app` | valid on disk                                                                                      |
   | `codesign -dvv DayHelper.app`                        | Apple Distribution, or iPhone Distribution for EAS                                                 |
   | `codesign -d --entitlements - DayHelper.app`         | `get-task-allow` false                                                                             |

## Upload

Upload the exact `.ipa` that was checked, with Apple's Transporter app from the Mac App Store. An EAS build can also be sent with `npx eas-cli@latest submit --platform ios`.

## If something is down

| Down              | What to do                                                                                                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EAS               | Way 1. It uses nothing of EAS                                                                                                                                                                                                   |
| Xcode             | Way 2                                                                                                                                                                                                                           |
| The Mac           | Way 2 from any computer with Node, then `eas submit`, because Transporter needs a Mac. The `codesign` and `plutil` checks need one too; without a Mac, run `check:ipa` and use TestFlight to try the build before submitting it |
| App Store Connect | Wait: nobody can upload. See https://developer.apple.com/system-status/                                                                                                                                                         |

## Never in the repo

Certificates, keys, profiles, passwords, `credentials.json`, the team ID and App Store Connect account details.
