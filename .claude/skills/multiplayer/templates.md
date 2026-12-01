# Templates

What a run writes. Short on purpose: a brief is read whole by a fresh agent,
a report by the next session.

## Step brief - `isometrica/multiplayer/steps/NN-slug/BRIEF.md`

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

## Step report - `isometrica/multiplayer/steps/NN-slug/REPORT.md`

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
- <date> - <step NN or mode>: <what happened, one or two lines>; <commit>,
  <branch> (<merged | not merged>).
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
