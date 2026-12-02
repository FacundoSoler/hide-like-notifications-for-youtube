# AGENTS.md

A small Chrome extension (Manifest V3) that hides YouTube's "You got N likes" notifications and leaves them
out of the number on the notification bell. Replies, comments and uploads stay. It runs only on
`https://www.youtube.com/*`, has no server, no popup and no Chrome `permissions`, and is plain JavaScript
with no dependencies and no build step.

## Commands

There is nothing to build. The extension is the `src/` folder.

- Load: `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → select `src/`.
- After a change: click the reload icon on the extension's card, then reload the YouTube tab.
  `page.js` wraps `fetch` at `document_start`, so a tab that was already open keeps the old code.
- Logs: DevTools → Console, filter by `[YT-HLN]`. `DEBUG` at the top of `src/page.js` turns them on and off.
- Release: zip the **contents** of `src/` (not the repo) and attach the zip to a GitHub Release.
  Never commit zips.

## Code style

These rules also live in `.github/copilot-instructions.md`. Keep both in sync.

- **Principles:** follow SOLID and DRY strictly, along with general Clean Code practice.
  - Prefer clear, readable code over clever one-liners.
  - If a function does more than one thing, or is long, extract it.
- **Minimal change ("no code is the best code"):** first check whether the problem can be solved without code
  (a setting, a process, an existing feature). If not, write the smallest change that solves it.
  - Don't over-engineer, and don't code for problems we don't have yet. The exception is an architectural
    choice we already know will pay off in the medium to long term.
- **Architecture:** always ask the maintainer before an architectural change or a new pattern
  (for example a build step, a bundler, modules, a new library, a popup or options page, a new permission).
  The maintainer decides.
- **Order in every file:**
  1. Constants and configuration.
  2. Module state.
  3. Functions, in step-down order: each one placed after the first function that calls it.
  4. Wiring (the `fetch` wrapper, `MutationObserver`s, event listeners, the initial call), always last.
- **Naming:** function names must explain themselves. If a name needs a comment to be understood, rename it.
- **Comments:** explain *why*, never *what*. Do not write one-line narration comments.
- **Dependencies:** do not add a runtime dependency. The README promises plain, readable code with none.

## Testing

- Stack: **Vitest** (D-012). It is **not set up yet**: there is no `package.json` and no test folder.
  - Setting it up is its own task. It needs dev dependencies and pure logic extracted from the
    `page.js` IIFE, so ask the maintainer before starting it.
- Every bug fix ships with tests in the same commit, covering the bug and its edge cases.
  Until Vitest is set up, ask the maintainer before a fix lands without tests.
- Every new public behaviour needs tests.
- Test against saved JSON responses, never against the live site or a real account.
- Never commit HAR captures as fixtures. They contain session data (see Gotchas). Strip a response down
  to the fields the test needs, with generic text.

## Architecture: what isn't obvious from the tree

- Two content scripts, in two worlds (see `src/manifest.json`):
  - `page.js` runs in YouTube's own page (`"world": "MAIN"`) at `document_start`, so it can wrap
    `window.fetch` before YouTube's scripts load. This is the main mechanism.
  - `content.js` + `content.css` run in the isolated world and are only a backup that hides like
    notifications already on the page.
- `page.js` rewrites two InnerTube (YouTube's private `/youtubei/v1/` API) responses:
  - `browse`: removes every item whose `notificationRenderer.icon.iconType === "LIKE"` before YouTube renders the list.
    Replies have no `icon` field at all. This check is language-independent.
  - `notification/get_unseen_count`: this response is only a number. To replace it, `page.js` fetches the
    notification list itself and counts non-LIKE items sent since the bell was last opened.
- Facts the bell count relies on (from HAR captures of the real site):
  - `notificationId` is the time the notification was sent, in microseconds since epoch.
  - The list is **not** in chronological order. Compare times, never positions.
  - Opening the bell list resets YouTube's unseen count. A `browse` response containing
    `multiPageMenuNotificationSectionRenderer` means the user opened the bell.
- Background requests reuse the headers YouTube just sent on its own `/youtubei/v1/` call.
  `sapisidHash()` builds an `Authorization` header from the `SAPISID` cookie only when none was captured.
  Keeping or removing that fallback is an open question for the maintainer.
- State lives in youtube.com's `localStorage`: `yt-hln:lastOpenedUs` and `yt-hln:count`.
  The README documents both keys, so update its table if they change.
- Backup detection: `content.css` matches the thumbs-up icon's SVG path prefix `M9.221 1.795`.
  `content.js` matches the same prefix plus English-only "You got … like(s)" text.
  Keep the prefix identical in both files.

## Gotchas

- **Fail open:** if anything fails, YouTube's original response must pass through unchanged.
  The extension must never block or break the page (D-004). Every new handler goes inside the `try` in the `fetch` wrapper.
- **Side effect on other devices:** the background list fetch probably marks notifications as seen
  on YouTube's side, so the user's phone bell can clear. The README documents this. Don't make it worse
  (for example by recounting more often) without asking.
- **The README is a privacy promise.** It says: no `permissions`, requests only to youtube.com, nothing
  stored beyond the two keys, no data sent anywhere. Any change that alters one of those (for example
  `chrome.storage`, which needs the `storage` permission) must update the README in the same commit.
- **Cookies:** the README says the extension doesn't read cookies, but the `sapisidHash()` fallback reads `SAPISID`.
  Don't widen this. Resolving it is the maintainer's call.
- **Name mismatch:** `manifest.json` says "YouTube - Hide Like Notifications". The README and repo say
  "Hide Like Notifications for YouTube". The final name is undecided. Don't rename anything without asking.
- **Stale install step:** the README's install steps say to select a `yt-hide-like-notifications` folder.
  The release zip should hold the contents of `src/`.
- **No icons yet:** Chrome shows a plain letter. The Chrome Web Store requires a 128 px icon.
- **English-only backup:** the text fallback in `content.js` only matches English. The primary checks
  (`iconType`, icon path) work in any language.

## Keeping these instructions current

- If your change makes anything in AGENTS.md or CLAUDE.md inaccurate, fix that line in the same commit.
  This covers a command, convention, file location, storage key, or a gotcha you just fixed.
- Add a line only for something an agent couldn't learn by reading the code: a non-obvious rule,
  a pitfall, or a correction the maintainer gave more than once.
- Don't add change logs, history, or descriptions of code that is self-explanatory.
  Keep AGENTS.md short (under 200 lines). When something becomes obsolete, delete it rather than adding to it.
- Keep `.github/copilot-instructions.md` in sync when you change the Code style section.
- **DECISIONS.md** records important decisions and the reasons behind them.
  - Read it before proposing an alternative to a choice that's already settled.
  - When the maintainer makes a decision, or you make one together, append a short numbered entry.
  - Never rewrite an old entry. Add a new entry that supersedes it.
- **Roadmap and issues** (D-010): the roadmap lives word for word in `docs/ROADMAP.md`, one GitHub issue per step.
  Never edit the maintainer's wording in either. Reference the issue in PRs (`Closes #N`).

## Commits and PRs

- Never push to `main`, and never merge a PR. Merging is the maintainer's call.
- Branch from the latest `main` as `feature/<name>`, `fix/<name>` or `docs/<name>`. Use one branch per PR, and avoid stacking branches.
- When a chunk of work is pushed and ready, open its PR with `gh pr create --base main`.
  The description is a few bullets of core changes plus a one-line testing note.
- Merged branches are meant to delete themselves: GitHub's "Automatically delete head branches" plus local
  `fetch.prune` (D-013). Don't keep merged branches around.
- **Local-only branches** (D-014): when the maintainer wants a feature that never leaves their machine, use `local/<name>`.
  - Branch from the latest `main`, then remove the upstream with `git branch --unset-upstream`.
  - Commit, but never push it, open a PR for it, or describe it in these docs.
  - An unversioned `.git/hooks/pre-push` hook refuses pushes of `local/*`. Never remove it or bypass it with `--no-verify`.
  - Never delete a `local/*` branch during cleanup. It has no upstream and is never merged.
- Never commit `*.har`, `*.pem` or `*.zip` files (D-008).
- Keep commits focused. Write messages in the imperative mood ("Add Shorts filter").
