# Templates

What a run writes. Short on purpose: a brief is read whole by a fresh agent,
a report by the next session.

## Step brief - `packages/isometrica/multiplayer/steps/NN-slug/BRIEF.md`

```markdown
# NN - <one line: what this step does>

Milestone: M<n> - <its outcome> | Questions: <O/R it rests on, answered>

## Goal

<what is true when it is done; one paragraph>

## Scope

- Files: <paths it may change>
- Generic / game: <what goes in isometrica or shared/, what in a game>
- Not: <what it must not touch>

## Acceptance

- <the "done when" lines of the milestone this step meets, or its own>
- Tests: <names; new ones and where>
- Checks: lint, format:check, test (+ bench if shared/ changed)

## Look-ahead

- What the next step needs from this one; what this locks in.
```

## Step report - `packages/isometrica/multiplayer/steps/NN-slug/REPORT.md`

```markdown
# NN - <title>: <done | partly | stopped (why)>

<three lines at most: what was done, what it showed>

| check | before | after |
| ----- | ------ | ----- |

- Decided by the program: <R question → the answer, why>
- For the owner: <questions raised>
- Surprises: <...>
- Next: <the step this suggests>
```

## Run-log line - `STATE.md`

```markdown
- <date> - <step NN or mode>: caught up <seen before> → <HEAD> (<what moved,
  what the program now thinks differently, or "nothing that matters">);
  <what happened>; <commit>, <branch> (<merged | not merged>).
```

## Knowledge note - `packages/isometrica/multiplayer/knowledge/<topic>.md`

The designs carry the same `Read at` / `Watches` lines. The status script
reads them: a commit and its date (a shallow or squashed history may lack the
commit), and the paths the note rests on, comma-separated, to its end.

```markdown
# <what it is about>

<one paragraph: what this note is for; what is _measured_, _read in the
code_, _inferred_ or _field-reported_>

Read at: `<commit>` (<YYYY-MM-DD>). Watches: `<path>`, `<path>`.

<the findings, with file:line refs>
```

## Owner decision - `INTENT.md`, Decisions

```markdown
- <date> - <the decision, in the owner's words>. (O<n>)
```

## Open question - `QUESTIONS.md`

```markdown
### <O|R><n> - <the question> _blocks M<a>-M<b>_

<why it matters, the evidence with file:line, the options; for the owner,
what the program recommends and why>
```
