---
layout: home
title: Kanon documentation
titleTemplate: false
hero:
  name: Kanon
  text: "Trace a rule back to its source"
  tagline: "Find the file, hook or memory behind an instruction in Claude Code. Check its evidence before you change what the next session will read."
  actions:
    - theme: brand
      text: Install
      link: /install
    - theme: alt
      text: Open the pane
      link: /pane
---

<div class="kn-frame">
<img src="./media/pane.svg" alt="The Kanon pane groups instructions, memory, hooks and skills by their source and status.">
</div>
<div class="kn-caption">Open /kanon to inspect the active session. The pane refreshes at the end of each turn.</div>

## Why is Claude using an old release script?

1. Open `/kanon` and give the pane keyboard focus. Find **Memory** and look for the triangle that marks a missing target.
2. Use **Tab** to select the memory, then **Enter** to read its source and evidence.
3. Compare the path in the memory with your checkout. Press **B** to return to the same place in the list.

![The release-flow.md memory still points to scripts/release.sh, which no longer exists](./media/pane-detail.svg)

In this example, the memory file exists. The script it names has gone. Follow the [source lookup guide](./sources.md) to find which instruction to update.

## Inspect without the pane

In a headless session, use the [text report](./report.md). It covers the same questions about where instructions come from and which evidence supports a finding.

[Pane controls](./pane.md) · [All Kanon guides](./README.md)
