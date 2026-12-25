<!-- aranea-top:start -->
<div align="center">

<h1><picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/media/banner-light.svg">
  <img src="docs/media/banner.svg" alt="Kanon: Where did Claude get that instruction?" width="100%">
</picture></h1>

[Install](#install) · [Documentation](https://kanon.aranea.dev) · [Tool page](https://aranea.dev/tools/kanon)

[![Release](https://img.shields.io/github/v/release/AraneaDev/kanon?label=release&labelColor=191d26&color=00744a)](https://github.com/AraneaDev/kanon/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/AraneaDev/kanon/ci.yml?branch=main&label=CI&labelColor=191d26)](https://github.com/AraneaDev/kanon/actions/workflows/ci.yml)
[![Tested on Linux, macOS](https://img.shields.io/badge/tested%20on-Linux%20%7C%20macOS-5b3fe0?labelColor=191d26)](https://github.com/AraneaDev/kanon/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/AraneaDev/kanon?label=license&labelColor=191d26&color=5b3fe0)](LICENSE)

</div>
<!-- aranea-top:end -->

Kanon shows which instructions Claude Code loaded for a session, where they came from and what changed on disk. Check a surprising rule against the file that supplied it.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/media/pane-light.svg">
  <img src="docs/media/pane.svg" alt="A session with its instruction files and memory checks">
</picture>

## Install

Requires Claude Code and Bun 1.1+.

<!-- aranea-install:start -->
Install from the Aranea marketplace:

```sh
claude plugin marketplace add https://github.com/AraneaDev/aranea-marketplace
claude plugin install kanon@aranea
```
<!-- aranea-install:end -->

## Upgrading from 0.x

Kanon 1.x keeps the existing commands and session records. Start a new session after updating and use `/kanon:whose` to trace a phrase back to its source.

## Find a rule

Start a new session and open `/kanon`. Pick an instruction and check its source path. To look up a phrase, run `/kanon:whose` followed by the phrase.

Kanon can only observe sessions started after installation. A loaded instruction tells you what was available to Claude. It cannot prove which rule influenced an answer.

[Inspect the pane](docs/pane.md) · [Read the report](docs/report.md) · [Tracking limits](docs/tracking.md)

<!-- aranea-end:start -->

---

[Documentation](https://kanon.aranea.dev) · [Changelog](CHANGELOG.md) · [License](LICENSE)

See the other [Aranea tools](https://aranea.dev/tools).

<!-- aranea-end:end -->
