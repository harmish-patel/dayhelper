# DayHelper

A journal with your medicines, appointments and tasks, for iPhone and Android. Everything stays on the
phone, in a SQLite database: there is no account and no server. Built with React Native and Expo.

## Setup

You need:

- Node 22 and npm
- for iPhone: a Mac with Xcode, an iOS Simulator and [CocoaPods](https://cocoapods.org)
- for Android: JDK 17 (`JAVA_HOME`) and the Android SDK with an emulator (`ANDROID_HOME`)

```sh
git clone https://github.com/harmish-patel/dayhelper.git
cd dayhelper
npm install
```

## Run

```sh
npm run ios        # build, install on the simulator, start Metro
npm run android    # the same on a running Android emulator
npm start          # later, when the app is already installed
```

To choose a simulator: `npm run ios -- --device "iPhone 17"`. The `ios/` and `android/` folders are
generated; don't edit them.

To fill an empty app with sample data (development builds only):

```sh
xcrun simctl openurl booted dayhelper://dev/seed
```

## Test

```sh
npm test
npm run lint
npm run typecheck
```

`git push` runs these and a few more checks first.

The [Maestro](https://maestro.mobile.dev) flows in `e2e/` drive the installed app and clear its data.
They need a booted simulator and Metro running:

```sh
npm run e2e -- -e APP_ID=com.harmishpatel.dayhelper.dev
```

## Copyright

Copyright © 2026 Harmish Patel. All rights reserved.
