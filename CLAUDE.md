@AGENTS.md

# Claude Code notes

AGENTS.md above is the shared source of truth for every coding agent. Put project facts there.
Use this file only for Claude Code–specific workflow.

- Claude Code reads AGENTS.md only through the `@AGENTS.md` import above. Keep the import on the first line.
- The shell is Windows. Use PowerShell or Git Bash syntax.
- When you verify a change, there is no build to run. Re-read the change against the Gotchas in AGENTS.md
  (fail open, README privacy promise) and run the Vitest suite once it exists. The task isn't done if a test fails.
  - Tell the maintainer what to check by hand in Chrome, including which `[YT-HLN]` log lines to expect.
- Do not drive the maintainer's real browser or YouTube account unless asked. The extension's background
  fetch can mark their notifications as seen on every device.
- Never read, copy or commit the maintainer's HAR captures into anything that leaves their machine.
  They contain session data (visitor IDs, IP, possibly cookies).
- Git: work in a worktree, branch off the latest `main`, push, then open the PR with `gh pr create`.
  Never merge. End the report with a table of open PRs and the suggested merge order.
- Branches created in a worktree also appear in the maintainer's local repo and stay there after the worktree
  is removed. At the start of each task, run `git fetch --prune`, then delete the local branches you created.
  Only delete a branch whose upstream is `[gone]` and which `git merge-base --is-ancestor <branch> origin/main` confirms is merged.
  Never delete the branch the maintainer has checked out, or a branch you didn't create.
- Hand back **every** branch you finish, pushed or local-only (D-014, D-015), so the maintainer can test it from their
  normal folder:
  1. Commit (and push, unless it's `local/*`), then run `git switch --detach` in the worktree.
     Git checks a branch out in only one folder, so this frees it. Do this before writing the final report.
  2. Tell the maintainer to switch their normal folder to the branch, then reload the extension in `chrome://extensions`.
     In GitHub Desktop they must select the *main* worktree first, then the branch, or the switch lands in your worktree instead.
  - A worktree-isolated session can't run git against the main checkout, and neither can `!` commands the maintainer
    types into it. Never hand them `git -C "<main repo>"` commands from inside a worktree.
- Local-only branches (`local/<name>`, see AGENTS.md):
  - Never call `ExitWorktree` with `remove` on a local-only branch. It deletes the branch, which exists nowhere else.
  - If `.git/hooks/pre-push` is missing, tell the maintainer before committing. A worktree session can't write `.git/hooks`.
- Personal or machine-specific notes go in `CLAUDE.local.md`, which must never be committed. Don't put them here.
