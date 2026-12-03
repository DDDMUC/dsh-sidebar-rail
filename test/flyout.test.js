// The hover flyout is the piece most likely to regress silently: it depends on a
// resolved class name, a toggled attribute and a leave delay. These pin all three.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const source = readFileSync(fileURLToPath(new URL('../src/client.js', import.meta.url)), 'utf8')

test('the flyout is the shipped workspace browser, marked not moved', () => {
  assert.match(source, /BROWSER_SHEET/, 'resolved from the workspace module')
  assert.match(source, /setAttribute\('data-dsh-rail-flyout', ''\)/, 'marker is set')
  // Moving it would put DSH elements somewhere React does not expect them.
  assert.equal(/insertBefore\(node/.test(source), false, 'the browser is never relocated')
  assert.equal(/appendChild\(node/.test(source), false, 'nor re-parented')
})

test('opening and closing go through one helper with a leave delay', () => {
  assert.match(source, /function openFlyout\(open\)/)
  assert.match(source, /clearTimeout\(flyoutTimer\)/, 're-entering cancels a pending close')
  assert.match(source, /\}, 220\)/, 'closing waits for the gap to be crossable')
  assert.match(source, /data-dsh-rail-open/, 'the visible state is an attribute')
})

test('the panel never covers the icon column', () => {
  assert.match(source, /Math\.max\(box\.right, 64\)/)
})

test('switching the rail off takes the markers away', () => {
  assert.match(source, /flyout\.removeAttribute\('data-dsh-rail-flyout'\)/)
  assert.match(source, /removeAttribute\('data-dsh-rail-open'\)|openFlyout\(false\)/)
})