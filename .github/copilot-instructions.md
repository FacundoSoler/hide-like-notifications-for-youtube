# Copilot instructions

AGENTS.md at the repo root holds the full project instructions. This file mirrors its Code style section.
Keep both in sync.

## Code style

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
