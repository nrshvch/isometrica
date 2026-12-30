# Templates

What the orchestrator writes and what a subagent hands back. Short on
purpose: a brief is read in full by a fresh agent, a report by the
orchestrator.

## Step brief - `packages/engine/perf/steps/NN-slug/BRIEF.md`

```markdown
# NN - <one line: what this step does>

Priority: P<n> - <its thesis> | Backlog: B<n>

## Goal

<the question this step answers, or the change it makes; one paragraph>

## Scope

- Files: <paths it may change>
- Not: <what it must not touch>

## Constraints

- The skill's §1 and §6 hold (`.claude/skills/engine-perf/SKILL.md`).
- New behaviour behind `<flag>`; the old path stays until the gate.
- A step that runs something which commits or pushes (the GPU script) tests
  it only with output to the OS temp dir - the permission classifier
  refuses a run that could commit.
- Every file:line here and in `knowledge/` is from its as-of commit: open
  the code before acting on a ref; list the ones that moved in the report.
- <step-specific ones>

## Look-ahead

- Expected gain (counts model): <term: from → to, at which scene/scale>
- Enables / forecloses: <...>
- Cheapest spike: <...>; kill criterion: <...>

## Acceptance

- C: <counts that must move, and how far>
- U: <if any>
- V: frame hashes unchanged (or: the agreed change)
- Checks: `npm run perf:check` clean
- G questions to queue: <if any>

## Commands

<the scripts to run - one per question>

## Report

`REPORT.md` beside this brief, in the template's shape: at most 400 words and
one table, no pasted logs (if the Write tool refuses the file, write it with a
shell heredoc). Commit on the program branch as
`git commit -m "<one-line subject>" -m "<body, at most five lines>"` - the
subject alone on its line; don't push.
```

## Step report - `packages/engine/perf/steps/NN-slug/REPORT.md`

```markdown
# NN - <title>: <adopt | revert | inconclusive>

<three lines at most: what was done, what it showed>

| scene | config | axis | before | after | Δ   |
| ----- | ------ | ---- | ------ | ----- | --- |

- Drawbacks met: <...>
- Surprises: <...>
- Knowledge that no longer holds: <note, claim, what the code says now>
- GPU questions: <for STATE.md>
- Next: <what this suggests>
```

## LEDGER entry - `packages/engine/perf/LEDGER.md`

```markdown
### R<n> - <change> - <adopted | rejected> - <date>

- Priority / backlog: P<n> / B<n>; step NN
- Gain: <axis, scene, config: before → after; run id or commit>
- Drawbacks: <each one>
- Why justified: <...>
- Forecloses / enables: <...>
- Off switch: <flag, or the commit to revert>
```

## BACKLOG candidate - `packages/engine/perf/BACKLOG.md`

```markdown
### B<n> - <title>

- Cost term: <time | objects | pixels> - <what drives it, how it grows>
- Waste today: <with file:line>
- Floor: <the least it could be>
- Levers: <industry> / <agentic>
- Expected gain (counts model): <...>
- Cost / risk: <...>
- Drawbacks: <...>
- Forecloses / enables: <...>
- Axis: <C/U/G/V>; cheapest spike: <...>
```
