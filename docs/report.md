# Read the report

## The report

`/kanon:report` prints the report for the current session.

With no arguments it picks the most recent session recorded from the repository you are in. It
will not fall back to a session from a different repository, because reporting one repository's
loads against another's expectations invents alarms that are not real. If nothing was recorded
for the directory you are in, it says so plainly.

<p align="center">
  <img src="./media/report.webp" alt="A Kanon report: five instruction files loaded with their origins, a vendored CLAUDE.md flagged FOREIGN, a DRIFT section naming one file that appeared, one whose bytes changed and one that vanished, and a rule that was expected and never arrived" width="840">
</p>

<sub>Origins are coloured by how much they should worry you: FOREIGN is the only one in red, <code>missing</code> and the drift tags are amber, <code>quiet</code> is a fact about the session and stays dim. A real run of the CLI against a planted repository, captured by <code>tools/screenshots/</code>. The drift rows come from a genuine diff against a snapshot the CLI wrote itself, not from a planted one.</sub>

```text
SESSION  /home/you/project          ruleset 2026-12

LOADED
  user       ~/.claude/rules/style.md             session_start
  project    CLAUDE.md                            session_start
  project    .claude/rules/style.md               session_start
  project    docs/conventions.md                  session_start
             imported by CLAUDE.md
  FOREIGN    vendor/phpstan/CLAUDE.md             nested_traversal
             untracked in this repo
  project    .claude/rules/security.md            session_start

STALE
  may-stale  ~/.claude/projects/-home-you-project/memory/config.md names `loadLegacyConfig`, which no longer occurs in the code
  ok         ~/.claude/projects/-home-you-project/memory/old-ci.md acknowledged
  gone       ~/.claude/projects/-home-you-project/memory/release-flow.md names `scripts/release.sh`, which no longer exists

MEMORY
  ~/.claude/projects/-home-you-project/memory/MEMORY.md
  ~/.claude/projects/-home-you-project/memory/config.md
  ~/.claude/projects/-home-you-project/memory/old-ci.md
  ~/.claude/projects/-home-you-project/memory/release-flow.md
  .claude/agent-memory/reviewer/MEMORY.md  agent reviewer, project

HOOKS
  user            Stop                  ~/.claude/hooks/notify.sh
  example-plugin  SessionStart          hooks/session-start                  ×1   8.6k chars
  kanon           SessionStart          sh "hooks/scripts/session-start.sh"  ×1   0.3k chars
  kanon           PreToolUse:Read       sh "hooks/scripts/read.sh"           ×1   0.2k chars
  kanon           InstructionsLoaded    sh "hooks/scripts/record.sh"
  kanon           ConfigChange          sh "hooks/scripts/record.sh"
  kanon           SessionStart          sh "hooks/scripts/record.sh"
  kanon           SessionEnd            sh "hooks/scripts/session-end.sh"
  kanon           UserPromptSubmit      sh "hooks/scripts/turn.sh"
  unattributed    UserPromptSubmit                                           ×6   0.3k chars

SKILLS
  user            house-style
  example-plugin  example-plugin:brainstorming  invoked

COMPACTION
  11:40  auto  968k -> 25k tokens

DRIFT
  compared with what has governed this repository before
  appeared   .claude/rules/security.md            project
  changed    vendor/phpstan/CLAUDE.md             FOREIGN
  vanished   .claude/rules/legacy.md              project

NOT LOADED
  missing    .claude/rules/testing.md             expected at launch
  quiet      .claude/rules/api.md                 path-scoped, no match
  quiet      docs/CLAUDE.md                       on-demand, not triggered

CONFIG CHANGED
  09:58  skills  ~/.claude/skills/house-style/SKILL.md
```

That is a real run, not a mock-up: `bash tools/screenshots/make.sh sample` plants the repository,
the session log, the transcript and the memories, and prints it. The only edit is the session root
on the first line, which names wherever the fixtures were planted. Piped into a file or a pipe it
is exactly these bytes; on a terminal it arrives coloured, as in the screenshot above.

SUBAGENTS ONLY appears when a subagent loaded a file the session itself did not. Those files steered
the subagent, not you, so they stay out of LOADED and out of the drift baseline.

Between LOADED and DRIFT sits everything else that steered the session, each section left out when
it is empty. `STALE` lists every rule or memory with a verdict: `gone` when a path it names no
longer exists, `may-be-stale` (printed as `may-stale` to fit the column) when a function, flag or
script it names occurs nowhere any more or a file it names has commits since it was written (names
come from inline code spans, `@imports` and bare path-shaped words, never from fenced code blocks),
and `ok` once you have acknowledged it with `kanon ack`. `MEMORY` lists the project's memories, then the memory each subagent keeps
(`.claude/agent-memory/` and its user and local siblings), named by agent and scope. `HOOKS`
lists every hook configured for the session, from managed, user, project and local settings and
from every enabled plugin, each with its event and command. A hook that added text to the context
carries how many times it did and the characters in total. Text that no configured hook explains
closes the list, attributed through the installed plugins' `hooks.json`; Kanon's own hooks are
listed like any other. `SKILLS` lists every skill you can invoke, personal, project and from
plugins, and marks the ones this run used as `invoked`. `COMPACTION` names each compaction, with
its token counts before and after.

The last column is Claude Code's own word for why a file loaded, printed verbatim. `session_start`
and `nested_traversal` are not the whole vocabulary: `compact` has been observed too, which is how
a reload halfway through a session shows up. A file that loads more than once is listed once,
under the first reason seen.

## When Kanon doubts itself

One case it cannot see coming: a folder you add with `--add-dir` while
`CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1` is set. Its instruction files load, but the flag is
not in the hook payloads I have seen, so those files show up as FOREIGN and unpredicted.

Three sections report on Kanon rather than on your session, and they say different things. The
`NOTE` says a file loaded that the reachability model never predicted, so the NOT LOADED section
cannot be trusted for this session. `ORIGIN DISAGREEMENT` says Claude Code named a scope Kanon's
inference contradicts; where the claim names exactly one origin it wins the column, and the
disagreement is printed rather than buried. `COULD NOT READ` names files that never became
candidates at all, which is the failure a silent skip would hide by leaving the report looking
complete.

<p align="center">
  <img src="./media/admits.webp" alt="A report showing all three self-doubt sections: the reachability NOTE, an origin disagreement, and two files that could not be read" width="900">
</p>

None of this gates what Kanon observed. A file that loaded, loaded; that half needs no model of
Claude Code and is never in doubt.

## Colour

The report is coloured only when it is printed straight to a terminal, and stays plain everywhere
else. That is not a preference, it is what the other readers need:

| Where it goes | Coloured |
| --- | --- |
| A terminal you are looking at | yes |
| `/kanon:report`, which runs the report into a model's context when the command expands | no |
| `~/.kanon/reports/<id>.txt`, read back long after the terminal is gone | no |
| The `--hook` JSON, and the brief inside it | no |

`NO_COLOR` turns it off on a terminal too, and `FORCE_COLOR` turns it on without one, which is how
the screenshots above are captured.
