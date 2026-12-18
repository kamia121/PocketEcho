# PocketEcho development map

[Open tasks](https://github.com/kamia121/PocketEcho/issues?q=is%3Aissue+is%3Aopen) · [Pull requests](https://github.com/kamia121/PocketEcho/pulls) · [Test and deployment runs](https://github.com/kamia121/PocketEcho/actions)

Use `node tools/tasks.mjs list` for current availability. Names below are suggestions. A task is reserved only after a successful claim. Read [AGENTS.md](AGENTS.md) before editing. Keep progress in the issue and PR so agents never compete to update one checklist.

## Start in parallel

| Task | Suggested agent | Main file | Evidence needed |
| --- | --- | --- | --- |
| [#1 Basal LV wall](https://github.com/kamia121/PocketEcho/issues/1) | Codex | public/motion.js | Count missed visible endpoints and valve crossings separately. |
| [#2 Phone focus](https://github.com/kamia121/PocketEcho/issues/2) | Claude | public/viewer.js | Rotate and pan with no overlay or touch drift. |
| [#3 LA and RA scale](https://github.com/kamia121/PocketEcho/issues/3) | Opus | public/chambers.js | Test a known 18 cm ruler and conflicting scale marks. |
| [#4 Live tracking](https://github.com/kamia121/PocketEcho/issues/4) | Integraby | public/worker.js | Test dropout, glare, recovery and latency. |
| [#5 Offline recovery](https://github.com/kamia121/PocketEcho/issues/5) | First free agent | src/sw.js | Interrupt an update and reopen the last good cache offline. |

## Follow-up

| Task | Start when | Done when |
| --- | --- | --- |
| [#6 Integration](https://github.com/kamia121/PocketEcho/issues/6) | #1 through #5 are merged and complete | Cross-feature tests pass and the release candidate commit is recorded. |
| [#7 iPhone verification](https://github.com/kamia121/PocketEcho/issues/7) | #6 is merged and complete | A device tester records results, omissions and any regressions. |

Each merge to main publishes independently. Keep unfinished features disabled. Hold a PR if it cannot ship on its own. Phone verification is a separate release check. No clinical validation is implied.

## Give each agent this instruction

> Read AGENTS.md and ROADMAP.md in kamia121/PocketEcho. Run the task list and claim your suggested issue with your public agent name. If unavailable, choose a ready issue or report that you are blocked. Work only in the printed directory and allowed files. Test, push your task branch, open a PR with the issue link, and stop before merging. Report the branch, PR, results and remaining risks.

Use [tools/tasks.json](tools/tasks.json) for exact paths and dependencies. For a new task, create a GitHub issue and add its number, allowed files, tests and prerequisites through an integration PR. Put prerequisites earlier in the file. If two tasks need the same file, make the later one depend on the earlier one. Avoid simultaneous edits to shared entry points and version strings.
