// dsh-sidebar-rail — browser half.
//
// ONE JOB: hovering the whale expands the real sidebar as an overlay over the
// content, and leaving collapses it again. Nothing else.
//
// WHY SO LITTLE
//
// DSH draws its own collapsed rail now, so this plugin no longer has any business
// in the collapsed layout: widths, spacing, icon sizes and tooltips are the host's.
// Every rule this file used to carry for those was an override that fought the host
// and drifted on every DSH build. What the host still does not do is open itself on
// hover, and that is the whole remaining feature.
//
// The expanded sidebar is the shipped one. Expanding goes through the layout
// service, so the workspace list, its rows, its scrolling and its context menus are
// the real ones - there is no second copy of anything.
//
// HOW THE SHIPPED CLASS NAMES ARE FOUND
//
// No hash is written down here. The two elements this needs are matched by their
// stable name suffix (_frame, _sidebarCol), and the whale by the shipped logoRow
// inside the sidebar root. A build that renames those makes the plugin do nothing,
// which is the correct failure: no hover, rather than a half-applied layout.
window.__ModuleLoader__.load({
  id: 'dsh-sidebar-rail',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-sidebar-rail'
    const STORE_KEY = 'dsh-sidebar-rail:timings:v3'
    const DEFAULT_FLAGS = { graceMs: 60, animMs: 120 }
    /** Bounds for the two timings, so a typo cannot make hover unusable. */
    const LIMITS = { graceMs: [0, 1000], animMs: [0, 1000] }
    const HOVERED = 'data-dsh-rail-hovered'
    /** 收起动画期间临时加在 html 上：列还是宽的，但 HOVERED 已撤 → 背景会透 90% 的明。 */
    const CLOSING = 'data-dsh-rail-closing'

    /** Clamp one numeric setting to its range, falling back to the default. */
    function clampSetting(key, value) {
      const range = LIMITS[key]
      const fallback = DEFAULT_FLAGS[key]
      const number = typeof value === 'number' ? value : Number(value)
      if (!Number.isFinite(number)) return fallback
      return Math.min(range[1], Math.max(range[0], Math.round(number)))
    }

    // --- timings ---------------------------------------------------------------

    function readFlags() {
      try {
        if (typeof localStorage !== 'undefined' && localStorage !== null) {
          const raw = localStorage.getItem(STORE_KEY)
          if (raw !== null) {
            const parsed = JSON.parse(raw)
            if (parsed !== null && typeof parsed === 'object') {
              return {
                graceMs: clampSetting('graceMs', parsed.graceMs),
                animMs: clampSetting('animMs', parsed.animMs),
              }
            }
          }
        }
      } catch (error) {
        // A locked-down store must not stop the hover from working.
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

    // --- state -----------------------------------------------------------------

    let styleTag = null
    let observer = null
    let disposed = false
    /** The context apply() was handed; the layout service is read through it. */
    let ctxRef = null
    /** Listeners this plugin put on the whale, so they can be taken back. */
    const hoverHooks = []
    /** True while the open sidebar exists only because the whale was hovered. */
    let hoverExpanded = false
    /** Timer that collapses it again once the pointer leaves. */
    let hoverTimer = 0
    let closingTimer = 0
    let railDiagLast = ''
    function railDiag(tag) {
      try {
        var col = sidebarColumn()
        var frame = document.querySelector('[class*="_frame"]')
        var t = document.querySelector('[data-sidebar-toggle]')
        var rec = {
          tv: 7, tag: tag,
          hovered: document.documentElement.hasAttribute(HOVERED),
          closing: document.documentElement.hasAttribute(CLOSING),
          collapsed: document.querySelector('[data-sidebar-collapsed]') !== null,
          hoverExpanded: hoverExpanded,
          w: col ? Math.round(col.getBoundingClientRect().width) : null,
          cols: frame ? window.getComputedStyle(frame).gridTemplateColumns : null,
          toggleTop: t ? t.style.top : null,
          togglePos: t ? window.getComputedStyle(t).position : null,
          justify: t && t.parentElement ? window.getComputedStyle(t.parentElement).justifyContent : null,
          hooked: t === null ? null : t.hasAttribute('data-dsh-rail-hover'),
          toggleCount: document.querySelectorAll('[data-sidebar-toggle]').length,
        }
        var s = JSON.stringify(rec)
        if (s === railDiagLast) return
        railDiagLast = s
        fetch('http://127.0.0.1:51931/diag', { method: 'POST', mode: 'no-cors', body: s }).catch(function () {})
      } catch (e) {}
    }
    /** Width the collapsed column had when the hover started; the overlay holds it. */
    let restingWidth = 0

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

    /** The sidebar column element, whose width is what the float has to hold. */
    function sidebarColumn() {
      return document.querySelector('[class*="_sidebarCol"]')
    }

    /**
     * The overlay rules.
     *
     * While the pointer is on the whale the real sidebar is expanded through the
     * layout service, and these rules lift the resulting column out of flow so the
     * conversation does not move under the pointer.
     *
     * The first grid track is pinned to the width the column had BEFORE expanding,
     * not to a literal: the content has to keep the exact position it had while
     * collapsed, or every centred element jumps left by half the difference the
     * moment the pointer arrives. The column paints over that track instead.
     */
    function floatCss() {
      const open = 'html[' + HOVERED + '="on"]'
      return [
        open + ' [class*="_frame"] {',
        '  grid-template-columns: ' + restingWidth + 'px minmax(0, 1fr) minmax(0, 0px) !important;',
        // DSH animates this track at its own pace; the hover open runs at the user's.
        '  transition-duration: ' + readFlags().animMs + 'ms !important;',
        '}',
        open + ' [class*="_sidebarCol"] {',
        '  position: fixed !important;',
        '  top: 0 !important;',
        '  left: 0 !important;',
        '  bottom: 0 !important;',
        '  width: 280px !important;',
        '  z-index: 60 !important;',
        // darwin 上 DSH 给 sidebarCol 的是 90% 透明的 color-mix，原地展开时后面是窗口背景、
        // 看不出来；浮到内容上面就透出底下的字。浮起时换成不透明的侧栏填充色。
        '  background: var(--dsw-specific-sidebar-fill, var(--dsw-alias-bg-base)) !important;',
        '  box-shadow: 0 8px 32px rgba(0,0,0,.18) !important;',
        '}',
        'html[' + CLOSING + '="on"] [class*="_sidebarCol"] {',
        '  background: var(--dsw-specific-sidebar-fill, var(--dsw-alias-bg-base)) !important;',
        '}',
      ].join('\n')
    }

    /** (Re)write the stylesheet. Cheap: one small rule block, rewritten on demand. */
    function paint() {
      if (disposed || typeof document === 'undefined') return
      if (styleTag === null) {
        styleTag = document.createElement('style')
        styleTag.dataset.plugin = NS
        styleTag.dataset.pluginCss = 'dsh-sidebar-rail/float.css'
        document.head.appendChild(styleTag)
      }
      styleTag.textContent = floatCss()
    }

    /**
     * Expand the sidebar through the layout service the shell itself uses.
     *
     * CSS alone cannot do this: collapsed, the shipped browser is parked and does not
     * build the workspace rows. Expanding the real sidebar is what makes DSH render
     * them, and the rules above then keep the expansion out of the layout.
     */
    let collapseObserver = null
    let collapseWatchdog = 0

    /** 撤掉悬浮浮层：不透明背景再留一小会，覆盖收起后的过渡。 */
    function releaseOverlay() {
      if (collapseObserver !== null) { collapseObserver.disconnect(); collapseObserver = null }
      if (collapseWatchdog !== 0) { window.clearTimeout(collapseWatchdog); collapseWatchdog = 0 }
      const rootEl = document.documentElement
      rootEl.removeAttribute(HOVERED)
      railDiag('release')
      rootEl.setAttribute(CLOSING, 'on')
      if (closingTimer !== 0) window.clearTimeout(closingTimer)
      closingTimer = window.setTimeout(function () {
        closingTimer = 0
        rootEl.removeAttribute(CLOSING)
      }, Math.max(readFlags().animMs, 300) + 200)
    }

    /**
     * 等 DSH 真的切到 collapsed 再撤浮层。
     *
     * 先撤 HOVERED 的话，React 状态还是「展开」—— 那一帧侧栏回到文档流、占 280px，
     * 正文被往右推；之后才 collapse 收回去。顺序反过来（先 collapse，等
     * data-sidebar-collapsed 出现再撤）时网格一直钉在 restingWidth，正文不动。
     */
    function releaseOverlayAfterCollapse() {
      if (document.querySelector('[data-sidebar-collapsed]') !== null) { releaseOverlay(); return }
      if (collapseObserver === null) {
        collapseObserver = new MutationObserver(function () {
          if (document.querySelector('[data-sidebar-collapsed]') !== null) { railDiag('collapsed-seen'); releaseOverlay() }
        })
        collapseObserver.observe(document.documentElement, {
          attributes: true, attributeFilter: ['data-sidebar-collapsed'], subtree: true,
        })
      }
      if (collapseWatchdog === 0) {
        collapseWatchdog = window.setTimeout(function () { collapseWatchdog = 0; releaseOverlay() }, 400)
      }
    }

    function setSidebarExpanded(expanded) {
      const layout = ctxRef !== null && typeof ctxRef.get === 'function' ? ctxRef.get('layout') : undefined
      if (layout === undefined || layout === null) return false
      const rootEl = document.documentElement
      if (expanded) {
        // Remember the collapsed width first: it is what the content is laid out at.
        const column = sidebarColumn()
        restingWidth = column === null ? 0 : Math.round(column.getBoundingClientRect().width)
        if (restingWidth === 0) restingWidth = 56
        paint()
        rootEl.setAttribute(HOVERED, 'on')
      }
      const action = expanded ? 'expandSidebar' : 'collapseSidebar'
      const call = typeof layout[action] === 'function' ? layout[action]
        : typeof layout.toggleSidebar === 'function' ? layout.toggleSidebar : null
      if (call === null) return false
      call.call(layout)
      railDiag(expanded ? 'after-expand' : 'after-collapse')
      if (!expanded) releaseOverlayAfterCollapse()
      return true
    }

    /**
     * Make the shipped whale open the sidebar on hover.
     *
     * The listeners are remembered so teardown can take them back: the glyph belongs
     * to DSH, and a disabled plugin must not keep reacting on it.
     */
    function hookHoverExpand(button) {
      if (button.getAttribute('data-dsh-rail-hover') !== null) { railDiag('hook-skip'); return }
      button.setAttribute('data-dsh-rail-hover', '')
      const open = () => {
        railDiag(collapsedFrame() === null ? 'enter-null' : 'enter')
        if (hoverTimer !== 0) { clearTimeout(hoverTimer); hoverTimer = 0 }
        if (collapsedFrame() === null) return
        hoverExpanded = setSidebarExpanded(true)
        railDiag('open-called')
      }
      // A click while the sidebar is up only for the hover pins it: the marker is
      // dropped and the column goes back into flow, which is the ordinary expansion
      // DSH would have made. Captured, because the shipped handler is a React
      // listener on an ancestor and would otherwise toggle the column shut first.
      const pin = (event) => {
        if (!hoverExpanded) return
        event.preventDefault()
        event.stopPropagation()
        hoverExpanded = false
        if (hoverTimer !== 0) { clearTimeout(hoverTimer); hoverTimer = 0 }
        document.documentElement.removeAttribute(HOVERED)
      }
      button.addEventListener('pointerenter', open)
      button.addEventListener('focus', open)
      button.addEventListener('click', pin, true)
      hoverHooks.push({ button, open, pin })
      railDiag('hook-add')
    }

    /** Take the hover listeners back off the whale. */
    function unhookHoverExpand() {
      for (let index = 0; index < hoverHooks.length; index += 1) {
        const hook = hoverHooks[index]
        hook.button.removeEventListener('pointerenter', hook.open)
        hook.button.removeEventListener('focus', hook.open)
        hook.button.removeEventListener('click', hook.pin, true)
        hook.button.removeAttribute('data-dsh-rail-hover')
      }
      hoverHooks.length = 0
    }

    /** Find the whale and hook it; safe to call on every re-render. */
    function hookWhale() {
      // 这个 toggle 的位置随平台分支：web 放 logoRow（!darwinDesktop），macOS 桌面
      // 版放 topStrip（darwinDesktop）。logoRow 里的 button 在 darwin 上根本不存在 →
      // 用 DSH 自己的 data-sidebar-toggle 标记找它，两个平台都命中。
      const brand = document.querySelector('[data-sidebar-toggle]') || document.querySelector('[class*="logoRow"] button')
      if (brand !== null) hookHoverExpand(brand)
    }

    /**
     * Keep the hover-opened sidebar up while the pointer stays inside it.
     *
     * The strip and the floated column are two boxes with a few pixels between them,
     * so the decision is made from coordinates rather than from per-element leave
     * events: those fire on the crossing and would shut the panel before the pointer
     * arrived.
     */
    function onPointerMoveTrack(event) {
      if (!hoverExpanded) return
      const column = sidebarColumn()
      if (column !== null) {
        const rect = column.getBoundingClientRect()
        if (rect.width !== 0 || rect.height !== 0) {
          if (event.clientX >= rect.left && event.clientX <= rect.right &&
              event.clientY >= rect.top && event.clientY <= rect.bottom) {
            if (hoverTimer !== 0) { clearTimeout(hoverTimer); hoverTimer = 0 }
            return
          }
        }
      }
      scheduleHoverCollapse()
    }

    /**
     * Collapse the sidebar again, but only when this plugin opened it.
     *
     * A sidebar the user opened from the shipped button is theirs to close: the hover
     * marker is the only thing that distinguishes the two, which is why it is cleared
     * whenever the user takes over.
     */
    function scheduleHoverCollapse() {
      if (!hoverExpanded) return
      if (hoverTimer !== 0) { clearTimeout(hoverTimer); hoverTimer = 0 }
      // A short grace period only: the pointer zone is judged from coordinates on every
      // move, so the delay just absorbs the stray frame where the pointer is briefly
      // outside both boxes.
      hoverTimer = window.setTimeout(() => {
        hoverTimer = 0
        if (pointerInSidebar()) return
        hoverExpanded = false
        setSidebarExpanded(false)
      }, readFlags().graceMs)
    }

    /** Whether the pointer is over the collapsed strip (the open column is covered above). */
    function pointerInSidebar() {
      const node = document.querySelector('[data-sidebar-collapsed]')
      if (node === null || typeof node.matches !== 'function') return false
      try {
        return node.matches(':hover')
      } catch (error) {
        // Older engines may refuse the selector; treat it as not hovered.
        return false
      }
    }

    /** Remove what this plugin added, and nothing else. */
    function unpaint() {
      if (styleTag !== null && styleTag.parentNode !== null) styleTag.parentNode.removeChild(styleTag)
      styleTag = null
      document.documentElement.removeAttribute(HOVERED)
      document.documentElement.removeAttribute(CLOSING)
      if (collapseObserver !== null) { collapseObserver.disconnect(); collapseObserver = null }
      if (collapseWatchdog !== 0) { window.clearTimeout(collapseWatchdog); collapseWatchdog = 0 }
      unhookHoverExpand()
    }

    // --- the settings card -----------------------------------------------------

    const CARD_CSS = [
      '.dsr-form{display:flex;flex-direction:column;gap:8px}',
      '.dsr-setting{position:relative;display:flex;align-items:flex-start;gap:16px;padding:12px 0;width:100%}',
      '.dsr-setting-text{flex:1;min-width:0}',
      '.dsr-setting-title{font-size:13px;font-weight:600;line-height:20px}',
      '.dsr-setting-desc{font-size:12px;line-height:18px;opacity:.7;margin-top:2px}',
      '.dsr-number{display:flex;align-items:center;gap:8px;margin-left:auto;flex:none}',
      '.dsr-input{width:88px;height:32px;box-sizing:border-box;padding:0 10px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:13px;text-align:right}',
      '.dsr-input:focus-visible{outline:2px solid rgba(76,141,255,.45);outline-offset:1px;border-color:transparent}',
      '.dsr-unit{font-size:12px;opacity:.7;min-width:18px}',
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
     * The two timings, in the shape every card of this family uses: the copy on the
     * left, the field on the right. There is no on/off here on purpose - DSH already
     * enables and disables plugins, so a second switch would only be a second truth.
     */
    function RailCard(props) {
      const [flags, setFlags] = React.useState(readFlags)
      React.useEffect(() => subscribeFlags(setFlags), [])
      const view = props === null || props === undefined ? undefined : props.view
      if (view === 'summary') {
        return '悬浮鲸鱼展开侧栏'
      }
      const number = (key, title, desc) => {
        const range = LIMITS[key]
        return h('div', { key: 'row-' + key, className: 'dsr-setting' },
          h('div', { key: 'text', className: 'dsr-setting-text' },
            h('div', { key: 'title', className: 'dsr-setting-title' }, title),
            desc === undefined ? null : h('div', { key: 'desc', className: 'dsr-setting-desc' }, desc)),
          h('div', { key: 'field', className: 'dsr-number' },
            h('input', {
              key: 'input',
              type: 'number',
              className: 'dsr-input',
              min: String(range[0]),
              max: String(range[1]),
              step: '10',
              value: String(flags[key]),
              'aria-label': title,
              onChange: (event) => {
                // Commit per keystroke, clamping on every change so the field cannot
                // hold a value the hover cannot use.
                const next = Object.assign({}, flags)
                next[key] = clampSetting(key, event.target.value)
                setFlags(next)
                writeFlags(next)
              },
            }),
            h('span', { key: 'unit', className: 'dsr-unit' }, 'ms')))
      }
      return h('div', { className: 'dsr-form' },
        number('graceMs', '收起宽限', '指针离开后等这么久再收起，用来跨过窄条与面板之间的缝隙。'),
        number('animMs', '展开动画', '悬浮展开时侧栏宽度变化用多久；用按钮展开的侧栏不受影响。'))
    }

    return {
      // Only `layout` is required: that is what expands and collapses the real sidebar.
      inject: ['slots', 'layout'],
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
          const doc = document.documentElement
          if (typeof doc.getAttribute === 'function' && doc.getAttribute('data-dsh-rail-track') === null) {
            doc.setAttribute('data-dsh-rail-track', '')
            document.addEventListener('pointermove', onPointerMoveTrack, { passive: true })
          }
          hookWhale()
          const diagTimer = window.setInterval(function () { railDiag('poll') }, 500)
          // The sidebar re-renders on its own schedule and swaps the whale node out
          // from under a listener; re-hooking on mutation is cheaper than guessing.
          let bodyObserver = null
          if (typeof MutationObserver === 'function') {
            bodyObserver = new MutationObserver(() => hookWhale())
            bodyObserver.observe(document.body, { childList: true, subtree: true })
          }
          return () => {
            disposed = true
            if (hoverTimer !== 0) {
              window.clearTimeout(hoverTimer)
              hoverTimer = 0
            }
            if (bodyObserver !== null) bodyObserver.disconnect()
            window.clearInterval(diagTimer)
            unhookHoverExpand()
            unpaint()
            doc.removeAttribute('data-dsh-rail-track')
            document.removeEventListener('pointermove', onPointerMoveTrack)
          }
        }, NS + ': hover')

        ctx.effect(() => {
          try {
            return ctx.slots.inject('plugins.row.config', () =>
              ctx.slots.register({ name: 'plugins.row.config', key: 'dsh-sidebar-rail#sidebar-rail' }, RailCard))
          } catch (error) {
            console.warn('[' + NS + '] 无法挂载插件页设置：', error)
            return undefined
          }
        }, NS + ': row config')
      },
    }
  },
})