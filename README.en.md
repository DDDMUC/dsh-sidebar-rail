# dsh-sidebar-rail

Gives the DSH sidebar an icon rail: **panel entries move into a 40px vertical strip, and the
workspace / session list keeps the whole remaining column.**

[简体中文](README.md) | English

## What it does

- **Left column, 40px:** every panel entry becomes a 36x36 icon square, one per row, in its
  own scroll strip; the active one gets an accent bar;
- **Right column:** brand, new session, workspaces, the session list and the account row —
  with their width intact, so titles get back the space the icons used to take;
- hovering an icon shows its panel name through the system tooltip.
- a home (new session) button heads the icon column, doing the same thing as the shipped New session entry.

Turning the switch off restores the stock sidebar and leaves nothing behind.

## Why not a narrower sidebar

That was tried and it failed. The sidebar column is the first track of the shell grid and
its width lives in an **inline style** on AppFrame (`gridTemplateColumns`). An outside
stylesheet cannot reliably shrink that, because React rewrites it on every render. When the
override missed, the column stayed at 280px while the rules that hide titles had already
applied, so every session collapsed to a single letter.

So the outer column is left alone and only the shipped scroll box inside the sidebar is
re-laid out as a `40px | 1fr` grid.

## How the class names are obtained

Every sidebar class is a CSS Module name (`<hash>_<local>`) and the hash changes per build.
None is written down here; the names are read from the stylesheet DSH injects for itself:

    ```
    <style data-plugin-css="@deepseek-ai/dsh-client-ui-sidebar/SidebarRoot.module.css">
    ```

If the tag or any required key is missing, nothing is drawn — a half-applied skin is worse
than none.

## Install

    dsh plugin --profile web add dsh-sidebar-rail

Restart DSH afterwards.

## Settings

| Switch | Default | Meaning |
|---|---|---|
| Icon rail | on | off restores the stock sidebar |
| Icon titles | on | hovering an icon shows its panel name |

The rail is switched on the plugin page (or in the 左栏管理 page when the aggregate is
installed).

## License

MIT
