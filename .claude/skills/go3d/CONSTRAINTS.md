# The owner's constraints

The owner's, not the program's. **No run edits this file** except to add
what the owner said, in their words, dated. Don't relitigate.

From the brief, 2026-12-19:

- The goal: "convert to 3d lowpoly graphics". Why: "having this nice world we
  have, we now want to rotate around and look in distance"; 3D "is also more
  acceptable and interesting for player today".
- "for some while it maybe developed in parallel with 2d version."
- "pixely look in screen pixels gets dropped, but textures still can have
  pixelated look, in voxels like, e.g. as minecraft did."
- Approaches specific to the pixel look are "identified and listed, most
  likely to be dropped anyways, or adapted in 3d" (INVENTORY.md).
- "instead of custom engine we use threejs or babylonjs"; the "scene graph
  and related stuff can (if needed) be replaced".
- "ui stays as-is."
- Phases, so that it stretches over many sessions.
- Verification: auto-tests of a few game mechanics ("world, panning,
  rotating, building, roads, etc"), visual ones, and unit tests "for what
  will be kept after migration". Each component - the engine's scene graph,
  its rendering, asset management, isometrica's terrain, its world assets,
  city building - covered by isolated tests, so the job splits into smaller
  jobs.
- "use agentic approach to keep context usage low, and be meaningful about
  token usage (dont sacrifice quality, pick relevant models)."
- "u can drop food-delivery game for this."

Answers, 2026-12-19:

- Camera: free orbit, tilt capped - perspective, the horizon never shows.
  The far view is a later program, not this one.
- Look: a new art direction - the generators are reference, low-poly assets
  designed afresh.
- 2D: frozen (bug fixes only), engine-perf paused, world and rules work goes
  on; food-rider is not migrated; 2D, its engine and food-rider are deleted
  at the cutover.
- Library: three.js, confirmed by a spike with a kill criterion.

2026-12-19, later:

- "migration should happen on latest terragen, so terragen is already part
  of 3d game." (The terrain program, branch `claude/terrain-plains-round08`:
  the 3D work is built on it.)
- The engine's events: "can be fixed, or some readymade npm package can be
  used, only my requirement to it is having it as performant as possible, if
  its needed at all, maybe its better to take different approach instead of
  events."

2026-12-19, on the spike:

- "ive checked on my pc the perf is ok, but you know, we still should
  follow best practices and have LoD and other perf optimizations. most
  likely as building will have all the detail then zooming out will drop
  the fps. so lod, and other perf optimizations should be applied
  (instanced batching etc etc)."

2026-12-20:

- The camera: "straight down is allowed too, tilt limit introduced only to
  hide horizon, other than that is a free rotation cam."
- The horizon: "if mountain affects the view on horizon then we can still
  have a fixed tilt angle, and just always have a fog on the horizon."
- Round 01, the look: "faceted, but will finetune and work on this later
  more". "I'm into low poly usually": a pine (more a fir) is "2 or 3
  three-sided pyramids stacked onto each other and even a bit pulled over
  onto each other", with "one tall three-side pyramid as a trunk underneath
  the most bottom leaf pyramid"; a regular tree like an oak "maybe it's
  some kind of bubble stacked"; a cloud "2 or 3 spheres".
- The order: "For now I want just that we have a world at first, the big
  world, scalability, all this stuff, cache performance when you generate
  the terrain meshes, and so on and so on, the trees, all this stuff."

2026-12-20, later - these replace what they contradict above (the new art
direction, the frozen 2D beside 3D, `?view=3d`):

- Textures are allowed: "the low poly in my case doesn't mean we don't use
  the textures at all ... the bump maps, their normal maps ... Rather than
  detailing the mesh, we can create a texture detail, so it's all allowed
  ... we should kind of leverage this". Far away: "we can draw some decals
  instead of 3D models of trees as a LOD."
- The assets: "All of our assets are already kind of low poly actually ...
  we just have to convert those to actual, maybe 3D models or some kind of
  generator."
- An asset viewer for models and their states replaces the sprite lab -
  "something to focus later on".
- Now, an alpha: "detect the features we have and migrate maybe some few
  buildings, some roads, some tool ... the whole game flow working and
  having the world, but we can skip the variety for now ... Maybe one
  variation of one building ... Some few cars maybe ... I would like to see
  some alpha."
- 2D is dropped on this branch: "we don't need the switches in the URLs,
  because I don't care about the 2D version in this branch anymore. You
  just drop it if you don't need it and make the 3D the default" - the 2D
  game lives on in other branches. "you can drop all the stuff we don't
  need".
- Demos: "you will be providing me some demos, and I'll open the URL and it
  will work right away rather than me adding some query params ... I'm
  verifying the work by simply opening the URL you provide me. That's it."
- "Let's do the migration depth first, and then we go wide ... breadth
  first."

## 2026-12-20, after the first alpha (step 09): "looks like crap actually"

- The gate: "lets proceed in such a way, that we also would have a senior
  model verifying the result before saying its time for me to look at, of
  course only the scope the step actually focuses on. The verification
  should check that 3d variant properly migrates the existing game and its
  features."
- Wrong in step 09, in the owner's words:
  - "the cars for some reason have different scales";
  - "the asphalt roads dont connect properly and have weird slopes, like a
    straight road having a slope across the road";
  - "new fir trees have their pyramids with different rotation, making
    them look weird"; "the oak is made of multiple spheres looking weird";
  - "no snow shader on them similar to what we had in 2d";
  - "shadows are broken for fir trees"; "no cloud shadows";
  - "lighting setup looks not like it was - vibrant, warm";
  - "the tile transition between water-land, snow-nosnow, sand-grass and
    any other transition"; "no ice".
- The ground's look: "would like to drop the 'hard edged terrain' openttd
  terrain look, and I would play with normals a bit, and had the
  lit/shadows on the terrain be a bit smoothed out, making a terrain look
  smooth, yet still the grid shows it as a hard looking grid as it was to
  help players place stuff - I may gave my own solution here, but I did so
  just to describe the idea, proper solution design is up to you."
  (Orchestrator's reading: this replaces "faceted" for the ground; models
  stay low poly.)

## 2026-12-23, the owner's look at 09c + 09d

- Liked: "The image in general looks okay. I like the terrain. I like the
  water and tiles. They indeed look like something we had in a pixelated
  game, yet made in a 3D. ... quite happy about the looks and the color
  palette." "I also like the car scales and proportions." "The roads are
  nice, I like them. The shore is nice."
- Models (cars): "the issue is not ... that they're low poly or basic.
  Issue is ... the way they're drawn. For example, the window on a car is
  not a texture, it's another cube, and it's kind of sticking out of the
  car." The body is two boxes, the upper narrower than the lower: "this
  makes the visible ridge". Wanted: "either both boxes should be of same
  width, like making it like seamless car body, and a windows as a texture
  at least, or as a decals ... not seeing that the window is sticking
  out. And ideally ... the one monolith body with the slightly sloped
  windows, sides, and sloped windshield, and ... slope to the narrower
  roof ... So like realistic model."
- Models (buildings): the same: "sticking windows and sticking like
  decorations of a building, where I would like to see more like on a
  texture. Sometimes, not all of it". "All those defects on the models,
  they were not visible in the pixelated game because they were ... hidden
  behind the pixelation, but right now they're quite visible."
- How: "there should be one specific phase where we are doing the models,
  and one specific model based verifier, I believe. Otherwise, I'm not
  sure we can get nice models."
- Life: "we had a farm ... we also had the sheep on a farm, and cows, as
  well as some other living creatures in the world, and these are missing.
  I would like to see them because they're kind of part of the world."
- The map dialog (was so before 3D):
  - "I kinda can't normally scroll it." Speed it up: "leveraging the GPU
    somehow ... or maybe creating some PNGs ... like a Google Maps, where
    you have this pre-generated or cached ... map views on different
    detail levels. Currently we draw it all the time, and even if we just
    ... cache the thing that we draw ... locally on the user PC ... it
    would make the map experience a lot better."
  - "the map is not quite descriptive": high mountains on the map are "some
    medium hill" on the ground, green grass, "only 10 steps maybe higher".
  - "the map and the real world doesn't correspond with the colors. We
    don't have the snow peaks on the mountains." "the map should show the
    snowy, deserty ... biomes, as well as ice and water, and 2 steps of
    water depth that we actually have in the world"; the stony cliffs
    too; "so that the map dialog actually represents the real game view".
  - Height on grass: "for a grassy land, a green gradient for the slopes,
    rather than green going into brown".
- "Continue with what you're working on, like the stuff you don't like."
  (Orchestrator's reading: finish 10-world; then a models phase with its
  own verifier - cars first, then buildings and the farm with its
  animals - and a map step. The map's colours are view work; whether real
  mountains are too low is the terrain program's question, not go3d's.)
- The grid (same day): "The grid is always shown on the terrain. I would
  like it to be toggleable as we had it in the original game." "when fully
  zoomed in, the grid looks too thin. It's like 1 px only ... not feeling
  like a grid, but rather ... some kind of gap between the tiles. ...
  let's start with 3 pixels width of the grid on a zoomed in, and as I
  zoom out ... we don't keep the 3 pixels. We just scale it out with the
  rest of the grid. So it's relative ... to the terrain." "semi-transparent,
  blackish, so that the actual terrain is visible through it."
- The tools (same day): "at least a terrain modifier tool and road tool,
  because currently those don't work anymore. I can't stretch them and
  resize, and they don't have those handles drawn on the ground ... Can't
  use it, but I would like to see how it looks, how the road bases look.
  So just to test the terrain as well, see how they play together."
- The map again (same day): "the mountains are okay now ... The generator
  is fine. It's something with the map representation." "switch just to
  real world colors that we actually have in the game rather than height
  map, and improve ... the panning and the showing the map, because
  currently it works pixel by pixel each time and it's quite slow."
  On mobile "the dialog of the map takes the whole window, while the map
  itself is quite small inside it because of all the axes": "The axes can
  be drawn as a text over the map"; "the map could take almost whole
  width, and the buttons as well could be rendered over the map, just
  like we do for the real terrain". "drop the specific coordinate go to
  input, we don't need it. And the plus minus buttons can be replaced
  with the pinch zoom." Directions: "on the map we should show not just
  our location, but also ... our direction where we're looking. Like ...
  on a Google Maps ... your dot and some cone-shaped stuff".
- The hours (same day): "I need a daytime cycle toggle because I can test
  the shadows, especially the terrain shading. ... I'm expecting that the
  higher mountain should drop a shadow maybe, or at least be kind of
  noticeable because one of its sides is much darker."
- The cone, no compass (same day): "we don't need the compass in the
  game ... I just open the Google Maps and I see exactly what I'm looking
  on and in what direction should I go ... We just ... add this cone or
  triangle ... It should show the direction my camera was looking at ...
  And when I've moved somewhere as well, it should ... be kept. So ... it
  always shows the direction I'm looking at." "we can drop the satellite
  view button, because now we have this free camera."
- The world's things (same day): "we should check that we have the assets
  we had in the pixelated game. ... I don't see rocks anywhere ... we
  should have some rocks. Maybe not the ones replicated specifically ...
  but more in the style that we have." "we don't have this fallen tree
  trunk somewhere in the forest". "we don't have pine trees ... we also
  had a lot more tree types in original game." "isometrica as well has
  rocks, and snowy mountain tops ... to be added."
- Weather (same day): "I would like to see some weather and some snow
  falling ... let me know how the falling snow ... and wind should be
  designed and visible in a 3D game". "we need those extreme weather
  conditions. We don't need the weather that we've disabled in the
  original game. Skip it entirely. There was some rain ... I'm speaking
  here mostly about the snow."
- Snow cover (same day): "how the roofs of the houses and the roads would
  be snow covered when they are built in a snowy region, or if ... I ...
  adjust the temperature setting and the snow area will move closer
  towards the center ... cities in the greenlands ... would also start
  ... be covered with the snow ... in some future we can create a climate
  script ... which gradually moves the snow line".
- Also named as the world's: "the forest sounds, the ocean sounds, the
  wind sounds ... the animals ... the map". "let me know if you find
  something else that was in the isometrica that I haven't mentioned."
- Order (same day): "let's focus on this one [the world], and maybe a
  car ... with 3D models. I will get back to this." "that terrain
  generator tool as well done, but it's like the last after the
  isometrica done."
- Water (same day): "We had this water animation ... making it feel less
  like plain and more like a bit living. I'm not saying we should copy
  paste that shimmering effect we had in the pixelated variant, but maybe
  ... with the shaders or with the light, some effect making it ... more
  realistic. And maybe we can add this waves hitting a shore a bit. ... I
  believe all the games do this with the shaders."
- What to skip and keep (same day): church bells and the town's hum:
  "You can skip this." Fire, blasts, ruins, bulldozers: "the city stuff.
  We'll get back to this ... it's not the isometrica step." Thunder and
  lightning: "skip this because it was disabled." Chimney smoke: "skip
  for now". Night: "the street lamps and the headlights can be skipped
  for now, but the cycle should be done. I want to see at least the sun,
  the shadows, and the night forest."
- Creatures (same day): "There was farm creatures, but there as well was
  some bears and non-farm creatures, which we should add". "Add the
  rocks. Add all the trees, cactus, stumps, and fallen trunks. And all
  the stuff that we're missing from the ... fauna and trees."
- Falling snow (same day): 2D's "had a volume to it and it was relative
  to the space ... looking from the top ... you would see ... snowflakes
  falling just down ... unless the wind blows them to the sides." "if
  you move the camera, the snow stays where it was falling, so we don't
  keep the snow static to the viewport." "I liked the effect we had in
  the pixelated game. It was quite realistic snow." "you can use
  particles". Blizzards: "the previous variant ... was good as well. We
  can mimic that, or if you have another idea ... implement that, and
  we'll see how I like it."
- The HUD's zoom buttons (same day): "zoom buttons on gui over terrain
  can be dropped from now".

## 2026-12-23, the owner's look at 10b (the hours)

- Clouds over shadows: "it's quite weird to see that the clouds over the
  trees still keep the tree shadows visible. I believe I specifically done
  this other way in the pixelated game ... this was actually specifically
  done in a way that the shadows of a cloud hide the tree shadows, and I
  see that you've been took another direction and kinda improvise
  something rather than migrated stuff." "We don't want to miss some
  features here" - read 2D's code and migrate what it did; a difference
  from 2D is not a builder's or a reviewer's to accept.
- A cloud's shadow by the sun: "Cloud stands still, and as sun moves, the
  cloud shadow should be also kinda moving. The shadow, the cloud itself
  stands on a place somewhere in the sky, but as a sun rotates around it,
  its cloud shadow is being dropped differently. We should account to
  this."
- A mountain's shadow: "you also have some trees atop the mountain. So
  when the sun goes, it drops the shadow of the trees somewhere far away
  from the mountain, but it doesn't drop the shadow from the mountain
  itself, and it looks like the tree is hanging ... you even can't tell if
  it's from this specific tree or where did the shadow actually come
  from."
- The day's steps: "you have a day cycle done in some small steps, and
  then I actually can see ... how the tree shadows jump like a bit because
  the time have shifted. It's not quite acceptable here because in a
  pixelated game variant we had the smoothly going sun cycle all the time
  ... the time should switch smoothly, shadows should move smoothly."
- Dynamic shadows: "the lightning from the cars in the future can as well
  drop shadows, so it's quite a dynamic shadows. We should try to do this."
- What a tap hides: "we also had those features like if you tap a screen,
  then even if the grid is toggled on, the grid still disappears and all
  the texting disappears and the city borders disappear. We missed this
  feature as well."
- The city's border and the tools' marks: "the city borders itself was
  dashed, and the thickness of it was even bigger than the grid had. But
  right now it's thin, like 1 pixel, it doesn't look good. Same applies
  maybe to tire [tile] selector tools, where you actually place the roads
  and so on. They should also have the similar border, but just not
  dashed with the filled in ... So you should replicate the stuff we had
  in the game."
- Headlights' shadows: "maybe it's not that necessary. Maybe we should
  enable it only on the closest zoom, but for now we can skip it."
- 2D's code is the specification: "From now on, please use the either the
  deleted code or just use another branch where the existing 2D game is
  still live and just replicate from it. Basically, this game in 3D is
  only the rendering level, and only that features are dropped that were
  specific to the pixelated game. Everything else in the end should be
  migrated ... as it was, with all the booms, bangs, fire smokes, and
  tools used, and weathers ... pay attention to the existing code of the
  game when you take decisions."

## 2026-12-22, the owner on the camera's differences from 2D

Asked about 10e's review list (no Q/E quarter turns, no top view with
north up, no turning by a drag from the screen's edge; 3D's pinch zooms
about the screen's middle and tilts; the view opens at tilt 45 where 2D's
was 30):

> no q/e, no top view, no turning by drag from screen edge - all of this
> ok! current pinch zoom is also good. views can open at 30deg tilt as it
> was by default, but also should simply preserve last tilt

## 2026-12-22, the owner on placeholder buildings

> Don't waste much time on placeholder buildings. We care only about the
> ones we actually use. Like the farm you had there, farmstead, or how is
> it called, but the placeholders, just don't spend time on them. So make
> sure the croft works okay, the cars are okay, the ones that actually
> imported, the trees are okay.

## 2026-12-23, the owner on shadows under a cloud

> regarding the cloud shadow covering the tree and cliff shadow the rule
> that was present in 2d game is not forced. What i want for real is
> having those shadows act realistically. e.g u are still getting some
> diffused light when tree is in cloud shadow, and tree shadows may gets
> diffused too or barelly visible , and so on. This is just an idea, not a
> solution to implement right away but rather think of realistic approch
> which 2d only tried to mimic due to limited technical capabilitires.

So for light, 2D's rule (a cloud hides things' shadows, never the
relief's) is not the specification: what the real sky does is. The
orchestrator's reading, given to the light's builder: one model for every
caster - a cloud takes away the sun's direct light by its thickness and
leaves the sky's diffuse light; a shadow, whoever casts it (tree,
building, cliff, mountain), takes away direct light only. Under a thick
cloud no shadow shows because there is no direct light to block; under a
thin one shadows are faint.

Asked how much of the sun a cloud takes (0.9 as built, the reviewer
recommending 0.8 for a cloud's middle too dark at noon), the owner,
2026-12-23:

> go with 80%

## 2026-12-25, the owner's look at the light, overlays, models and nature

Verbatim, in Russian; structured in English in `packages/isometrica-view/go3d/TODO.md`.

> Итак, я потестировал, я посмотрел, мне понравился свет, тени от гор появлялись и падали. Единственное, в 12 часов дня, когда солнце стоит сверху, и ты смотришь на гору сверху с камеры, не всегда понятно, что она гора, потому что свет падает равномерно, тени конкретно нету, ты не особо замечаешь, что это вот какая-то гора.
>
> По гридам, значит, сетка мира мне не очень понравилась, а сетка границы города очень классно выглядит. Ну, не сетка, а просто граница города. Ее толщина вот такая, какую я ожидал. Предлагают для ландшафта и прочего делать такую же толщину, но с одним но. Сетка больше не включается целиком на весь ландшафт, она включается тогда, когда ты редактируешь что-то. Например, в 2D-игре, когда редактируется ландшафт, поднимается, опускается, то рисовалась такая сетка, которая уходила вдаль и показывала изменения клеток, которые ты будешь делать. Ну, то есть она была просто сетка вокруг того места, которое ты редактируешь. Так вот, я предлагаю впредь, когда мы ставим дороги, ставим дома, редактируем ландшафт, что-то сносим, да, выбираем, то вот тогда вокруг этого места рисовать сетку, там, не знаю, радиуса там, на 4-5 клеток, да, такую плавно убывающую в прозрачность вокруг выбранных клеток конкретного здания там, или места, в котором что-то будет делаться. А сетку на весь мир вообще в тогле отключить, ну, оставить ее как опцию, да, для сравнивания, но, в принципе, я считаю, она больше не нужна, поскольку мир уходит вот в такой жесткой тайловости и становится как бы мягким, сглаженным, и эта сетка, она не сильно нужна. Она нужна только тогда, когда мы ставим здание, чтобы понимать, где мы находимся, и как здание будет склеиваться. Ну, что склеиваются они, по сути, сеткой.
>
> Так, затем модели классные, машины классные, животные. У животных и машин, например, у волка, его можно было корпус его сделать, волка, целиком одним блоком. А у него, например, сделаны такие искусственные закругления, такие как перепады. Например, у хвоста там на задней части такой, как еще один блок упирает. И похожая ситуация с автобусом. Вместо того, чтобы сделать закругленную крышу автобуса, у него как будто выпирала одна панель сверху с жестким бортиком изнутри. Эти вещи, по-моему, можно убрать, и такое можно было обработать простецкими текстурами и бампмапами, нежели пытаться это как-то отдельными полигонами делать. Но в целом машины классные.
>
> А фермы, да, из замечаний я бы хотел, чтобы у фермы все-таки ушла эта мятного цвета базовая пластина, на которой стоит все, ну, типа трава. Сколько у нас сам весь мир трава. И стоило бы просто на этом ставиться. А если мы хотим сделать под зданием какой-то другой цвет, ну, например, представим ситуацию, мы ставим здание в пустыне, да, и оно начинает что-то растить. Я считаю, та клетка, которая под зданием, она должна становиться земляной или зеленой. Вот как примерно, когда мы сносим что-то в 2D-игре, мы сносили, ну, просто очищаем клетку бульдозером, и эта клетка становится землей и плавно переходит в траву в соседних клетках. Такой плавный переход, потом зарастает. Так вот, а что если сделать не землю плавной, а траву на песке? Или если это ферма, то действительно на траве земля вот такая вот, то есть это ферма, и в ней вот так вот земля там распластается. Если две рядом стоят, то у них какая-то граница более жесткая, там у одной трава, у другой земля, и вот как-то они с этим соживаются. Или какой-то плавный переход между ними на границе клеток. Таким образом, не надо будет эту подкладку, и можно будет прямо на настоящем ландшафте рисовать.
>
> Деревья классные, кактусы классные, север нормальный. Про перформанс я выразился в другой сессии, то есть я чувствую, что не плавно иногда крутится камера, поскольку меняется обзорность и там погружаются другие чанки. И, видимо, это как-то влияет на основной тред, в котором я работаю. Я считаю, что это надо разносить по тредам и оптимизировать. Да, пыль была прикольная. То есть, ну, мне многое понравилось. Получилось в целом классно. То, что животные ходят сквозь здание, это нормально. То, что нет пеньков от поваленных деревьев, нормально. То, что они не двигаются на ветру, пока тоже нормально. И да, мы не строим деревья, мы только их сносим. Про клетку, сетку я выразился. И, пожалуйста, перечисли мне фичи, от которых ты отказался, которые были только для 2D.
>
> Также мне немножко не понравился туман. Когда я приближаю, туман как будто ближе становится, когда отдаляю дальше. Немножко противоестественно. На мой взгляд, когда я отдаляюсь, я должен, наоборот, видеть меньше. Сколько как бы между мной и землей становится больше воздуха, я не вижу так далеко. Также я бы попробовал какую-то, может быть, не ортогональную камеру, а перспективную, но с такими углами, что она почти ортогональная. Что-то вот такую легкую перспективность дал бы.

And on what was learnt: when the next building or cars are made, the rules
gathered here are to be reused - checklists for models, houses, nature,
trees, everything done in this session - kept as learnt knowledge for
later sessions (now the `modelling` skill in `isometrica-view/`). The remarks
above are to-do for next sessions, not for that one.

## 2026-12-25, the owner on the list of features dropped with 2D

Given the 20 rows of the LEDGER marked "dropped". Ideas to write down, not
to build at once (`packages/isometrica-view/go3d/TODO.md`, 9-12). Turning by a drag from
the edge, let go on 2026-12-22, is wanted back.

> Все так. А 20 пунктов, там из интересного такие вещи. Например, у нас сейчас машины могут поворачиваться под любым углом, но они все еще поворачиваются с ступенями, хотя мы могли бы уже делать абсолютно плавный поворот. Ну, там куда-нибудь разворачиваются или делают поворот. Также они могли бы уже немножко потряхиваться, когда едут, то есть такую вибрацию создавать, особенно легковые маленькие. Это как идея.
>
> Про полупрозрачность зданий, когда ты рядом что-то строишь, что здания вокруг должны тоже как-то быть прозрачными. Но наши ситуации уже не прозрачными, а должен реализоваться этот эффект, когда что-то, что находится между камерой и точкой, на что мы целимся, этот объект либо срезается, либо, ну, такой как кулинг включается. Ну, это типичный эффект, когда объект уходит сквозь камеру. То есть, если мы приближаем камеру в объекте, он уходит. Вот этот, ну, кулинг, да. И вот что-то похожее надо использовать здесь. То есть, если мы что-то строим, то то, что у нас было перед носом, от него, по сути, должен остаться только, может быть, там, не знаю, только основание или там, если это было здание, только его там нижние этажи и так далее. Ну, насколько это возможно.
>
> А также мне нравилась фича, когда мы могли тянуть палец от края экрана на мобильнике, и это крутило камеру. Сейчас, если ты играешь на телефоне, тебе, чтобы крутить камеру, тебе надо этот щипок использовать, pinch-zoom и так далее, что неудобно, и я вообще люблю преследовать идею, что можно играть одной рукой. И в данной ситуации pinch-zoom нужен для зума, это да, но ротацию можно было заменить ротацию довольно часто, такое явление, когда ты хочешь покрутить. И вот тянуть с края, оно хорошо работало, мне нравился этот паттерн. Про зум пока еще не решил, но может быть просто кнопки вернем. Плюс-минус, это будет зумить, ну, как альтернативный вариант pinch-zoom. Также эти фичи можно было бы включать-выключать в сеттингах, чтобы это кого-то не мешало. В общем, это тоже идея, которую стоит записать.
