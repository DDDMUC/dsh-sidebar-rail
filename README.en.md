# dsh-sidebar-rail · hover to expand

Hover the whale at the top of the collapsed sidebar and the sidebar opens as an overlay
over the content; move away and it closes. That is the whole plugin.

[简体中文](README.md) | English

## What it does

- **The collapsed rail is DSH's own**, drawn by the host. This plugin has no part in it:
  the width, the spacing, the icon size and the tooltips are all the host's - including
  the buttons it ships with.
- **Hovering the whale at the top** expands the sidebar to 280px and floats it *over* the
  content, so the conversation does not move. What expands is DSH's own workspace
  browser, with its own rows, scrolling and context menus - there is no second copy.
- **Clicking the whale** while it is up for the hover pins it: the column goes back into
  the layout and stops collapsing on its own.
- The sidebar closes again once the pointer leaves it, with a 60ms grace period
  (configurable) so crossing from one part to another does not flicker.
- **A sidebar the user opens with the shipped button is untouched**: the plugin only takes
  responsibility for the one it opened itself.

The plugin adds no glyph of its own, and changes no layout.

## Why only the hover

Earlier versions drew the rail themselves: taking over the collapsed width, spacing and
icon size, then hiding the labels and adding their own tooltips. That approach was wrong
structurally - **it was never the plugin's to draw**.

- Each DSH release moved a little, and the plugin had to follow; miss one and it misaligns.
- When an override and the host disagree, what the user sees is an "plugin rail" that does
  not behave like DSH - and the difference reads as a bug.
- DSH has since built its own rail, which turned every one of those overrides into noise.

So now: **the host owns how the collapsed sidebar looks, this plugin owns the hover.**

## What CSS it writes

Two rules, and **only while a hover it started is open** - the rest of the time there is
no `<style>` tag at all:

    html[data-dsh-rail-hovered="on"] [class*="_frame"] {
      grid-template-columns: <measured collapsed width>px minmax(0, 1fr) minmax(0, 0px);
    }
    html[data-dsh-rail-hovered="on"] [class*="_sidebarCol"] {
      position: fixed; left: 0; top: 0; bottom: 0; width: 280px; z-index: 60;
    }

The first track is pinned to the width measured just before expanding - not a literal -
so the content does not shift by a single pixel. The column itself is lifted out of flow
and paints over that track.

Classes are matched by their stable suffix (`_frame`, `_sidebarCol`); no build hash is
written down.

## Install

    dsh plugin --profile web add dsh-sidebar-rail

Restart DSH afterwards.

## Settings

| Setting | Default | Meaning |
|---|---|---|
| Close grace | 60 ms | How long to wait before closing, so the gap between strip and panel is crossable |
| Open animation | 120 ms | How long the width transition takes on a hover open; a button-opened sidebar is unaffected |

**There is no on/off switch.** DSH already enables and disables plugins; a second switch
would only be a second truth about the same thing.

## Known limits

- The hover relies on `ctx.layout` exposing `expandSidebar` / `toggleSidebar`; with neither
  it does nothing.
- On the desktop shell the collapsed sidebar is 0px wide, so there is no whale to hover
  and this plugin has nothing to act on there.

## Development

    npm test

The tests lock: **no shipped class hash in the source**, **the plugin does not restyle the
collapsed sidebar**, **every rule is scoped to the hover marker**, **the resting width is
measured rather than written down**, and **teardown removes only what this plugin added**.

## License

MIT
