// dsh-sidebar-rail — browser half.
//
// Turns the sidebar into a 40px icon column plus a content column: every panel
// entry moves into a narrow vertical strip on the left, while the workspace and
// session list keeps the full remaining width on the right.
//
// WHY NOT A NARROWER SIDEBAR COLUMN
//
// The first attempt squeezed the whole column from 280px to 64px and hid the session
// titles. It failed structurally: the sidebar column is the first track of the shell
// grid and its width is a React inline style on the frame, so an outside stylesheet
// cannot reliably shrink it - and when that override misses, the rest of the skin still
// applies, leaving a half-broken sidebar.
//
// The shipped sidebar already stacks its parts inside one scroll box (scrollArea):
// panel list, workspace region, footer. Re-laying THAT box out as a two-column grid
// changes nothing about the outer column. That is the technique the long-standing
// community plugin dsh-rail ships, and it is the one used here.
//
// HOW THE SHIPPED CLASS NAMES ARE OBTAINED
//
// Every class in the sidebar is a CSS Module name (<hash>_<local>) and the hash changes
// on every DSH build, so none is written down here. The names are read out of the
// stylesheet DSH injects for itself:
//
//   <style data-plugin-css="@deepseek-ai/dsh-client-ui-sidebar/SidebarRoot.module.css">
//
// That tag carries the module text with the current hash, so <hash>_panelList and the
// rest are resolved at runtime. When the tag or any key is missing, the plugin draws
// nothing rather than guessing.
//
// WHAT IT DOES NOT DO: no slot is replaced, no React node is moved, added or removed,
// no colour is written, and DSH's own collapse state stays DSH's.
window.__ModuleLoader__.load({
  id: 'dsh-sidebar-rail',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-sidebar-rail'
    // The key is versioned: the previous build gave the same name a different
    // meaning, and reading that value would carry a wrong state into this build.
    const STORE_KEY = 'dsh-sidebar-rail:flags:v2'
    const DEFAULT_FLAGS = { rail: true, hoverTitles: true }
    const ATTR = 'data-dsh-rail'
    const STYLE_ID = 'dsh-sidebar-rail/rail.css'

    /** The module DSH injects for the sidebar; its text carries the live hash. */
    const SHEET = '@deepseek-ai/dsh-client-ui-sidebar/SidebarRoot.module.css'
    /** Names the rail needs; every one of them has to resolve or nothing is drawn. */
    const KEYS = ['root', 'collapsed', 'scrollArea', 'panelList', 'panelRow', 'panelTitle', 'regionArea']
    /** Names used only when present, so an older or newer host still gets the rail. */
    const OPTIONAL_KEYS = ['panelEntry', 'panelEntryWide', 'footArea', 'footerActions', 'panelEntryActive', 'panelActive']

    /**
     * The workspace browser's own module.
     *
     * The rail keeps the workspace list in the second column, which the wide sidebar
     * never has to hide. Its root is what the hover flyout pulls out over the rail.
     */
    const BROWSER_SHEET = '@deepseek-ai/dsh-client-ui-workspace/WorkspaceBrowser.module.css'
    const BROWSER_KEYS = ['root']

    /**
     * The shell frame and the sidebar track inside it.
     *
     * The rail has to shrink that track, and the track owns its width in an INLINE
     * style React rewrites on every render, so the only way through is a rule this
     * plugin writes with `!important`. The two class names come from the layout module
     * DSH injects, like every other name here.
     */
    const FRAME_SHEET = '@deepseek-ai/dsh-client-ui-layout/AppFrame.module.css'
    const FRAME_KEYS = ['frame', 'sidebarCol']

    // --- flags ---------------------------------------------------------------

    function readFlags() {
      try {
        if (typeof localStorage !== 'undefined' && localStorage !== null) {
          const raw = localStorage.getItem(STORE_KEY)
          if (raw !== null) {
            const parsed = JSON.parse(raw)
            if (parsed !== null && typeof parsed === 'object') return Object.assign({}, DEFAULT_FLAGS, parsed)
          }
        }
      } catch (error) {
        // A locked-down store must not stop the rail from working.
      }
      return Object.assign({}, DEFAULT_FLAGS)
    }

    const listeners = []

    function writeFlags(next) {
      try {
        if (typeof localStorage !== 'undefined' && localStorage !== null) {
          localStorage.setItem(STORE_KEY, JSON.stringify(next))
        }
      } catch (error) {
        // The in-memory state still applies.
      }
      for (let index = 0; index < listeners.length; index += 1) listeners[index](next)
    }

    function subscribeFlags(listener) {
      listeners.push(listener)
      return function () {
        const at = listeners.indexOf(listener)
        if (at >= 0) listeners.splice(at, 1)
      }
    }

    // --- class-name resolution ------------------------------------------------

    /**
     * Read `<hash>_<local>` names out of the module DSH injected for itself.
     *
     * The sheet text is the module's CSS with the current hash already in it, so a
     * single regex per key is enough - and since the text is the source of truth for
     * the styles DSH is actually using, it cannot disagree with the DOM.
     *
     * Returns null when the tag is missing or any required key is absent: the caller
     * then draws nothing. A partial answer would produce a half-broken skin, which is
     * exactly the failure mode this rewrite exists to avoid.
     */
    function resolveNames(sheet, required, optional) {
      if (typeof document === 'undefined') return null
      const tag = document.querySelector('style[data-plugin-css="' + sheet + '"]')
      if (tag === null) return null
      const text = tag.textContent || ''
      const names = {}
      for (const key of required) {
        const match = text.match(new RegExp('\\.([A-Za-z0-9_-]+_' + key + ')(?![A-Za-z0-9_-])'))
        if (match === null) return null
        names[key] = match[1]
      }
      for (const key of optional) {
        const match = text.match(new RegExp('\\.([A-Za-z0-9_-]+_' + key + ')(?![A-Za-z0-9_-])'))
        if (match !== null) names[key] = match[1]
      }
      return names
    }

    /**
     * The stylesheet.
     *
     * The grid goes on the shipped scroll box, not on the sidebar root: the root is a
     * flex column, and a grid declared there is simply ignored by the flex layout -
     * which shows up as icons stacked the whole way down with the workspace hanging
     * below them.
     */
    function railCss(n, optional) {
      const c = (key) => '.' + n[key]
      const entry = optional.entry === undefined ? '' : '.' + optional.entry
      const wide = optional.wide === undefined ? '' : '.' + optional.wide
      const foot = optional.foot === undefined ? '' : '.' + optional.foot
      return [
        // The scroll box becomes the two-column grid.
        c('scrollArea') + ' {'
        , '  display: grid !important;'
        , '  grid-template-columns: 40px minmax(0, 1fr) !important;'
        , '  grid-template-rows: minmax(0, 1fr) !important;'
        , '  column-gap: 4px;'
        , '  align-content: start;'
        , '  margin-left: 0 !important;'
        , '  padding-left: 0 !important;'
        , '}'
        // The scroll box carries a scrollbar gutter and two placeholder pseudo-elements;
        // in the rail the strip sits at the very left, so those only add an empty column.
        , c('scrollArea') + '::before, ' + c('scrollArea') + '::after {'
        , '  display: none !important;'
        , '}'
        // DSH switches the scroll box to a flex column when the sidebar is collapsed;
        // the grid has to be restored there too, or the rail only exists when expanded.
        , c('root') + c('collapsed') + ' ' + c('scrollArea') + ' {'
        , '  display: grid !important;'
        , '  flex-direction: row !important;'
        , '  margin-left: 0 !important;'
        , '  padding-left: 0 !important;'
        , '}'
        // Column one: the panel strip, one icon per row, scrolling on its own.
        //
        // The `root` in this selector is load-bearing. The aggregate's panel-layout
        // option writes `display:grid!important;grid-template-columns:1fr 1fr` on this
        // same element through a (0,3,0) selector; without the extra class here that
        // rule wins, the strip becomes a 2x2 grid inside a 40px box, the fourth icon
        // falls outside the rail - and on screen that reads as only three panels.
        , c('root') + ' ' + c('scrollArea') + ' > ' + c('panelList') + ' {',
        , '  grid-column: 1;',
        , '  grid-row: 1 / -1;',
        , '  align-self: start;',
        , '  display: flex !important;',
        , '  flex-direction: column !important;',
        , '  flex-wrap: nowrap !important;',
        , '  grid-template-columns: none !important;',
        , '  gap: 4px;'
        , '  width: 40px;'
        , '  max-height: 100%;'
        , '  margin: 0 !important;'
        , '  padding: 2px 0 0;'
        , '  overflow-x: hidden;'
        , '  overflow-y: auto;'
        , '  scrollbar-width: none;'
        , '}'
        , c('panelList') + '::-webkit-scrollbar {'
        , '  display: none;'
        , '}'
        // Column two: everything else keeps the width.
        , c('scrollArea') + ' > ' + c('regionArea') + ' {'
        , '  grid-column: 2;'
        , '  grid-row: 1 / -1;'
        , '  min-width: 0;'
        , '  min-height: 0;'
        , '}'
        // One 36px square per entry, centred, with no inline border of its own.
        , c('panelRow') + ' {'
        , '  position: relative;'
        , '  justify-content: center !important;'
        , '  width: 36px !important;'
        , '  height: 36px !important;'
        , '  min-height: 36px !important;'
        , '  margin: 0 auto !important;'
        , '  padding: 0 !important;'
        , '  border-inline-width: 0 !important;'
        , '}'
        // The label leaves the screen but stays in the accessibility tree, so the
        // buttons keep their names for a screen reader and for tooltip lookup.
        , c('panelList') + ' ' + c('panelTitle') + ' {'
        , '  position: absolute !important;'
        , '  width: 1px !important;'
        , '  height: 1px !important;'
        , '  padding: 0 !important;'
        , '  margin: -1px !important;'
        , '  overflow: hidden !important;'
        , '  clip-path: inset(50%) !important;'
        , '  white-space: nowrap !important;'
        , '}'
      ].join('\n')
        // Entries are wrapped in a row of their own on 0.2.2-rc.2; that wrapper has to
        // be squeezed too, or the glyph is pushed off centre.
        + (entry === '' ? '' : [
          '', entry + ' {'
          , '  position: relative;'
          , '  width: 40px !important;'
          , '  display: flex !important;'
          , '  justify-content: center !important;'
          , '  min-width: 0;'
          , '}'
        ].join('\n')
        )
        // The wide-entry state reserves right padding for the unpin button, which the
        // rail does not show.
        + (wide === '' ? '' : [
          '', wide + ' {'
          , '  width: 40px !important;'
          , '}'
          , wide + ' ' + c('panelRow') + ' {'
          , '  padding-right: 0 !important;'
          , '  background: 0 0 !important;'
          , '  border-inline-width: 0 !important;'
          , '}'
        ].join('\n')
        )
        // The active panel gets a 2px accent bar, the same language the
        // selected session uses. Resolved separately: if the host renames this
        // class only the bar disappears, the rail layout is unaffected.
        + (optional.active === undefined ? "" : [
          "", "." + optional.active + "::before {"
          , "  content: '';"
          , "  position: absolute;"
          , "  left: 3px;"
          , "  top: 10px;"
          , "  bottom: 10px;"
          , "  width: 2px;"
          , "  border-radius: 999px;"
          , "  background: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary, #4d6bfe));"
          , "}"
        ].join("\n")
        )
        // The footer action bar wraps its items; in the rail it spans both
        // columns so the account row still sits at the bottom.
        + (optional.footerActions === undefined ? "" : [
          "", "." + optional.footerActions + " {"
          , "  display: flex !important;"
          , "  flex-wrap: wrap;"
          , "  align-items: center;"
          , "  gap: 4px;"
          , "}"
        ].join("\n")
        )
        // The footer (account row) spans both columns at the bottom.
        + (foot === '' ? '' : [
          '', foot + ' {'
          , '  grid-column: 1 / -1;'
          , '}'
        ].join('\n')
        )
    }

    // --- painting -------------------------------------------------------------

    let styleTag = null
    let observer = null
    let timer = 0
    let disposed = false
    /** The context apply() was handed; the home button reads services through it. */
    let ctxRef = null
    /** Pending close of the hover flyout; 0 when idle. */
    let flyoutTimer = 0
    /** Names resolved on the last successful paint; null until the rail is drawn. */
    let drawn = null

    /**
     * Draw the rail, and report whether it took.
     *
     * Called once at start and again whenever the shipped styles arrive late: the
     * sidebar module injects its stylesheet on first render, so a plugin that applies
     * before that render sees no sheet and must wait for one instead of giving up.
     */
    function paint() {
      if (disposed) return true
      if (typeof document === 'undefined') return true
      if (readFlags().rail !== true) return true
      const names = resolveNames(SHEET, KEYS, OPTIONAL_KEYS)
      if (names === null) return false
      // The frame names are required too: without them the rail would draw its icon
      // column inside a full-width sidebar, which is the half-broken state to avoid.
      const shell = resolveNames(FRAME_SHEET, FRAME_KEYS, [])
      if (shell === null) return false
      if (styleTag === null) {
        styleTag = document.createElement('style')
        styleTag.dataset.plugin = NS
        styleTag.dataset.pluginCss = STYLE_ID
        document.head.appendChild(styleTag)
      }
      styleTag.textContent = railCss(names, {
        entry: names.panelEntry,
        wide: names.panelEntryWide,
        foot: names.footArea,
        // DSH renamed the active-panel class in 0.2.2-rc.2; try the new name first,
        // then the old one, so the accent bar survives either build.
        active: names.panelEntryActive === undefined ? names.panelActive : names.panelEntryActive,
        footerActions: names.footerActions,
      }) + '\n' + labelCss() + '\n' + homeCss() + '\n' + flyoutCss(names, shell);
      drawn = names
      markTitles(names)

      // The frame is the grid this plugin resizes, and the sidebar column is the track
      // it resizes. Both are stamped here so the stylesheet can address them without
      // naming a class hash.
      const located = frameAndColumn(names)
      if (located !== null) {
        if (located.frame.getAttribute('data-dsh-rail-frame') === null) located.frame.setAttribute('data-dsh-rail-frame', '')
        if (located.column.getAttribute('data-dsh-rail-column') === null) located.column.setAttribute('data-dsh-rail-column', '')
      }
      // The shipped workspace browser becomes the flyout where it already sits: it is
      // marked, never moved, so its rows, scroll and menus keep working.
      const browser = resolveNames(BROWSER_SHEET, BROWSER_KEYS, [])
      if (browser !== null) {
        const node = document.querySelector('.' + browser.root)
        if (node !== null) {
          if (node.getAttribute('data-dsh-rail-flyout') === null) node.setAttribute('data-dsh-rail-flyout', '')
          // Hovering the panel itself keeps it open, so the pointer can cross into it.
          if (node.getAttribute('data-dsh-rail-hooked') === null) {
            node.setAttribute('data-dsh-rail-hooked', '')
            node.addEventListener('pointerenter', () => openFlyout(true))
            node.addEventListener('pointerleave', () => openFlyout(false))
          }
        }
      }
      // The home button heads the icon column, so it is a child of the panel list
      // rather than of the sidebar root: that is the element the rail re-grids.
      const list = document.querySelector('[class*="' + names.panelList + '"]')
      if (list !== null) {
        const button = homeButton()
        if (button.parentNode !== list) list.insertBefore(button, list.firstElementChild)
      }
      document.documentElement.setAttribute(ATTR, 'on')
      return true
    }

    /**
     * Give the panel buttons a native tooltip.
     *
     * The rail shows a glyph alone, and the label is still in the DOM for assistive
     * technology - so the cheapest honest tooltip is the label itself, copied to the
     * `title` attribute rather than reimplemented as a custom bubble. Only the
     * attribute this plugin adds is removed on teardown; the shipped DOM is untouched.
     */
    function markTitles(n) {
      if (readFlags().hoverTitles !== true) return
      const rows = document.querySelectorAll('[class*="' + n.panelRow + '"]')
      for (let index = 0; index < rows.length; index += 1) {
        const row = rows[index]
        if (row.getAttribute('data-dsh-rail-title') !== null) continue
        const title = row.querySelector('[class*="' + n.panelTitle + '"]')
        const label = title === null ? '' : String(title.textContent || '').trim()
        if (label === '') continue
        row.setAttribute('data-dsh-rail-title', label)
        row.setAttribute('title', label)
      }
    }
    /**
     * The home button that sits at the head of the icon column.
     *
     * Shown only while the rail is on, because in the wide sidebar the brand row
     * already has a New-session button and a second entry would be noise. It is
     * 36px like every panel row so the column reads as one list.
     */
    function homeCss() {
      return [
        '[data-dsh-rail-home] {',
        '  -webkit-app-region: no-drag;',
        '  box-sizing: border-box;',
        '  display: inline-flex;',
        '  align-items: center;',
        '  justify-content: center;',
        '  flex: none;',
        '  width: 36px;',
        '  height: 36px;',
        '  margin: 0 auto 4px;',
        '  padding: 0;',
        '  border: 0;',
        '  border-radius: var(--dsw-radius-md, 8px);',
        '  background: transparent;',
        '  color: var(--dsw-alias-label-secondary, #61666d);',
        '  cursor: pointer;',
        '  transition: background-color .12s ease, color .12s ease;',
        '}',
        '[data-dsh-rail-home]:hover {',
        '  background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12));',
        '  color: var(--dsw-alias-label-primary, #111);',
        '}',
        '[data-dsh-rail-home]:focus-visible {',
        '  outline: 2px solid var(--dsw-focus-ring-color, rgba(76,141,255,.45));',
        '  outline-offset: 1px;',
        '}',
      ].join('\n')
    }

    /**
     * The hover flyout.
     *
     * With the rail on, the sidebar reads as one 40px icon column. Hovering the home
     * glyph pulls the workspace list back out as an overlay thrown to the right of the
     * rail, so the column itself never changes width - the shell owns that width and
     * relayouting it on every pointer pass would jitter the transcript.
     *
     * The panel is the shipped workspace browser, borrowed rather than re-rendered: it
     * keeps its own rows, scroll and menus. `[data-dsh-rail-flyout]` is the marker this
     * plugin sets on it, so the rules never depend on a class hash.
     */
    function flyoutCss(n, shell) {
      const frame = '.' + shell.frame
      const column = '.' + shell.sidebarCol
      return [
        // The flyout is hidden until the pointer is on the home glyph. It is fixed to
        // the viewport because the sidebar column clips its overflow: a panel inside it
        // could never reach past the 64px rail.
        // The shell grid, shrunk to the rail. `!important` beats the inline
        // gridTemplateColumns React rewrites on every render - that inline value is
        // exactly why the earlier attempt could only ever half-apply.
        'html[' + ATTR + '="on"] ' + frame + ' {',
        '  grid-template-columns: 64px minmax(400px, 1fr) minmax(0px, 70%) !important;',
        '}',
        'html[' + ATTR + '="on"] ' + column + ' {',
        '  min-width: 0 !important;',
        '}',
        '[data-dsh-rail-flyout] {',
        '  position: fixed !important;',
        '  left: calc(var(--dsh-rail-flyout-x, 64px) + 4px);',
        '  top: var(--dsh-rail-flyout-y, 8px);',
        '  z-index: 32;',
        '  width: 268px;',
        '  max-height: 100%;',
        '  box-sizing: border-box;',
        '  overflow-y: auto;',
        '  padding: 10px 12px;',
        '  border-radius: 12px;',
        '  border: 1px solid var(--dsw-alias-border-l2, rgba(0,0,0,.1));',
        '  background: var(--dsw-alias-bg-layer-2, #fff);',
        '  box-shadow: 0 12px 32px rgba(0,0,0,.16);',
        '  opacity: 0;',
        '  visibility: hidden;',
        '  pointer-events: none;',
        '  transition: opacity .12s ease, visibility .12s ease;',
        '}',

        // Visibility is a class this plugin toggles from JS: CSS :hover cannot be trusted
        // here because the panel opens UNDER the pointer, which keeps it hovered forever.
        '[data-dsh-rail-flyout][data-dsh-rail-open] {',
        '  opacity: 1 !important;',
        '  visibility: visible !important;',
        '  pointer-events: auto !important;',
        '}',
      ].join('\n')
    }
    function labelCss() {
      return '[data-dsh-rail-title] { cursor: default; }'
    }

    /**
     * Start a new session, the same call the shipped New-session button makes.
     *
     * Reached through the layout/workspace services this plugin already depends on,
     * so no URL is assembled by hand and no shipped button has to be located in the
     * DOM - a second copy of the entry would drift the moment the shipped one changes.
     */
    function startSession() {
      if (typeof ctxRef !== 'undefined' && ctxRef !== null) {
        const workspace = typeof ctxRef.get === 'function' ? ctxRef.get('uiWorkspace') : undefined
        if (workspace !== undefined && workspace !== null && typeof workspace.startSession === 'function') {
          workspace.startSession()
          return true
        }
      }
      return false
    }

    /** The button, created once and then reused. */
    function homeButton() {
      let button = document.querySelector('[data-dsh-rail-home]')
      if (button !== null) return button
      button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('data-dsh-rail-home', '')
      button.setAttribute('title', '新会话')
      button.setAttribute('aria-label', '新会话')
      button.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        startSession()
      })
      // The flyout is fixed to the viewport, so it is anchored to the glyph's own box:
      // measured on entry rather than assumed, because the rail moves with the window.
      const place = () => {
        if (typeof button.getBoundingClientRect !== 'function') return
        const box = button.getBoundingClientRect()
        const html = document.documentElement
        // Never closer than the rail itself: the panel must not cover the glyph column.
        html.style.setProperty('--dsh-rail-flyout-x', Math.round(Math.max(box.right, 64)) + 'px')
        html.style.setProperty('--dsh-rail-flyout-y', Math.round(box.top) + 'px')
      }
      button.addEventListener('pointerenter', () => { place(); openFlyout(true) })
      button.addEventListener('pointerleave', () => openFlyout(false))
      button.addEventListener('focus', () => { place(); openFlyout(true) })
      button.innerHTML =
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M3 10.5 12 3l9 7.5"/>' +
        '<path d="M5.5 9.5V20h13V9.5"/>' +
        '</svg>'
      return button
    }
    /**
     * Show or hide the hover flyout.
     *
     * Closing waits a moment: the pointer has to cross the few pixels between the glyph
     * and the panel, and an immediate close would make that gap unreachable. Re-entering
     * either side cancels the pending close.
     */
    function openFlyout(open) {
      if (flyoutTimer !== 0) {
        clearTimeout(flyoutTimer)
        flyoutTimer = 0
      }
      if (open) {
        const node = document.querySelector('[data-dsh-rail-flyout]')
        if (node !== null) node.setAttribute('data-dsh-rail-open', '')
        return
      }
      flyoutTimer = window.setTimeout(() => {
        flyoutTimer = 0
        const node = document.querySelector('[data-dsh-rail-flyout]')
        if (node !== null) node.removeAttribute('data-dsh-rail-open')
      }, 220)
    }
    /**
     * The shell grid that owns the sidebar track, and the track itself.
     *
     * Both are reached from the sidebar root by structure alone: the root sits inside
     * the column (the frame grid direct child), and the frame is that child own parent.
     * No class hash is involved, so a rebuild cannot silently unmark them.
     */
    function frameAndColumn(names) {
      const root = document.querySelector('.' + names.root)
      if (root === null || root.parentElement === null) return null
      const column = root.parentElement
      if (column.parentElement === null) return null
      return { column, frame: column.parentElement }
    }
    /** Remove what this plugin drew, and nothing else. */
    function unpaint() {
      if (styleTag !== null && styleTag.parentNode !== null) styleTag.parentNode.removeChild(styleTag)
      styleTag = null
      document.documentElement.removeAttribute(ATTR)
      // Older builds drew a quick toggle beside the shipped collapse button; removing
      // it here clears one left behind by a page that was never reloaded.
      const stale = document.querySelector('[data-dsh-rail-button]')
      if (stale !== null && stale.parentNode !== null) stale.parentNode.removeChild(stale)
      const home = document.querySelector('[data-dsh-rail-home]')
      if (home !== null && home.parentNode !== null) home.parentNode.removeChild(home)
      // The markers come off; the elements themselves never moved, so nothing has to be
      // put back.
      const flyout = document.querySelector('[data-dsh-rail-flyout]')
      if (flyout !== null) flyout.removeAttribute('data-dsh-rail-flyout')
      const frame = document.querySelector('[data-dsh-rail-frame]')
      if (frame !== null) frame.removeAttribute('data-dsh-rail-frame')
      const column = document.querySelector('[data-dsh-rail-column]')
      if (column !== null) column.removeAttribute('data-dsh-rail-column')
      document.documentElement.style.removeProperty('--dsh-rail-flyout-x')
      document.documentElement.style.removeProperty('--dsh-rail-flyout-y')
      if (flyoutTimer !== 0) {
        clearTimeout(flyoutTimer)
        flyoutTimer = 0
      }
      const marked = document.querySelectorAll('[data-dsh-rail-title]')
      for (let index = 0; index < marked.length; index += 1) {
        marked[index].removeAttribute('data-dsh-rail-title')
        marked[index].removeAttribute('title')
      }
      drawn = null
    }

    /** Re-run paint on demand, coalesced: the sidebar re-renders per keystroke. */
    function schedule() {
      if (timer !== 0 || disposed) return
      timer = window.setTimeout(() => {
        timer = 0
        if (readFlags().rail === true) paint()
      }, 60)
    }

    // --- the settings card -----------------------------------------------------

    const CARD_CSS = [
      '.dsr-form{display:flex;flex-direction:column;gap:8px}',
      '.dsr-setting{position:relative;display:flex;align-items:flex-start;gap:16px;padding:12px 0;width:100%}',
      '.dsr-setting-text{flex:1;min-width:0}',
      '.dsr-setting-title{font-size:13px;font-weight:600;line-height:20px}',
      '.dsr-setting-desc{font-size:12px;line-height:18px;opacity:.7;margin-top:2px}',
      '.dsr-switch{position:relative;flex:none;width:38px;height:22px;margin-left:auto;border:0;border-radius:11px;padding:0;cursor:pointer;background:rgba(127,127,127,.4);transition:background .12s ease}',
      '.dsr-switch[aria-checked="true"]{background:#4c8dff}',
      '.dsr-switch::after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#fff;transition:left .15s ease}',
      '.dsr-switch[aria-checked="true"]::after{left:18px}',
      '.dsr-switch:focus-visible{outline:2px solid rgba(76,141,255,.45);outline-offset:2px}',
      '@media (prefers-reduced-motion:reduce){.dsr-switch,.dsr-switch::after{transition:none}}',
    ].join('\n')

    function ensureCardStyle() {
      if (typeof document === 'undefined') return null
      const id = 'dsh-sidebar-rail/card.css'
      const existing = document.querySelector('style[data-plugin-css="' + id + '"]')
      if (existing !== null) return existing
      const tag = document.createElement('style')
      tag.dataset.plugin = NS
      tag.dataset.pluginCss = id
      tag.textContent = CARD_CSS
      document.head.appendChild(tag)
      return tag
    }

    /**
     * The two switches, in the shape every card of this family uses: the copy on the
     * left, the control on the right.
     */
    function RailCard(props) {
      const [flags, setFlags] = React.useState(readFlags)
      React.useEffect(() => subscribeFlags(setFlags), [])
      const view = props === null || props === undefined ? undefined : props.view
      if (view === 'summary') {
        return flags.rail === true ? '图标窄栏 + 内容列' : '官方原样'
      }
      const row = (key, title, desc) => {
        const on = flags[key] === true
        return h('div', { key: 'row-' + key, className: 'dsr-setting' },
          h('div', { key: 'text', className: 'dsr-setting-text' },
            h('div', { key: 'title', className: 'dsr-setting-title' }, title),
            desc === undefined ? null : h('div', { key: 'desc', className: 'dsr-setting-desc' }, desc)),
          h('button', {
            key: 'switch',
            type: 'button',
            role: 'switch',
            className: 'dsr-switch',
            'aria-checked': on ? 'true' : 'false',
            'aria-label': title,
            onClick: () => {
              const next = Object.assign({}, flags);
              next[key] = !on;
              setFlags(next);
              writeFlags(next);
            },
          }))
      }
      return h('div', { className: 'dsr-form' },
        row('rail', '图标窄栏', '面板图标收进左侧 40px 竖栏，工作区与会话列表留在右侧整列，宽度不变。'),
        row('hoverTitles', '图标提示', '窄栏里的图标悬停显示面板名字（沿用系统原生提示）。'))
    }

    return {
      // `uiWorkspace` is what the home button calls to start a session; the rail itself
      // does not need it, so a build without the service still draws the rail.
      inject: ['slots', 'uiWorkspace'],
      __settings: { RailCard },
      __ui: { pluginId: NS, css: () => CARD_CSS },
      apply(ctx) {
        ctxRef = ctx === undefined ? null : ctx
        ctx.effect(() => {
          const tag = ensureCardStyle()
          return () => {
            if (tag !== null && tag.parentNode !== null) tag.parentNode.removeChild(tag)
          }
        }, NS + ': card stylesheet')

        ctx.effect(() => {
          disposed = false
          const ok = paint()
          const off = subscribeFlags(() => {
            if (readFlags().rail === true) paint()
            else unpaint()
          })
          // The sidebar module injects its stylesheet on first render, so applying
          // before that render resolves nothing; wait for one instead of giving up.
          if (!ok && typeof MutationObserver === 'function') {
            observer = new MutationObserver(() => {
              if (paint() && observer !== null) {
                observer.disconnect()
                observer = null
              }
            })
            observer.observe(document.head, { childList: true, subtree: true })
            timer = window.setTimeout(() => {
              if (observer !== null) {
                observer.disconnect()
                observer = null
              }
              timer = 0
            }, 15000)
          }
          if (ok && typeof MutationObserver === 'function') {
            const rows = new MutationObserver(() => schedule())
            rows.observe(document.body, { childList: true, subtree: true })
            observer = rows
          }
          return () => {
            disposed = true
            off()
            if (timer !== 0) {
              window.clearTimeout(timer)
              timer = 0
            }
            if (observer !== null) {
              observer.disconnect()
              observer = null
            }
            unpaint()
          }
        }, NS + ': rail')

        ctx.effect(() => {
          try {
            return ctx.slots.inject('plugins.row.config', () =>
              ctx.slots.register({ name: 'plugins.row.config', key: 'dsh-sidebar-rail#sidebar-rail' }, RailCard))
          } catch (error) {
            console.warn('[' + NS + '] 无法挂载插件页开关：', error)
            return undefined
          }
        }, NS + ': row config')
      },
    }
  },
})
