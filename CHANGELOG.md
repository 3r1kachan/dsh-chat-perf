# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses
[Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-19

First public release.

### Added

- Chat-row performance rules: `content-visibility: auto` and
  `contain-intrinsic-size: auto 64px` on the seat rows of the chat flow
  (`[data-chat-flow] > [data-chat-flow-key]` and
  `[data-slot="conversation.chat.flow"] > [data-chat-flow-key]`), skipping
  layout and paint for offscreen rows while leaving `hidden` rows untouched.
- `window.dshChatPerf` runtime API: `enable()`, `disable()`, `toggle()` and a
  read-only `enabled` getter; the choice is persisted in `localStorage` under
  `dsh-chat-perf:enabled`.
- `dsh-chat-perf-off` class on `<html>` for a page-local opt-out without
  persisting anything.
- `--dsh-chat-perf-row-estimate` custom property to tune the fallback row
  height used before a row is measured (default `64px`).
- Localised plugin metadata (English and Chinese), icon, README in both
  languages, MIT license, tests with Node's built-in test runner, and CI.

### Notes

- Client-only bundle for DSH `^0.3.0-rc.4`; the Host half is inert.
- Mitigates the browser's layout/paint work for offscreen chat rows. React's
  per-row work and `:has()` style invalidation are still present; this is not a
  full virtualization rewrite.
