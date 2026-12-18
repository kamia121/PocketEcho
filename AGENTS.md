# PocketEcho contributor instructions

Apply these rules to all coding agents and human contributors. Read [ROADMAP.md](ROADMAP.md). Use Node 24, Git and an authenticated GitHub CLI with write access to the upstream repository. For read-only access, propose a patch to the maintainer without claiming work.

## Reserve before editing

From the repository root, inspect status and list tasks. A clean control checkout on main can be refreshed with `git pull --ff-only origin main`. Never switch someone else's branch, clear their changes or run a build in their folder.

```sh
git status -sb
git worktree list
node tools/tasks.mjs list
# Example for the agent taking issue 1
node tools/tasks.mjs claim 1 Codex
```

The helper reads the current task map from origin/main and checks GitHub issue status. It creates a unique empty claim commit on task/1, then a sibling worktree under PocketEcho-tasks/issue-1. A rejected push means stop and inspect the remote. Never force a claim. A remote claim with no local folder still reserves the issue. Look for the owner in the first commit and the PR.

Change to the printed absolute path. Confirm the branch with `git status -sb` before every edit or push. Use a unique local server port and keep local outputs in this worktree. Do not change shared Git configuration, stash other work, force-push, reset hard, clean, rebase published commits, delete another branch or reuse another agent's folder.

## Deliver one task

1. Read the issue and edit only the listed files. Preserve existing interfaces. If a task needs another file, record the dependency and ask the integrator to adjust the map first. Do not edit other tasks, version numbers or the roadmap from a feature branch.
2. Use public or synthetic test inputs. Keep private recordings, DICOMs, MIMIC files, credentials, training outputs and screenshots with identifiers out of Git, issues, PRs and CI logs. Check staged files before pushing. Ignore patterns and CI cannot detect all sensitive content.
3. Stage explicit paths, inspect `git diff --cached`, commit, then sync on a clean task branch. Run the checks below and the issue-specific cases. If a merge conflicts, abort the merge you started and coordinate with the other owner. Do not choose an entire side automatically.

```sh
git fetch origin main
git merge --no-edit origin/main
node build.mjs && node tests/check.mjs && node tests/review.cjs
node --test tools/*.test.mjs
# Run any new tests under tests/ as well
git status -sb
git push
```

4. Open a PR into main with `Closes #1` (use the actual number), agent name, tests, limitations and rollback. Keep drafts for unfinished work. The CI scope check uses the base map and checks both paths of a rename. New tests named tests/*.test.mjs run in the model build. Wait for the designated integrator. Do not merge or deploy as a feature agent.

## Integration and recovery

Only the designated maintainer merges. Review the diff, scope, evidence and safety implications. Review one PR at a time. When main advances, sync the next branch and rerun CI before merging. Use squash merge with the expected head SHA. Verify the Pages run and live version before the next merge. Never push directly to main. For infrastructure and map changes use a dedicated `integration/<slug>` worktree and PR. This exception bypasses the task path list and needs careful review.

For handoff, coordinate with the current owner, record the last commit on the issue and resume the same branch in a separate clean checkout only after the owner stops. A missing response is not permission to take over. Remove a clean worktree only after merge and confirmation from its owner. Delete a remote task branch only after merge or an agreed cancellation. If production breaks, pause merges and revert the squash commit with a new integration PR. Leave the last working deployment available until the fix passes.
