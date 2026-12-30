#!/bin/bash
# file list of a built dist: size, sha256 (12), path - dist-print.sh <dist>
cd "$1" && find . -type f | LC_ALL=C sort | while read -r f; do printf '%9d %s %s\n' "$(stat -c %s "$f")" "$(sha256sum "$f"|cut -c1-12)" "$f"; done
