# Multiplayer - the roadmap

Milestones toward `INTENT.md`, in the owner's order, with what they stand on
put first. Each says what is true for a player (or for a game built on the
engine) when it is done and how that is shown - not how to build it: that is
decided by the program, step by step, in the two designs M0 writes - the
engine's `packages/engine/docs/multiplayer.md` and isometrica's
`packages/isometrica/docs/multiplayer.md`, as `docs/world.md` is in both.

Rules for a run (the skill `multiplayer`):

- A run changes a milestone's **Status** and **Evidence** only. Its outcome
  and its "done when" change only by the owner's decision (INTENT.md,
  Decisions), or by `review` with a reason in the run log that the owner can
  see.
- **Done** needs evidence: the test or tool that shows every "done when", by
  name, passing at a commit. Nothing is done because the code is written.
- The order can change in a `review`, with its reason. Milestones after M5
  are sketches until M0 has looked at them.

Status: `not started` | `designing` | `building (step NN)` | `done (commit)` |
`blocked (on what)`.

## M0 - The design settled

Outcome: a design for each layer - the engine's generic multiplayer, what
isometrica builds on it, what the first game adds - and the owner's
decisions that M1-M5 need.

Done when:

- `packages/engine/docs/multiplayer.md` exists: the engine's generic parts, the
  contract a transport and a host fulfil, what stays outside the engine.
- `packages/isometrica/docs/multiplayer.md` exists: what isometrica builds on the
  engine's parts, what a game provides, the options taken and those left
  aside, the steps for M1-M5.
- Every question in `QUESTIONS.md` marked _blocks M1-M5_ is answered - the
  owner's by the owner (INTENT.md, Decisions), research by the program (in
  the designs, with its reasons).
- `knowledge/gaps.md` checked against HEAD.

Status: not started. Evidence: -

## M1 - The engine's multiplayer core

Outcome: the generic parts - the authority that moves a world on and takes
commands, copies that play what it sends, hosts in the page, on a worker or
remote - are the engine's (their pure pieces `shared/` libraries), with no
transport built in. isometrica's world runs on them as it runs today.

Done when:

- The engine's own test runs a toy world - no isometrica - over an in-memory
  transport: commands in, copies the same to the byte.
- `npm run test:core` and `npm run test:shares` pass with isometrica on the
  engine's parts; the game plays as before, in the page and on a worker.
- No vendor in the engine: no Cloudflare, Durable Object, Node-only or
  tunnel code; every transport is handed in from outside.

Status: not started. Evidence: -

## M2 - One world, many cities

Outcome: the server's world is a world, not a city - an instance handed to
isometrica, which a game picks: shared with other games or its own (INTENT.md,
Decisions, O1). Many cities in it, each with one set of totals wherever its
shares are, and a directory of the world's cities (where, name, owner) that
can be read without opening shares.

Done when:

- A headless test like `test:shares`: two clients found two cities in one
  world; both run, save and open again; a client in reach of both sees both;
  city ids and names never collide; the same twice to the byte.
- Two world instances side by side: a client of each sees only its own, and
  a city id or name in one says nothing of the other.
- The world server runs those tests with no game imported (no city-sim, no
  food-rider), only world definitions, over a transport made for the test.

Status: not started. Evidence: -

## M3 - Players and profiles

Outcome: a player is a profile reached by a private link. A profile has a
public id, a name its player can change, and its cities. The world knows who
sent every command, from the server's side. Shaped so that a login provider
attaches to the same profile later.

Done when:

- A test with two profiles on separate private links: each acts as itself;
  a rename is seen by the other.
- The private key appears in no frame, save, directory row, log line, or
  (after entering) the address bar - checked by the test, not by reading.
- An unknown key does not reach anybody's profile.

Status: not started. Evidence: -

## M4 - Ownership and borders

Outcome: a city belongs to a profile and has borders the world keeps. A
player does outside their own city all they can in single player - build,
terraform, clear - but nothing inside another city's borders (INTENT.md,
Decisions, O4). What stands outside every city's borders is nobody's, and a
city whose borders grow round it claims it (O9). A city's centre and borders
migrate with what it has; what it leaves behind is nobody's and earns
nothing (O3). The world refuses what a player may not do, by rules the game
supplies: the engine the hook, isometrica the world's default, each game its
own rules.

Done when:

- A test: player B's build, clear, demolish and terraform inside A's
  borders are refused by the server, and no copy changes; B is told why. A's
  own commands work; B's building and terraforming outside any city's
  borders work as in single player.
- Something standing outside every city's borders - even A's - can be
  changed by B; once B's borders grow round it, it is B's city's.
- What A builds outside A's borders is nobody's at once and earns nothing,
  for the city or the player.
- A city's centre and borders migrate as the owner describes (O3), by the
  mechanism the design settles (QUESTIONS R10); what is left standing
  outside them is nobody's and earns nothing.
- A player acts only as a city they own; nothing a client says about who it
  is, or which city it is, is taken on trust.

Status: not started. Evidence: -

## M5 - Found a city in the shared world (first game: city-sim)

Outcome: a new player opens their private link, picks a free place and a
name, and founds a city from scratch in the shared world. Players can see
their profile and their city and rename both.

Done when:

- In browsers (in the spirit of the server's `test:server`): two players found
  cities; a place too close to another city is refused with a reason; two
  picking the same place at once - one gets it; renames are seen by the other;
  the profile screen shows the player's name and city, both editable; a
  player with a city cannot found a second (O3).
- Offline play still works as the owner decided (INTENT.md, Decisions, O2):
  a single city in a world on a local worker, as today. Old single-player
  saves are left as they are - not deleted, not rewritten - though no design
  bends to keep them playable.

Status: not started. Evidence: -

## M6 - Neighbours in sight

Outcome: a player sees the cities round them, beyond their own city's share.

Done when: a city across a share's edge is drawn with what stands there, not
the noise's ground; the bytes a second it costs are measured.

Status: not started. Evidence: -

## M7 - Live

Outcome: the shared world deployed on Cloudflare (INTENT.md, Decisions, O6)

- dev first, then production - with every service it needs set up there,
  through a host adapter outside the engine, and kept up: pages connect again,
  shares sleep and wake, limits on sockets and on making profiles, its cost
  known.

Done when: on the dev deployment, two real devices play one world for a day;
a report with the numbers.

Status: not started. Evidence: -

## M8 - Start from a pregenerated city

Outcome: instead of a blank city, a player picks a generated one - size and
place - and it is built there, theirs.

Status: not started. Evidence: -

## M9 - A world with cities of its own

Outcome: the world has generated cities nobody founded, placed by the world.
Whose they are and what players may do with them: to be designed.

Status: not started. Evidence: -

## M10 - Logins

Outcome: Telegram, then others, linked to an existing profile; the profile
reached by the private link or by any linked login.

Status: not started. Evidence: -

## M11 - What is nobody's decays

Outcome: buildings and roads that belong to no city - left behind when a
city moved on (O3), or standing outside every border (O9) - decay over time,
as the owner means to have it later; city-sim's `docs/multiplayer.md` sketches
ruins that stay.

Status: not started. Evidence: -

## All along - generic, by layer

Checked in every `review`, not a milestone:

- The engine knows no isometrica, no game and no vendor; its multiplayer
  parts run over any transport handed to them, and a test of its own runs
  them over one made in memory.
- The world server and its tests import no game; what is a game's is in that
  game's folder; a second game (food-rider, or a game of a test) could use
  the shared world without touching city-sim. A courier with no city is
  still a player.
- Cloudflare (or any host) is an adapter at the edge, swappable without
  touching the engine or isometrica.
- isometrica is handed its world instance and never picks it: shared by
  games, a game's own, or offline on a worker are the same code.
