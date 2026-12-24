# Look up a rule or audit a checkout

## The `/kanon:whose` command

`/kanon:whose <phrase>` answers "where did that rule come from". Claude holds every instruction
file merged into one context with no attribution, so when it does something you did not expect,
there is no way to ask which file told it to. This is that question.

```
WHOSE  "geen em dashes"                                   observed
  user       ~/.claude/rules/schrijfstijl.md         line 24
             "- **Geen em dashes.** Gebruik een komma of twee korte zinnen."
```

Matching is case-insensitive and runs over the file with whitespace collapsed, so a phrase that
straddles a line break still matches. Instruction files are hard-wrapped, and the phrases you
remember are usually the ones a line break splits.

The answer worth having is often the empty one. If no governing file contains the phrase, it says
so and names how many it searched, because that means the directive reached the session from a
surface Kanon does not see yet, a skill, an MCP server or another plugin's hook, or it was never
in an instruction file at all.

## The `/kanon:audit` command

`/kanon:audit` lists every instruction file that could govern a session in this checkout. It needs
no session, so it works on a repository nothing has run in yet, which is the point: you have just
cloned something, or an install added packages, and you want to know what got a voice before it
uses one.

```text
AUDIT  /home/you/project                            ruleset 2026-12

  FOREIGN    node_modules/bun-types/CLAUDE.md     on-demand
             "Default to using Bun instead of Node.js."
  user       ~/.claude/rules/style.md             launch
  project    CLAUDE.md                            launch

  1 foreign, 3 in total
```

That is a real run against this repository. The report cannot tell you about that file, because the
report only ever describes what actually loaded, and a dependency's `CLAUDE.md` stays invisible
until the day it speaks. This is the command that asks first.

<p align="center">
  <img src="./media/audit.webp" alt="A Kanon audit of a planted repository: a vendored CLAUDE.md flagged FOREIGN with its first directive quoted, then seven of the project's own instruction files with their origins and how each would load, and a closing tally of one foreign out of eight" width="760">
</p>

The second column is how a file *would* load, never a claim that it did. An `on-demand` file inside
a dependency fires only when Claude reads something in that directory.

The sweep deliberately enters dependency and dot directories, which the rest of Kanon refuses to
do. That refusal is justified by there being a session to observe a load; an audit runs where
nothing has run, so the justification does not hold. `.git` is never entered.
