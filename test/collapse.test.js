// The contract this plugin has to keep, now that DSH draws its own rail:
//
//   1. It never restyles the collapsed sidebar - that belongs to the host.
//   2. The only thing it writes is the overlay for a hover it started itself.
//   3. A sidebar the user opened is untouched, and so is one the plugin was never
//      asked to touch.
//
// A previous build broke all three (it re-laid the strip, and it leaked rules into a
// sidebar nobody hovered), which is what these tests exist to prevent.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const source = readFileSync(fileURLToPath(new URL('../src/client.js', import.meta.url)), 'utf8')

/** Run the plugin against a stubbed document and report what it wrote. */
function run({ collapsed }) {
  let captured = null
  const styleTags = []
  const attributes = {}
  const column = { getBoundingClientRect: () => ({ left: 0, right: 56, top: 0, bottom: 800, width: 56, height: 800 }) }
  const document = {
    head: { appendChild: (tag) => { styleTags.push(tag); return tag } },
    documentElement: {
      getAttribute: (name) => (name in attributes ? attributes[name] : null),
      setAttribute(name, value) { attributes[name] = value },
      removeAttribute(name) { delete attributes[name] },
    },
    body: {},
    querySelector(selector) {
      if (selector === '[data-sidebar-collapsed]') return collapsed ? { matches: () => true } : null
      if (selector.includes('_sidebarCol')) return column
      if (selector.includes('logoRow')) {
        return {
          getAttribute: () => null,
          setAttribute() {},
          removeAttribute() {},
          addEventListener() {},
          removeEventListener() {},
        }
      }
      return null
    },
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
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
  const layout = { expandSidebar() {}, collapseSidebar() {} }
  const ctx = {
    get: (name) => (name === 'layout' ? layout : undefined),
    effect(factory) { return factory() },
    slots: { inject: () => {}, register: () => {} },
  }
  new Function('window', 'document', 'localStorage', 'MutationObserver', source)(window, document, undefined, undefined)
  const mod = captured.factory((id) => (id === 'react' ? React : null))
  mod.apply(ctx)
  const css = styleTags
    .filter((tag) => tag.dataset && tag.dataset.pluginCss === 'dsh-sidebar-rail/float.css')
    .map((tag) => tag.textContent || '')
    .join('\n')
  return { css, attributes, styleTags }
}

test('nothing is written until the plugin itself opens the sidebar', () => {
  // Mounting must not produce a single rule: not while collapsed (the host draws that
  // rail), and not while open (that sidebar is the user's, not ours).
  for (const collapsed of [true, false]) {
    const { css, attributes, styleTags } = run({ collapsed })
    assert.equal(css, '', 'no overlay rules may be written on mount')
    const floats = styleTags.filter((tag) => tag.dataset && tag.dataset.pluginCss === 'dsh-sidebar-rail/float.css')
    assert.equal(floats.length, 0, 'and no stylesheet is even created')
    assert.equal('data-dsh-rail-hovered' in attributes, false, 'and no hover marker is set')
  }
})

test('the only rules it emits are the overlay rules plus the closing background guard', () => {
  const floatBlock = source.slice(source.indexOf('function floatCss'), source.indexOf('function paint'))
  // The rules are built by concatenation, so match the emitted text rather than the
  // literals: comments in between would split a naive quote scan.
  assert.ok(floatBlock.includes('_frame'), 'the frame track is retaken so the content stays put')
  assert.ok(floatBlock.includes('_sidebarCol'), 'and the column is lifted out of flow')
  assert.equal(/panelRow|panelTitle|panelList|regionArea/.test(floatBlock), false,
    'nothing about the collapsed layout may reappear')
  // Only the two overlay rules, and at most one property for the layout itself.
  const selectors = floatBlock.match(/\[class\*="_[A-Za-z]+"\]/g) ?? []
  // normal + closing-phase background of the same column = 3 matches
  assert.equal(selectors.length, 3, 'a frame rule, a column rule and the column background guard')
})

test('hovering the whale opens the real sidebar', () => {
  // The workspace list only exists when the shipped browser is wide, so the hover
  // expands the sidebar instead of drawing a second copy of the list.
  assert.match(source, /function hookHoverExpand/)
  assert.match(source, /setSidebarExpanded\(true\)/)
  assert.match(source, /'expandSidebar' : 'collapseSidebar'/)
  // Nothing of this plugin's own may become a rail glyph: the whale already heads it.
  assert.equal(/data-dsh-rail-home/.test(source), false, 'the strip holds shipped glyphs only')
})

test('the overlay is fixed and above the content', () => {
  assert.match(source, /'  position: fixed !important;'/)
  assert.match(source, /'  z-index: 60 !important;'/)
})

test('the open sidebar the user started is never touched', () => {
  // hookHoverExpand refuses to act on an already-open sidebar, and the collapse timer
  // only ever fires for a hover this plugin started.
  assert.match(source, /if \(collapsedFrame\(\) === null\) return/)
  assert.match(source, /if \(!hoverExpanded\) return/)
})
