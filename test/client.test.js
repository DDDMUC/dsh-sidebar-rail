// Tests for what a DSH upgrade can break in this plugin.
//
// The plugin no longer draws the rail - DSH does - so these lock the two things that
// are still its own: it never writes a shipped class name down, and every rule it
// emits is scoped to a sidebar that exists only because the whale was hovered.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const clientPath = fileURLToPath(new URL('../src/client.js', import.meta.url))
const source = readFileSync(clientPath, 'utf8')

// String literals and comments stripped, so a CSS suffix inside a rule - or a class
// name quoted in a comment - does not read like a hardcoded shipped class.
const codeOnly = source
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')
  .replace(/'[^'\n]*'/g, "''")

test('no shipped class hash is spelled out', () => {
  // Every sidebar class is <hash>_<local> and the hash changes per build. Writing one
  // down is precisely how the previous attempt at this idea died.
  const offenders = []
  const pattern = /[A-Za-z0-9-]{4,}_(root|panelList|panelRow|panelTitle|regionArea|scrollArea|footArea|panelEntry|frame|sidebarCol)\b/g
  let match
  while ((match = pattern.exec(codeOnly)) !== null) offenders.push(match[0])
  assert.deepEqual(offenders, [], 'hardcoded shipped class found: ' + offenders.join(', '))
})

test('the two elements it needs are matched by their stable name suffix', () => {
  // No hash, no data attribute: the shell has always spelled these names the same way.
  assert.ok(source.includes('"_frame"'), 'the frame track is what the float must hold')
  assert.ok(source.includes('"_sidebarCol"'), 'the column is what gets lifted out of flow')
  assert.ok(source.includes('"logoRow"'), 'and the whale sits in the shipped logo row')
})

test('the plugin does not restyle the collapsed sidebar', () => {
  // DSH draws its own rail. Every width, gap, icon size and tooltip used to be
  // overridden here, and every one of those overrides fought the host and drifted on
  // each build. The plugin must not grow them back.
  for (const forbidden of [
    'gap: 12px',
    'width: 36px',
    'clip-path: inset(50%)',
    'display: none !important',
    'panelTitle',
    'panelRow',
    'panelList',
  ]) {
    assert.equal(source.includes(forbidden), false, 'the plugin must not restyle the host: ' + forbidden)
  }
})

test('every rule is built on the hover marker, not on being collapsed', () => {
  // Being collapsed is the host's state and the plugin has no say in it. The only
  // state it owns is "the whale is under the pointer right now" - and if a rule is
  // keyed on anything else it will leak into a sidebar the user opened themselves.
  const floatBlock = source.slice(source.indexOf('function floatCss'), source.indexOf('function paint'))
  assert.ok(floatBlock.length > 0, 'the float rules must exist')
  assert.match(floatBlock, /const open = 'html\[' \+ HOVERED \+ '="on"\]'/, 'the scope is the hover marker')
  // Every emitted selector has to start from that prefix.
  const emitted = floatBlock.match(/open \+ '[^']*'/g) ?? []
  assert.ok(emitted.length >= 2, 'there must be a frame rule and a column rule')
  for (const line of emitted) {
    assert.ok(line.startsWith("open + '"), 'every selector must derive from the hover scope')
  }
  assert.equal(/data-sidebar-collapsed.*\{/.test(floatBlock), false,
    'no rule may be keyed on the host\'s collapsed state')
})

test('the float holds the collapsed width so the content does not jump', () => {
  // Expanding normally would give the column layout space and shove the conversation
  // sideways under the pointer. The track is pinned to the width the column had while
  // collapsed, which is measured at hover time - not written down as a literal, since
  // that width belongs to the host.
  assert.match(source, /restingWidth = column === null \? 0 : Math\.round/)
  assert.match(source, /grid-template-columns: ' \+ restingWidth \+ 'px/)
  assert.equal(/grid-template-columns: 56px minmax/.test(source), false, 'no literal collapsed width')
})

test('the timings are configurable and clamped', () => {
  assert.ok(source.includes("const LIMITS = { graceMs: [0, 1000], animMs: [0, 1000] }"))
  assert.match(source, /clampSetting\('graceMs', parsed\.graceMs\)/)
  assert.match(source, /clampSetting\('animMs', parsed\.animMs\)/)
  assert.match(source, /transition-duration: ' \+ readFlags\(\)\.animMs \+ 'ms/)
  assert.match(source, /\}, readFlags\(\)\.graceMs\)/)
})

test('there is no on/off switch of its own', () => {
  // DSH already enables and disables plugins. A second switch would be a second truth
  // about the same thing - and the previous build shipped one that could not be
  // honoured without a reload, which read as broken.
  assert.equal(source.includes("row('rail'"), false, 'the master switch must be gone')
  assert.equal(source.includes("row('hoverTitles'"), false, 'and the tooltip switch too')
  assert.equal(/\brail: true\b/.test(source), false, 'nor a rail flag in the defaults')
  assert.equal(/\bhoverTitles\b/.test(source), false, 'nor a hoverTitles flag')
})

test('the whale is hooked once and can be unhooked', () => {
  // The glyph belongs to DSH, and a disabled plugin must not keep a listener on it.
  assert.match(source, /function hookHoverExpand/)
  assert.match(source, /hook\.button\.removeEventListener\('pointerenter', hook\.open\)/)
  assert.match(source, /hook\.button\.removeEventListener\('click', hook\.pin, true\)/)
  assert.match(source, /unhookHoverExpand\(\)/, 'teardown must call it')
})

test('hovering opens the real sidebar and leaving closes it again', () => {
  assert.match(source, /function setSidebarExpanded/)
  assert.match(source, /'expandSidebar' : 'collapseSidebar'/)
  assert.match(source, /function scheduleHoverCollapse/)
  assert.match(source, /if \(!hoverExpanded\) return/, 'a user-opened sidebar is not ours to close')
})

test('clicking while hover-open pins it', () => {
  // The captured click drops the marker so the column goes back into flow: that is
  // the ordinary expansion DSH would have made, and it stops collapsing on its own.
  assert.match(source, /const pin = \(event\) => \{/)
  assert.match(source, /removeAttribute\(HOVERED\)/)
  assert.match(source, /addEventListener\('click', pin, true\)/)
})

test('teardown removes only what this plugin added', () => {
  assert.ok(source.includes('function unpaint'), 'there must be a teardown')
  assert.ok(source.includes('removeAttribute(HOVERED)'), 'the hover marker must go')
  assert.ok(source.includes('styleTag.parentNode.removeChild(styleTag)'), 'and the stylesheet')
  assert.ok(source.includes('removeEventListener(\'pointermove\', onPointerMoveTrack)'), 'and the tracker')
})

test('the settings card is exported for the aggregator', () => {
  assert.ok(source.includes('__settings: { RailCard }'), 'the card must be exported')
  assert.ok(source.includes('__ui: { pluginId: NS'), 'with its stylesheet')
})

test('the settings card CSS is scoped and cannot restyle other plugins', () => {
  // CARD_CSS is appended to <head>, so its selectors are global. It used to define a
  // bare `.dsr-input` - the same class dsh-session-inline-rename gives its inline
  // editor field. When this sheet came later in the cascade it resized that field to
  // 88px and painted its `:focus-visible` ring back: an outer pill plus an inner box
  // around the text. Every rule lives under `.dsr-form`, and the field carries a
  // rail-specific class so no other plugin's `.dsr-input` can match it either.
  const card = source.slice(source.indexOf('const CARD_CSS'), source.indexOf('function ensureCardStyle'))
  assert.ok(card.length > 0, 'CARD_CSS must exist')
  const rules = [...card.matchAll(/'([^'\n]*\{[^'\n]*\})'/g)].map((match) => match[1])
  assert.ok(rules.length >= 8, 'all card rules are found')
  for (const rule of rules) {
    const selector = rule.slice(0, rule.indexOf('{'))
    assert.ok(
      selector === '.dsr-form' || selector.startsWith('.dsr-form '),
      'every card selector must be scoped under .dsr-form: ' + selector,
    )
  }
  assert.equal(/\.dsr-input\b/.test(card), false, 'the generic .dsr-input class must not come back')
  assert.ok(source.includes("className: 'dsr-number-input'"), 'the field uses a rail-specific class')
  assert.ok(source.includes('.dsr-form .dsr-number-input:focus-visible{'), 'its focus ring is scoped too')
})

test('the keep-open region is one rectangle that reaches the window top', () => {
  // On Windows the title-row band sits above the column's own top edge. Judging the
  // region by the column rect alone collapsed the sidebar while the pointer was still
  // in that band, so the region starts at the window top and keeps the column's own
  // x-range: one rectangle, and anything right of it still collapses.
  assert.match(source, /function pointerInRegion\(event, rect\)/)
  assert.match(source, /event\.clientX >= Math\.min\(rect\.top, 0\)|event\.clientY >= Math\.min\(rect\.top, 0\)/)
  assert.match(source, /event\.clientX < rect\.left \|\| event\.clientX > rect\.right/)
  assert.match(source, /pointerInRegion\(event, rect\)/, 'the tracker must use that region')
})
