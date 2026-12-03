# Decisions

A log of the important choices made for Hide Like Notifications for YouTube, and why they were made.

**How to maintain it:**
- Add each new decision at the bottom with the next number.
- Keep each entry short: the decision, the reason, and the alternatives that were considered.
- If a decision came from a write-up, add a **Reference:** line linking to it: an artifact, a design page, a chat or a PR. Mark private links as "(private)".
- Never rewrite or delete an old entry. When a decision changes, add a new entry that says `Supersedes D-NNN`, and change the old entry's status to `Superseded by D-NNN`.

---

## D-001 · Shared agent instructions live in AGENTS.md
**Date:** 2026-12-01 · **Status:** Accepted
**Decision:** AGENTS.md is the single source of truth for every coding agent. CLAUDE.md starts with `@AGENTS.md` and holds only Claude Code–specific notes. `.github/copilot-instructions.md` mirrors the Code style section.
**Why:**
- One file serves Claude, Copilot, Codex and others.
- Claude Code reads AGENTS.md only through the import.
- The structure and the stack-independent rules come from the maintainer's DriveCrawl repo.

## D-002 · Like notifications are detected by `iconType: "LIKE"`
**Date:** 2026-11-30 · **Status:** Accepted
**Decision:**
- `page.js` removes every notification whose `notificationRenderer.icon.iconType` is `"LIKE"` from the `/youtubei/v1/browse` response, before YouTube renders the list.
- Backups: `content.css` hides notifications whose avatar is the thumbs-up icon, and `content.js` tags them by their English "You got … like(s)" text.

**Why:**
- The maintainer found the field in a HAR capture. Every like notification has it, and replies have no `icon` field at all.
- It doesn't depend on YouTube's language.
- Removing items from the data, not only hiding them on the page, stops the list from looking short when most items are likes.

**Alternatives:** CSS and text checks only (v1). The text check works only in English, and the list looked short.
**Reference:** [planning chat](https://claude.ai/chat/c1158081-aae7-437e-8416-ada00eac8169) (private).

## D-003 · The bell count is recomputed from notification timestamps
**Date:** 2026-11-30 · **Status:** Accepted
**Decision:**
- `page.js` rewrites the `notification/get_unseen_count` response. When YouTube's count is above 0, it fetches the notification list in the background and counts the non-LIKE notifications sent since the bell was last opened.
- The last-opened time is saved when the user opens the bell. On first run, the N most recent notifications count as unseen, where N is YouTube's own count.

**Why:**
- `get_unseen_count` returns only a number, not which notifications it counts.
- The list isn't in chronological order, so "the newest N items" doesn't work.
- `notificationId` is the time the notification was sent, in microseconds, so items can be compared by time.
- Other filters, such as the Firefox add-on "yt notif no likey", couldn't change the bell number, so this is the extension's main selling point.

**Alternatives:** hide the bell number completely (the badge for replies would be lost too).
**Trade-off:** loading the list most likely marks notifications as seen on YouTube's side, so the user's phone bell can clear. The README documents this.
**Reference:** [planning chat](https://claude.ai/chat/c1158081-aae7-437e-8416-ada00eac8169) (private).

## D-004 · The extension fails open
**Date:** 2026-11-30 · **Status:** Accepted
**Decision:** If anything fails, YouTube's original response passes through unchanged, and errors go to the console so users can report them.
**Why:** in the maintainer's words (roadmap): "High priority is not blocking standard Youtube operation / usage , then outputting errors to the console so users can potentially report any errors".

## D-005 · Release on GitHub and Reddit; the Chrome Web Store waits for traction
**Date:** 2026-11-30 · **Status:** Accepted
**Decision:**
- The extension ships as a zip on GitHub Releases, installed with "Load unpacked".
- It's announced in one or more Reddit posts, which say it may come to the Chrome Web Store later if it gets enough traction.

**Why:**
- Since August 2026, Chrome Web Store publisher accounts get two extension slots by default. One is in use, and the other is planned for the maintainer's EPEC extension.
- Requests for more slots are judged on engagement with already-published extensions, which don't have public users yet.
- The posts test interest before committing to the Web Store review and a slot.

**Alternatives:** an unlisted Web Store item (the limit counts unlisted items too); a private item (only named testers or a company domain).
**Reference:** [planning chat](https://claude.ai/chat/c1158081-aae7-437e-8416-ada00eac8169) (private).

## D-006 · The extension lives in `src/`; repo files stay at the root
**Date:** 2026-11-30 · **Status:** Accepted
**Decision:** The extension files are in `src/`. README, LICENSE, `.gitignore` and `docs/` (screenshots for the README, not shipped) are at the root.
**Why:** only `src/` gets loaded or zipped, so repo files never ship with the extension. There's no build step, so one folder is enough.
**Alternatives:** extension files at the root (README, LICENSE and `.github/` would be loaded and zipped with it); naming the folder `extension/`.

## D-007 · MIT license
**Date:** 2026-12-01 · **Status:** Accepted
**Decision:** The project is licensed under MIT.
**Why:** recommended in the planning chat as the usual choice for a small project. People can use, modify and share the code freely, as long as they keep the copyright notice.
**Alternatives:** GPL-3.0, which requires modified versions to stay open source.

## D-008 · HAR captures, signing keys and zips are never committed
**Date:** 2026-11-30 · **Status:** Accepted
**Decision:** `.gitignore` excludes `*.har`, `*.pem` and `*.zip`. Release zips go on GitHub Releases.
**Why:**
- HAR captures contain session data: visitor IDs, the IP address and possibly cookies. The repo is public.
- Chrome's "Pack extension" creates a private `.pem` key. Anyone holding it could publish updates as the maintainer.

## D-009 · The planned popup ships with the likes filter off
**Date:** 2026-11-30 · **Status:** Accepted
**Decision:** When the popup UI is added (roadmap step 5), "Hide LIKES notifications" is disabled by default.
**Why:** in the maintainer's words, "so users know where the option is and they can turn it on then. This also complies a bit more with Youtube's default behavior (it's 'friendlier' with Youtube themselves)."

## D-010 · The roadmap is tracked in GitHub Issues
**Date:** 2026-12-01 · **Status:** Accepted · `Closes #N` part superseded by D-019
**Decision:**
- The maintainer's roadmap is committed word for word as `docs/ROADMAP.md` and never edited.
- Each step becomes one issue, with the maintainer's text as its body, under a release milestone and on a GitHub Project board.
- PRs and commits reference the issue (`Closes #N`), and decisions made while working on an issue are noted on it.

**Why:** the plan sits next to the code that carried it out, so the maintainer's thought process stays visible, for example to a recruiter. In the maintainer's words, "I wouldn't change a word because it's all me here".
**Alternatives:** Trello (no link to the code); Jira (built for teams, overkill for one person).
**Reference:** [planning chat](https://claude.ai/chat/c1158081-aae7-437e-8416-ada00eac8169) (private).

## D-011 · Console logging stays on
**Date:** 2026-12-01 · **Status:** Accepted
**Decision:** `DEBUG` in `page.js` stays `true`, so users see the `[YT-HLN]` console lines.
**Why:** the README's troubleshooting section asks users to include those lines when they open an issue.
**Alternatives:** ship quiet (`DEBUG = false`) and rewrite the troubleshooting section.

## D-012 · Unit tests use Vitest
**Date:** 2026-12-01 · **Status:** Accepted
**Decision:** The test stack is Vitest. Every bug fix ships with tests covering the bug and its edge cases, in the same commit.
**Why:** the maintainer's choice.
**Alternatives:** Node's built-in test runner (`node:test`), Jest.
**Note:** not set up yet. Setting it up needs dev dependencies and pure logic extracted from `page.js`, so it's its own task, agreed with the maintainer first.

## D-013 · Agents open PRs; merged branches clean themselves up
**Date:** 2026-12-01 · **Status:** Accepted
**Decision:**
- Agents branch from the latest `main`, push, and open the PR themselves (`gh pr create`) with a short description.
- The maintainer reviews and merges. Agents never merge.
- GitHub's "Automatically delete head branches" and local `fetch.prune` remove merged branches.
- At the start of each task, agents delete the local branches they created once merged: the GitHub branch is gone and `origin/main` contains it. They never delete the maintainer's current branch or branches they didn't create.

**Why:** the Pull requests tab becomes the single to-do list, and merged work cleans itself up. Carried over from the maintainer's DriveCrawl repo.

## D-014 · Local-only features live on `local/*` branches
**Date:** 2026-12-01 · **Status:** Superseded by D-017
**Decision:**
- A feature the maintainer wants only on their own machine goes on a `local/<name>` branch. It has no upstream, is never pushed and gets no PR.
- An unversioned `.git/hooks/pre-push` hook refuses any push of a `local/*` branch.

**Why:** `branch.<name>.pushRemote = no_push` only stops a plain `git push`. Tools that name the remote, such as GitHub Desktop's "Publish branch", get past it. The hook blocks every path. Carried over from DriveCrawl.

## D-015 · Agents free every finished branch
**Date:** 2026-12-01 · **Status:** Accepted · Extends D-014
**Decision:** Before reporting, an agent detaches its worktree (`git switch --detach`) from every branch it hands back, pushed or `local/*`.
**Why:** Git checks a branch out in only one folder. A branch left checked out in an agent's worktree stops the maintainer from switching to it and testing it. Carried over from DriveCrawl.

## D-016 · Minimal changes; the maintainer decides on architecture
**Date:** 2026-12-01 · **Status:** Accepted
**Decision:**
- Code follows SOLID, DRY and general Clean Code practice.
- "No code is the best code": first look for a solution without code, then make the smallest change that works.
- No over-engineering and no code for future problems, except architectural choices already known to pay off in the medium to long term.
- Agents always consult the maintainer before an architectural change or a new pattern.

**Why:** a compact, simple codebase is easier to maintain, and architecture shapes everything after it, so it stays the maintainer's call. Carried over from DriveCrawl, where these rules were adopted on the same date.

## D-017 · Plain branch workflow; agents clean up after every PR outcome
**Date:** 2026-12-01 · **Status:** Accepted · Supersedes D-014
**Decision:**
- The workflow is: fetch, branch from the latest `main`, work, push, open a PR. The maintainer approves or rejects it on GitHub.
- After the outcome, the agent cleans up: merged → GitHub deletes the remote branch, the agent deletes the local one; closed without merging → the agent deletes both.
- No `local/*` branches and no git hooks. Worktrees and other git plumbing are the agent's business, and the maintainer isn't asked to set up or learn them.

**Why:** in the maintainer's words, it should "mimmick real life work which is just creating a local branch from the latest version of 'main' (fetch / pull done), working on it, pushing a pull request. Then I manually reject or approve it. Then based off of that outcome you clean and clear remote and local feature branches."
**Alternatives:** the DriveCrawl setup with `local/*` branches and a `pre-push` hook (D-014). Extra machinery the maintainer doesn't need.

## D-018 · No over-engineering; the cookie fallback is removed
**Date:** 2026-12-01 · **Status:** Accepted
**Decision:**
- `page.js` no longer reads the `SAPISID` cookie. Background requests only reuse the headers YouTube's own request just sent. If they're missing, the recount fails and YouTube's original number is shown (D-004).
- Agents don't add speculative fallbacks, safety nets or future-proofing for cases that haven't happened. When extra engineering seems worth it, they ask the maintainer first.

**Why:** the `sapisidHash()` fallback covered a case that should almost never happen, and the fail-open rule already handles it. Reading a login cookie worries anyone reviewing the code, contradicted the README, and could break anyway as Google moves to newer header variants. In the maintainer's words, "we want to avoid future-proofing things we won't actually need. (Not that future proofing is bad but over-engineering generally is)".
**Alternatives:** keep the fallback and document it in the README.

## D-019 · Only the maintainer closes issues
**Date:** 2026-12-01 · **Status:** Accepted · Supersedes the `Closes #N` part of D-010
**Decision:**
- PRs and commits link issues with `Refs #N`, never `Closes`, `Fixes` or `Resolves #N`.
- Agents never close an issue or move it on the Project board.

**Why:** `Closes #1` on PR #15 closed issue #1 automatically on merge. An issue can need more than one PR. In the maintainer's words, "I decide when an Issue is considered done and closed."

## D-020 · Readability rules for all code
**Date:** 2026-12-01 · **Status:** Accepted
**Decision:** Code follows the maintainer's rules in AGENTS.md → Code style:
- Every name is made of whole words, parameters and callback arguments included. No single letters.
- One statement per line, and the body of every `if`, `else` and loop goes on its own line, inside braces. The only exception is a guard clause whose whole body is one `return`, which goes on one line.
- Guard clauses and early returns, not `else` chains.
- Errors are logged with `console.error`, never swallowed.
- Comments are rare, and are used for what the code can't say, such as where InnerTube field names come from.

**Why:** in the maintainer's words, names should "favor transparency and readability", and most code "should explain itself by good naming convention for variables, function and property names / function extraction / refactoring". `page.js` and `content.js` were refactored to match (issue #5).

## D-021 · The maintainer keeps a local log of prompts
**Date:** 2026-12-01 · **Status:** Accepted
**Decision:** `AI-PROMPTING-HISTORY.md` at the repo root collects the maintainer's prompts, word for word, whenever they ask. It's gitignored and stays local.
**Why:** it records how the maintainer approaches refactoring and day-to-day decisions, to show a recruiter.

## D-022 · Long guard clauses go back to block form
**Date:** 2026-12-02 · **Status:** Accepted · Refines D-020
**Decision:** A guard clause whose only line is a `return` stays on one line only while that line is short. Over ~120 characters, it uses the normal block form.
**Why:** in the maintainer's words, "longer lines require separate lines".

## D-023 · The extension is split into files by responsibility
**Date:** 2026-12-02 · **Status:** Accepted
**Decision:**
- `page.js` is split into `services/` (logger, storage, notifications parser, YouTube API, bell counter) and `interceptors/fetch-interceptor.js`. `content.js`/`.css` move to `ui/like-notification-tagger.js`/`.css`.
- `manifest.json` lists the files in load order. Each adds its functions to one shared `window.hideLikeNotifications` object.
- All times are milliseconds since epoch. YouTube's microsecond `notificationId` is converted where it's read, and the storage key becomes `yt-hln:lastOpenedAt`.
- Names describe what things mean to us (`getNotificationsPage`), not YouTube's internal jargon ("InnerTube"), and use `get` rather than `fetch`.

**Why:** in the maintainer's words, `page.js` had "a dozen or more functions and the workflow is really hard to greasp at a glance", and at 300 lines it was "a hint that we'd need to extract and group some of this logic". Chrome content scripts can't use `import`/`export`; the manifest file list is the route Chrome itself supports. Milliseconds remove the conversions to and from microseconds.
**Alternatives:** a bundler (adds npm and a build step, which breaks the README's "no build step"); dynamic `import()` (needs `web_accessible_resources`); seconds instead of milliseconds (more conversions, not fewer).

## D-024 · Apply a 'handler registry' / 'lookup table Strategy' for the interceptor's internal handlers
**Date:** 2026-12-02 · **Status:** Accepted
**Decision:**
- `fetch-interceptor.js` interceptorFetch function refactored to apply a lookup table Strategy / handler registry. This cleans
up implementation and code paths branching becomes more transparent and easy to maintain.

**Why:** 
- Extensibility: adding a new interception only needs a new
  { path, handle } entry in the registry; interceptFetch stays unchanged.
- Separation of concerns: interceptFetch handles the plumbing (wrapping
  fetch, finding the handler, error fallback) while each handler holds
  only its feature logic.
- Shared safety net: every handler runs inside the same try/catch, so
  any failure passes YouTube's original response through unchanged.
- Transparency: the registry is a single list of every YouTube endpoint
  the extension touches, making its full scope easy to audit.

## D-025 · Agents check for design patterns when writing and reviewing code
**Date:** 2026-12-02 · **Status:** Accepted
**Decision:**
- AGENTS.md → Code style lists the common design patterns (Module/Singleton, Strategy/lookup table, Decorator, Adapter/Facade, Observer, Factory/Builder and the rarer ones), each with where it applies in this codebase.
- Before finishing a code change or review, Claude does a design pass and reports which patterns it considered and why each was used or skipped (CLAUDE.md).

**Why:** the handler registry (D-024) was missed during the refactor: two `if` branches looked simple enough, and the pattern was never offered as an option. The maintainer found it by asking Claude in a separate chat. In the maintainer's words, knowing "the most popular design patterns and architectural decisions when reviewing / writing code" is "essential to good engineering".
**Alternatives:** relying on the general SOLID/Clean Code rule alone, which didn't catch it.

## D-026 · One way of hiding likes: the DOM backup is removed
**Date:** 2026-12-02 · **Status:** Accepted
**Decision:** `ui/like-notification-tagger.js` and `.css` are removed. Likes are hidden only by removing them from YouTube's data in the `fetch` interceptor. The header fallbacks in `youtube-api.js` are removed too (D-018).
**Why:** in the maintainer's words, the backup "seems like a fallback that's almost over-engineering and difficult to maintain if we're having two ways of doing the same thing". It also matched English text only and ran on every page change. If YouTube's data format changes, the plan is that "in the future we'll add logging or mechanisms to quickly report when our extension breaks", rather than a second hiding mechanism.
**Alternatives:** keeping only the CSS rule as a backup (still two mechanisms to maintain).

## D-027 · One-line lambdas may use a short argument name
**Date:** 2026-12-02 · **Status:** Accepted · Refines D-020
**Decision:** the argument of a one-line lambda may be short (`(x) => url.includes(x.path)`). Multi-line or nested callbacks still use whole words.
**Why:** the maintainer considers it an exception, since "it's generally quite clear that the argument represents the object being manipulated".

## D-028 · Storage is a repository with one function per stored value
**Date:** 2026-12-02 · **Status:** Accepted
**Decision:** `services/storage.js` exposes `getLastBellOpenTime`, `saveLastBellOpenTime`, `getBellCount` and `saveBellCount`. Key names and the generic localStorage helpers stay private to that file.
**Why:** the bell counter reads as plain domain calls, and the keys the README documents are defined in one place. Proposed in the project review; the maintainer approved it.

## D-029 · The first-run bell-open time is kept, renamed `findLastBellOpenTime`
**Date:** 2026-12-02 · **Status:** Accepted
**Decision:** on first run, the last bell open time is still worked out from YouTube's unseen count (the unseen notifications are the newest N). `estimateBellOpenedAt` is renamed `findLastBellOpenTime`.
**Why:** it's exact, not a guess. Removing it would show 0 for notifications unread before install, which in the maintainer's words would be "interfering with the users previous unseen notifications". On the name, the maintainer: "not too verbose, just the right length to convey meaning and intention as clear as humanly possible".

## D-030 · PRs link their issue with `Closes #N`; auto-closing is off
**Date:** 2026-12-02 · **Status:** Accepted · Supersedes the `Refs #N` wording of D-019 for PR descriptions
**Decision:**
- The repo setting "Auto-close issues with merged linked pull requests" is off (the maintainer turned it off).
- PR descriptions link their issue with `Closes #N`, so the PR shows under the issue's Development section. Commit messages keep `Refs #N`.
- Agents still never close issues or move them on the board (D-019 stands).

**Why:** `Refs #N` only adds a mention to the issue's history; it doesn't link the PR. The maintainer wants PRs linked, "but only if we can link multiple PRs to a single issue" (GitHub allows up to 10), and "I always close issues manually doing a manual review step and moving issues on the Project board".
**Alternatives:** linking from the issue sidebar by hand (manual work for the maintainer; there is no API for it).

## D-031 · Vitest 4 is set up as a development-only dependency
**Date:** 2026-12-03 · **Status:** Accepted · Implements D-012
**Decision:** `package.json` holds Vitest 4 as the only devDependency, with `npm test`. Tests run the real `src/` files in manifest order against a fake youtube.com. The extension itself keeps no dependencies and no build step.
**Why:** the maintainer asked for Vitest tests as part of issue #3 ("add Vitests (I thought we had already done this)"). Vitest 5 requires Node 22+, and the maintainer's machine has Node 20.
**Alternatives:** Vitest 5 (needs a Node upgrade); jsdom (not needed: Node 20 has `fetch`, `Request`, `Response` and `Headers`).

## D-032 · Graceful errors: the extension steps aside, YouTube's data goes through
**Date:** 2026-12-03 · **Status:** Accepted · Refines D-004
**Decision:**
- The background recount has one 5-second limit, because YouTube's own bell request waits for it.
- Data the extension can't use (an empty list while YouTube reports unseen items, a notification without a send time, an unrecognised bell count response) is logged as an error and YouTube's own data is used, instead of quietly showing 0.
- When the bell is opened during a recount, the recount uses the new open time.

**Why:** issue #3, in the maintainer's words: "Priority number 1 is Youtube's default behaviour and functionality NEVER breaks, we'd rather have our extension fail than block the user from using Youtube properly." Three audit agents and three reviewers found a stuck background request could hold YouTube's bell request forever, and that some bad data silently showed 0.
**Alternatives:** a timeout per request (up to 20 s over 4 pages); a timer only in the interceptor (left the shared recount stuck).

## D-033 · Bug reports use a GitHub issue form; the popup's Report button waits for #7
**Date:** 2026-12-03 · **Status:** Accepted
**Decision:** `.github/ISSUE_TEMPLATE/bug_report.yml` is the bug report form, linked from the README. The Report button comes with the popup in issue #7, which will pre-fill the version fields through the URL (`?template=bug_report.yml&extension-version=…`).
**Why:** the maintainer chose the pre-filled template, and chose to wait for #7 rather than add a popup now.

## D-034 · GitHub Actions runs the tests on every pull request
**Date:** 2026-12-03 · **Status:** Accepted
**Decision:** `.github/workflows/test.yml` runs `npm ci` and `npm test` on Node 20 for every pull request and every push to `main`. It only reads the repository: no secrets, no deployment.
**Why:** the maintainer asked whether CI makes sense for an extension that isn't a hosted app. It does: it checks every PR before the maintainer reviews or merges it, and it's free for public repositories. In the maintainer's words: "If so, that would be good."

## D-035 · Issue #4: in-tab error list, "!" badge and a pre-filled Report button
**Date:** 2026-12-03 · **Status:** Accepted
**Decision:** errors stay in the user's browser. `logError` announces each error as a page event; an isolated-world relay keeps the last 20 in the tab's memory (no new storage key), a background service worker shows a per-tab "!" badge, and a minimal popup lists the errors with **Report an issue**, which opens the GitHub bug form pre-filled with versions and error lines. No permissions are added. The popup is built inside #4; #7 adds feature toggles to it later.
**Why:** the maintainer chose option A over remote error tracking (breaks the README privacy promise) and an automated watchdog (needs a signed-in test account, fragile). GitHub emails the maintainer about each new issue, which covers "email when it breaks". In the maintainer's words: "We can engineer something more complex later on."

## D-036 · Extension errors are saved and shared across tabs; the popup shows only their count
**Date:** 2026-12-03 · **Status:** Accepted (supersedes the "in memory, per tab" part of D-035)
**Decision:** the relay saves the last 20 extension errors in youtube.com's `localStorage` (`yt-hln:errors`), so every YouTube tab shares one list and it survives a reload. The "!" badge is global while errors exist. The popup ("Hide Like Notifications for YouTube") shows "Extension errors: N", a **Clear errors** button, and **Report an issue**; the error lines appear only in the pre-filled bug report. Still no permissions (`chrome.storage` would need `storage`).
**Why:** per-tab memory lost the errors on reload, right when the user would want to report them, and "this tab" confused the maintainer. Showing raw error lines could confuse users and invite spam reports; in the bug form they still see and can edit them before submitting.

## D-037 · Network hiccups are warnings, not errors; no retries
**Date:** 2026-12-03 · **Status:** Accepted
**Decision:** when the background recount hits the 5-second limit (`TimeoutError`) or the connection drops (`TypeError: Failed to fetch`), the extension logs a yellow `[YT-HLN]` warning with `logWarning`: console only, not saved, no badge, not in reports. Every other failure, including HTTP error statuses, stays a saved, reportable error. No retries and no "badge after N errors" threshold.
**Why:** the maintainer asked how to cushion network stutters. YouTube asks for the bell count again on every page load and periodically, so a failed recount fixes itself. A retry would hold YouTube's bell request longer and add a background fetch, which can clear the bell on other devices. A count threshold would barely delay real breakages (they fail on every request) while still flagging blips spread over weeks.

## D-038 · Issue #7: "Hide like notifications" is a popup switch, off by default, saved in youtube.com's localStorage
**Date:** 2026-12-03 · **Status:** Accepted
**Decision:** the popup has one switch, **Hide like notifications**, off by default. It's saved as `yt-hln:hideLikes` (`on`/`off`) in youtube.com's `localStorage` through `bridge/settings-relay.js`, instead of `chrome.storage`, which would need the `storage` permission. While it's off, the extension passes YouTube's notification list and bell number through untouched and makes no background request, but still saves bell opens, and saves YouTube's own number as the bell count, so the count is right once it's turned on. The README disclaimer drops "Options page" (there is none).
**Why:** the maintainer wants users to find the option and turn it on themselves, which is also friendlier to YouTube's default behaviour. youtube.com's `localStorage` keeps the "no permissions" promise and lets #6's in-page menu option turn the same setting on. Trade-off: the switch only works while a YouTube tab is the active tab.

## D-039 · Issue #6: the ⋮ menu option is added through YouTube's data, and is simply left out if that data changes
**Date:** 2026-12-03 · **Status:** Accepted
**Decision:** "Hide all like notifications" is added as one more item in each notification's menu data inside the `browse` response, not by editing YouTube's HTML (keeps D-026). If the menu data isn't in the shape we expect, the item is not added and the list passes through as before; the click handling must fail the same way. It appears only on like notifications while hiding is off, and turns on the D-038 setting.
**Why:** the maintainer requires that this never breaks the user's workflow: "if Youtube changes their data structure, we should have it fail gracefully (it simply doesn't add our custom option)". YouTube drawing the item from its own data also gives it YouTube's styling, keyboard navigation and screen-reader support, which suits the accessibility goal.

## D-040 · The bell number never goes above YouTube's own unseen count
**Date:** 2026-12-03 · **Status:** Accepted
**Decision:** `countNewNonLikeNotifications` returns `Math.min(newNonLikeCount, youtubeUnseenCount)`.
**Why:** bell opens on other devices don't reach the extension, so after a long gap the saved open time can be weeks old and the recount can show far more than YouTube's own count, which is impossible (non-like unseen notifications can't outnumber all unseen ones). A reviewer flagged it; the maintainer agreed to the one-line cap since it's minor and can't break anything: "add it if it's minor and won't break our app."

## D-041 · Issue #6 dropped: the popup switch is the only way to turn hiding on
**Date:** 2026-12-03 · **Status:** Accepted (supersedes D-039)
**Decision:** no "Hide all like notifications" item in YouTube's ⋮ notification menus. The popup's **Hide like notifications** switch (D-038) stays the single entry point. PR #29 was closed without merging, including its shared notification-list walker refactor.
**Why:** after testing it, the maintainer decided it does more harm than good. The item copied YouTube's own "Hide this notification" design, so users couldn't tell who owns it, and YouTube likely wouldn't welcome it. Each click also sent YouTube's server a request with our made-up token, which it rejected with a 400, because YouTube sends that request outside `window.fetch`; catching it would mean wrapping `XMLHttpRequest` as well. And it duplicated the popup switch, which works. In the maintainer's words: "Let's just go back one step with it and stick to that centric one popup option." The walker refactor was dropped too, since without #6 it only removes two copies (D-018).


## D-042 · Names: "Hide Likes Notifications for YouTube" and the "Hide all LIKES notifications" switch
**Date:** 2026-12-03 · **Status:** Accepted
**Decision:** the maintainer renamed the extension in `manifest.json` ("YouTube - Hide Likes Notifications") and the popup ("Hide Likes Notifications for YouTube"), and the popup switch to **Hide all LIKES notifications**. The README, the toolbar tooltip and code comments follow. The GitHub repo keeps its name, `hide-like-notifications-for-youtube`, so links stay the same.
**Why:** the maintainer's choice, made in PR #31, then: "update the README to the new names". D-038 and D-041 keep the old switch name, since old entries are never rewritten.

## D-043 · The popup switch is saved in chrome.storage (the `storage` permission), so it works on every tab
**Date:** 2026-12-03 · **Status:** Accepted (supersedes D-038's storage choice)
**Decision:** the popup saves **Hide all LIKES notifications** in `chrome.storage.local` (`yt-hln:hideLikes` = `true`/`false`), which adds the `storage` permission. `bridge/settings-relay.js` keeps youtube.com's `localStorage` (`on`/`off`) in sync with it when a YouTube page loads and on every change, so the page scripts keep reading it there unchanged. The popup no longer asks the YouTube tab for the setting; only the error count still needs one. No migration: no version with the switch was released.
**Why:** the maintainer found the greyed-out switch on non-YouTube tabs confusing: "it makes it consistent across all pages without adding clutter or extra explanations to users that might not be too tech savy". D-038's other reason, letting #6's in-page menu change the same setting, went away with D-041. Chrome shows no install warning for `storage`, and the README's privacy promise now says "one permission, `storage`".
