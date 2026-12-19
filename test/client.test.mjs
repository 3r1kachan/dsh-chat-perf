import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import vm from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const source = readFileSync(join(here, '..', 'client.js'), 'utf8')

const SLOT_NAME = 'shell.overlay'
const STYLE_SELECTOR = 'style[data-dsh-chat-perf-style="1"]'
const STORAGE_KEY = 'dsh-chat-perf:enabled'

/** A DOMTokenList good enough for the plugin's class toggling. */
function makeClassList() {
  const classes = new Set()
  return {
    add: (...names) => names.forEach((n) => classes.add(n)),
    remove: (...names) => names.forEach((n) => classes.delete(n)),
    contains: (name) => classes.has(name),
    toggle(name, force) {
      const on = force === undefined ? !classes.has(name) : Boolean(force)
      if (on) classes.add(name)
      else classes.delete(name)
      return on
    },
    snapshot: () => [...classes].sort(),
  }
}

/**
 * Load client.js in a VM the way the DSH web shell would, then mount the
 * component it registers in `shell.overlay` and return the handles a test
 * needs. `storage` persists across loads so preference tests are honest.
 */
function boot({ storage = new Map(), storageThrows = false } = {}) {
  const mountCleanups = []
  const registrations = []
  const injectedSlots = []
  const classList = makeClassList()

  const localStorage = storageThrows
    ? {
        getItem() {
          throw new Error('storage blocked')
        },
        setItem() {
          throw new Error('storage blocked')
        },
      }
    : {
        getItem: (key) => (storage.has(key) ? storage.get(key) : null),
        setItem: (key, value) => storage.set(key, String(value)),
      }

  let loaded = null
  const windowObj = {
    localStorage,
    __ModuleLoader__: {
      load(mod) {
        loaded = mod
      },
    },
  }

  const React = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useEffect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') mountCleanups.push(cleanup)
    },
  }

  const sandbox = {
    window: windowObj,
    document: { documentElement: { classList } },
    localStorage,
    console,
  }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })

  assert.ok(loaded, 'client.js must call window.__ModuleLoader__.load()')
  assert.equal(loaded.id, 'dsh-chat-perf')

  const plugin = loaded.factory((name) => {
    if (name === 'react') return React
    throw new Error(`unexpected require: ${name}`)
  })
  // Spread first: an array created inside the VM realm has a foreign prototype.
  assert.deepEqual([...plugin.inject], ['slots'])

  plugin.apply({
    slots: {
      inject(name, fn) {
        injectedSlots.push(name)
        return fn()
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  })

  return {
    classList,
    storage,
    injectedSlots,
    registrations,
    windowObj,
    /** Render the registered component once; effects run synchronously here. */
    mount() {
      assert.equal(registrations.length, 1)
      const before = mountCleanups.length
      const element = registrations[0].component()
      assert.equal(mountCleanups.length, before + 1)
      return { element, cleanup: mountCleanups[before] }
    },
    unmount() {
      while (mountCleanups.length) mountCleanups.pop()()
    },
  }
}

test('registers exactly one headless style in the shell.overlay slot', () => {
  const app = boot()
  assert.deepEqual(app.injectedSlots, [SLOT_NAME])
  assert.equal(app.registrations.length, 1)

  const { options, component } = app.registrations[0]
  assert.equal(options.name, SLOT_NAME)
  assert.equal(options.id, 'chat-perf-style')
  assert.equal(typeof options.order, 'number')
  assert.equal(typeof component, 'function')

  const { element } = app.mount()
  assert.equal(element.type, 'style')
  assert.equal(element.props['data-dsh-chat-perf-style'], '1')

  const css = element.children.join('')
  assert.match(css, /content-visibility:\s*auto\s*;/)
  assert.match(css, /contain-intrinsic-size:\s*auto\s+var\(--dsh-chat-perf-row-estimate,\s*64px\)\s*;/)
  assert.match(css, /\[data-chat-flow\]\s*>\s*\[data-chat-flow-key\]:not\(\[hidden\]\)/)
  assert.match(css, /\[data-slot="conversation\.chat\.flow"\]\s*>\s*\[data-chat-flow-key\]:not\(\[hidden\]\)/)
  assert.match(css, /:root:not\(\.dsh-chat-perf-off\)/)
  // No blanket rule that would hide unrelated content from layout.
  assert.doesNotMatch(css, /\*\s*\{[^}]*content-visibility/)
  assert.doesNotMatch(css, /data-slot="[^"]+"\s*\{[^}]*content-visibility/)
})

test('mounts the style, exposes the API, and enables by default', () => {
  const app = boot()
  app.mount()

  assert.equal(app.windowObj.dshChatPerf.enabled, true)
  assert.equal(app.classList.contains('dsh-chat-perf-off'), false)
})

test('enable / disable / toggle update the class, the API and localStorage', () => {
  const app = boot()
  app.mount()
  const api = app.windowObj.dshChatPerf

  assert.equal(api.disable(), false)
  assert.equal(api.enabled, false)
  assert.equal(app.classList.contains('dsh-chat-perf-off'), true)
  assert.equal(app.storage.get(STORAGE_KEY), '0')

  assert.equal(api.enable(), true)
  assert.equal(api.enabled, true)
  assert.equal(app.classList.contains('dsh-chat-perf-off'), false)
  assert.equal(app.storage.get(STORAGE_KEY), '1')

  assert.equal(api.toggle(), false)
  assert.equal(api.toggle(), true)
  assert.equal(api.enabled, true)
  assert.equal(app.storage.get(STORAGE_KEY), '1')
})

test('a saved "off" preference is honored on the next page load', () => {
  const storage = new Map([[STORAGE_KEY, '0']])
  const app = boot({ storage })
  app.mount()

  assert.equal(app.windowObj.dshChatPerf.enabled, false)
  assert.equal(app.classList.contains('dsh-chat-perf-off'), true)

  app.windowObj.dshChatPerf.enable()
  assert.equal(storage.get(STORAGE_KEY), '1')

  const reloaded = boot({ storage })
  reloaded.mount()
  assert.equal(reloaded.windowObj.dshChatPerf.enabled, true)
  assert.equal(reloaded.classList.contains('dsh-chat-perf-off'), false)
})

test('unknown stored values fall back to enabled', () => {
  const app = boot({ storage: new Map([[STORAGE_KEY, 'garbage']]) })
  app.mount()
  assert.equal(app.windowObj.dshChatPerf.enabled, true)
})

test('localStorage being unavailable never breaks mount or the toggles', () => {
  const app = boot({ storageThrows: true })
  assert.doesNotThrow(() => app.mount())
  const api = app.windowObj.dshChatPerf
  assert.equal(api.enabled, true)
  assert.doesNotThrow(() => api.disable())
  assert.equal(api.enabled, false)
  assert.equal(app.classList.contains('dsh-chat-perf-off'), true)
  assert.doesNotThrow(() => api.enable())
  assert.equal(api.enabled, true)
})

test('unmount removes the API, restores the class, and is safe to call once', () => {
  const app = boot()
  const { cleanup } = app.mount()
  app.windowObj.dshChatPerf.disable()
  cleanup()

  assert.equal('dshChatPerf' in app.windowObj, false)
  assert.equal(app.classList.contains('dsh-chat-perf-off'), false)
})

test('a stale cleanup does not delete a newer mount API', () => {
  const app = boot()
  // Model HMR replacing the component: the old effect cleans up after the new
  // one has already published its own API on the same window.
  const first = app.mount()
  const api1 = app.windowObj.dshChatPerf
  const second = app.mount()
  const api2 = app.windowObj.dshChatPerf
  assert.notEqual(api1, api2)
  assert.equal(second.element.type, 'style')

  first.cleanup()
  assert.equal(app.windowObj.dshChatPerf, api2)

  second.cleanup()
  assert.equal('dshChatPerf' in app.windowObj, false)
})
