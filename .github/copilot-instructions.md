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
- **Order in every file:**
  1. Constants and configuration.
  2. Module state.
  3. Functions, in step-down order: each one placed after the first function that calls it.
  4. Wiring (the `fetch` wrapper, `MutationObserver`s, event listeners, the initial call), always last.
- **Naming:** function names must explain themselves. If a name needs a comment to be understood, rename it.
- **Comments:** explain *why*, never *what*. Do not write one-line narration comments.
- **Dependencies:** do not add a runtime dependency. The README promises plain, readable code with none.
