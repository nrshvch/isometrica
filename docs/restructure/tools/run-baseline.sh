#!/bin/bash
# reruns every check in the clone, one at a time: run-baseline.sh <repo> <logdir>
R=${1:?repo}; L=${2:?logs}; mkdir -p "$L"; cd "$R" || exit 1; : > "$L/summary.tsv"
c(){ n=$1; shift; s=$(date +%s.%N); timeout 3000 bash -c "$*" > "$L/$n.log" 2>&1; x=$?; e=$(date +%s.%N)
 printf '%s\t%s\t%.1f\t%s\n' "$n" "$x" "$(echo "$e-$s"|bc)" "$*" >> "$L/summary.tsv"; }
c lint npm run lint
c format npm run format:check
c test-shared "npm test -w shared"
c test-world-sync "npm test -w world-sync"
c test-terragen "npm test -w terragen"
c test-ground "npm test -w ground"
c test-engine "npm test -w engine"
c test-isometrica "npm test -w isometrica"
c test-isometrica-view "npm test -w isometrica-view"
c test-city-sim-rules "npm test -w city-sim-rules"
c build-city-sim npm run build:city-sim
c build-lab npm run build:lab
c core npm run test:core
c cities npm run test:cities
c traffic npm run test:traffic
c shares npm run test:shares
c server "npm run test:server -w city-sim"
c worldmap-check "npm run map:world -w isometrica-view -- --check"
c multiplayer-status npm run multiplayer:status
c 3d npm run test:3d
c contract npm run test:contract
c bench-shared "npm run bench -w shared"
c bench-world-sync "npm run bench -w world-sync"
c bench-ground "npm run bench -w ground"
c pan3d npm run test:pan3d
c pan3d-prod "npm run test:pan3d -- --prod"
echo done >> "$L/summary.tsv"
