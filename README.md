# DayHelper

A journal with your medicines, appointments and tasks. Everything stays on the phone, in a SQLite
database: there is no account and no server.

|             | iPhone                                                                   | Android                                          |
| ----------- | ------------------------------------------------------------------------ | ------------------------------------------------ |
| Status      | [On the App Store](https://apps.apple.com/us/app/dayhelper/id6851370242) | In closed testing on Google Play, not yet public |
| Version     | 1.0.1                                                                    | 1.0.1                                            |
| Medications | Yes                                                                      | No                                               |

Both apps come from the same code. The Android app leaves medications out, as recorded in
[docs/DECISIONS.md](./docs/DECISIONS.md).

## iPhone

<table>
  <tr>
    <td><img src="docs/store-screenshots/01-journal.png" width="240" alt="Journal: today's medications"></td>
    <td><img src="docs/store-screenshots/02-appointments.png" width="240" alt="Appointments"></td>
    <td><img src="docs/store-screenshots/03-tasks.png" width="240" alt="Tasks"></td>
  </tr>
  <tr>
    <td><img src="docs/store-screenshots/04-medications.png" width="240" alt="Medications"></td>
    <td><img src="docs/store-screenshots/05-profile.png" width="240" alt="Profile"></td>
    <td><img src="docs/store-screenshots/06-your-data.png" width="240" alt="Your data: export, import and delete"></td>
  </tr>
</table>

## Android

<table>
  <tr>
    <td><img src="docs/play-store/screenshots/01-journal.png" width="240" alt="Journal on Android"></td>
    <td><img src="docs/play-store/screenshots/03-tasks.png" width="240" alt="Tasks on Android"></td>
    <td><img src="docs/play-store/screenshots/04-journal-entry.png" width="240" alt="A journal entry on Android"></td>
  </tr>
</table>

The people and records shown are made-up sample data.

## About the project

DayHelper started as a copy of [ALS Ally Mobile](https://alsally.harmishpatel.com/), another project
by the same owner. The history before 2026-12-22 comes from that project. The app is built with
React Native and Expo.

- [docs/DECISIONS.md](./docs/DECISIONS.md): technical decisions, and why
- [docs/RELEASE.md](./docs/RELEASE.md): how a release is built and uploaded, and what was released
- [docs/WORKFLOW.md](./docs/WORKFLOW.md): how the work is done
- Store texts: [App Store](./docs/store-listing.md) and [Google Play](./docs/play-listing.md)
- [Privacy policy, terms and support](https://profile.harmishpatel.com/dayhelper-privacy/)

## Before you start

- A Mac with Xcode and an iOS Simulator (last checked with Xcode 27 and iOS 27).
- [CocoaPods](https://cocoapods.org).
- Node 22 and npm.
- For Android only: JDK 17, with `JAVA_HOME` pointing to it, and the Android SDK with an emulator, with
  `ANDROID_HOME` pointing to the SDK.
- For the simulator flows only: [Maestro](https://maestro.mobile.dev), which needs Java 17 or newer.

## Install and run

```sh
git clone https://github.com/harmish-patel/dayhelper.git
cd dayhelper
npm install           # dependencies, and turns on the pre-push checks
npm run ios           # regenerates ios/, builds, installs on the simulator, starts Metro (port 8083)
```

The first build takes several minutes. To choose the simulator, give its name:

```sh
npm run ios -- --device "iPhone 17"
```

The first time the app opens, the development menu may show over it: tap "Continue", then close
the menu.

For Android, start an emulator first:

```sh
npm run android       # the same, with android/ and the emulator
```

`ios/` and `android/` are generated and not in git. Once the app is installed, Metro alone is enough:

```sh
npm start
```

To fill an empty app with sample data (development builds only), open this link on the simulator,
and tap "Open" if iOS asks:

```sh
xcrun simctl openurl booted dayhelper://dev/seed
```

With more than one simulator running, put the identifier of the one you want in place of `booted`.
`xcrun simctl list devices booted` lists them.

## Test

```sh
npm test              # Jest
npm run lint
npm run check:names   # no leftover name of the app DayHelper was copied from
```

For a release build there is one more check, the same search inside the built app: a signed
`.ipa` (which takes an Apple developer account) or an Android `.aab`:

```sh
npm run check:ipa -- <file.ipa>
npm run check:aab -- <file.aab>
```

`git push` runs these first three and more (formatting, types, time zones) from
`.githooks/pre-push`, which also refuses a push to `main`.

Nothing runs on GitHub on its own. To run lint, formatting, types and tests there, use the
"Run workflow" button on the "Checks" workflow, or:

```sh
gh workflow run checks.yml --ref main   # or a story branch
```

The [Maestro](https://maestro.mobile.dev) flows in `e2e/` drive the installed app. They clear the
app's data first. They need Maestro, a booted simulator with the app installed and Metro running
(`npm start`):

```sh
npm run e2e -- -e APP_ID=com.harmishpatel.dayhelper.dev
```

With more than one simulator running, add `--device <identifier>` to that command.

## Copyright

Copyright © 2026 Harmish Patel. All rights reserved.

You're welcome to read the code. Please ask before you use any of it, or the app's name, icon or
pictures, in your own project: [open an issue](https://github.com/harmish-patel/dayhelper/issues/new)
and say what you'd like to use. The libraries the app uses keep their own licenses.
