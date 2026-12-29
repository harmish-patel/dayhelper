# Releasing DayHelper

[iPhone](#iphone) first, then [Android](#android).

## Released so far

| App     | Version | Number  | Tag                | Where                        | Since      |
| ------- | ------- | ------- | ------------------ | ---------------------------- | ---------- |
| iPhone  | 1.0.1   | build 3 | `v1.0.1-build.3`   | App Store                    | 2026-12-28 |
| iPhone  | 1.0.0   | build 2 | `v1.0.0-build.2`   | App Store, replaced by 1.0.1 | 2026-12-27 |
| Android | 1.0.1   | code 6  | `v1.0.1-android.6` | Google Play, closed testing  | 2026-12-28 |

Add a line when a release goes live.

# iPhone

There are two ways to make the release build. Both start from the same commit on `main` and get the same check. The Xcode build is the one that is submitted; EAS is the backup. Both were run on 2026-12-25 from the commit tagged `v1.0.0-build.2`.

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

Numbers 1 (EAS) and 2 (Xcode) were used on 2026-12-25 to prove both ways. Build 2 became 1.0.0.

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

# Android

There are two ways here too, from the same commit on `main` and with the same check. The Mac build is the one that is uploaded; EAS is the backup.

|            | Way 1: Gradle on the Mac         | Way 2: EAS                           |
| ---------- | -------------------------------- | ------------------------------------ |
| Builds on  | the Mac                          | Expo's servers                       |
| Signs with | the upload key, from a file      | the same upload key, stored with EAS |
| Needs      | JDK 17, the Android SDK, the key | Node, Expo                           |
| Use it     | by default                       | when the Mac or Gradle can't build   |

Unlike Apple, Google Play accepts only one upload key per app, so both ways must use the owner's key. Never let EAS make its own.

Start as for iPhone, with steps 2 and 3 of "Before either build". Way 1 also needs `JAVA_HOME` to point to JDK 17 and `ANDROID_HOME` to the Android SDK.

## The upload key

The Mac build reads it from four properties in `~/.gradle/gradle.properties`, outside the repo: `DAYHELPER_UPLOAD_STORE_FILE`, `DAYHELPER_UPLOAD_STORE_PASSWORD`, `DAYHELPER_UPLOAD_KEY_ALIAS` and `DAYHELPER_UPLOAD_KEY_PASSWORD`. Without them a release build stops and names what is missing. It never falls back to the debug key.

**Backup:** keep a copy of the key file away from this Mac, and its password in a password manager, not next to the file. A copy is good when `keytool -list -v -keystore <copy>` asks for the password and shows the same SHA-256 as the key file the Mac build uses (the same command on that file). Google can replace a lost upload key when Play App Signing is on, but until it has, nothing can be uploaded.

## Version codes

Google Play takes each version code once, whatever the version. Both ways share one series, kept as git tags named `v<version>-android.<code>`.

1. See the codes in use: `git ls-remote --tags origin 'v*-android.*'`.
2. Take the highest plus one. Never use a code twice, also not for a build that failed or was not uploaded.
3. Tag before building: `git tag v1.0.0-android.<code>` and `git push origin v1.0.0-android.<code>`.

Then tell the build its number:

- **Gradle:** on the command line, each time. Don't save it in a properties file, where the next build would use it again.
- **EAS** keeps its own counter and adds one before each production build. Before every EAS build, also after a failed one, run `npx eas-cli@latest build:version:set --platform android --profile production` and enter **your code minus one**. The build's page shows the code it got; it must match the tag. (With no counter set, EAS gave its first build code 2, not 1.)

Codes 2 to 4 were used in December 2026, before there were tags for Android: 2 by EAS and by a Mac build that is not used, 3 and 4 by Mac builds. 4 was tagged afterwards. From 5 on, every code has its tag. Code 6 is the first one for testers; don't upload an older one.

## Way 1: Gradle on the Mac

```sh
export APP_VARIANT=production
EXPO_NO_GIT_STATUS=1 npx expo prebuild --clean --platform android
rm -rf "${TMPDIR:-/tmp}/metro-cache"
cd android && ./gradlew :app:bundleRelease -PDAYHELPER_VERSION_CODE=<code>
```

The file is `android/app/build/outputs/bundle/release/app-release.aab`. Copy it somewhere outside `android/`, which the next prebuild empties.

## Way 2: EAS

1. Set the counter (see Version codes).
2. Run this in a terminal of its own:

   ```sh
   npx eas-cli@latest build --platform android --profile production
   ```

   It sends the source code to Expo and signs with the key stored there. If it offers to generate a new keystore, stop: the owner's key is not set up. Add it with `npx eas-cli@latest credentials --platform android`.

3. Download the `.aab` from the build's page and check it.

## Check the Android build

`bundletool` comes from `brew install bundletool`.

| Command                                        | What it must show                                                                                                                                                                               |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check:aab -- <file.aab>`              | PASS                                                                                                                                                                                            |
| `keytool -printcert -jarfile <file.aab>`       | the same SHA-256 as `keytool -list -v -keystore <upload key>`, and an owner that is not `Android Debug`                                                                                         |
| `bundletool dump manifest --bundle=<file.aab>` | `com.harmishpatel.dayhelper`, the version, the version code, and the `targetSdkVersion` that [Google Play requires](https://developer.android.com/google/play/requirements/target-sdk) that day |
| the same                                       | `CAMERA` as the only `android.permission`, `exported="true"` on the main activity only, and both `fullBackupContent` and `dataExtractionRules`                                                  |
| `bundletool dump config --bundle=<file.aab>`   | `PAGE_ALIGNMENT_16K`                                                                                                                                                                            |

That setting is only about how Google packs the libraries. Each 64-bit library must be built for 16 KB pages too. This prints the ones that are not, so it must print nothing after the count:

```sh
T=$(mktemp -d) && unzip -q <file.aab> 'base/lib/arm64-v8a/*' 'base/lib/x86_64/*' -d "$T"
R=$(ls "$ANDROID_HOME"/ndk/*/toolchains/llvm/prebuilt/*/bin/llvm-readelf | tail -1)
ls "$T"/base/lib/*/*.so | wc -l
for f in "$T"/base/lib/*/*.so; do
  for a in $("$R" -lW "$f" | awk '$1 == "LOAD" { print $NF }'); do
    [ $((a)) -ge 16384 ] || echo "$f $a"
  done
done
```

An `.aab` can't be installed. To try it on an emulator or phone, make an `.apk` from it, signed with any test key:

```sh
T=$(mktemp -d)
bundletool build-apks --mode=universal --bundle=<file.aab> --output="$T/app.apks" \
  --ks=<test.jks> --ks-key-alias=<alias>
unzip "$T/app.apks" universal.apk -d "$T" && adb install "$T/universal.apk"
```

## Upload to Google Play

Upload the exact `.aab` that was checked, in the [Play Console](https://play.google.com/console).

1. If the app changed what it does or stores, first update what describes it: the listing (`docs/play-listing.md` and `docs/play-store`, then the Play Console), the declarations under App content, and the published privacy pages.
2. Open the track under "Testing", or "Production" once the app is public. An unfinished release blocks a new one, so finish or discard it first.
3. "Create new release", then upload the `.aab`. The page must show the new version code, and no older code under the new release.
4. Write the release notes: what changed for the person using the app.
5. Save, read the warnings, and roll the release out.
6. Under "Publishing overview", check that every change is listed, then send them for review.
7. When the track shows the release as available, install it from Google Play on a phone and open it. Then add it to [Released so far](#released-so-far).

**The first public release** comes after a closed test with at least 12 testers who stay opted in for 14 days in a row. Being on the tester list isn't enough: each tester accepts through the link on the track's "Testers" tab. Their Google Play country must be one of the track's countries. After that, apply for production access on the app's dashboard. Production is for the United States and Canada. [Google's current rule](https://support.google.com/googleplay/android-developer/answer/14151465).

## If something is down for Android

| Down              | What to do                                                    |
| ----------------- | ------------------------------------------------------------- |
| EAS               | Way 1. It uses nothing of EAS                                 |
| Gradle or the Mac | Way 2 from any computer with Node. `check:aab` runs there too |
| Google Play       | Wait: nobody can upload                                       |

# Never in the repo

Certificates, keys, keystores, profiles, passwords, `credentials.json`, the team ID, and App Store Connect and Play Console account details.
