/**
 * dsh-chat-perf — client half.
 *
 * DSH keeps every chat row mounted in the flow. With hundreds of rows, a
 * streamed frame makes the browser lay out and paint the whole column.
 * This plugin marks the seat rows of the chat flow with
 * `content-visibility: auto`: Chromium skips layout, paint and hit-testing
 * for rows outside the viewport, and renders them again as they approach it.
 *
 * The rows stay in the DOM and React keeps owning them, so paging, reveal,
 * focus and find-in-page keep working. The CSS is mounted through the
 * `shell.overlay` slot; nothing in DSH itself is patched.
 *
 * Turn it off at runtime:
 *   window.dshChatPerf.disable()                                 (persisted)
 *   document.documentElement.classList.add('dsh-chat-perf-off')  (this page only)
 */
window.__ModuleLoader__.load({
  id: 'dsh-chat-perf',
  factory(require) {
    'use strict'
    const React = require('react')
    const h = React.createElement

    const OFF_CLASS = 'dsh-chat-perf-off'
    const STORAGE_KEY = 'dsh-chat-perf:enabled'
    const STYLE_ATTR = 'data-dsh-chat-perf-style'

    /**
     * Seats are the direct children of the flow that carry `data-chat-flow-key`
     * (a node seat, or a work-step group seat). Inside an expanded group its
     * step rows sit in a nested `[data-chat-flow]` container and match the
     * same selector. Folded rows use `hidden="until-found"`, which the browser
     * already skips, so they are left alone.
     *
     * `contain-intrinsic-size: auto` remembers the real height of every row
     * that has been rendered once; 64px is only the fallback for rows that
     * have never been measured. Override it with the CSS custom property
     * `--dsh-chat-perf-row-estimate` if your rows are taller.
     */
    const CSS = [
      '/* dsh-chat-perf: let the browser skip offscreen chat rows. */',
      ':root:not(.dsh-chat-perf-off) [data-chat-flow] > [data-chat-flow-key]:not([hidden]),',
      ':root:not(.dsh-chat-perf-off) [data-slot="conversation.chat.flow"] > [data-chat-flow-key]:not([hidden]) {',
      '  content-visibility: auto;',
      '  contain-intrinsic-size: auto var(--dsh-chat-perf-row-estimate, 64px);',
      '}',
      '',
    ].join('\n')

    function readPreference() {
      try {
        const value = window.localStorage.getItem(STORAGE_KEY)
        if (value === '0') return false
        if (value === '1') return true
      } catch {
        /* localStorage can be unavailable (privacy settings); stay enabled. */
      }
      return null
    }

    function savePreference(enabled) {
      try {
        window.localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0')
      } catch {
        /* Not fatal: the API still works for the current page. */
      }
    }

    /** Headless component: mounts one <style> element and the toggle API. */
    function ChatPerfStyle() {
      React.useEffect(() => {
        const root = document.documentElement

        const isEnabled = () => !root.classList.contains(OFF_CLASS)
        const setEnabled = (enabled) => {
          root.classList.toggle(OFF_CLASS, !enabled)
          savePreference(enabled)
          return enabled
        }

        if (readPreference() === false) root.classList.add(OFF_CLASS)

        const api = Object.freeze({
          get enabled() {
            return isEnabled()
          },
          enable: () => setEnabled(true),
          disable: () => setEnabled(false),
          toggle: () => setEnabled(!isEnabled()),
        })
        window.dshChatPerf = api

        return () => {
          root.classList.remove(OFF_CLASS)
          if (window.dshChatPerf === api) delete window.dshChatPerf
        }
      }, [])

      return h('style', { [STYLE_ATTR]: '1' }, CSS)
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            { name: 'shell.overlay', id: 'chat-perf-style', order: 901 },
            ChatPerfStyle,
          ),
        )
      },
    }
  },
})
