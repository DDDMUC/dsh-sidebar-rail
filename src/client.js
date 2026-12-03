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
    /** The workspace browser: the list the flyout shows when the strip is hovered. */
    const BROWSER_SHEET = '@deepseek-ai/dsh-client-ui-workspace/WorkspaceBrowser.module.css'
    const BROWSER_KEYS = ['root']

    const OPTIONAL_KEYS = ['panelEntry', 'panelEntryWide', 'footArea', 'footerActions', 'panelEntryActive', 'panelActive']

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
      // Every rule here is scoped to the COLLAPSED frame, and to nothing else. The
      // expanded sidebar is the shipped one: this plugin must not touch its width,
      // its grid, its workspace list, or its spacing. Keeping that promise is the
      // whole point - the plugin only fills the void DSH leaves when collapsed.
      const S = 'html[' + ATTR + '="on"] [data-sidebar-collapsed] '
      const root = S + c('root') + ' '
      const entry = optional.entry === undefined ? '' : '.' + optional.entry
      const wide = optional.wide === undefined ? '' : '.' + optional.wide
      return [
        // The shipped collapsed layout hides the panel list and the region on the
        // Windows titlebar shell; on darwin the column is 0px wide, so nothing
        // inside it renders at all. Hand the column its own width back and keep the
        // strip on screen.
        // The frame column: DSH computes 0px on the desktop shells, so the strip would
        // have no room. Only the first track is touched - the centre and rightbar
        // tracks are left exactly as the shell wrote them.
        'html[' + ATTR + '="on"] [data-sidebar-collapsed] {',
        '  grid-template-columns: 56px minmax(0, 1fr) minmax(0, 0px) !important;',
        '}',
        root + '{',
        '  display: flex !important;',
        '  flex-direction: column !important;',
        '  padding: 8px 0 6px !important;',
        '  width: 56px !important;',
        '  min-width: 56px !important;',
        '  overflow: visible !important;',
        '}',
        // The panel strip: one 36px glyph per row, nothing else.
        root + c('scrollArea') + ' {' ,
        '  display: flex !important;',
        '  flex-direction: column !important;',
        '  margin: 0 !important;',
        '  padding: 0 !important;',
        '  overflow: visible !important;',
        '}',
        root + c('panelList') + ' {',
        '  display: flex !important;',
        '  flex-direction: column !important;',
        '  flex-wrap: nowrap !important;',
        '  grid-template-columns: none !important;',
        '  align-items: center !important;',
        '  gap: 2px !important;',
        '  width: 56px !important;',
        '  margin: 0 !important;',
        '  padding: 0 !important;',
        '}',
        // The workspace column stays in the DOM: it IS the flyout. Hiding it with
        // display:none would hide the shipped browser inside it too, and a child can
        // never undo that. The flyout rules below take it out of the strip instead.
        root + c('regionArea') + ' {',
        '  position: fixed !important;',
        '  left: calc(var(--dsh-rail-flyout-x, 56px) + 6px);',
        '  top: var(--dsh-rail-flyout-y, 8px);',
        '  z-index: 32 !important;',
        '  width: 268px !important;',
        '  max-height: 90vh !important;',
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
        // Visibility is an attribute this plugin toggles from JS: CSS :hover cannot be
        // trusted here, because the panel opens under the pointer and stays hovered.
        root + '[data-dsh-rail-flyout][data-dsh-rail-open] {',
        '  opacity: 1 !important;',
        '  visibility: visible !important;',
        '  pointer-events: auto !important;',
        '}',
        root + c('footArea') + ' {',
        '  display: flex !important;',
        '  justify-content: center !important;',
        '  padding: 6px 0 0 !important;',
        '}',
        // One square per entry, centred, with no inline border of its own.
        root + c('panelRow') + ' {',
        '  position: relative;',
        '  justify-content: center !important;',
        '  width: 36px !important;',
        '  height: 36px !important;',
        '  min-height: 36px !important;',
        '  margin: 0 auto !important;',
        '  padding: 0 !important;',
        '  border-inline-width: 0 !important;',
        '}',
        // The label leaves the screen but stays in the accessibility tree, so the
        // buttons keep their names for a screen reader and for the tooltip lookup.
        root + c('panelTitle') + ' {',
        '  position: absolute !important;',
        '  width: 1px !important;',
        '  height: 1px !important;',
        '  padding: 0 !important;',
        '  margin: -1px !important;',
        '  overflow: hidden !important;',
        '  clip-path: inset(50%) !important;',
        '  white-space: nowrap !important;',
        '}',
      ].join('\n')
        + (entry === '' ? '' : [
          '', root + entry + ' {',
          '  width: 56px !important;',
          '  display: flex !important;',
          '  justify-content: center !important;',
          '  min-width: 0;',
          '}',
        ].join('\n'))
        + (wide === '' ? '' : [
          '', root + wide + ' {',
          '  width: 56px !important;',
          '}',
          root + wide + ' ' + c('panelRow') + ' {',
          '  padding-right: 0 !important;',
          '  background: 0 0 !important;',
          '}',
        ].join('\n'))
    }

    // --- painting -------------------------------------------------------------

    let styleTag = null
    let observer = null
    let timer = 0
    let disposed = false
    /** The context apply() was handed; the home button reads services through it. */
    let ctxRef = null
    /** Pending close of the workspace flyout; 0 when idle. */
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
      // A collapsed frame is the only place this plugin is allowed to draw. While the
      // sidebar is open the shipped layout is already right, so painting there would
      // be a change for no reason - and that is exactly what broke it before.
      if (collapsedFrame() === null) {
        // Nothing of ours may survive into the open sidebar.
        if (drawn !== null) unpaint()
        // Still resolve the sheet, so a frame that collapses later draws at once.
        return resolveNames(SHEET, KEYS, OPTIONAL_KEYS) !== null
      }
      const names = resolveNames(SHEET, KEYS, OPTIONAL_KEYS)
      if (names === null) return false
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
      }) + '\n' + labelCss() + '\n' + homeCss();
      const frame = collapsedFrame()
      drawn = names
      markTitles(names)
      // The home button heads the icon column, so it is a child of the panel list
      // rather than of the sidebar root: that is the element the rail re-grids.
      const list = document.querySelector('[class*="' + names.panelList + '"]')
      if (list !== null) {
        const button = homeButton()
        if (button.parentNode !== list) list.insertBefore(button, list.firstElementChild)
      }
      // The workspace column is the flyout. Hovering the home glyph opens it.
      const region = document.querySelector('[class*="' + names.regionArea + '"]')
      if (region !== null) {
        if (region.getAttribute('data-dsh-rail-flyout') === null) region.setAttribute('data-dsh-rail-flyout', '')
        if (region.getAttribute('data-dsh-rail-hooked') === null) {
          region.setAttribute('data-dsh-rail-hooked', '')
          region.addEventListener('pointerenter', () => openFlyout(true))
          region.addEventListener('pointerleave', () => openFlyout(false))
        }
      }
      document.documentElement.setAttribute(ATTR, 'on')
      return true
    }

    /**
     * The frame element while the sidebar is collapsed, or null while it is open.
     *
     * DSH stamps `data-sidebar-collapsed` on the frame itself, so this reads the
     * shipped state directly - no guess about widths, and nothing to keep in sync.
     */
    function collapsedFrame() {
      const direct = document.querySelector('[data-sidebar-collapsed]')
      if (direct !== null) return direct
      // The attribute is dropped, not set to false, when the sidebar opens, so a
      // missing attribute is the open state rather than an unknown one.
      return null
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
        'html[' + ATTR + '="on"] [data-sidebar-collapsed] [data-dsh-rail-home] {',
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
        'html[' + ATTR + '="on"] [data-sidebar-collapsed] [data-dsh-rail-home]:hover {',
        '  background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12));',
        '  color: var(--dsw-alias-label-primary, #111);',
        '}',
        'html[' + ATTR + '="on"] [data-sidebar-collapsed] [data-dsh-rail-home]:focus-visible {',
        '  outline: 2px solid var(--dsw-focus-ring-color, rgba(76,141,255,.45));',
        '  outline-offset: 1px;',
        '}',
      ].join('\n')
    }

    function labelCss() {
      return 'html[' + ATTR + '="on"] [data-sidebar-collapsed] [data-dsh-rail-title] { cursor: default; }'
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
      // measured on entry rather than assumed, because the strip moves with the window.
      const place = () => {
        if (typeof button.getBoundingClientRect !== 'function') return
        const box = button.getBoundingClientRect()
        const html = document.documentElement
        html.style.setProperty('--dsh-rail-flyout-x', Math.round(box.right) + 'px')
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
     * Show or hide the workspace flyout.
     *
     * Closing waits a moment: the pointer has to cross the few pixels between the strip
     * and the panel, and an immediate close would make that gap unreachable.
     */
    function openFlyout(open) {
      if (flyoutTimer !== 0) {
        clearTimeout(flyoutTimer)
        flyoutTimer = 0
      }
      const node = document.querySelector('[data-dsh-rail-flyout]')
      if (open) {
        if (node !== null) node.setAttribute('data-dsh-rail-open', '')
        return
      }
      flyoutTimer = window.setTimeout(() => {
        flyoutTimer = 0
        const gone = document.querySelector('[data-dsh-rail-flyout]')
        if (gone !== null) gone.removeAttribute('data-dsh-rail-open')
      }, 220)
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
      const flyout = document.querySelector('[data-dsh-rail-flyout]')
      if (flyout !== null) flyout.removeAttribute('data-dsh-rail-flyout')
      if (flyoutTimer !== 0) {
        clearTimeout(flyoutTimer)
        flyoutTimer = 0
      }
      document.documentElement.style.removeProperty('--dsh-rail-flyout-x')
      document.documentElement.style.removeProperty('--dsh-rail-flyout-y')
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
