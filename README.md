# DayHelper

A journal with your medicines, appointments and tasks. Everything stays on the phone, in a SQLite
database: there is no account and no server.

The app is built with React Native and Expo, for iPhone first. What comes next is in
[docs/PLAN.md](./docs/PLAN.md), and how the work is done in [docs/WORKFLOW.md](./docs/WORKFLOW.md).

The code still holds a second, server-backed build of the app (the `connected` flavor) that is
going to be removed. DayHelper is the `local` flavor, so use the `local` commands below; `npm start`
and `npm run ios` still mean the other one.

## Before you start

- A Mac with Xcode, an iOS Simulator and CocoaPods.
- Node 22.
- Network access for `npm install`. One package, `@alsli-lite/shared`, comes from a public registry
  set in `.npmrc`; it needs no token.

## Install and run

```sh
npm install           # dependencies, and turns on the pre-push checks
npm run ios:local     # regenerates ios/, builds, installs on the simulator, starts Metro (port 8083)
```

`ios/` is generated and not in git. Once the app is installed, Metro alone is enough:

```sh
npm run start:local
```

To fill an empty app with sample data (development builds only), open this link on the simulator:

```sh
xcrun simctl openurl booted dayhelper://dev/seed
```

## Test

```sh
npm test              # Jest: shared and connected-flavor tests
npm run test:local    # Jest: DayHelper's own tests (*.local.test.*)
npm run lint
```

`git push` runs these and more (formatting, types, time zones) from `.githooks/pre-push`.

The [Maestro](https://maestro.mobile.dev) flow in `e2e/` drives the installed app. It clears the
app's data first. It needs Maestro, a booted simulator and Metro from `npm run start:local`:

```sh
npm run e2e -- -e APP_ID=com.harmishpatel.dayhelper.dev
```
