# dsh-sidebar-rail

Squash the DSH sidebar into a narrow rail — **and keep the session list in it**.

[简体中文](README.md) | English

## What it does

The sidebar column becomes a 64px rail:

- **global entries keep only their glyph** (36x36, centred); hovering reveals the full name outside the rail;
- **sessions stay inside the rail**: one square per row showing the title's first character, hover reveals the whole title, clicking still opens it;
- **collapse stays DSH's**: the shipped toggle, shortcuts and the narrow-window drawer behave exactly as before.

Turning the switch off restores the stock sidebar and leaves nothing behind.

## Install

```sh
dsh plugin --profile web add dsh-sidebar-rail
```

Restart DSH afterwards.

## Settings

| Switch | Default | Meaning |
|---|---|---|
| Narrow rail | on | off restores the stock sidebar |
| Hover titles | on | hovering a glyph or a session reveals its full name outside the rail |

## What it deliberately does not do

- it never edits the shipped React tree — no node is moved, added or removed, only marked;
- it does not own collapse: the rail is a shape of the *expanded* sidebar;
- it does not hardcode DSH's CSS-module prefixes. DSH regenerates them per build
  (`kB3qhq_` on this machine), so the prefix is discovered from the live DOM at boot and
  only the stable suffixes (`_regionArea`, `_sessionRow`, …) are referenced. Sibling plugins
  that spelled the prefix into their source are exactly why they stop working on upgrade.

## Known limits

- the rail width is fixed at 64px (36px glyph plus the shipped padding);
- the sidebar track is a grid column owned by the DSH frame; this plugin overrides one
  `grid-template-columns` line, targeting it structurally rather than by class hash;
- drawer mode (windows under 768px) is untouched.

## License

MIT
