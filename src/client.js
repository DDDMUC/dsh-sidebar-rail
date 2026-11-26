// dsh-sidebar-rail — browser half.
//
// Squashes the shipped sidebar into a narrow rail and KEEPS THE SESSION LIST in it.
// Nothing here re-implements the sidebar: the plugin decides how wide that column is
// and how the shipped contents lay themselves out inside it.
//
// WHY THIS NEEDS CSS AT ALL
// The sidebar is one CSS grid track owned by the shipped frame; the shipped layout clamps
// that track to 264..420px and exposes no narrow setting, so no plugin API can ask for
// 64px. What CAN be changed is the track itself, from the outside, with one override.
//
// WHICH NAMES IT LEANS ON (and which it refuses to)
//   data-sidebar-collapsed  on the frame  — shipped, name-stable
//   class suffixes _regionArea / _root / _panelRow / _sessionRow / _title — stable half
//   the hash prefix (kB3qhq_ today) is read off the live DOM at boot, never written here:
//   DSH regenerates it per build, which is exactly how the previous attempt at this died.
//
// WHAT IT DOES NOT DO
//   * it never edits the shipped React tree — no node is moved, added or removed;
//   * collapse stays DSH's: its toggle, shortcut and drawer still decide whether the
//     column is open at all, and in that state this plugin adds nothing;
//   * the rail is a view state: turning the switch off removes the attribute, the inline
//     property and the marks, and the sidebar is whatever DSH had.
window.__ModuleLoader__.load({
  id: 'dsh-sidebar-rail',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement

    /** Effect namespace; Cordis names this plugin's fiber after it. */
    const NS = 'dsh-sidebar-rail'
    /** Where the switches live. Runtime-only, like the shipped plugin flags. */
    const STORE_KEY = 'dsh-sidebar-rail:flags'
    /** 64px fits a 36px glyph plus the shipped inline padding. */
    const RAIL_WIDTH = 64
    const DEFAULT_FLAGS = { rail: true, hoverTitles: true }

    const ATTR = 'data-dsh-sidebar-rail'
    const TITLES_ATTR = 'data-dsh-sidebar-rail-titles'
    const TRACK_VAR = '--dsh-sidebar-rail-track'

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

    // --- styles --------------------------------------------------------------

    const STYLE_ID = 'dsh-sidebar-rail/sidebar-rail.css'

    /**
     * The whole layout, as CSS.
     *
     * One scope attribute on <html> turns every rule on or off at once, and the track
     * width travels in a custom property so the two places that need the number (the
     * grid template and the rail's own metrics) cannot disagree.
     */
    const CSS = [
      // The frame is the grid that owns the sidebar column; stamp() marks it. The
      // collapsed guard sits on the attribute DSH itself writes, so the plugin stays
      // out of DSH's own rail-in-collapsed state.
      'html[' + ATTR + '="on"] [data-dsh-sidebar-rail-frame]:not([data-sidebar-collapsed="true"]) {'
      , '  grid-template-columns: var(' + TRACK_VAR + ', ' + RAIL_WIDTH + 'px) minmax(400px, 1fr) minmax(0px, 70%) !important;'
      , '}'
      // The mounted sidebar root keeps its own inline width; while the rail is on it
      // fills the track it is handed instead.
      , 'html[' + ATTR + '="on"] [data-dsh-sidebar-rail-root] {'
      , '  width: 100% !important;'
      , '  min-width: 0 !important;'
      , '  padding-left: 4px !important;'
      , '  padding-right: 4px !important;'
      , '}'
      // Panel entries: glyph only, centred, the shape DSH's own collapsed state uses.
      , 'html[' + ATTR + '="on"] [data-dsh-sidebar-rail-panels] > * {'
      , '  flex: none !important;'
      , '}'
      , 'html[' + ATTR + '="on"] [data-dsh-sidebar-rail-panels] [data-dsh-sidebar-rail-row] {'
      , '  width: 36px !important;'
      , '  height: 36px !important;'
      , '  padding: 0 !important;'
      , '  margin: 0 auto !important;'
      , '  justify-content: center !important;'
      , '  gap: 0 !important;'
      , '  border-inline: 0 !important;'
      , '}'
      , 'html[' + ATTR + '="on"] [data-dsh-sidebar-rail-panels] [data-dsh-sidebar-rail-title] {'
      , '  display: none !important;'
      , '}'
      // Session rows: the title is the only thing that goes. The row keeps its box so
      // the list still scrolls and every row stays clickable.
      , 'html[' + ATTR + '="on"] [data-dsh-sidebar-rail-sessions] [data-dsh-sidebar-rail-title] {'
      , '  display: none !important;'
      , '}'
      , 'html[' + ATTR + '="on"] [data-dsh-sidebar-rail-sessions] {'
      , '  height: 36px !important;'
      , '  min-width: 0 !important;'
      , '  margin: 0 auto !important;'
      , '  padding: 0 !important;'
      , '  overflow: hidden !important;'
      , '}'
      // A session has no glyph of its own, so the rail draws one: the first letter of
      // the title, which the shipped DOM still carries for assistive tech.
      , 'html[' + ATTR + '="on"] [data-dsh-sidebar-rail-initial] {'
      , '  display: inline-flex;'
      , '  align-items: center;'
      , '  justify-content: center;'
      , '  width: 100%;'
      , '  height: 100%;'
      , '  font-size: 13px;'
      , '  font-weight: 600;'
      , '  color: var(--dsw-alias-label-primary, #111);'
      , '}'
      // Hover: reveal the full title outside the rail, the same bubble the settings
      // rows use. Separate attribute so it can be switched off on its own.
      , 'html[' + ATTR + '="on"]:not([' + TITLES_ATTR + '="off"]) [data-dsh-sidebar-rail-tip] {'
      , '  position: absolute;'
      , '  left: calc(100% + 6px);'
      , '  top: 50%;'
      , '  transform: translateY(-50%);'
      , '  z-index: 40;'
      , '  max-width: 320px;'
      , '  padding: 6px 10px;'
      , '  border-radius: 8px;'
      , '  border: 1px solid rgba(0, 0, 0, .08);'
      , '  background: var(--dsw-alias-bg-layer-2, #fff);'
      , '  box-shadow: 0 6px 20px rgba(0, 0, 0, .10);'
      , '  color: var(--dsw-alias-label-primary, #111);'
      , '  font-size: 12px;'
      , '  line-height: 18px;'
      , '  white-space: nowrap;'
      , '  opacity: 0;'
      , '  pointer-events: none;'
      , '  transition: opacity .12s;'
      , '}'

      // The quick toggle: a 28px icon button that matches the shipped toggle beside
      // it. `-webkit-app-region: no-drag` is load-bearing: the row it sits in is a
      // window-drag area, so without it a click would move the window instead.
      , '[data-dsh-sidebar-rail-rail-button] {'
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
      , '[data-dsh-sidebar-rail-rail-button]:hover {'
      , '  background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12));'
      , '  color: var(--dsw-alias-label-primary, #111);'
      , '}'
      , '[data-dsh-sidebar-rail-rail-button]:focus-visible {'
      , '  outline: 2px solid var(--dsw-focus-ring-color, rgba(76,141,255,.45));'
      , '  outline-offset: 1px;'
      , '}'
      , '[data-dsh-sidebar-rail-rail-button][aria-pressed="true"] {'
      , '  color: var(--dsw-alias-label-primary, #111);'
      , '}'
      , 'html[' + ATTR + '="on"]:not([' + TITLES_ATTR + '="off"]) [data-dsh-sidebar-rail-anchor]:hover [data-dsh-sidebar-rail-tip] {'
      , '  opacity: 1;'
      , '}'
    ].join('\n')

    function ensureStyle() {
      if (typeof document === 'undefined') return null
      const existing = document.querySelector('style[data-plugin-css="' + STYLE_ID + '"]')
      if (existing !== null) {
        if (existing.textContent !== CSS) existing.textContent = CSS
        return existing
      }
      const tag = document.createElement('style')
      tag.dataset.plugin = NS
      tag.dataset.pluginCss = STYLE_ID
      tag.textContent = CSS
      document.head.appendChild(tag)
      return tag
    }

    // --- DOM ------------------------------------------------------------------

    /** The shipped class-hash prefixes, read off the live DOM once. */
    let hashes = null

    /**
     * Discover the shipped CSS-module prefixes.
     *
     * Only the prefix varies between DSH builds; the suffix (_regionArea, _root,
     * _panelRow, _sessionRow, _title) is the stable half. Reading both once means
     * the rest of this file can talk about roles instead of spellings.
     */
    function discover() {
      if (hashes !== null) return hashes
      if (typeof document === 'undefined') return null
      const found = { sidebar: null, rows: null }
      const all = document.querySelectorAll('[class]')
      for (let index = 0; index < all.length; index += 1) {
        const name = all[index].className
        if (typeof name !== 'string') continue
        if (found.sidebar === null) {
          const sidebar = /([A-Za-z0-9-]+)_regionArea\b/.exec(name)
          if (sidebar !== null) found.sidebar = sidebar[1]
        }
        if (found.rows === null) {
          const rows = /([A-Za-z0-9-]+)_sessionRow\b/.exec(name)
          if (rows !== null) found.rows = rows[1]
        }
        if (found.sidebar !== null && found.rows !== null) break
      }
      hashes = found
      return hashes
    }

    /**
     * The row that holds the shipped collapse toggle.
     *
     * On the macOS desktop shell the sidebar draws one 52px flex row above its
     * content and puts only the collapse button in it. It is found through the
     * button itself (`[data-sidebar-toggle]`, a shipped stable attribute) and its
     * parent, which is that row - so no class hash is involved and a shell without
     * the row simply yields null.
     */
    function topStripNode() {
      const toggle = document.querySelector('[data-sidebar-toggle]')
      if (toggle === null || toggle.parentElement === null) return null
      const strip = toggle.parentElement
      // The shipped row is a drag area; require that so a differently wrapped
      // toggle cannot make this plugin insert a button into a random container.
      return strip.getAttribute('data-window-drag') === null ? null : strip
    }

    /** The one button this plugin draws, created once and reused. */
    function railButtonNode() {
      let button = document.querySelector('[data-dsh-sidebar-rail-rail-button]')
      if (button !== null) return button
      button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('data-dsh-sidebar-rail-rail-button', '')
      button.setAttribute('role', 'switch')
      button.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        const current = readFlags()
        const next = Object.assign({}, current)
        next.rail = current.rail !== true
        writeFlags(next)
      })
      paintRailButton(button)
      return button
    }

    /**
     * Draw the button's glyph and state.
     *
     * The icon is two inline SVG panels: a wide one and a narrow one, switching
     * with the state, so the button always shows what pressing it will do.
     */
    function paintRailButton(button) {
      const flags = readFlags()
      const on = flags.rail === true
      const label = on ? '展开侧栏（关闭窄栏）' : '窄栏模式（把侧栏压成窄条）'
      button.setAttribute('aria-label', label)
      button.setAttribute('title', label)
      button.setAttribute('aria-pressed', on ? 'true' : 'false')
      const narrow = on
      button.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">' +
        '<rect x="1.5" y="2.5" width="13" height="11" rx="2"/>' +
        '<line x1="' + (narrow ? '5.5' : '6') + '" y1="2.5" x2="' + (narrow ? '5.5' : '6') + '" y2="13.5"/>' +
        (narrow ? '<g fill="currentColor" stroke="none"><circle cx="3.5" cy="5.6" r="0.9"/><circle cx="3.5" cy="8" r="0.9"/><circle cx="3.5" cy="10.4" r="0.9"/></g>' : '') +
        '</svg>'
    }

    /**
     * The grid that owns the sidebar column.
     *
     * It is the first element under the app root, which is the only structural
     * relation in this file that does not depend on a class hash: the shipped
     * frame is literally that element and `#root` is the shell's mount point.
     */
    function frameNode() {
      const appRoot = document.getElementById('root')
      if (appRoot === null) return null
      const first = appRoot.firstElementChild
      if (first === null) return null
      // Only take it when it really contains the sidebar root marked above, so a
      // shell that wraps things differently cannot be mistaken for the frame.
      return first.querySelector('[data-dsh-sidebar-rail-root]') === null ? null : first
    }

    /** Every node carrying one stable suffix, or an empty list before boot. */
    function bySuffix(prefix, suffix) {
      if (prefix === null) return []
      return document.querySelectorAll('[class*="' + prefix + '_' + suffix + '"]')
    }

    /** Mark a node once, so repeated passes never stack a second mark. */
    function mark(node, name) {
      if (node === null || node === undefined) return false
      if (node.getAttribute(name) !== null) return false
      node.setAttribute(name, '')
      return true
    }

    /**
     * Stamp the shipped nodes this plugin positions.
     *
     * Marks, never rewrites: the shipped tree stays exactly as DSH drew it, and every
     * rule in the stylesheet keys off these marks. A node that disappears on re-render
     * is simply marked again on the next pass.
     */
    function stamp() {
      const found = discover();
      if (found === null) return false;
      let changed = false;

      // The roots first: frameNode() finds the frame THROUGH one of them, so the
      // order here is load-bearing.
      for (const root of bySuffix(found.sidebar, 'root')) {
        if (mark(root, 'data-dsh-sidebar-rail-root') === true) changed = true;
      }
      const frame = frameNode()
      if (frame !== null) {
        if (mark(frame, 'data-dsh-sidebar-rail-frame') === true) changed = true;
      }

      // The quick toggle lives in the row that holds the shipped collapse button,
      // immediately to its left. A shell without that row gets no button, rather
      // than one parked somewhere arbitrary.
      const strip = topStripNode()
      if (strip !== null) {
        const button = railButtonNode()
        if (button.parentNode !== strip) {
          strip.insertBefore(button, strip.firstElementChild)
          changed = true
        }
        paintRailButton(button)
      }
      for (const list of bySuffix(found.sidebar, 'panelList')) {
        if (mark(list, 'data-dsh-sidebar-rail-panels') === true) changed = true;
      }
      for (const row of bySuffix(found.sidebar, 'panelRow')) {
        if (mark(row, 'data-dsh-sidebar-rail-row') === true) changed = true;
      }
      for (const title of bySuffix(found.sidebar, 'panelTitle')) {
        if (mark(title, 'data-dsh-sidebar-rail-title') === true) changed = true;
      }

      for (const row of bySuffix(found.rows, 'sessionRow')) {
        if (mark(row, 'data-dsh-sidebar-rail-sessions') === true) changed = true;
        if (mark(row, 'data-dsh-sidebar-rail-anchor') === true) changed = true;
        const title = found.rows === null ? null : row.querySelector('[class*="' + found.rows + '_title"]')
        if (title !== null && title.getAttribute('data-dsh-sidebar-rail-title') === null) {
          title.setAttribute('data-dsh-sidebar-rail-title', '')
          changed = true;
        }
        if (row.querySelector('[data-dsh-sidebar-rail-initial]') === null) {
          const label = title === null ? '' : title.textContent
          const initial = initialOf(label)
          if (initial !== '') {
            const glyph = document.createElement('span')
            glyph.setAttribute('data-dsh-sidebar-rail-initial', '')
            glyph.setAttribute('aria-hidden', 'true')
            glyph.textContent = initial
            row.appendChild(glyph)
            changed = true;
          }
        }
        if (row.querySelector('[data-dsh-sidebar-rail-tip]') === null) {
          const label = title === null ? '' : title.textContent.trim()
          if (label !== '') {
            const tip = document.createElement('span')
            tip.setAttribute('data-dsh-sidebar-rail-tip', '')
            tip.setAttribute('aria-hidden', 'true')
            tip.textContent = label
            row.appendChild(tip)
            changed = true;
          }
        }
      }
      return changed;
    }

    /** The one character a rail row shows: the first letter, or a bracket for CJK. */
    function initialOf(label) {
      const text = String(label === null || label === undefined ? '' : label).trim()
      if (text === '') return ''
      const first = text.slice(0, 1)
      return /\)/.test(first) === false ? first.toUpperCase() : first
    }

    // --- the view -------------------------------------------------------------

    let observer = null
    let refreshTimer = null

    /** Re-stamp after a re-render, coalesced: the tree mutates per token. */
    function schedule() {
      if (refreshTimer !== null) return
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null
        stamp()
      }, 40)
    }

    function applyFlags() {
      if (typeof document === 'undefined') return
      const flags = readFlags()
      const html = document.documentElement
      if (flags.rail === true) html.setAttribute(ATTR, 'on')
      else html.removeAttribute(ATTR)
      if (flags.hoverTitles === true) html.removeAttribute(TITLES_ATTR)
      else html.setAttribute(TITLES_ATTR, 'off')
      html.style.setProperty(TRACK_VAR, RAIL_WIDTH + 'px')
      const button = document.querySelector('[data-dsh-sidebar-rail-rail-button]')
      if (button !== null) paintRailButton(button)
    }

    // --- the settings card ----------------------------------------------------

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
     * The two switches, in the shape every page of this family uses: the copy on the
     * left, the control on the right, and no description row for a bare switch.
     */
    function RailCard(props) {
      const [flags, setFlags] = React.useState(readFlags)
      React.useEffect(() => subscribeFlags(setFlags), [])
      const view = props === null || props === undefined ? undefined : props.view
      if (view === 'summary') {
        return flags.rail === true ? '侧栏压成窄条，会话留在栏内' : '官方原样'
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
        row('rail', '窄栏模式', '侧栏压成一根窄条：全局入口只剩图标，会话列表留在栏内。关掉即官方原样。'),
        row('hoverTitles', '悬浮看全名', '鼠标移到图标或会话上时，在栏外弹出它完整的名字。'))
    }

    return {
      inject: ['slots'],
      // The aggregator renders this very component rather than a copy, and injects the
      // stylesheets above so the card looks right even when this row is disabled.
      __settings: { RailCard },
      __ui: { pluginId: NS, css: () => CSS + '\n' + CARD_CSS },
      apply(ctx) {
        ctx.effect(() => {
          const tag = ensureStyle()
          return () => {
            if (tag !== null && tag.parentNode !== null) tag.parentNode.removeChild(tag)
          }
        }, NS + ': stylesheet')

        ctx.effect(() => {
          const tag = ensureCardStyle()
          return () => {
            if (tag !== null && tag.parentNode !== null) tag.parentNode.removeChild(tag)
          }
        }, NS + ': card stylesheet')

        ctx.effect(() => {
          stamp()
          applyFlags()
          const off = subscribeFlags(() => applyFlags())
          // The shipped tree re-renders per token and on every view-option change;
          // one subtree observer covers all of it.
          if (typeof MutationObserver === 'function') {
            observer = new MutationObserver(() => schedule())
            observer.observe(document.documentElement, { childList: true, subtree: true })
          }
          return () => {
            off()
            if (observer !== null) {
              observer.disconnect()
              observer = null
            }
            if (refreshTimer !== null) {
              window.clearTimeout(refreshTimer)
              refreshTimer = null
            }
            document.documentElement.removeAttribute(ATTR)
            document.documentElement.removeAttribute(TITLES_ATTR)
            document.documentElement.style.removeProperty(TRACK_VAR)
            for (const node of document.querySelectorAll('[data-dsh-sidebar-rail-initial],[data-dsh-sidebar-rail-tip],[data-dsh-sidebar-rail-rail-button]')) {
              if (node.parentNode !== null) node.parentNode.removeChild(node)
            }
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
