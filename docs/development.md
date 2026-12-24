# Development

```bash
git clone https://github.com/AraneaDev/kanon.git
cd kanon
bun install
bun run check      # typecheck, then the full suite
sh tools/mod-test.sh   # the pane's own tests, under `claude plugin test`
```

`bun test` is rooted at `test/` through `bunfig.toml`. The pane's tests need the plugin kit, which
only `claude plugin test` provides, so `tools/mod-test.sh` stages the plugin without `test/` and runs
the kit on that. It needs the `claude` binary, so CI does not run it. The pane's layout is pure and
covered by `bun test`, which CI does run.

The screenshots above are generated, not taken by hand:

```bash
bash tools/screenshots/make.sh          # every shot
bash tools/screenshots/make.sh report   # just one
bash tools/screenshots/make.sh pane     # the pane and start card images
```

Each shot plants a repository and a session log, runs the real CLI against it, and paints whatever
came back through a terminal emulator. The only edit is the folder the fixtures were planted in, shown as
`/tmp/kanon-shots` on every machine. Nothing else is retouched, so a change to what
`render.ts` prints changes the images or makes them wrong. No Claude Code session is started and no
token is spent. Generating the shots makes no network request either, though the first run installs
pyte and pillow from PyPI to get there.

The pane images are SVG and take a different route, because the pane only runs inside Claude Code
and no terminal emulator can capture it. The pane shot claims a start, runs `kanon brief` and `kanon model --json` on
the planted session, then `tools/screenshots/pane-svg.ts` lays that model out with the pane's own
`layout()` and writes each row as SVG text. Every row in the pane is one `layout()` returned. The chat
column in the hero image has the one scripted part, the exchange under the start card. The card's words
are the ones the brief left for it; its layout is repeated from `hooks/mod/start.tsx`, so change the two
together.
