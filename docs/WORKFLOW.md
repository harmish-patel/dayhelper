# How work gets done

DayHelper is built by a small team of Claude Code agents, run by one **main session** that the owner talks to. Agents hand work to each other through GitHub issues and pull requests, never through chat, so any step can be picked up again from GitHub alone.

What we are building, and in what order: [PLAN.md](./PLAN.md). What has been decided: [DECISIONS.md](./DECISIONS.md).

## The team

| Role             | Agent           | Does                                                                   | Never                                  |
| ---------------- | --------------- | ---------------------------------------------------------------------- | -------------------------------------- |
| Product Owner    | `product-owner` | Writes stories with acceptance criteria                                | Touches code, approves its own stories |
| Mobile Developer | `mobile-dev`    | Builds one approved story, with tests, and opens the pull request      | Merges                                 |
| Reviewer         | `reviewer`      | Reads the pull request against the story, posts findings and a verdict | Edits anything                         |
| QA               | `qa`            | Checks the criteria in the running app                                 | Reads or changes app code              |
| Main session     |                 | Starts agents, moves states, merges, reports to the owner              | Passes a gate for the owner            |
| Owner            |                 | Approves stories, answers questions, decides the gates below           |                                        |

Use only these four agents here. Each run starts fresh: the prompt is `Issue #<n>, mode: <mode>` and the agent reads the rest from GitHub and this repo.

## The path of a story

```
proposed ─► ready ─► in-progress ─► in-review ─► merged and closed
   PO      owner    QA plan, build   review, QA    main session
```

1. **Proposed.** The Product Owner files the story. Nothing happens until the owner approves it.
2. **Ready.** The owner approved it. The acceptance criteria are frozen: only the owner changes them.
3. **In progress.** QA posts a check plan. Then the Mobile Developer builds on a branch and opens a pull request.
4. **In review.** The Reviewer posts a verdict. Once it approves, QA checks the app.
5. **Merged.** The main session merges, which closes the issue, then sets the state to `closed`.

**Up to two stories at a time.** A story starts only when every issue on its `Depends on` line is closed. Two run together only when they change different parts of the app; if in doubt, one at a time.

- The second story is built in its own copy of the repo, a git worktree next to this folder (`../dayhelper-second`), with its own `npm ci` and Metro on port 8084. Never put a copy inside this folder: the tests would run twice.
- QA takes turns: there is one simulator, one Metro on 8083, and QA works in this folder. A branch can be checked out in only one copy, so free it in the other copy first.
- Merging takes turns too. After one story merges, the other merges `main` into its branch and runs `npm test` before its own merge. If that changed more than the merge itself, it goes back to the Reviewer.

### States and board lanes

The state is a `state/*` label on the issue. The [board](https://github.com/users/harmish-patel/projects/2) has four lanes. Always change them together with `tools/set-state.sh <issue> <state>`.

| State         | Lane     | Meaning                                                                 |
| ------------- | -------- | ----------------------------------------------------------------------- |
| `proposed`    | Proposed | In the backlog, not approved                                            |
| `ready`       | Open     | Approved, can start                                                     |
| `in-progress` | Open     | Being built                                                             |
| `in-review`   | Open     | Pull request open; review and QA                                        |
| `needs-user`  | Open     | Waiting on the owner's answer                                           |
| `blocked`     | Blocked  | Waiting on something outside the project; only the owner agrees to this |
| `closed`      | Closed   | Merged and closed                                                       |

The Product Owner sets `proposed`. The main session sets everything else.

Each issue also has one `priority/*`, one `size/*` and one `type/*` label.

## When to stop and ask the owner

The main session moves the story to `needs-user`, posts the question on the issue and waits. Agents stop and report; they don't guess.

**Always the owner's decision:**

- Approving a story, or changing its acceptance criteria
- The wording of the privacy policy, terms, health data notice, support page and any medical notice
- Anything sent to Apple or Google: uploads, listing text, forms, replies to review
- Signing keys, certificates and store accounts
- A new dependency, or anything that costs money
- Making this repo public
- Rewriting git history, force-pushing, or deleting work that isn't in git

**Stop when:**

- an acceptance criterion is unclear or turns out to be wrong
- two review rounds have passed and changes are still requested
- QA fails twice, or is blocked by something the team can't fix

**No approval needed:** commits, pushes to story branches, pull requests, and merging a story that meets the definition of done.

## Definition of done

A story is merged when all of these hold:

1. The pre-push checks passed on the last push. Nobody uses `--no-verify`.
2. The latest review says `VERDICT: APPROVE`.
3. The issue says `QA: PASSED`, on the commit being merged.
4. Every criterion QA labelled `test` has a named test that the Reviewer confirmed.
5. Docs are updated where behaviour changed.

If the branch changes after QA passed, the Reviewer checks the new commits. QA runs again if they change anything a user can see or do.

After the merge, nothing runs on its own. The owner starts the checks on GitHub by hand on the latest `main`, usually in the morning: the "Run workflow" button, or `gh workflow run checks.yml --ref main`. If `main` fails, fixing it comes before the next story.

### Limits

- **Review:** at most 2 rounds of changes requested.
- **QA:** at most 2 rounds.
- **Second review:** for `size/l` stories and any database migration, the main session also runs `/code-review medium` before QA. Its real findings are fixed in the same review rounds.

## Markers

The main session decides the next step from these lines. Each stands alone as the last line of its comment.

| Marker                       | Written by | Next                                            |
| ---------------------------- | ---------- | ----------------------------------------------- |
| `VERDICT: APPROVE`           | Reviewer   | QA                                              |
| `VERDICT: CHANGES REQUESTED` | Reviewer   | Developer fixes                                 |
| `QA: PASSED`                 | QA         | Merge                                           |
| `QA: FAILED`                 | QA         | Developer fixes, then review and QA again       |
| `QA: BLOCKED`                | QA         | Main session fixes the setup, or asks the owner |

Everyone posts through the owner's GitHub account, so every comment starts with the role in bold, for example `**Reviewer**`. For the same reason GitHub's own "Approve" button can't be used: it refuses approvals of your own pull request.

## Running it

- **One story by hand:** start Claude Code in this folder and ask for the story by number.
- **The loop:** `tools/loop/start-panes.sh [stories]`, inside tmux. Each approved story gets a fresh session. It stops when nothing approved is left or the owner is needed. `touch tools/loop/PAUSE` stops it after the current story.
- **What agents did:** `tools/loop/watch-log.py [issue]` follows `.agent-logs/events.jsonl`, which the hooks in `.claude/settings.json` write. It records commands, never their output.
- **Is the simulator ready:** `tools/qa-ready.py --fix`.
- **Maestro connection:** the `qa` agent's own file defines it (as `qa-maestro`), so each QA run gets a fresh one that ends with it. Don't move it to `.mcp.json`: a connection shared by the whole session is cut off by the next `tools/qa-ready.py`.

## Conventions

- **Branches:** `<issue>-<short-slug>`, from an up-to-date `main`.
- **Commits:** a summary in the imperative, and a body that says why. No attribution lines for Claude, in commits or pull requests.
- **Merging:** `gh pr merge <n> --merge`, so the story's commits stay in the history. Never push to `main`; the pre-push hook refuses it.
- **Issue numbers:** `#123` in commits before 2026-12-22 is a GitLab number from the original project, not an issue here.
- **Public one day:** this repo is meant to be shown. Keep secrets, account details and store-review strategy out of issues, commits and docs.

## Facts about the app that will change

The app was copied from ALS Ally and still carries its names. **This is the only place that lists them**, so a story that changes one updates this table.

| Fact                               | Today                               | After the strip and rename stories |
| ---------------------------------- | ----------------------------------- | ---------------------------------- |
| App to build                       | one app, no flavors                 | one app, no flavors                |
| Build and install on the simulator | `npm run ios`                       | `npm run ios`                      |
| Start Metro                        | `npm start` (port 8083)             | `npm start`                        |
| Tests                              | `npm test`                          | `npm test`                         |
| Development app ID                 | `com.harmishpatel.dayhelper.dev`    | `com.harmishpatel.dayhelper.dev`   |
| Link scheme                        | `dayhelper://`                      | `dayhelper://`                     |
| Demo data                          | open `dayhelper://dev/seed`         | `dayhelper://dev/seed`             |
| Maestro start flow                 | `e2e/subflows/start-local-ios.yaml` | same, or renamed                   |
| Leftover ALS wording               | expected                            | a failure anywhere in the app      |
