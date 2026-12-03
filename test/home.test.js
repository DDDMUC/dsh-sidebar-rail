// The home button is the one thing in this plugin that calls into a service, so it
// gets its own check: it must only exist while the rail is on, and its click must
// reach `uiWorkspace.startSession` instead of assembling a URL by hand.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const source = readFileSync(fileURLToPath(new URL('../src/client.js', import.meta.url)), 'utf8')

test('the home button calls the workspace service, not a URL', () => {
  assert.match(source, /ctxRef\.get\('uiWorkspace'\)/, 'the service is resolved through the context')
  assert.match(source, /workspace\.startSession\(\)/, 'and startSession is the call')
  const click = source.slice(source.indexOf("addEventListener('click'"), source.indexOf("button.innerHTML"))
  assert.equal(/location\.|href|<a /.test(click), false, 'no navigation is assembled by hand')
})

test('the button heads the icon column, not the sidebar root', () => {
  // The root is a flex column the rail does not grid; the panel list is column one.
  assert.match(source, /list\.insertBefore\(button, list\.firstElementChild\)/)
  assert.match(source, /names\.panelList/, 'inserted into the resolved panel list')
})

test('the button is drawn with the rail and removed with it', () => {
  assert.match(source, /\+ homeCss\(\)/, 'its stylesheet belongs to the rail stylesheet')
  assert.match(source, /home !== null && home\.parentNode !== null/, 'teardown removes it')
})

test('the plugin declares the service it calls', () => {
  assert.match(source, /inject: \['slots', 'uiWorkspace'\]/)
})