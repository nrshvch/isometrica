/**
 * What answers a call in the city (core/responders): a row a kind - the
 * body type it is drawn as (shared/gen/vehicles), its pace (a share of a
 * car's, as the vehicle's own), whether it keeps to the roads, and what it
 * does there: fights the fire (core/fire fight), or stands across the road
 * shutting it (core/closures).
 */
export default [
  { name: "firetruck", speed: 0.8, roads: true, fights: true, shuts: false },
  { name: "police", speed: 1.1, roads: true, fights: false, shuts: true },
];
