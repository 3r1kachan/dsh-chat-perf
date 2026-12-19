import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const pkg = JSON.parse(read('package.json'))

test('package identity and repository metadata', () => {
  assert.equal(pkg.name, 'dsh-chat-perf')
  assert.match(pkg.version, /^\d+\.\d+\.\d+(-[\w.]+)?$/)
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.publishConfig?.access, 'public')
  assert.equal(pkg.author, '3r1kachan')
  assert.equal(pkg.repository?.url, 'git+https://github.com/3r1kachan/dsh-chat-perf.git')
  assert.equal(pkg.homepage, 'https://github.com/3r1kachan/dsh-chat-perf#readme')
  assert.equal(pkg.bugs?.url, 'https://github.com/3r1kachan/dsh-chat-perf/issues')
  assert.ok(pkg.keywords.includes('dsh-plugin'))
  assert.ok(pkg.engines?.dsh, 'engines.dsh must pin the tested DSH line')
})

test('every file listed in "files" exists (expanding simple globs)', () => {
  const inFiles = (rel) =>
    pkg.files.some((entry) => {
      if (!entry.includes('*')) return entry === rel
      const re = new RegExp('^' + entry.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$')
      return re.test(rel)
    })

  for (const entry of pkg.files) {
    if (entry.includes('*')) {
      const [dir, pattern] = entry.split('/')
      const re = new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$')
      const matches = readdirSync(join(root, dir)).filter((f) => re.test(f))
      assert.ok(matches.length > 0, `glob ${entry} matches nothing`)
      continue
    }
    assert.ok(existsSync(join(root, entry)), `missing packed file: ${entry}`)
    assert.ok(statSync(join(root, entry)).size > 0, `empty packed file: ${entry}`)
  }
  for (const required of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/zh.json', 'locale/en.json', 'icon.svg', 'README.md', 'LICENSE']) {
    assert.ok(inFiles(required), `files is missing ${required}`)
  }
})

test('exports resolve to real files', () => {
  const exportsMap = pkg.exports ?? {}
  for (const [key, target] of Object.entries(exportsMap)) {
    if (key.includes('*')) continue
    assert.ok(existsSync(join(root, target)), `export ${key} -> ${target} does not exist`)
  }
})

test('DSH manifest agrees with the bundle patch and host entry', () => {
  assert.equal(pkg.dsh?.manifestVersion, 1)
  assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh?.client?.platform, 'web')
  assert.equal(pkg.dsh?.client?.immediately, true)
  assert.ok(pkg.dsh?.client?.inject?.includes('@deepseek-ai/dsh-client-ui-layout'))

  const patch = read('cordis.patch.yml')
  assert.match(patch, /id:\s*chat-perf\b/)
  assert.match(patch, /name:\s*dsh-chat-perf\b/)
  assert.match(patch, /insert:/)

  const host = read('index.js')
  assert.match(host, new RegExp(`export const name = ['"]${pkg.name}['"]`))
  assert.match(host, /export function apply\s*\(/)
})

test('client entry has the module envelope, id and no stray module syntax', () => {
  const client = read('client.js')
  assert.match(client, /window\.__ModuleLoader__\.load\(\{/)
  assert.match(client, /id:\s*'dsh-chat-perf'/)
  assert.match(client, /factory\(require\)/)
  assert.match(client, /require\('react'\)/)
  assert.doesNotMatch(client, /^\s*(import|export)\s/m)
  assert.doesNotMatch(client, /\brequire\(['"](?!react['"])/)
})

test('locale files are valid JSON with non-empty title and description', () => {
  for (const lang of ['zh', 'en']) {
    const locale = JSON.parse(read(`locale/${lang}.json`))
    assert.equal(typeof locale.meta?.title, 'string', `${lang} title`)
    assert.ok(locale.meta.title.length > 0)
    assert.ok(locale.meta.title.length <= 40, `${lang} title should stay compact`)
    assert.equal(typeof locale.meta?.description, 'string')
    assert.ok(locale.meta.description.length > 20)
  }
  assert.match(JSON.parse(read('locale/zh.json')).meta.title, /[\u4e00-\u9fff]/)
})

test('icon is a self-contained 36px SVG without text, style or script', () => {
  const svg = read('icon.svg').trim()
  assert.match(svg, /^<svg\b/)
  assert.match(svg, /viewBox="0 0 36 36"/)
  assert.match(svg, /<\/svg>$/)
  assert.doesNotMatch(svg, /<text\b|<style\b|<script\b|href=|url\(/i)
})

test('README and CHANGELOG cover the shipped version', () => {
  const zh = read('README.md')
  const en = read('README.en.md')
  assert.match(zh, /dshChatPerf/)
  assert.match(en, /dshChatPerf/)
  assert.match(zh, /content-visibility/)
  assert.match(en, /content-visibility/)
  assert.ok(read('CHANGELOG.md').includes(pkg.version))
  assert.match(read('LICENSE'), /^MIT License/)
  assert.ok(existsSync(join(root, '.github', 'workflows', 'ci.yml')))
})
