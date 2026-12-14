# Install Kanon

## Requirements

[Bun](https://bun.sh/) 1.1 or newer, on the machine running Claude Code. Nothing else. Kanon makes
no network request of any kind, has no API key, sends no telemetry, and never blocks a session.

## Install

Install from the Aranea marketplace:

```sh
claude plugin marketplace add https://github.com/AraneaDev/aranea-marketplace
claude plugin install kanon@aranea
```

Hooks bind when a session starts, so start a new session before Kanon sees anything. It only sees
sessions that began after it was installed, and there is no way to reconstruct what happened
before that.
