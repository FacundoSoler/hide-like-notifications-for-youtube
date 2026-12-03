# AGENTS.md

A small Chrome extension (Manifest V3) that hides YouTube's "You got N likes" notifications and leaves them
out of the number on the notification bell. Replies, comments and uploads stay. It runs only on
`https://www.youtube.com/*`, has no server, no options page and no Chrome `permissions`, and is plain JavaScript
with no dependencies and no build step.

## Commands

There is nothing to build. The extension is the `src/` folder.

- Load: `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → select `src/`.
- After a change: click the reload icon on the extension's card, then reload the YouTube tab.
  The extension wraps `fetch` at `document_start`, so a tab that was already open keeps the old code.
- Logs: DevTools → Console, filter by `[YT-HLN]`. `DEBUG` in `src/services/logger.js` turns them on and off.
- Tests: `npm install` once, then `npm test` (Vitest, a dev-only dependency; `package.json` is never part of the extension).
  GitHub Actions runs the same suite on every pull request (`.github/workflows/test.yml`, D-034).
- Release: zip the **contents** of `src/` (not the repo) and attach the zip to a GitHub Release.
  Never commit zips.

## Code style

These rules also live in `.github/copilot-instructions.md`. Keep both in sync.

- **Principles:** follow SOLID and DRY strictly, along with general Clean Code practice.
  - Prefer clear, readable code over clever one-liners.
  - If a function does more than one thing, or is long, extract it.
- **Minimal change ("no code is the best code"):** first check whether the problem can be solved without code
  (a setting, a process, an existing feature). If not, write the smallest change that solves it.
  - Don't over-engineer, and don't code for problems we don't have yet: no speculative fallbacks,
    safety nets or future-proofing for cases that haven't happened (D-018).
  - If extra engineering looks worth it (for example an architectural choice we already know will pay off
    in the medium to long term), ask the maintainer first and explain why.
- **Architecture:** always ask the maintainer before an architectural change or a new pattern
  (for example a build step, a bundler, modules, a new library, a popup or options page, a new permission).
  The maintainer decides.
- **Design** (D-023): group code by responsibility, one concern per file.
  - `services/` holds the logic (YouTube API calls, parsing notification data, the bell count, storage, logging).
    `interceptors/` holds the `fetch` wrapper. Code that touches YouTube's page elements would go in `ui/` (none today, D-026).
  - A file that keeps growing (`page.js` reached 300 lines and a dozen functions) is a sign to split it by responsibility.
- **Design patterns** (D-025): when writing or reviewing code, check explicitly whether a well-known pattern fits.
  When one does, propose it to the maintainer with its trade-off, weighed against D-018. The common ones:
  - **Module / Singleton:** one shared instance. Each of our files is a module on `window.hideLikeNotifications`,
    which already makes it a singleton, so don't build Singleton classes on top.
  - **Strategy / lookup table / handler registry:** replaces `if`/`switch` chains that branch on a type, path or kind
    (`responseHandlers` in `fetch-interceptor.js`, D-024).
  - **Decorator / middleware:** wraps extra behaviour around an existing function (`interceptFetch` around `fetch`).
  - **Adapter / Facade:** one simple interface over a messy or external API (`services/youtube-api.js`).
  - **Observer:** reacts to events or changes (a `MutationObserver`, an event listener).
  - **Repository:** one place that reads and saves stored data, with one function per value
    (`services/storage.js`: `getLastBellOpenTime`, `saveBellCount`), so key names stay out of the logic.
  - **Factory / Builder:** one place that creates objects with many options or variants.
  - **Proxy, Command, Chain of Responsibility, State, Template Method:** rarer here; use them when the problem matches.
- **Order in every file:**
  1. Constants and configuration.
  2. Module state.
  3. Functions, in step-down order: each one placed after the first function that calls it.
  4. Wiring (the `fetch` wrapper, `MutationObserver`s, event listeners, the initial call), always last.
- **Naming** (D-020): every name says what it is, in whole words. This includes parameters and callback arguments.
  - Exception (D-027): the argument of a one-line lambda may be short, since the collection names it:
    `responseHandlers.find((x) => url.includes(x.path))`. Multi-line or nested callbacks use whole words.
  - No single letters or unclear abbreviations (`o`, `n`, `it`, `cfg`, `res`). Write `node`, `notification`, `youtubeConfig`, `response`.
  - Keep the nouns: `isBrowseRequest`, not `isBrowse`. Say whose data it is when it's ambiguous: `rebuildYouTubeResponse`.
  - Stay reasonable: no hyper-verbose names like `tryMainApiRequestOtherwiseCallFallbackFunction`.
  - Name things after what they mean to us, not after YouTube's internal jargon: `getNotificationsPage`,
    not `fetchInnerTubeBrowse`. Prefer `get` over `fetch` for functions that return data.
  - If a name needs a comment to be understood, rename it.
- **Formatting:** one statement per line. The body of every `if`, `else` and loop goes on its own line(s), inside braces.
  - Only exception: a guard clause whose whole body is one `return` goes on one line, without braces:
    `if (typeof unseenCountAction?.unseenCount !== 'number') return null;`
    If that line would get long (over ~120 characters), use the normal block form instead (D-022).
- **Control flow:** use guard clauses and early returns. Avoid `else` and `else if` after a `return`;
  keep the main case last (Clean Code, Object Calisthenics).
- **Errors:** never swallow an error silently. Log it with `console.error` and the `[YT-HLN]` prefix, and still fail open (D-004).
- **Comments:** rare. Good names and extracted functions should explain the code. Write a comment to explain *why*,
  or to explain something a reader can't learn from the code, such as YouTube's undocumented field names
  and where they come from. Do not write one-line narration comments.
- **Dependencies:** do not add a runtime dependency. The README promises plain, readable code with none.

## Testing

- Stack: **Vitest 4** (D-012, D-031), `environment: node`. Vitest 5 needs Node 22+; the maintainer's machine has Node 20.
- `test/helpers/load-extension.js` runs the `src/` files with `new Function('window', 'localStorage', code)`
  in manifest order against a fake page. `test/helpers/fake-youtube.js` is a fake youtube.com that answers YouTube's
  requests and the extension's background ones. Reload the extension per test: module state persists.
- Fake timers don't control `AbortSignal.timeout`. Tests replace it with `vi.spyOn(AbortSignal, 'timeout')`.
- Every bug fix ships with tests in the same commit, covering the bug and its edge cases.
  Check that the new tests fail on the old code.
- Every new public behaviour needs tests.
- Test against saved JSON responses, never against the live site or a real account.
- Never commit HAR captures as fixtures. They contain session data (see Gotchas). Strip a response down
  to the fields the test needs, with generic text.

## Architecture: what isn't obvious from the tree

- Page scripts (see `src/manifest.json`): `services/` + `interceptors/` run in YouTube's own page
  (`"world": "MAIN"`) at `document_start`, so they can wrap `window.fetch` before YouTube's scripts load.
  There is deliberately no second, DOM-based way of hiding likes (D-026).
- Error reporting (#4, D-035, D-036): page scripts can't use `chrome.*`, so `logError` also fires a `yt-hln:error` page event.
  `bridge/error-relay.js` (isolated world, same `localStorage`) saves the last 20 under `yt-hln:errors` and answers the popup;
  `background/error-badge.js` sets the global "!" badge. The popup shows only the count; the lines go into the bug report. The event name is duplicated in `logger.js` and `error-relay.js`: keep them identical.
  `logError` runs inside fail-open catch blocks, so it must never throw.
- **No import/export in content scripts** (D-023): `manifest.json` lists the MAIN-world files in load order.
  `services/logger.js` creates `window.hideLikeNotifications`, and every later file adds its functions to it
  (`hideLikeNotifications.youtubeApi = { … }`). A file can only use what loads before it, so keep the list in order.
  `youtube-api.js` must load before `fetch-interceptor.js`, so it keeps YouTube's real `fetch`.
- `interceptors/fetch-interceptor.js` rewrites two responses from YouTube's internal `/youtubei/v1/` API:
  - `browse`: removes every item whose `notificationRenderer.icon.iconType === "LIKE"` before YouTube renders the list.
    Replies have no `icon` field at all. This check is language-independent.
  - `notification/get_unseen_count`: this response is only a number. To replace it, `services/bell-counter.js`
    loads the notification list itself and counts non-LIKE items sent since the bell was last opened.
    YouTube's response waits for that recount, so the whole recount has a 5-second limit (`RECOUNT_TIME_LIMIT_MS`).
- Data we can't use (an empty list, a notification without a send time) throws instead of counting 0.
  The `try` in `interceptFetch` then logs it and hands YouTube its own number (D-032).
  Timeouts and dropped connections go to `logWarning` instead: console only, not saved or reported, since YouTube
  asks for the bell count again soon. No retries: each one is another background fetch (D-037).
- Facts the bell count relies on (from HAR captures of the real site):
  - `notificationId` is the time the notification was sent, in microseconds. `notifications-parser.js` converts it
    to milliseconds; every time in the code is milliseconds since epoch, like `Date.now()`.
  - The list is **not** in chronological order. Compare times, never positions.
  - Opening the bell list resets YouTube's unseen count. A `browse` response containing
    `multiPageMenuNotificationSectionRenderer` means the user opened the bell.
- Background requests reuse the headers YouTube just sent on its own `/youtubei/v1/` call, including its sign-in header.
  Don't add default header values: without the captured sign-in header the request can't succeed anyway (D-018).
- State lives in youtube.com's `localStorage`: `yt-hln:lastOpenedAt` and `yt-hln:count` (`services/storage.js`),
  `yt-hln:hideLikes` (read there, saved by `bridge/settings-relay.js` and by the menu option below) and `yt-hln:errors` (`bridge/error-relay.js`,
  which can't reach `storage.js`). The README documents all four keys,
  so update its table if they change.
- **"Hide like notifications" is off by default** (#7, D-038): `yt-hln:hideLikes` = `on`/`off`, missing = off. The popup asks
  `bridge/settings-relay.js` to save it (the popup can't reach youtube.com's `localStorage`); `storage.isHidingLikesOn()` reads it.
  While off, both handlers return YouTube's data untouched (except the menu option below) and no background request is made, but bell opens and
  YouTube's own number (`followYouTubeCount`) are still saved, so the count is right once it's turned on. The key name is duplicated in `storage.js` and `settings-relay.js`.
- **⋮ menu option** (#6, D-039, `services/notification-menu.js`): while hiding is off, each LIKE notification's menu gets a
  copy of YouTube's own "Hide this notification" entry with our text and a marker token in place of YouTube's
  `serializedInteractionsRequest`. On click YouTube posts the marker to `notification/record_interactions`;
  `interceptFetch` answers that request itself (`{}`, 200), never sends it to YouTube, and saves hiding on.
  Any menu not in exactly the expected shape is skipped without an error; if nothing was added, YouTube's original response object goes through.

## Gotchas

- **Fail open:** if anything fails, YouTube's original response must pass through unchanged.
  The extension must never block or break the page (D-004). Every new handler goes inside the `try` in `interceptFetch` (`interceptors/fetch-interceptor.js`),
  and any check that runs before YouTube's `fetch` must log and fail open the same way (see `isHideAllLikesClickSafely`).
- **Side effect on other devices:** the background list fetch probably marks notifications as seen
  on YouTube's side, so the user's phone bell can clear. The README documents this. Don't make it worse
  (for example by recounting more often) without asking.
- **The README is a privacy promise.** It says: no `permissions`, requests only to youtube.com, nothing
  stored beyond the four keys, no cookies read, no data sent anywhere. Any change that alters one of those (for example
  `chrome.storage`, which needs the `storage` permission) must update the README in the same commit.
- **Name mismatch:** `manifest.json` says "YouTube - Hide Like Notifications". The README and repo say
  "Hide Like Notifications for YouTube". The final name is undecided. Don't rename anything without asking.
- **Stale install step:** the README's install steps say to select a `yt-hide-like-notifications` folder.
  The release zip should hold the contents of `src/`.
- **No icons yet:** Chrome shows a plain letter. The Chrome Web Store requires a 128 px icon.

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
  Never edit the maintainer's wording in either.
  - Link the issue in the PR description with `Closes #N`: it shows the PR under the issue's Development section,
    and an issue can hold up to 10 PRs. Auto-closing is off in the repo settings, so merging doesn't close it (D-030).
  - In commit messages use `Refs #N` only. A keyword in a commit may still close the issue.
  - Never close an issue or move it on the board. The maintainer closes it after a manual review (D-019).

## Commits and PRs

- Never push to `main`, and never merge a PR. Merging is the maintainer's call.
- Branch from the latest `main` as `feature/<name>`, `fix/<name>` or `docs/<name>`. Use one branch per PR, and avoid stacking branches.
- When a chunk of work is pushed and ready, open its PR with `gh pr create --base main`.
  The description is a few bullets of core changes plus a one-line testing note.
- After the maintainer approves or rejects a PR, the agent cleans up its branch (D-017):
  - Merged: GitHub deletes the remote branch automatically. Delete the local branch.
  - Closed without merging: delete the remote branch (`git push origin --delete <branch>`) and the local branch.
- Never add git hooks or other git machinery the maintainer has to install or maintain.
- Never commit `*.har`, `*.pem` or `*.zip` files (D-008).
- Keep commits focused. Write messages in the imperative mood ("Add Shorts filter").
