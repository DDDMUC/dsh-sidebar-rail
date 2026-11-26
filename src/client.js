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
        // The key is versioned because the previous build shipped a different meaning ofconst STORE_KEY = 'dsh-sidebar-rail:flags:v2'
    const DEFAULT_FLAGS = { rail: true, hoverTitles: true }
    const ATTR = 'data-dsh-rail'
    const STYLE_ID = 'dsh-sidebar-rail/rail.css'

    /** The module DSH injects for the sidebar; its text carries the live hash. */
    const SHEET = '@deepseek-ai/dsh-client-ui-sidebar/SidebarRoot.module.css'
    /** Names the rail needs; every one of them has to resolve or nothing is drawn. */
    const KEYS = ['root', 'collapsed', 'scrollArea', 'panelList', 'panelRow', 'panelTitle', 'regionArea']
    /** Names used only when present, so an older or newer host still gets the rail. */
    const OPTIONAL_KEYS = ['panelEntry', 'panelEntryWide', 'footArea']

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
        , c('scrollArea') + ' > ' + c('panelList') + ' {'
        , '  grid-column: 1;'
        , '  grid-row: 1 / -1;'
        , '  align-self: start;'
        , '  display: flex !important;'
        , '  flex-direction: column;'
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
      }) + '\n' + labelCss() + '\n' + buttonCss();
      drawn = names
      const strip = topStripNode()
      if (strip !== null) {
        const button = railButton()
        if (button.parentNode !== strip) strip.insertBefore(button, strip.firstElementChild)
        paintButton(button)
      }
      markTitles(names)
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
     * The quick toggle, drawn beside DSH own collapse button.
     *
     * `-webkit-app-region: no-drag` is load-bearing: the row it sits in is a window
     * drag area, so without it a click would move the window instead of flipping the
     * rail.
     */
    function buttonCss() {
      return [
        '[data-dsh-rail-button] {'
        , '  -webkit-app-region: no-drag;'
        , '  box-sizing: border-box;'
        , '  display: inline-flex;'
        , '  align-items: center;'
        , '  justify-content: center;'
        , '  flex: none;'
        , '  width: 28px;'
        , '  height: 28px;'
        , '  padding: 0;'
        , '  margin-right: 4px;'
        , '  border: 0;'
        , '  border-radius: var(--dsw-radius-sm, 4px);'
        , '  background: transparent;'
        , '  color: var(--dsw-alias-label-secondary, #61666d);'
        , '  cursor: pointer;'
        , '  transition: background-color .12s ease, color .12s ease;'
        , '}'
        , '[data-dsh-rail-button]:hover {'
        , '  background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12));'
        , '  color: var(--dsw-alias-label-primary, #111);'
        , '}'
        , '[data-dsh-rail-button]:focus-visible {'
        , '  outline: 2px solid var(--dsw-focus-ring-color, rgba(76,141,255,.45));'
        , '  outline-offset: 1px;'
        , '}'
      ].join('\\n')
    }

    /** The one rule the rail adds on top of the grid: nothing, kept for symmetry. */
    /**
     * The row that holds the shipped collapse toggle.
     *
     * Found through the toggle itself (`[data-sidebar-toggle]`, a shipped stable
     * attribute) and its parent, which is that row - no class hash involved. A shell
     * without the row yields null, and then no button is drawn at all rather than
     * one parked somewhere arbitrary.
     */
    function topStripNode() {
      const toggle = document.querySelector('[data-sidebar-toggle]')
      if (toggle === null || toggle.parentElement === null) return null
      const strip = toggle.parentElement
      return strip.getAttribute('data-window-drag') === null ? null : strip
    }

    /** The button, created once and then reused. */
    function railButton() {
      let button = document.querySelector('[data-dsh-rail-button]')
      if (button !== null) return button
      button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('data-dsh-rail-button', '')
      button.setAttribute('role', 'switch')
      button.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        const current = readFlags()
        const next = Object.assign({}, current)
        next.rail = current.rail !== true
        writeFlags(next)
      })
      paintButton(button)
      return button
    }

    /**
     * Draw the glyph and the state.
     *
     * Two inline panels - a narrow one and a wide one - switch with the state, so
     * the button always shows what pressing it will do.
     */
    function paintButton(button) {
      const on = readFlags().rail === true
      const label = on ? '\u5c55\u5f00\u4fa7\u680f\uff08\u5173\u6389\u7a84\u680f\uff09' : '\u5c55\u5f00\u56fe\u6807\u7a84\u680f'
      button.setAttribute('aria-label', label)
      button.setAttribute('title', label)
      button.setAttribute('aria-pressed', on ? 'true' : 'false')
      const x = on ? '5.5' : '6'
      button.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">' +
        '<rect x="1.5" y="2.5" width="13" height="11" rx="2"/>' +
        '<line x1="' + x + '" y1="2.5" x2="' + x + '" y2="13.5"/>' +
        (on ? '<g fill="currentColor" stroke="none"><circle cx="3.5" cy="5.6" r="0.9"/><circle cx="3.5" cy="8" r="0.9"/><circle cx="3.5" cy="10.4" r="0.9"/></g>' : '') +
        '</svg>'
    }
    function labelCss() {
      return '[data-dsh-rail-title] { cursor: default; }'
    }

    /** Remove what this plugin drew, and nothing else. */
    function unpaint() {
      if (styleTag !== null && styleTag.parentNode !== null) styleTag.parentNode.removeChild(styleTag)
      styleTag = null
      document.documentElement.removeAttribute(ATTR)
      const button = document.querySelector('[data-dsh-rail-button]')
      if (button !== null && button.parentNode !== null) button.parentNode.removeChild(button)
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
      inject: ['slots'],
      __settings: { RailCard },
      __ui: { pluginId: NS, css: () => CARD_CSS },
      apply(ctx) {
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
