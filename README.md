# alsli-mobile

React Native (TypeScript, Expo) mobile client for
[ALS Ally](https://gitlab.com/alsli-lite) — a prototype ALS patient management platform. It builds two apps: **ALS Ally**
(the local app, on Google Play) and **ALS Ally Cloud** (the connected app and its backend).

A note on names: the product is called ALS Ally, but technical names keep their original
`alsli` spelling so nothing breaks: the GitLab group and repository paths (`alsli-*`, the "backend
repos"), the npm scope `@alsli-lite/*`, link schemes, package ids, EAS project slugs and the
`[ALSLI]` log prefix.

## Status

**Tier:** MVP 0.1 · **State:** Complete — Stage 9 close-out done, all 9 stages landed (all four
screens, wired to the live gateway, on iOS and Android); Stage 10 (criterion 7 client state layer —
last-open tab) landed · **Last verified:** 2026-09-27

**MVP 0.2 S03 (authorization), 2026-10-04:** operations no longer send `userId`/`patientId`. The
gateway answers for the caller of the token, so `GetPatient` uses `myPatient` and every screen's
query and input drops its id argument. `patientId` stays in the session only to gate screens until
the profile has loaded. Codegen rerun against the sandbox gateway; unit tests pass; confirmed on the
simulator.

**Two apps from one codebase (2026-12-04):** the same code builds the **connected** app (this
README's backend-connected app, ALS Ally Cloud) and the **local** app (ALS Ally: everything on the phone in SQLite, no
accounts; going to Google Play). See [Two apps: flavors and variants](#two-apps-flavors-and-variants).
The local app's data layer (`localdb/`) lands one domain at a time: first launch (database,
migrations, "Create your care profile") and the Profile tab (edit, profile photo) are in; the other tabs follow. See [The local app's data](#the-local-apps-data).


## What's here

Five screens, all wired to the gateway via Apollo Client:

| Screen       | What it does                                                                                               |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| Login        | `username`/password → JWT, stored in `expo-secure-store`                                                   |
| Profile      | Identity card, ALSFRS-R trend chart, per-domain function bars, physician contact                           |
| Journal      | Week calendar strip with per-day feeling dots, composed day view, daily reflection (form, read view, edit) |
| Medications  | Per-day doses with mark-taken/untake                                                                       |
| Appointments | Upcoming visits and a sheet to add or edit a one-off (series open read-only)                               |

Navigation is a 4-item bottom tab bar, with a native stack nested inside the Appointments tab.

## Two apps: flavors and variants

A build is a pair, both read by `app.config.js`:

- **`APP_FLAVOR`**: which app. `connected` (the default) talks to the backend; `local` keeps
  everything on the phone and needs no backend.
- **`APP_VARIANT`**: which build of it. `dev` (the default, a dev client), `preview` or `production`.

| Flavor      | Variant      | App name                 | Android package / iOS bundle ID          | Backend     |
| ----------- | ------------ | ------------------------ | ---------------------------------------- | ----------- |
| `connected` | `dev`        | ALS Ally Cloud (Dev)     | `com.harmishpatel.alslilite.mvp.dev`     | local stack |
| `connected` | `preview`    | ALS Ally Cloud (Preview) | `com.harmishpatel.alslilite.mvp.preview` | AWS         |
| `connected` | `production` | ALS Ally Cloud           | `com.harmishpatel.alslilite.mvp`         | AWS         |
| `local`     | `dev`        | ALS Ally (Dev)           | `com.harmishpatel.alsally.dev`           | none        |
| `local`     | `preview`    | ALS Ally (Preview)       | `com.harmishpatel.alsally.preview`       | none        |
| `local`     | `production` | ALS Ally                 | `com.harmishpatel.alsally`               | none        |

An unknown value of either fails with an error listing the valid ones. Every pair installs side by
side, so both dev clients can sit on one emulator.

### Release bundle of the local app (version code policy)

**One codebase, two EAS projects**. Each flavor has its own project under the
`harmish-expo` account, with its own builds, credentials and version counter; `app.config.js` picks
the slug and project ID from the FLAVORS table:

| Flavor      | EAS project                    | Slug             | Profiles                                                 |
| ----------- | ------------------------------ | ---------------- | -------------------------------------------------------- |
| `connected` | `@harmish-expo/alsli-lite-mvp` | `alsli-lite-mvp` | `development`, `preview`, `production`                   |
| `local`     | `@harmish-expo/als-ally`       | `als-ally`       | `local-development`, `local-preview`, `local-production` |

`eas` commands must run with the profile's flavor (pass `--profile`, or `APP_FLAVOR=local` for
`eas credentials` and `eas build:version:*`), or they act on the wrong project. A new EAS project's
ID is copied into the FLAVORS table by hand (`eas init` cannot write a dynamic config). The local
app's upload key was moved over from `alsli-lite-mvp` with `eas credentials` (download, then upload
in the new project); the old project keeps its copy, which is harmless.

`eas build --local --platform android --profile local-production` builds a signed Android App
Bundle (`"buildType": "app-bundle"`), the format Google Play takes. The other profiles stay APKs.
It is signed with the EAS-managed upload key of `com.harmishpatel.alsally`
(`eas credentials`, created fresh for this id); Google Play App Signing holds the app-signing key.

**Version code policy:** `appVersionSource` is `remote` and `local-production` has
`autoIncrement: true`. EAS holds one counter per app; every production build, local or cloud, gets
the previous code plus one, so a cloud build can never reuse a code a local build took. The code is
never edited by hand. The counter call needs no build quota and runs on the build machine, not in
the app (the app asks for no network permission).

**How a flavor picks its code.** Code that differs between the apps comes in pairs,
`name.connected.ts(x)` and `name.local.ts(x)`, with no plain `name.ts(x)` next to them (today:
`App`). `import App from './App'` resolves to the flavor's file in all three tools: Metro
(`metro.config.js`, via `flavors.js`), Jest (`jest.config.js` and `jest.local.config.js`) and
TypeScript (`moduleSuffixes` in `tsconfig.json` and `tsconfig.local.json`). The other flavor's
files never reach the bundle: the local app contains no Apollo or login code. `npm run
check:flavors` fails on a half-made pair, so a missing `.local` file can't silently fall back to a
GraphQL one. Everything else (screens, `shared/`, stores, pure helpers) is shared.

A `.local` file with **no** `.connected` twin is allowed: it is a feature that exists in the local app
only (first launch's setup screen, the data-problem screens, their hooks). Nothing can fall back to
anything, and the connected typecheck fails if a connected file imports it. The reverse is not
allowed: a lone `.connected` file would let the local build lose its half silently, so
`check:flavors` fails on it, and on a plain file next to any flavored one. Import a flavored module
without its suffix (`./hooks/useDataStatus`), as for a pair.

### The local app's data

`localdb/` is the local app's data layer (ARCHITECTURE.md section 8): one SQLite file on the phone,
opened through `expo-sqlite` (`localdb/expoSqlite.ts`, the only file importing it). ESLint allows
`localdb/` and `expo-sqlite` only from `*.local.*` files, so the connected bundle never holds them;
`@alsli-lite/shared` is imported by deep path only (`@alsli-lite/shared/dist/...`), never its root.

- **Migrations** are `localdb/migrations/NNNN_name.ts`, forward only, listed in
  `migrations/index.ts`. Version 1 is the whole schema; **an applied migration is never edited**.
  `localdb/schema.sql` is the printed result (`npm run localdb:schema`); a test fails when it drifts.
  Each migration's MR adds the frozen fixture for its version (`migrations/fixtures/vN.sql`) and a
  test that upgrades from every earlier fixture with data in it.
- **Runner** (`migrate.ts`): a file from a newer app is not touched; an older file with data is
  copied first (`alsli-lite.pre-v<v>.db`); each migration runs in one transaction with foreign keys
  off, then `foreign_key_check` and `quick_check`. A failure shows the data-problem screen, never a
  silent wipe.
- **Tests** use `better-sqlite3` behind the same `LocalDb` interface (`jest.local.config.js` maps
  `expoSqlite` to `localdb/testing/nodeSqlite.ts`; it is a dev dependency and never imported by the
  app, so it is not in the device bundle). `npm run test:local`.
- **The profile photo** is a file in the app's files directory (`profile/photo-<uuid>.jpg`), named
  by `patient.photo_file`. `localdb/photoFiles.ts` owns the files over an adapter (`expoFiles.ts` on
  the phone, `testing/nodeFiles.ts` in Jest). `savePatientProfile` stores the new file, commits the
  row in one transaction, then deletes the old file (a failed commit deletes the new one); an
  orphan sweep runs once per launch, only after the patient was read without error. The picker
  (`expo-image-picker`, library through Android's system photo picker and camera) and
  `expo-image-manipulator` (512 px JPEG) are imported only from `*.local.*` files; the plugin and
  `android.blockedPermissions` are set for the local flavor in `app.config.js` (no
  `READ_MEDIA_IMAGES`; the connected app blocks `CAMERA`).
- **The dev client needs a rebuild** after `expo-sqlite`, `expo-file-system`, `expo-sharing`,
  `expo-crypto`, `expo-image-picker` or `expo-image-manipulator` is added: `npm run android:local`.
- **Keyboard avoidance** is `react-native-keyboard-controller` (with `react-native-reanimated` and
  `react-native-worklets`), in both flavors; the rule is written in `shared/ui/keyboardScroll.ts`.
  Rebuild both dev clients after it was added (`android:connected`, `android:local`, `ios:local`).

**Link schemes.** Each flavor has its own (`alslilite-mvp`, `alslilite`), and the dev client opens
`<scheme>://expo-development-client/?url=…` links on it, so a link meant for one dev client never
asks Android which app should open it. The dev client's usual extra scheme, `exp+<slug>`, is turned
off (`addGeneratedScheme: false` in `app.config.js`): it is kept off so a link can never reach the
wrong app, whatever the slug. Expo CLI then launches each dev client on its own scheme,
for example when you press `a` in Metro. A dev client built before 2026-12-04 has only
`exp+alsli-lite-mvp`; rebuild it (`npm run android:connected`) before running the e2e flows.

## Running it

**The connected app is useless without a backend.** Its dev variant talks to the gateway on your
machine (`10.0.2.2:4000` on the Android emulator, `127.0.0.1:4000` on iOS), and with nothing there
you'll get an infinite spinner or get bounced to the login screen. The preview and production
variants point at `https://api.alsli-lite.harmishpatel.com/graphql`, so the AWS environment must be
up for them. Metro's log prints the URL in use (`GraphQL → …`). The local app needs none of this:
skip step 1 and 3.

The apps run as **development builds** (a dev client of your own app), not in Expo Go.

### 1. Start the backend

From the project root (the directory containing all the `alsli-*` repos):

```bash
./start-services.sh      # dev mode: Postgres in Docker, 5 domain services + gateway on your machine
./stop-services.sh       # when you're done
```

### 2. Start the app

First time, or whenever native things change (a native dependency, a config plugin, the app
name or ID), build that flavor's dev client. Needs JDK 17 and the Android SDK; `android/` and
`ios/` are generated output and git-ignored. One `android/` folder holds one flavor at a time, so
each script regenerates it (`expo prebuild --clean`) before building:

```bash
npm install
npm run android:connected   # build + install ALS Ally Cloud (Dev), then Metro on port 8081
npm run android:local       # build + install ALS Ally (Dev), then Metro on port 8082
```

Day to day, with the dev clients installed, only Metro is needed:

```bash
npm run start:connected     # Metro for the connected app, port 8081 (`npm start` is the same app)
npm run start:local         # Metro for the local app, port 8082
```

Each dev client remembers its own Metro address, so the two Metros can run at once and each app
reloads from its own. Switching flavor never needs `--clear`: the flavor only changes which files
Metro resolves. Save a file and Fast Refresh updates the app; press `r` in a Metro terminal to
reload.

**iOS Simulator (local app only).** Needs Xcode and CocoaPods. `npm run ios:local` regenerates
`ios/` for the local dev variant (`ALS Ally (Dev)`, `com.harmishpatel.alsally.dev`), builds it,
installs it on a booted simulator and starts Metro on port 8082. The preview and production
variants build the same way with `APP_VARIANT=preview` or `production` and
`expo run:ios --configuration Release --no-bundler`. The store build's iOS privacy manifest, camera
text and bundle ids are set in `app.config.js` (no photo-library key: the system picker needs
none; the dev launcher's local-network keys are removed from the production build by
`plugins/withIosNoDevNetwork.js`). The connected flavor is Android only for now.

Pointing the connected dev client at AWS needs no build, only `npm run start:preview`. That changes
the backend URL but not the installed app: its name and ID are fixed when it is built. To install
the connected preview build itself, run `npm run prebuild:preview` and then
`APP_FLAVOR=connected APP_VARIANT=preview npx expo run:android`. Release builds of either flavor
come from EAS: `eas build --profile <name>` with `development`, `preview`, `production` (connected)
or `local-development`, `local-preview`, `local-production` (`eas.json`).

### 3. Log in (connected app)

Seeded demo credentials: **`demo` / `demo1234`**

> **Which gateway?** The build flavor decides (`extra.gatewayURL` in `app.config.js`, set for
> preview and production). In a dev-client session the first of these that is set wins:
>
> 1. `EXPO_PUBLIC_GRAPHQL_URL` from the shell or your `.env` (copy `.env.example`), e.g. your
>    machine's LAN IP to run a physical device against your local stack on the same wifi.
> 2. The flavor's URL (preview and production).
> 3. The default: `127.0.0.1:4000` on iOS (not `localhost`, which React Native's fetch fails to
>    resolve on the iOS Simulator), `10.0.2.2:4000` on Android. Both local modes serve the gateway
>    there.
>
> Release builds ignore `EXPO_PUBLIC_GRAPHQL_URL` and use only the flavor's URL, so a stray `.env`
> can't redirect them. Expo copies the variable into the JS bundle, so after changing it restart
> with `--clear` **and press `r`** once the app is open: an app that is already running keeps its
> old bundle. Metro's terminal prints the URL in use (`LOG  GraphQL → …`) each time the app loads a
> bundle; no such line means the app is still on an older one. Stopping the backend you're _not_
> using is the surest check.

### Prerequisites

- Node, plus Android Studio with JDK 17 (emulator and Gradle builds), or Xcode (iOS Simulator;
  Android is the first-class target for now)
- No GitLab token needed: `@alsli-lite/shared` comes from `alsli-shared`'s package registry, which
  is public. Whole-project setup: `alsli-lite-docs/DEVELOPER_GUIDE.md`.

## Codebase map

```
App.tsx              navigation tree + provider stack (SafeArea > Apollo > Session > navigators)
apolloClient.ts      Apollo Client, auth link, cache (normalised by id, no type policies)
features/<area>/     everything for one area: its screens and sheets, the components only it uses,
                     its helpers, its tests, and hooks/ (the GraphQL operations and data hooks).
                     Areas: alsfrs, appointments, careRoutines (the Tasks tab), journal,
                     medications, profile, session (login, logout, session restore, patientId)
shared/              used by more than one area: ui/ (design system and theme), components/
                     (LoadingView, ErrorView, ErrorBoundary, TabHeader), utils/ (date.ts holds the
                     timezone-safe local calendar dates), store/, test-utils/
gql/                 GENERATED by graphql-codegen — do not hand-edit
```

`gql/` is generated from the committed `schema.graphql` (a copy of the gateway's schema) and the
queries written in `features/*/hooks/`. After adding or changing a query, regenerate it — no backend needed:

```bash
npm run codegen
```

When the backend schema changes, refresh `schema.graphql` from a running gateway, then rerun
codegen and commit both. This is the only step that needs the backend up (dev mode, from the repo
root: `./start-services.sh`; stop it with `./stop-services.sh`):

```bash
npm run codegen:schema
npm run codegen
```

CI reruns `npm run codegen` and fails if `gql/` differs from what is committed, so a query change
without regenerating is caught. It does not check `schema.graphql` against the backend; keeping that
file fresh is a manual step.

## Scripts

| Script                                              | Purpose                                                                                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `npm start` / `npm run start:connected`             | Metro for the connected dev client (port 8081)                                                                            |
| `npm run start:local`                               | Metro for the local dev client (port 8082)                                                                                |
| `npm run start:preview`                             | Connected, variant `preview` (AWS backend), `--clear`                                                                     |
| `npm run start:production`                          | Connected, variant `production`, `--clear`                                                                                |
| `npm run prebuild:dev` / `:preview` / `:production` | Regenerate `android/`, connected (`--clean`)                                                                              |
| `npm run android:connected` / `android:local`       | Prebuild, build, install that dev client, start Metro                                                                     |
| `npm run android:local:production`                  | Release build of the store app (ALS Ally, `com.harmishpatel.alsally`), installed next to the dev clients; no Metro needed |
| `npm run android`                                   | Same as `android:connected`                                                                                               |
| `npm run ios`                                       | Build and install the connected dev client on iOS (the connected app is Android only for now; use `ios:local`)            |
| `npm run ios:local`                                 | Prebuild, build, install the local dev client on the iOS Simulator, start Metro on 8082                                   |
| `npm run lint`                                      | ESLint                                                                                                                    |
| `npm run format` / `format:check`                   | Prettier                                                                                                                  |
| `npm run typecheck`                                 | TypeScript, both flavors                                                                                                  |
| `npm run check:flavors`                             | Fail on a half-made `.local`/`.connected` pair                                                                            |
| `npm run localdb:schema`                            | Rewrite `localdb/schema.sql` from the migrations                                                                          |
| `npm test`                                          | Jest, connected and flavor-independent tests                                                                              |
| `npm run test:local`                                | Jest, local flavor's `*.local.test.*` only                                                                                |
| `npm run test:tz`                                   | Jest, date-sensitive tests only (`jest.tz.config.js`)                                                                     |
| `npm run test:tz:local`                             | Jest, local tests, for the hook's time-zone runs                                                                          |
| `npm run e2e`                                       | Every Maestro flow in `e2e/` (see below)                                                                                  |
| `npm run codegen`                                   | Regenerate `gql/` from `schema.graphql`                                                                                   |
| `npm run codegen:schema`                            | Refresh `schema.graphql` (needs the gateway up)                                                                           |

## Checks before push, and CI

`git push` runs `.githooks/pre-push` first: lint, `gql/` matching codegen, the flavor pairs,
format, typecheck of both flavors, `npm test` and `npm run test:local` in UTC, then the date-sensitive tests (`npm run test:tz`) and
every local test (`npm run test:tz:local`) in America/Chicago and Pacific/Auckland, where a date without a time would shift (#35). About 50 seconds. A failure stops
the push. `npm install` turns the hook on (the `prepare` script sets `core.hooksPath`); don't skip
it with `--no-verify`.

CI (`.gitlab-ci.yml`, rules from alsli-infra's `ci/test-rules.yml`) runs lint, the codegen check,
the flavor pairs, format, typecheck and both flavors' tests in UTC, automatically only on `main` after a merge that changes
code. On other branches the test job is a manual button. This keeps the group under GitLab's free
compute minutes.

## End-to-end tests (Maestro)

The flows in `e2e/` drive the real app on the Android emulator with
[Maestro](https://maestro.mobile.dev) (installed 2.13.0:
`curl -fsSL "https://get.maestro.mobile.dev" | bash`; needs Java 17+). They run locally; there is no
CI job for them, because the free runners have no emulator.

**Needs:** the local stack up (`./start-services.sh` in the project root), Metro serving the dev
client (`npm start`), the dev build installed on the emulator, and the seeded demo user (`demo` /
`demo1234`, see above).

**Run:**

```sh
maestro test --no-reinstall-driver e2e/login.yaml
maestro test --no-reinstall-driver e2e/signin.yaml
```

`login.yaml` checks that a clean start shows the login screen; `signin.yaml` signs in as the demo
user and checks the Journal appears.

**Parameters:** `-e APP_ID=<android package>` (default is the dev flavor
`com.harmishpatel.alslilite.mvp.dev`), `-e USERNAME=...`, `-e PASSWORD=...`.

`e2e/subflows/start.yaml` starts the app from a clean state (`clearState`). Only if the dev client's
launcher appears does it open the Metro link
(`alslilite-mvp://expo-development-client/?url=http%3A%2F%2F10.0.2.2%3A8081`) and dismiss the
dev client's welcome sheet and developer menu, so the flow bodies do not depend on how the build was
made.

**Emulator setup (verified 2026-11-29):** the `Pixel_7` AVD with **4 GB RAM** (`hw.ramSize=4096`,
`vm.heapSize=512` in `~/.android/avd/Pixel_7.avd/config.ini`), cold booted after the change.
`signin.yaml` then passed 10 of 10 runs. On the 2 GB default it passed 6 of 10: Maestro's
on-device driver died ("device offline" / "Device server died") or the emulator dropped off `adb`
entirely, at a different step each time, with about 400 MB free. With 4 GB, about 1.7 GB stays free
and the driver did not die once in 20 runs. `--no-reinstall-driver` and the retry around `launchApp`
in `start.yaml` stay as a safety net.

**On-screen keyboard:** whether Android shows one depends on the device. An emulator using the
Mac's keyboard shows none; a cold-booted emulator or a phone does, and it covers the **Sign in**
button. `signin.yaml` therefore calls `hideKeyboard` only when **Sign in** is not visible: on
Android `hideKeyboard` presses back, which closes the app when no keyboard is showing. New flows
that type into a field should do the same before tapping something below it.

## Error reporting

There is **no crash-reporting service, by decision**: data must not leave the phone. A root
`ErrorBoundary`, a global JS error handler and Apollo link failures all call `reportError`
(`shared/utils/reportError.ts`), which only logs `[ALSLI] <context>: <message>` plus the stack. A service
could later be plugged in inside that one function.

- JS errors: `adb logcat | grep ALSLI`
- Native crashes (not catchable from JS): `adb logcat -b crash`

## Tooling: Expo managed, with CNG

The app is on the **Expo managed workflow** rather than bare React Native CLI, using **CNG**
(Continuous Native Generation). Since MVP 1.0 S06 it runs as a development build of its own app
(`expo-dev-client`) instead of Expo Go, and since S07 it has three flavors (see "Running it").
Cloud builds with EAS Build and signing come in S08.

Worth being precise about the terminology, since an earlier version of this file got it wrong:
**CNG is not "ejecting."** The old one-way `expo eject` handed you `ios/`/`android/` to own and
hand-edit forever. Under CNG those directories are disposable build output that
`expo prebuild` regenerates from `app.config.js` plus config plugins — which is why `.gitignore`
excludes them. `app.config.js` replaced `app.json` so the flavor can set the app's name, ID and
backend.
