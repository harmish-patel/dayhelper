# DayHelper

A journal with your medicines, appointments and tasks. Everything stays on the phone, in a SQLite
database: there is no account and no server.

The app is built with React Native and Expo, for iPhone first. What comes next is in
[docs/PLAN.md](./docs/PLAN.md), and how the work is done in [docs/WORKFLOW.md](./docs/WORKFLOW.md).

## Before you start

- A Mac with Xcode, an iOS Simulator and CocoaPods.
- Node 22.

## Install and run

```sh
npm install           # dependencies, and turns on the pre-push checks
npm run ios           # regenerates ios/, builds, installs on the simulator, starts Metro (port 8083)
```

`ios/` is generated and not in git. Once the app is installed, Metro alone is enough:

```sh
npm start
```

To fill an empty app with sample data (development builds only), open this link on the simulator:

```sh
xcrun simctl openurl booted dayhelper://dev/seed
```

## Test

```sh
npm test              # Jest
npm run lint
npm run check:names   # no leftover name of the app DayHelper was copied from
npm run check:ipa -- <file.ipa>   # the same for a built app
```

`git push` runs these and more (formatting, types, time zones) from `.githooks/pre-push`, which also
refuses a push to `main`.

Nothing runs on GitHub on its own. To run lint, formatting, types and tests there, use the
"Run workflow" button on the "Checks" workflow, or:

```sh
gh workflow run checks.yml --ref main   # or a story branch
```

The [Maestro](https://maestro.mobile.dev) flow in `e2e/` drives the installed app. It clears the
app's data first. It needs Maestro, a booted simulator and Metro from `npm start`:

```sh
npm run e2e -- -e APP_ID=com.harmishpatel.dayhelper.dev
```
