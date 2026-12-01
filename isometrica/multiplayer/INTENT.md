# Multiplayer - the owner's intent

What the owner wants, in their terms. The program (`/multiplayer`, the root
skill `multiplayer`) works toward this and never rewrites it: a run adds a
decision here only when the owner gives one, dated and in their words. What
is still open is in `QUESTIONS.md`.

## The goal

Many players in **one shared isometrica world**, each founding and running a
city of their own in it - and that as a **generic** layer: isometrica gives
the mechanism, and any game built on the world (city-sim, food-rider, games
still to come) builds on it. Not locked to the two games there are; the idea
of the isometrica world is shared across them.

## Where it starts from

- Players have always played alone. First on predefined cities, all the same
  one; now generated ones as well, which no longer share one location.
- The game can now have a large world and many players, and the world's loop
  runs on a worker (isometrica's `docs/world.md`, steps 1-9).
- The gap the owner knows: players are not tied to a city - whoever plays can
  edit whatever they see.

## What the owner asked for, in order

1. **Join the shared world and found a city from scratch**: pick a place and
   a name. Kept simple on purpose.
2. Once that works: an extra step, **start from a pregenerated city** instead.
3. Maybe: the **world prefilled with generated cities** of its own.

Throughout:

- **A player is a profile**, reached by a **private unique URL** - the cheap
  unique id the game is entered with. Players do not share it unless they
  want to play one profile together.
- **Cities have owners**: the profile behind that private key.
- A player can **see their profile and their own city**, **change their
  name**, and **change their city's name** (otherwise generated cities all
  get names alike).
- **Login providers come later and attach to the same profile**: Telegram
  soon (playing via Telegram), maybe Google and others. All of them share one
  thing - a player has a profile - and they are wired to the cheap private
  URL id, not instead of it.

## Constraints

- **No auth for now.** The private URL id is the identity until a provider
  is added.
- **Generic first**: what is about the world goes in isometrica (and
  libraries in `shared/`); what is about one game goes in that game's folder
  (root `CLAUDE.md`, Packages). A new game must be able to use it without
  touching city-sim or food-rider.
- The repository's rules hold: data-oriented, tools first as `shared/`
  libraries with tests and a benchmark, lint and checks clean.

## How the owner wants it worked on

- **Not one long session.** The intent kept as a skill, progress kept in
  state files; any fresh session can be asked "how is the multiplayer roadmap
  looking, where are we, what is still to be done" and answer from them.
- The setup session (2026-12-01) took this in, checked it against the code
  and prepared the program; it **chose no technical solution**. Choosing is
  the program's work, with the owner deciding what is theirs to decide.

## Decisions (the owner's, dated)

- 2026-12-01 - Founding from scratch (a place and a name) comes first;
  pregenerated cities after it; a world prefilled with cities maybe, later.
- 2026-12-01 - Identity is a private unique URL per profile; no auth yet.
  Telegram login next, then perhaps Google and others - all linked to the
  same profile.
- 2026-12-01 - A city's owner is a profile. Player and city names can be
  changed by their owner.
- 2026-12-01 - The work goes as a program of short sessions, intent in a
  skill and progress in state files.
