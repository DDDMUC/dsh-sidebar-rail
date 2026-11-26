// Tests for what a DSH upgrade can break in this plugin: the class-name resolution,
// the grid target, and the promise that nothing is hardcoded or half-applied.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const clientPath = fileURLToPath(new URL('../src/client.js', import.meta.url))
const source = readFileSync(clientPath, 'utf8')

// String literals stripped, so a CSS suffix inside a rule does not read like a class.
const codeOnly = source.replace(/'[^'\n]*'/g, "''")

test('no shipped class hash is spelled out', () => {
  // Every sidebar class is <hash>_<local> and the hash changes per build. Writing one
  // down is precisely how the previous attempt at this idea died.
  const offenders = []
  const pattern = /[A-Za-z0-9-]{4,}_(root|panelList|panelRow|panelTitle|regionArea|scrollArea|footArea|panelEntry)\b/g
  let match
  while ((match = pattern.exec(codeOnly)) !== null) offenders.push(match[0])
  assert.deepEqual(offenders, [], 'hardcoded shipped class found: ' + offenders.join(', '))
})

test('the names come out of the module DSH injects for itself', () => {
  // The sheet tag carries the module text with the live hash, so it is the only
  // source that cannot disagree with the styles DSH is actually using.
  assert.ok(
    source.includes("style[data-plugin-css=\"' + sheet + '\"]"),
    'the tag must be looked up through data-plugin-css',
  )
  assert.ok(
    source.includes('@deepseek-ai/dsh-client-ui-sidebar/SidebarRoot.module.css'),
    'and it must be the sidebar module',
  )
  assert.ok(source.includes('textContent'), 'the module text is where the names live')
  assert.ok(source.includes("-]+_") && source.includes(" + key"), "each key is matched with its hash captured")
})

test('a missing key draws nothing instead of half a skin', () => {
  // The resolution returns null on any missing required key, and paint returns
  // false without writing a stylesheet. Half a skin is worse than none: the first
  // attempt left titles hidden over a column that never narrowed.
  assert.ok(source.includes('if (match === null) return null'), 'a missing key must abort')
  assert.ok(source.includes('if (names === null) return false'), 'and paint must not draw')
})

test('the grid is declared on the scroll box, not on the sidebar root', () => {
  // The root is a flex column: a grid declared there is ignored by flex layout and
  // shows up as icons stacked the whole way down. The shipped scroll box is the
  // element that can actually take a grid.
  assert.ok(source.includes("'scrollArea'"), 'the scroll box is the target')
  assert.ok(source.includes("display: grid !important"), 'the grid must win over the shipped flex')
  const railBlock = source.slice(source.indexOf('function railCss'), source.indexOf('function paint'))
  assert.ok(railBlock.includes("c('scrollArea') + ' {'"), 'the grid rule must name the scroll box')
  assert.ok(
    railBlock.includes('grid-template-columns: 40px minmax(0, 1fr) !important'),
    'two columns: a 40px strip and the rest',
  )
})

test('the collapsed state is restored too', () => {
  // DSH switches the scroll box to a flex column when collapsed; without this rule
  // the rail would only exist while the sidebar is expanded.
  assert.ok(source.includes("c('root') + c('collapsed') + ' ' + c('scrollArea')"), 'the collapsed path must be re-gridded')
})

test('the panel label stays in the accessibility tree', () => {
  // The label leaves the screen with clip-path, not display:none, so the buttons
  // keep their names for a screen reader and for tooltips.
  assert.ok(source.includes('clip-path: inset(50%)'), 'the label must be clipped, not removed')
  assert.equal(/panelTitle[\s\S]{0,200}display: none/.test(source), false, 'display:none would drop the accessible name')
})

test('teardown removes only what this plugin drew', () => {
  assert.ok(source.includes('function unpaint'), 'there must be a teardown')
  assert.ok(source.includes("removeAttribute(ATTR)"), 'the scope attribute must go')
  assert.ok(source.includes("removeAttribute('data-dsh-rail-title')"), 'the tooltip mark must go')
  assert.ok(source.includes("removeAttribute('title')"), 'and the title it added')
  assert.ok(source.includes('styleTag.parentNode.removeChild(styleTag)'), 'and the stylesheet')
})

test('switching the rail off restores the stock sidebar without a reload', () => {
  assert.ok(source.includes('else unpaint()'), 'the flag listener must unpaint when off')
})

test('the settings card is exported for the aggregator', () => {
  assert.ok(source.includes('__settings: { RailCard }'), 'the card must be exported')
  assert.ok(source.includes('__ui: { pluginId: NS'), 'with its stylesheet')
})
