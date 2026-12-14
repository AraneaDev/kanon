# What Kanon tracks

- **Names every instruction file that loaded**, in the order it arrived, with the reason Claude
  Code gave for loading it.
- **Classifies where each one came from.** `user` for your own `~/.claude` standing instructions,
  `project` for the repository you are in, and `FOREIGN` for anything shipped inside a dependency
  directory or living outside both. A foreign file got a voice in your session without you
  choosing to give it one, and that is the highest-value thing Kanon can tell you. Two more exist
  for completeness: `managed`, the platform policy file your organisation deploys, and `local`, a
  `CLAUDE.local.md`. Both are exact matches on where the file sits, so neither needs watching.
- **Names what did not load.** A launch-time file that never arrived is reported as `missing`,
  which is a fault. A subdirectory or path-scoped rule that simply never triggered is reported as
  `quiet`, which is a fact about the session rather than a fault.
- **Admits when it is wrong.** Kanon models Claude Code's loader to work out what it expected. If
  a file loads that its model never predicted, it says so and marks its own NOT LOADED section
  unreliable, rather than blaming you.
- **Says what it could not read.** An instruction file over 4 MiB, one it could not open, or an
  `@path` import pointing at a file that does not exist, is listed rather than quietly dropped.
- **Briefs Claude at the start of every session.** Claude holds every instruction file and memory
  merged into one context with no attribution, so it cannot tell a rule you wrote from one a
  dependency shipped, or a memory that still holds from one whose subject is gone. The brief
  counts what steers the session, names each foreign file with the directive it carries, and
  names each rule or memory that points at a file that no longer exists.
- **Says what changed.** Kanon remembers every instruction file it has seen govern a repository,
  along with a digest of each. A file it has never seen before is reported as `appeared`, one
  whose bytes moved as `changed`, and one that has left the disk as `vanished`, once, when it
  goes. The case this exists for is a dependency that updates and quietly rewrites its
  `CLAUDE.md`, where the file list looks identical and only the bytes moved. A rule Kanon has
  watched load before is never announced as new again, however long it has been since a session
  last loaded it. Drift is the report's to tell: the session-start brief leaves it out.
- **Shows what else steered the session.** Instruction files are only part of it. The report also
  names the project's memories, an `AGENTS.md` that Claude Code fell back to, the text every hook
  injected and which plugin it came from, the skills invoked and each compaction.
- **Flags what has gone stale.** A rule or memory that names a file that no longer exists is
  `gone`. One that names a function, flag or script found nowhere in the code, or a file with
  commits since the note was written, is `may-be-stale`. Only a missing path counts as `gone`.
  Claude Code's own config locations (`~/.claude/CLAUDE.md`, `.claude/rules/`, settings files),
  slash commands, URLs, globs and placeholders are never judged, and if `git` or `grep` fails or
  runs out of time the item gets no verdict rather than a false `gone`. Judging stops after about
  three seconds so the brief always arrives; an item it did not reach is listed without a
  verdict. Files under `~/.claude` get path checks only, project files and this project's memories
  get the full checks, and managed or foreign files are not checked.
- **Speaks up mid-session.** An instruction file can load hours into a session, long after the
  session-start brief has gone out. When a foreign one does, Kanon names it at the next prompt.

## What Kanon does not do

It reports which files reached your context and where they came from. It does not read them for
meaning, score them, rank them, or scan them for prompt injection. Deciding whether a dependency's
instructions belong in your session is your call. Kanon's job is making sure you know they are
there.

`/kanon:whose` searches those files for a literal string and quotes the line it sits on. That is
provenance, the same category as the digest and the quoted first directive: it locates text without
forming any view of what the text means. Matches come back in origin order, never scored or ranked,
and Kanon does not tell you whether a rule is a good one.

A directive can also reach a session from a skill, an MCP server, an output style, or another
plugin's hook. The report lists the hook text, skills and compactions it can read back from the
transcript, as facts. It reads the transcript backwards from its end until it reaches the start of
the current run (at most 128 MiB), because one transcript spans every run of a session. Kanon does not model skills, servers,
output styles or hooks as instruction files, and the reason is structural rather than a matter of
effort: Claude Code fires a hook when an instruction file loads, and fires nothing when a skill's
text or a server's instructions reach the context. Everything Kanon reports about instruction
files is either observed, or labelled as prediction it can be caught getting wrong. It has no such
footing on those other surfaces, so it would be guessing with no way to learn it had guessed
badly. `/kanon:whose` says so when a phrase turns up in no instruction file, which is the moment
it matters.

It never blocks. `ConfigChange` can block a configuration change and Kanon declines to.

One exception to reading files for meaning: the session-start brief quotes the first directive
line of a **foreign** file, so Claude can match it against the instructions already merged into
its context. That is a quotation, not a judgement. Nothing is scored or scanned.

Drift uses a sha256 of each file's bytes. A digest answers "is this the same file as last time"
without Kanon forming any view of what the file says, so nothing here is scored or scanned. It
also means Kanon can tell you a file changed but never what changed in it. That diff is yours to
read.
