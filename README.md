<div align="center">

# Kanon

<img src="docs/media/mark.svg" width="56" alt="">

**Where did Claude get that instruction?**

[Install](#install) · [Documentation](https://kanon.aranea.dev/) · [Tool page](https://aranea.dev/tools/kanon)

[![Release](https://img.shields.io/github/v/release/AraneaDev/kanon?label=release)](https://github.com/AraneaDev/kanon/releases)
[![Tool page](https://img.shields.io/badge/tool%20page-aranea.dev-0b7285)](https://aranea.dev/tools/kanon)
[![CI](https://img.shields.io/github/actions/workflow/status/AraneaDev/kanon/ci.yml?label=CI)](https://github.com/AraneaDev/kanon/actions/workflows/ci.yml)
[![Tests](https://img.shields.io/badge/tests-969%20passing-2b8a3e)](test/)
[![License](https://img.shields.io/github/license/AraneaDev/kanon?label=license&color=yellow)](./LICENSE)
[![Language](https://img.shields.io/github/languages/top/AraneaDev/kanon)](https://github.com/AraneaDev/kanon)
[![Last commit](https://img.shields.io/github/last-commit/AraneaDev/kanon?label=last%20commit)](https://github.com/AraneaDev/kanon/commits/main)
[![Platform](https://img.shields.io/badge/tested%20on-Linux%20%7C%20macOS-364fc7)](https://github.com/AraneaDev/kanon/actions/workflows/ci.yml)
[![Conventional Commits](https://img.shields.io/badge/commits-conventional-fe5196?logo=conventionalcommits&logoColor=white)](https://www.conventionalcommits.org/)
[![Status](https://img.shields.io/badge/status-released-2b8a3e)](#install)

</div>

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

[License](LICENSE) · [Changelog](CHANGELOG.md)
