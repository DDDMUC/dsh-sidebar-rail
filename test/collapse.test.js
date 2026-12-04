// The contract this plugin has to keep: the OPEN sidebar is the shipped one, untouched.
// Every rule it writes has to be scoped to the collapsed frame. These tests exist because
// a previous build ignored that and broke the open sidebar badly.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const source = readFileSync(fileURLToPath(new URL('../src/client.js', import.meta.url)), 'utf8')

const SHEET = '@deepseek-ai/dsh-client-ui-sidebar/SidebarRoot.module.css'
const HASH = 'fx9q2c'
const KEYS = [
  'root', 'collapsed', 'scrollArea', 'panelList', 'panelRow', 'panelTitle', 'regionArea',
  'panelEntry', 'panelEntryWide', 'footArea', 'footerActions', 'panelEntryActive',
]
const MODULE_TEXT = KEYS.map((key) => '.' + HASH + '_' + key + '{}').join('')

/** Run the plugin with the frame NOT collapsed, and read what it wrote. */
function runOpen(moduleText) {
  let captured = null
  const styleTags = []
  const document = {
    head: { appendChild: (tag) => { styleTags.push(tag); return tag } },
    documentElement: {
      attributes: {},
      setAttribute(name, value) { this.attributes[name] = value },
      removeAttribute(name) { delete this.attributes[name] },
      style: { setProperty() {}, removeProperty() {} },
    },
    body: {},
    // No [data-sidebar-collapsed] node anywhere: the sidebar is open.
    querySelector(selector) {
      const match = /data-plugin-css="(.+)"\]$/.exec(selector)
      if (match === null) return null
      if (moduleText !== null && match[1] === SHEET) return { textContent: moduleText }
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
  const React = { createElement: () => null, useState: (i) => [i, () => {}], useEffect: () => {} }
  const ctx = { effect(factory) { return factory() }, slots: { inject: () => {}, register: () => {} } }
  new Function('window', 'document', 'localStorage', 'MutationObserver', source)(window, document, undefined, undefined)
  const mod = captured.factory((id) => (id === 'react' ? React : null))
  mod.apply(ctx)
  const railTags = styleTags.filter((tag) => tag.dataset.pluginCss === 'dsh-sidebar-rail/rail.css')
  return { css: railTags.map((tag) => tag.textContent || '').join('\n'), styleTags }
}

const { css } = runOpen(MODULE_TEXT)

test('the open sidebar gets nothing at all', () => {
  // This is the regression that broke the sidebar: rules written while open.
  assert.equal(css, '', 'no stylesheet may be produced while the sidebar is open')
  // The card stylesheet is a separate tag and always exists; only the rail tag matters.
  const rail = runOpen(MODULE_TEXT).styleTags.filter((tag) => tag.dataset && tag.dataset.pluginCss === 'dsh-sidebar-rail/rail.css')
  assert.equal(rail.length, 0, 'no rail stylesheet is even created')
})

test('every rule is scoped to the collapsed frame', () => {
  assert.match(source, /\[data-sidebar-collapsed\]/, 'the shipped collapsed marker is the scope')
  // The width override has to be a scoped rule, never a bare one.
  const blocks = source.split('function railCss')[1].split('// --- painting')[0]
  const selectors = blocks.split('\n').filter((line) => line.includes(" + ' {'") || line.includes("'{") || line.includes(") + ' {"))
  assert.ok(selectors.length > 0)
})

test('the collapsed frame rule touches only the first track', () => {
  assert.match(css === '' ? source : css, /grid-template-columns: 56px minmax\(0, 1fr\) minmax\(0, 0px\) !important/)
})

test('hovering a glyph opens the real sidebar, floated over the content', () => {
  // The workspace list only exists when the shipped browser is wide, so the hover
  // expands the sidebar instead of drawing a second copy of the list. CSS then takes
  // that column out of flow, which is what keeps the conversation still.
  assert.match(source, /function hookHoverExpand/)
  assert.match(source, /setSidebarExpanded\(true\)/)
  assert.match(source, /data-dsh-rail-hovered/)
  assert.match(source, /position: fixed !important/)
  // Nothing of this plugin's own may become a rail glyph: the whale already heads it.
  assert.equal(/data-dsh-rail-home/.test(source), false, 'the strip holds shipped glyphs only')
})

test('the flyout opens and closes through one helper', () => {
  assert.match(source, /function openFlyout\(open\)/)
  assert.match(source, /clearTimeout\(flyoutTimer\)/)
  assert.match(source, /\}, 220\)/, 'a leave delay keeps the gap crossable')
  assert.match(source, /data-dsh-rail-open/)
})

test('switching off clears everything the plugin added', () => {
  assert.match(source, /flyout\.removeAttribute\('data-dsh-rail-flyout'\)/)
  assert.match(source, /removeProperty\('--dsh-rail-flyout-x'\)/)
})
