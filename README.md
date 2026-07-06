# alsli-mobile

React Native (TypeScript) mobile client for **ALSLI-Lite** (ALS Ally Lite) — a patient
management app for ALS care. See `vision.md` and `ARCHITECTURE.md` at the project root
(`ALSLI-lite/`) for the full product/system design; this README covers only this repo.

## Eventual purpose

Once the gateway (`alsli-gateway`) is stitching the backend services together (Phase 3 of the
MVP 0.1 plan in `ARCHITECTURE.md` §3), this app will provide the same screen set as the web
client (`alsli-web`), consuming the gateway's GraphQL API — never a backend service directly:

- **Login** — username/password, issuing a JWT (single super-user role; no RBAC per vision.md §5)
- **Profile** — patient info, ALSFRS-R functional assessment trend, physician contact
- **Daily Journal** — day-level view/edit surface composing journal notes with that day's
  medications and appointments (per `ARCHITECTURE.md` §1.3/§6.4)
- **Medications** — list of active medications, per-dose "taken" tracking
- **Appointments** — list of upcoming (and recent past) appointments

Navigation will be a **bottom tab bar** with 4 items (Profile / Journal / Medications /
Appointments) — confirmed by the actual design mocks at `design/mobile/01-login.png` through
`05-appointments.png` (390px layout). This is the same 4-item information architecture as the web
client's sidebar, just re-flowed for mobile — content and fields are identical (see
`ARCHITECTURE.md` §6), only the layout differs.

Offline-first behavior is explicitly out of scope for the MVP (vision.md §13) — no mutation
queueing, no local persistence beyond whatever a GraphQL client's default in-memory cache
provides.

## Current state: Phase 0 (Scaffolding) only

Per `ARCHITECTURE.md` §3, this repo is at the **Phase 0** bar only: a minimal React Native +
TypeScript app shell that runs and renders a trivial placeholder, proving the language/framework
scaffold works. All 5 backend services are themselves still Phase 0 hello-world Yoga servers with
no schema stitching wired up yet (that's Phase 3) — there is nothing real behind a gateway for a
mobile client to call right now, so this phase deliberately does **not** include:

- A real login screen
- Any navigation library/structure beyond nothing (single placeholder screen, no tab bar yet)
- A GraphQL client wired to a live gateway
- Any of the list/detail screens for Profile, Medications, Appointments

`App.tsx` renders a single placeholder: "ALSLI-Lite — Phase 0 scaffold" / "React Native +
TypeScript mobile client shell. No real screens yet."

The real screens and bottom-tab navigation are Phase 6 work (`ARCHITECTURE.md` §3), which starts
once Phase 3 (gateway stitching) has produced a stable schema to build against.

## Tooling choice: Expo (managed workflow) + TypeScript

No established precedent existed for this repo, so this call was made fresh in Phase 0:

**Expo over bare React Native CLI.** Reasoning:

- The MVP has no requirement that would force ejecting to bare/custom native modules: offline
  persistence, background sync, and custom queueing are all explicitly out of scope (vision.md
  §13), unlike the sibling non-Lite `ALSLI` project (which needs MMKV and a custom `QueueLink` and
  therefore lives on bare RN CLI in its own agent's decisions — not applicable here, per this
  agent's own scoping notes).
- Expo's managed workflow gives a faster, lower-friction path to "runs on a real device/simulator"
  (Expo Go / `expo start`) for a small team, and defers native project generation
  (`ios/`/`android/` directories, CocoaPods, Gradle) until/unless it's actually needed — those
  directories are gitignored and not generated in Phase 0.
- `expo-status-bar` and the standard Expo TypeScript template are the only extra dependencies
  pulled in beyond `react`/`react-native` themselves — no meaningful lock-in cost if a future phase
  ever needs to eject to bare RN CLI (`npx expo prebuild`).
- Scaffolded via `npx create-expo-app@latest --template blank-typescript` (Expo SDK 57, React
  Native 0.86, React 19.2, TypeScript ~6.0). The generator also drops in an `AGENTS.md`/`CLAUDE.md`/
  `.claude/` plugin config and an Expo-authored `LICENSE` file (Expo's own MIT template boilerplate,
  unrelated to this project) — removed before committing, consistent with `alsli-web` stripping its
  own template boilerplate in its Phase 0 pass.
- **npm**, matching every other repo in this project (`ARCHITECTURE.md` §1.5) — no reason to
  introduce a different package manager for this one client.

## Open decisions carried forward (not resolved this pass, by design)

1. **GraphQL client library** (Apollo Client vs urql vs graphql-request vs Expo's own fetch-based
   approach). Not decided in Phase 0 — no live/stitched gateway schema exists yet to prototype
   against. This must be coordinated with `alsli-lite-web-dev` (`alsli-web`'s Phase 0 log flags the
   identical open decision) so both clients target the gateway's contract the same way. Revisit at
   the start of Phase 6, once Phase 3 gateway stitching is real.
2. **Navigation library/structure.** Not yet decided. The mocks confirm a bottom tab bar with 4
   items (Profile/Journal/Medications/Appointments) and what looks like simple top-level tab
   switching (no deep/nested routes visible in any screen) — `@react-navigation/native` with a
   bottom-tab navigator is the obvious default for Expo + RN, but the actual pick (and whether any
   screen needs a stack navigator nested inside a tab, e.g. list → detail within Medications) is
   deferred to Phase 6 when there are real screens to route between.

## Verification performed (Phase 0)

This is a sandboxed CLI environment with no attached iOS Simulator or Android Emulator display, so
an actual simulator/device run was **not performed** and is not claimed. What was verified locally:

- `npm install` — clean install, 467 packages, no errors (10 moderate audit advisories, all in
  transitive tooling deps, not investigated further at Phase 0 scope).
- `npx tsc --noEmit` — completes with **zero** TypeScript errors.
- `npx expo export --platform ios` — Metro bundler successfully bundles the app (580 modules,
  ~5.7s), producing a Hermes bytecode bundle. This confirms the JS/TS graph resolves and bundles
  correctly end-to-end.
- `npx expo export:embed --platform ios --dev` — produced a plain (non-Hermes) JS bundle; grepped
  it directly and confirmed the placeholder string `"Phase 0 scaffold"` is present in the built
  output, i.e. the actual `App.tsx` content made it through the bundler unmodified.
- Not verified (explicitly out of scope / not feasible here): launching an iOS Simulator or
  Android Emulator, `expo start` interactive dev server, on-device rendering. Whoever next runs
  this on a machine with Xcode/Android Studio and a running simulator should do a first real visual
  check before Phase 6 work begins.

## Getting started (once you have a simulator/device)

```
npm install
npx expo start
```

Then press `i` (iOS Simulator), `a` (Android Emulator), or scan the QR code with Expo Go on a
physical device.
