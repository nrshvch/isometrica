# Multiplayer - the owner's intent

What the owner wants, in their terms. The program (`/multiplayer`, the root
skill `multiplayer`) works toward this and never rewrites it: a run adds a
decision here only when the owner gives one, dated and in their words. What
is still open is in `QUESTIONS.md`.

## The goal

Many players in **one shared isometrica world**, each founding and running a
city of their own in it - and as many worlds as games want, shared between
games or a game's own - built in layers, each generic for the one above:

- **The engine** owns the generic multiplayer tools and systems - it owns
  the scene, so what any multiplayer game needs is its own. It stays
  abstract: the transport (a worker, a socket, a Cloudflare Worker, a tunnel,
  anything) is provided to it, never built into it.
- **isometrica** uses them and builds its huge shared world on top: cities,
  their owners, what a player may do in the world.
- **The games** (city-sim, food-rider, games still to come) build on
  isometrica's world. Not locked to the two games there are; the idea of the
  isometrica world is shared across them.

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
- **Generic first, by layer**: what any multiplayer game needs goes in the
  engine (its pure parts as libraries in `shared/`); what is about the
  isometrica world goes in isometrica; what is about one game goes in that
  game's folder (root `CLAUDE.md`, Packages). A new game must be able to use
  it without touching city-sim or food-rider.
- **No lock-in to a transport or a host.** Cloudflare Workers, Durable
  Objects, tunnels or whatever else are adapters handed to the engine from
  outside it, replaceable without touching the engine.
- The repository's rules hold: data-oriented, tools first as `shared/`
  libraries with tests and a benchmark, lint and checks clean.

## How the owner wants it worked on

- **Not one long session.** The intent kept as a skill, progress kept in
  state files; any fresh session can be asked "how is the multiplayer roadmap
  looking, where are we, what is still to be done" and answer from them.
- **Run at any point in time, like a developer back from a vacation.**
  Still smart and still knowing things, but the codebase has moved on: the
  program keeps its state and knowledge in mind, yet looks at the code every
  run and updates what it thinks.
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
- 2026-12-01 - "Since engine owns the scene, some generic multiplayer tools,
  systems etc. code should be owned by engine, rather than only by
  isometrica; isometrica should use this stuff and build its huge
  multiplayer world on top of it. The engine may need to be provided a
  specific transport, so that it doesn't lock on Cloudflare Workers, tunnels
  or whatever - the engine stays abstract."
- 2026-12-01 - "I could run it at any point of time, and while he has some
  knowledge it's not guaranteed it's relevant anymore, so the agent should
  keep its own state and knowledge in mind, yet still look at the code and
  update his thoughts - like a developer who joins the project after a
  vacation: still smart and knows stuff, but some of the codebase moved on."
- 2026-12-01 - Shared or separate worlds: both. "city-sim and food-rider may
  share the one world in future, but at the same time I could introduce
  another game in the isometrica setup with its own world" (a medieval
  village to build and conquer others, say). Having a shared world or
  several is pluggable, switchable by each game; isometrica itself does not
  really own which world instance it will have. (O1)
- 2026-12-01 - Multiplayer is the primary way to play. An offline mode with
  a single city may still be possible: kept as it is, the game's world on a
  locally running worker, or something like it. (O2)
- 2026-12-01 - A player can do what they can in single player today - build
  outside their own city, terraform and so on - but cannot affect anything
  inside the borders of other players' cities. (O4)
- 2026-12-01 - What stands outside a city's borders is not protected at all:
  "that's the idea of city borders - anything staying outside is basically an
  abandoned building or road; if someone builds a city around it, he can
  claim those." (O9)
- 2026-12-01 - One city per player. "He can migrate, and this happens
  naturally": a player built a city, earned some money, built outside it
  somewhere far away and destroyed the initial city - then by the game's
  mechanics the city centre and borders migrate to the new city, and the
  buildings left standing in the old one belong to no one, earn no money,
  and in future will decay. (O3)
- 2026-12-01 - Cloudflare: set up everything necessary on Cloudflare, and
  decide on the design and the services needed. (O6)
- 2026-12-01 - Old saves of single-player cities are not to be affected;
  they may be wired to or migrated into the single-player/offline game
  later. For now no design decision is sacrificed for old saves. (O2)
- 2026-12-01 - The program may decide on its own to run a review - when it
  sees, say, a lot of new commits since its last run.
- 2026-12-01 - What a player builds away from their city is nobody's the
  moment it stands outside the borders, and earns nothing for the city or
  the player. (R10's game rule)
- 2026-12-07 - The world decides what happens, not a page: "it should be
  core who decides, so that all player see the same picture if they watch
  the city. this sync across clients is actually a requirement, since every
  car is an agent and some of them may be other player cars driven by
  players, so this should be in sync across." Where at least one player
  watches part of the map with traffic, the core switches from the
  off-screen congestion model to the true traffic model. Made while the
  fire engines and police were built as the world's agents; the general
  decisions taken with it are `docs/decisions.md`.
- 2027-01-01 - The world knows no rules. "The world knows nothing of rules, it just
  is, and games are built in it; the city's rules must not be handed to the world,
  the world is used by the city." So where this file says isometrica builds cities,
  their owners and what a player may do, that is a game's, built on isometrica's
  world (`docs/restructure/CITY.md`).
