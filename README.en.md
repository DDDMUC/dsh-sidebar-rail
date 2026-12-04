# dsh-sidebar-rail

Gives the DSH sidebar a real icon rail: collapsed, all that is left is a column of glyphs,
and hovering the whale at the top opens the sidebar.

[简体中文](README.md) | English

## What it does

- **Collapsed**, the sidebar is a 56px strip of icons; hovering one shows its panel name
  through the system tooltip, not a drawn bubble.
- **Hovering the whale at the top** expands the sidebar to 280px and floats it *over* the
  content, so the conversation does not move. What expands is DSH's own workspace browser,
  with its own rows, scrolling and context menus — there is no second copy of the list.
- **Clicking the whale** while the sidebar is up for the hover pins it: the column goes back
  into the layout and stops collapsing on its own.
- The sidebar closes again once the pointer leaves both the strip and the panel, with a 240ms
  grace period so crossing from one into the other does not flicker.
- **A sidebar the user opens with the shipped button is untouched**: this plugin only exists
  while the sidebar is collapsed, and produces not one rule while it is open.

The plugin adds no glyph of its own: every icon in the strip ships with DSH.

## Why not two columns inside the sidebar

That was tried and it failed. Re-laying the inside out as `40px | 1fr` crushed the second
column to half width while every row still measured itself against the whole sidebar, so the
icon strip and the text rows drew over each other. The deeper problem is that **there is no
second column to give**: collapsed, the sidebar is 0px wide on the desktop shells and 56px on
the web. So the strip is drawn for the collapsed state alone and the open state is handed
back to DSH untouched.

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
