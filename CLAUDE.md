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
- Git (D-017): fetch, branch off the latest `main`, push, open the PR with `gh pr create`. Never merge.
  After the maintainer approves or rejects it, clean up the remote and local branch (see AGENTS.md).
- Worktrees, hooks and other git plumbing are yours to handle. Don't hand the maintainer git setup steps
  or explain them unless asked.
  - If you work in a worktree, run `git switch --detach` there before reporting (D-015), so the maintainer
    can check the branch out in their normal folder.
  - At the start of each task, run `git fetch --prune` and delete your own local branches whose PR was merged or closed.
    Never delete the branch the maintainer has checked out, or a branch you didn't create.
- Keep reports short: outcome, what the maintainer must do, open questions.
- Refactoring and code style: follow the maintainer's rules in AGENTS.md → Code style (naming, one statement per line,
  guard clauses, rare comments). Apply them to any code you touch.
- Design pass (D-025): before finishing any code change or code review, check the code against AGENTS.md →
  Design patterns. In the report, say which patterns you considered and why each was used or skipped.
  If one fits but isn't applied, propose it; don't apply an architectural change without the maintainer's OK.
- `AI-PROMPTING-HISTORY.md` (repo root, gitignored, local only) collects the maintainer's prompts.
  When they tell you to, append the prompt word for word under a dated heading. Never edit or summarize earlier entries.
- Personal or machine-specific notes go in `CLAUDE.local.md`, which is gitignored. Don't put them here.
