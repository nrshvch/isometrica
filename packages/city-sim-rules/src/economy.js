/**
 * The game's economy, as a world asks for it (`Logic` options rules; isometrica's
 * skill `buildings`, rules.md): prices, the treasury, people, jobs, what a
 * building makes and costs. Given to every world of the game: the page's, its
 * worker's, the server's. All of the world's core comes with it, so not out of
 * index.js: a page's first load has none. The world's own default still, handed
 * on, till it moves here (docs/restructure/ECONOMY.md, steps 5 and 6).
 */
export { default } from "isometrica/core/rules";
