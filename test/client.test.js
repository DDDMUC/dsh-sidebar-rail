// Tests for the two things a DSH upgrade can break: the class-hash discovery and
// the rule scoping. Everything here reads the shipped client source as text, so the
// assertions are about shape rather than behaviour.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const clientPath = fileURLToPath(new URL('../src/client.js', import.meta.url))
const source = readFileSync(clientPath, 'utf8')

// Strip single-quoted string literals so a CSS suffix inside a rule does not read
// like a hardcoded class name.
const codeOnly = source.replace(/'[^'\n]*'/g, "''")

test('no shipped class hash is spelled out in code', () => {
  // The previous attempt at this idea died here: it hardcoded DSH's CSS-module
  // prefixes and stopped matching when DSH rebuilt them. Only the stable suffix may
  // appear, and only inside a regex that captures the prefix.
  const offenders = []
  const pattern = /[A-Za-z0-9-]{4,}_regionArea|[A-Za-z0-9-]{4,}_sessionRow|[A-Za-z0-9-]{4,}_panelRow|[A-Za-z0-9-]{4,}_panelList|[A-Za-z0-9-]{4,}_panelTitle/g
  let match
  while ((match = pattern.exec(codeOnly)) !== null) offenders.push(match[0])
  assert.deepEqual(offenders, [], 'hardcoded shipped class found: ' + offenders.join(', '))
})

test('the prefixes are captured, not written', () => {
  assert.ok(source.includes('_regionArea'), 'discovery must look for the sidebar area suffix')
  assert.ok(source.includes('_sessionRow'), 'and for the session row suffix')
  assert.ok(
    source.includes("[/]([A-Za-z0-9-]+)_regionArea") === false,
    'the sidebar prefix must come from a capture group, not a literal',
  )
  // A capture group followed by the suffix is the shape discovery has to use.
  const captures = /\(\s*\(\s*\[A-Za-z0-9-\]\+\s*\)\s*_|\(\[A-Za-z0-9-\]\+\)/g
  assert.ok(captures.test(source) || source.includes('_regionArea\\b'), 'discovery must capture the prefix')
})

test('every stylesheet rule is scoped by this plugin attribute', () => {
  // The scope is written as a concatenation so the attribute lives in one constant:
  //   'html[' + ATTR + '="on"] ...selectors... {'
  const cssBlock = source.slice(source.indexOf('const CSS = ['), source.indexOf("].join('\\n')"))
  const selectors = cssBlock
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.endsWith("{'"))
  assert.ok(selectors.length >= 6, 'the rail rules must be found, saw ' + selectors.length)
  for (const line of selectors) {
    const scoped = line.startsWith("'html['") || line.startsWith(", 'html['")
    assert.ok(scoped, 'a rule is not scoped by html[ATTR]: ' + line.slice(0, 70))
  }
})

test('the collapsed state is explicitly excluded', () => {
  assert.ok(
    source.includes('[data-sidebar-collapsed]:not([data-sidebar-collapsed="true"])'),
    "DSH's own collapsed rail must be left alone",
  )
})

test('the track width travels through a custom property', () => {
  assert.ok(source.includes('grid-template-columns: var('), 'the template must read the property')
  assert.ok(source.includes('setProperty(TRACK_VAR'), 'the property must be set at runtime')
  assert.ok(source.includes('removeProperty(TRACK_VAR'), 'and removed when the plugin goes away')
})

test('the settings card is exported for the aggregator, with its stylesheet', () => {
  assert.ok(source.includes('__settings: { RailCard }'), 'the card must be exported')
  assert.ok(source.includes('__ui: { pluginId: NS'), 'and its stylesheet too')
})

test('teardown removes the attribute and the nodes it drew', () => {
  assert.ok(source.includes('removeAttribute(ATTR)'), 'the scope attribute must be removed')
  assert.ok(source.includes('removeAttribute(TITLES_ATTR)'), 'and the titles flag with it')
  assert.ok(source.includes('data-dsh-sidebar-rail-initial'), 'the drawn glyph selector must exist')
  assert.ok(source.includes('data-dsh-sidebar-rail-tip'), 'and the tip selector')
  assert.ok(source.includes('node.parentNode.removeChild(node)'), 'drawn nodes must be removed on teardown')
})

test('the plugin declares the one service it uses', () => {
  assert.ok(source.includes("inject: ['slots']"), 'only slots is needed')
})

test('the rail never claims to own collapse', () => {
  // A comment is the only place allowed to mention it, and only to say DSH owns it.
  const claims = source.includes('toggleSidebar') || source.includes('setCollapsed')
  assert.equal(claims, false, 'collapse must stay with DSH')
})
