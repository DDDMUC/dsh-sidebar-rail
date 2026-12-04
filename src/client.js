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
        // The shipped collapsed padding, kept intact: its 10px inline padding is what
        // lines the top two glyphs up with the rest of the strip.
        '  padding: 18px 10px 6px !important;',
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
        // The shipped rhythm. 2px here made the strip crowd together towards the bottom.
        '  gap: 12px !important;',
        // Full width of the padded column, not a hard 56px: the root carries the
        // shipped 10px inline padding, so a 56px child overflows it and pushes the
        // glyphs 10px to the right.
        '  width: 100% !important;',
        '  box-sizing: border-box !important;',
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
  /** True while the open sidebar exists only because the house was hovered. */
  let hoverExpanded = false
  /** Timer that collapses it again once the pointer leaves. */
  let hoverTimer = 0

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
      // Two states may carry this plugin's stylesheet: the collapsed strip, and a
      // sidebar that is open only because the house was hovered. Anything else is a
      // sidebar the user opened themselves, and that one must stay byte-identical to
      // a DSH without this plugin - which is why it is torn down rather than left.
      const collapsed = collapsedFrame() !== null
      const rootEl = document.documentElement
      const hovered = typeof rootEl.getAttribute === 'function' && rootEl.getAttribute('data-dsh-rail-hovered') === 'on'
      if (!collapsed && !hovered) {
        // Nothing of ours may survive into a user-opened sidebar.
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
      }) + '\n' + labelCss() + '\n' + hoverFloatCss();
      const frame = collapsedFrame()
      drawn = names
      markTitles(names)
      // No glyph of this plugin's own lives in the strip: the whale already sits at its
      // head and does the job, so it carries the hover-and-pin behaviour instead.
      const brand = document.querySelector('[class*="' + names.root + '"] [class*="logoRow"] button')
      if (brand !== null) hookHoverExpand(brand)
      // The open sidebar is what renders the workspace list, so leaving it is what has
      // to collapse it again. Hooked once: paint() runs on every layout change.
      // A test harness may stub a partial document; the rail still draws there, it just
      // has no pointer tracking to offer.
      const doc = document.documentElement
      if (typeof doc.getAttribute === 'function' && doc.getAttribute('data-dsh-rail-hover') === null) {
        doc.setAttribute('data-dsh-rail-hover', '')
        document.addEventListener('pointermove', onPointerMoveTrack, { passive: true })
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

    function labelCss() {
      return 'html[' + ATTR + '="on"] [data-sidebar-collapsed] [data-dsh-rail-title] { cursor: default; }'
    }

    /**
     * Float a hover-opened sidebar over the content instead of beside it.
     *
     * Expanding through the layout service is what makes DSH build the workspace
     * list, but a normal expansion takes layout space and shoves the conversation
     * sideways - jarring for something that opened under the pointer. Taking the
     * column out of flow keeps the content still and reads like a flyout.
     */
    function hoverFloatCss() {
      const open = 'html[' + ATTR + '="on"][data-dsh-rail-hovered="on"]'
      return [
        // The frame carries the grid inline, so the track has to be retaken here.
        // Zeroing the first track is what stops a hover-opened sidebar from shoving
        // the conversation sideways; the column itself is lifted out of flow below.
        open + ' [class*="_frame"] {',
        '  grid-template-columns: 0px minmax(0, 1fr) minmax(0, 0px) !important;',
        '}',
        // The column becomes an overlay: fixed, full height, above the content.
        open + ' [class*="_sidebarCol"] {',
        '  position: fixed !important;',
        '  top: 0 !important;',
        '  left: 0 !important;',
        '  bottom: 0 !important;',
        '  width: 280px !important;',
        '  z-index: 60 !important;',
        '  box-shadow: 0 8px 32px rgba(0,0,0,.18) !important;',
        '}',
      ].join('\n')
    }


    /**
     * Expand the sidebar through the layout service the shell itself uses.
     *
     * The rail cannot render a workspace list on its own: collapsed, the shipped
     * browser is parked in rail mode and simply does not build those nodes. Expanding
     * the real sidebar is what makes DSH render the list, and CSS then floats the
     * expanded column over the content instead of letting it take layout space.
     */
    function setSidebarExpanded(expanded) {
      const layout = ctxRef !== null && typeof ctxRef.get === 'function' ? ctxRef.get('layout') : undefined
      if (layout === undefined || layout === null) return false
      // The marker is what CSS keys the float on: a sidebar the user opened from the
      // shipped button keeps its normal place in the layout.
      if (expanded) document.documentElement.setAttribute('data-dsh-rail-hovered', 'on')
      else document.documentElement.removeAttribute('data-dsh-rail-hovered')
      const action = expanded ? 'expandSidebar' : 'collapseSidebar'
      if (typeof layout[action] === 'function') {
        layout[action]()
        return true
      }
      if (typeof layout.toggleSidebar === 'function') {
        layout.toggleSidebar()
        return true
      }
      return false
    }

    /**
     * Make one rail glyph open the sidebar on hover.
     *
     * Two glyphs offer this now - the shipped whale and the home button - and both
     * have to behave the same way, so the behaviour lives in one place: the hover
     * flag, the expand call and the float marker all come from setSidebarExpanded.
     */
    function hookHoverExpand(button) {
      if (button.getAttribute('data-dsh-rail-hover') !== null) return
      button.setAttribute('data-dsh-rail-hover', '')
      const open = () => {
        if (hoverTimer !== 0) { clearTimeout(hoverTimer); hoverTimer = 0 }
        if (collapsedFrame() === null) return
        hoverExpanded = setSidebarExpanded(true)
      }
      button.addEventListener('pointerenter', open)
      button.addEventListener('focus', open)
      // A click while the sidebar is only up for the hover pins it: the float marker is
      // dropped and the column goes back into flow, so this becomes the ordinary
      // expansion DSH would have made. Captured, because the shipped handler is a React
      // listener on an ancestor and would otherwise toggle the column shut first.
      button.addEventListener('click', (event) => {
        if (!hoverExpanded) return
        event.preventDefault()
        event.stopPropagation()
        hoverExpanded = false
        if (hoverTimer !== 0) { clearTimeout(hoverTimer); hoverTimer = 0 }
        document.documentElement.removeAttribute('data-dsh-rail-hovered')
      }, true)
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

    /**
     * Keep the hover-opened sidebar up while the pointer stays inside it.
     *
     * The strip and the floated panel are two boxes with a few pixels between them,
     * so the decision is made from coordinates rather than from per-element leave
     * events: those fire on the crossing and would shut the panel before the
     * pointer arrived.
     */
    function onPointerMoveTrack(event) {
      if (!hoverExpanded) return
      const column = document.querySelector('[class*="_sidebarCol"]')
      for (const box of [column]) {
        if (box === null) continue
        const rect = box.getBoundingClientRect()
        if (rect.width === 0 && rect.height === 0) continue
        if (event.clientX >= rect.left && event.clientX <= rect.right &&
            event.clientY >= rect.top && event.clientY <= rect.bottom) {
          if (hoverTimer !== 0) { clearTimeout(hoverTimer); hoverTimer = 0 }
          return
        }
      }
      scheduleHoverCollapse()
    }

    /**
     * Collapse the sidebar again, but only when this plugin opened it.
     *
     * A sidebar the user opened from the shipped button is theirs to close: the
     * hover flag is the only thing that distinguishes the two, which is why it is
     * cleared whenever the user takes over.
     */
    function scheduleHoverCollapse() {
      if (!hoverExpanded) return
      if (hoverTimer !== 0) { clearTimeout(hoverTimer); hoverTimer = 0 }
      // The pointer has to cross the strip into the panel, so closing is delayed.
      hoverTimer = window.setTimeout(() => {
        hoverTimer = 0
        if (pointerInSidebar()) return
        hoverExpanded = false
        setSidebarExpanded(false)
      }, 240)
    }

    /** Whether the pointer is over the strip or the floated panel. */
    function pointerInSidebar() {
      const nodes = [
        document.querySelector('[data-sidebar-collapsed]'),
      ]
      for (const node of nodes) {
        if (node === null) continue
        if (typeof node.matches !== 'function') continue
        try {
          if (node.matches(':hover')) return true
        } catch (error) {
          // Older engines may refuse the selector; treat it as not hovered.
        }
      }
      return false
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
      inject: ['slots', 'uiWorkspace', 'layout'],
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
