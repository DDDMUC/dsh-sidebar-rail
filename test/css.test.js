// A headless run of the plugin's own apply(), with a fake document whose only job is
// to serve the stylesheet DSH injects. This is the check that matters most: it exercises
// the real resolution path and asserts on the CSS that actually gets produced, so a
// selector that silently stops matching is caught here instead of in a browser.
//
// The class prefix below is deliberately one that has never existed in DSH: if the plugin
// needed the real hash to work, this fixture would fail.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const source = readFileSync(fileURLToPath(new URL('../src/client.js', import.meta.url)), 'utf8')

const SHEET = '@deepseek-ai/dsh-client-ui-sidebar/SidebarRoot.module.css'
const LAYOUT_SHEET = '@deepseek-ai/dsh-client-ui-layout/AppFrame.module.css'
const KEYS = [
  'root', 'collapsed', 'scrollArea', 'panelList', 'panelRow', 'panelTitle', 'regionArea',
  'panelEntry', 'panelEntryWide', 'footArea', 'footerActions', 'panelEntryActive',
]
const HASH = 'fx9q2c'
const MODULE_TEXT = KEYS.map((key) => '.' + HASH + '_' + key + '{}').join('')

/** Run the plugin against a fake document that serves the module above. */
function run(moduleText, flags) {
  let captured = null
  const styleTags = []
  const storage = new Map()
  if (flags !== undefined) storage.set('dsh-sidebar-rail:flags:v2', JSON.stringify(flags))
  const document = {
    head: { appendChild: (tag) => { styleTags.push(tag); return tag } },
    documentElement: {
      attributes: {},
      setAttribute(name, value) { this.attributes[name] = value },
      removeAttribute(name) { delete this.attributes[name] },
      style: { setProperty() {}, removeProperty() {} },
    },
    body: {},
    querySelector(selector) {
      const match = /data-plugin-css="(.+)"\]$/.exec(selector)
      if (match === null) return null
      if (moduleText !== null && match[1] === SHEET) return { textContent: moduleText }
      if (moduleText !== null && match[1] === LAYOUT_SHEET) {
        return { textContent: '.' + HASH + '_frame{}.' + HASH + '_sidebarCol{}' }
      }
      return null
    },
    querySelectorAll: () => [],
    createElement() {
      return { dataset: {}, textContent: '', setAttribute() {}, removeAttribute() {}, appendChild() {}, style: {} }
    },
  }
  const window = {
    __ModuleLoader__: { load: (entry) => { captured = entry } },
    setTimeout: () => 0,
    clearTimeout: () => {},
  }
  const localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => { storage.set(key, value) },
  }
  const React = {
    createElement: () => null,
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
  }
  const ctx = {
    effect(factory) { return factory() },
    slots: { inject: () => {}, register: () => {} },
  }
  new Function('window', 'document', 'localStorage', 'MutationObserver', source)(
    window, document,
    typeof localStorage === 'object' ? localStorage : undefined,
    undefined,
  )
  if (captured === null) throw new Error('the module factory was never captured')
  const mod = captured.factory((id) => {
    if (id === 'react') return React
    throw new Error('unexpected require: ' + id)
  })
  mod.apply(ctx)
  const railTags = styleTags.filter((tag) => tag.dataset.pluginCss === 'dsh-sidebar-rail/rail.css')
  return { css: railTags.map((tag) => tag.textContent || '').join('\n'), document, styleTags, railTags }
}

test('the rail is produced from a foreign class prefix', () => {
  const { css } = run(MODULE_TEXT)
  const c = (key) => '.' + HASH + '_' + key
  // The grid has to sit on the scroll box, never on the flex root.
  assert.match(css, new RegExp('\\' + c('scrollArea') + ' \\{[^}]*grid-template-columns: 40px minmax\\(0, 1fr\\) !important', 's'))
  assert.ok(css.includes(c('scrollArea') + ' > ' + c('panelList')), 'the icon column is the first grid column')
  assert.ok(css.includes(c('scrollArea') + ' > ' + c('regionArea')), 'and everything else is the second')
  // A grid declared on the flex root would be ignored by the flex layout.
  assert.equal(new RegExp('^' + '\\' + c('root') + ' \\{\\n  display: grid', 'm').test(css), false, 'no grid on the root')
})

test('the collapsed path is re-gridded', () => {
  const { css } = run(MODULE_TEXT)
  assert.ok(
    css.includes('.' + HASH + '_root.' + HASH + '_collapsed .' + HASH + '_scrollArea'),
    'DSH turns the scroll box into a flex column when collapsed; the grid must be restored',
  )
})

test('the panel wrapper and the wide-entry padding are handled', () => {
  const { css } = run(MODULE_TEXT)
  assert.match(css, new RegExp('\\' + '.' + HASH + '_panelEntry \\{[^}]*width: 40px !important', 's'))
  assert.match(css, new RegExp('\\' + '.' + HASH + '_panelEntryWide \\{[^}]*width: 40px !important', 's'))
  assert.match(css, new RegExp('\\' + '.' + HASH + '_panelEntryWide \\' + '.' + HASH + '_panelRow \\{[^}]*padding-right: 0 !important', 's'))
})

test('the label is clipped rather than removed', () => {
  const { css } = run(MODULE_TEXT)
  assert.ok(css.includes('clip-path: inset(50%)'), 'the accessible name has to stay in the tree')
  assert.equal(/panelTitle[^{]*\{[^}]*display: none/.test(css), false, 'display:none would drop the name')
})

test('the accent bar is drawn on the active-panel class', () => {
  const { css } = run(MODULE_TEXT)
  assert.ok(css.includes('.' + HASH + '_panelEntryActive::before'), 'rc.2 name first')
  assert.equal(css.includes('panelActive::before'), false, 'the old name must not also be emitted')
})

test('a missing scrollArea draws nothing at all', () => {
  // Half a skin is worse than none: this is the failure the first build shipped.
  const partial = KEYS.filter((key) => key !== 'scrollArea').map((key) => '.' + HASH + '_' + key + '{}').join('')
  const { css, railTags } = run(partial)
  assert.equal(css, '', 'no stylesheet content may be produced')
  assert.equal(railTags.length, 0, 'and no rail style tag appended')
})

test('no stylesheet tag at all draws nothing', () => {
  const { railTags } = run(null)
  assert.equal(railTags.length, 0, 'the plugin must wait for the sheet instead of guessing')
})

test('turning the rail off produces no rail rules', () => {
  const { css, document } = run(MODULE_TEXT, { rail: false, hoverTitles: true })
  assert.equal(css, '', 'nothing may be painted when the flag is off')
  assert.equal(document.documentElement.attributes['data-dsh-rail'], undefined, 'and no scope attribute')
})

test('the produced CSS never contains undefined', () => {
  const { css } = run(MODULE_TEXT)
  assert.equal(css.includes('undefined'), false, 'an optional key leaking into a selector is a bug')
})

test('the settings card reports the current state', () => {
  let captured = null
  const window = { __ModuleLoader__: { load: (entry) => { captured = entry } } }
  new Function('window', 'document', 'localStorage', source)(window, undefined, undefined)
  const mod = captured.factory(() => ({
    createElement: () => null,
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
  }))
  assert.equal(mod.__settings.RailCard({ view: 'summary' }), '图标窄栏 + 内容列')
})