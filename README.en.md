# dsh-chat-perf

[中文](README.md) · [![ci](https://github.com/3r1kachan/dsh-chat-perf/actions/workflows/ci.yml/badge.svg)](https://github.com/3r1kachan/dsh-chat-perf/actions/workflows/ci.yml)

A long-chat performance plugin for DeepSeek Harness: **one CSS rule that keeps offscreen chat rows out of layout and paint.** Works once enabled — no settings, no new buttons, no changes to DSH itself.

> Tested with DSH `0.3.0-rc.4` (Windows Desktop); `engines.dsh: ^0.3.0-rc.4`.

## Why

The DSH chat flow is not virtualized: every turn and every step stays in the DOM (collapsed steps are only `hidden="until-found"`). With many turns, each streamed frame makes the browser restyle, lay out and repaint the whole column — a major source of the "the longer the chat, the slower it gets" feeling.

The plugin applies this to every direct entry of the chat flow (one turn or step group, carrying `data-chat-flow-key`):

```css
content-visibility: auto;
contain-intrinsic-size: auto 64px;
```

- **Offscreen rows**: the browser skips layout, paint and hit-testing and renders them again as they approach the viewport.
- **Rows stay in the DOM**: React, scrolling, folding / expanding, find-in-page and keyboard focus keep working.
- **Real heights are remembered**: `contain-intrinsic-size: auto` remembers the measured height of every row rendered once; `64px` is only the fallback for rows never measured.

Only direct entries of the chat flow that carry `data-chat-flow-key` (a turn or a step group) match:

```css
:root:not(.dsh-chat-perf-off) [data-chat-flow] > [data-chat-flow-key]:not([hidden]),
:root:not(.dsh-chat-perf-off) [data-slot="conversation.chat.flow"] > [data-chat-flow-key]:not([hidden])
```

Rows already `hidden` are left alone, and there is no global `content-visibility` rule.

## Install

Requires DSH `0.3.0-rc.4` or a newer release in the same minor line (verified on Windows Desktop).

1. Get this repository: download the ZIP and unpack it, or `git clone https://github.com/3r1kachan/dsh-chat-perf.git`.
2. In DSH's Plugins page, use the install / add-local-plugin entry and pick the `dsh-chat-perf` directory.
3. Enable the plugin and restart DSH when the page asks (some versions may only need a window reload).

The plugin takes effect after it is enabled and DSH is restarted. If `window.dshChatPerf` does not appear: reload the window and reopen the conversation first; if it still is missing, check that your DSH version meets the requirement, then open an issue at https://github.com/3r1kachan/dsh-chat-perf/issues with your DSH version and any error text.

## Usage

It works automatically once enabled and restarted — nothing to configure. To confirm it is mounted, open DevTools and switch to the Console (on DSH Desktop usually `Ctrl+Shift+I`, or find Developer Tools in the app menu), then run:

```js
document.querySelector('style[data-dsh-chat-perf-style="1"]') // non-null when mounted
window.dshChatPerf.enabled                                  // true
```

If `enabled` is `false`, an earlier "off" choice is still saved (or the `dsh-chat-perf-off` class was added by hand); run `window.dshChatPerf.enable()` to turn the rule back on. If you would rather not use the console, you can also switch the whole plugin off temporarily in the Plugins page.

### Turning it off without uninstalling

Open DevTools and switch to the Console (on DSH Desktop usually `Ctrl+Shift+I`, or open it from the app menu). If you would rather not use the console, you can also switch the whole plugin off temporarily in the Plugins page.

```js
window.dshChatPerf.disable()  // turns the rule off; saved to localStorage (style and API stay mounted)
window.dshChatPerf.enable()   // on
window.dshChatPerf.toggle()   // flip
window.dshChatPerf.enabled    // current state

document.documentElement.classList.add('dsh-chat-perf-off')     // this page only, not persisted
document.documentElement.classList.remove('dsh-chat-perf-off')
```

`window.dshChatPerf.disable()` only turns the rule off; the style element and the API stay so you can re-enable it at any time. Disabling or uninstalling the plugin from the Plugins page removes both.

The off preference is stored in `localStorage` under `dsh-chat-perf:enabled`, and uninstalling the plugin does not clear it. If a reinstall starts disabled, run `window.dshChatPerf.enable()`, or `localStorage.removeItem('dsh-chat-perf:enabled')` and reload.

### Tuning the row-height estimate (optional)

Rows that have never been rendered fall back to an estimated `64px`. If your rows are usually taller:

```js
document.documentElement.style.setProperty('--dsh-chat-perf-row-estimate', '120px')
```

This setting only applies to the current page (it is an inline style); a reload or DSH restart goes back to the `64px` default — the plugin does not persist it. To clear it:

```js
document.documentElement.style.removeProperty('--dsh-chat-perf-row-estimate')
```

Once a row has been rendered, the browser remembers its real height and the estimate no longer applies to it.

## Trade-offs

- Only the browser's work for **offscreen rows** (layout / paint / hit-testing) is saved. React rendering per row, `:has()` style invalidation and forced synchronous layout remain — this is a relief, not a virtualization rewrite.
- Never-rendered rows take the estimated height; scrolling very quickly through a long unrendered history can shift the scroll position slightly until the rows are measured once.
- No visible gain for short, single-screen conversations.
- Depends on Chromium's `content-visibility` (supported by DSH Desktop's WebView; on DSH Web it depends on your browser).

## Compatibility

- Only verified on DSH `0.3.0-rc.4`, Windows Desktop; DSH Web depends on browser support and other browsers are untested. Check `CSS.supports('content-visibility', 'auto')`: when it is `false` the plugin still shows as enabled but will not improve performance.
- `engines.dsh: ^0.3.0-rc.4`, `dsh.client.platform: web`, `dsh.manifestVersion: 1`.
- Loads no host client package as a module; registers one headless style component in the `shell.overlay` slot.

## Development and tests

No build step, zero runtime dependencies; edit `client.js` and reload.

```bash
npm test
```

- `test/client.test.mjs` loads `client.js` in a Node VM and checks slot registration, CSS content, the `window.dshChatPerf` toggle, persisted preference and cleanup on unmount.
- `test/manifest.test.mjs` checks the manifest, locales, icon, `cordis.patch.yml` and exported files agree.
- `npm run pack:check` lists what npm would actually pack.

## License

[MIT](LICENSE)
