<div align="center">

# Kanon

<img src="docs/media/mark.svg" width="56" alt="">

**Where did Claude get that instruction?**

[Install](#install) · [Documentation](https://araneadev.github.io/kanon/) · [Tool page](https://aranea.dev/tools/kanon)

[![Release](https://img.shields.io/github/v/release/AraneaDev/kanon?label=release&include_prereleases)](https://github.com/AraneaDev/kanon/releases)
[![Tests](https://img.shields.io/badge/tests-929%20passing-2b8a3e)](test/)

</div>

Kanon shows which instructions Claude Code loaded for a session, where they came from and what changed on disk. Check a surprising rule against the file that supplied it.

![A session with its instruction files and memory checks](docs/media/pane.svg)

## Install

Pre-release. Requires Claude Code and Bun 1.1+.

<!-- aranea-install:start -->
Install from the Aranea marketplace:

```sh
claude plugin marketplace add https://github.com/AraneaDev/aranea-marketplace
claude plugin install kanon@aranea
```
<!-- aranea-install:end -->

## Find a rule

Start a new session and open `/kanon`. Pick an instruction and check its source path. To look up a phrase, run `/kanon:whose` followed by the phrase.

Kanon can only observe sessions started after installation. A loaded instruction tells you what was available to Claude. It cannot prove which rule influenced an answer.

[Inspect the pane](docs/pane.md) · [Read the report](docs/report.md) · [Tracking limits](docs/tracking.md)

[License](LICENSE) · [Changelog](CHANGELOG.md)
