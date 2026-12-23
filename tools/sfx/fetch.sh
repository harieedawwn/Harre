#!/usr/bin/env bash
# bash tools/sfx/fetch.sh [raw_dir=/tmp/harre-sfx]   downloads every raw recording build.py uses (about 60 MB, not committed)
# k/  = Kenney Foley (CC0) from the soundcn mirror, pinned    fs/ = Freesound CC0 clips from the FSD50K dataset, listed in sources.txt
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); raw=${1:-/tmp/harre-sfx}; mkdir -p "$raw/k" "$raw/fs"
if [ ! -f "$raw/k/.ok" ]; then
  t=$(mktemp -d)
  git clone -q --filter=blob:none --no-checkout https://github.com/kapishdima/soundcn "$t"
  git -C "$t" sparse-checkout set assets/kenney_casino-audio assets/kenney_rpg-audio assets/kenney_impact-sounds
  git -C "$t" checkout -q 7cbfbb3f56e8548b81fb26410bdcea657447d087
  cp "$t"/assets/kenney_*/*.ogg "$raw/k/"; touch "$raw/k/.ok"; rm -rf "$t"
fi
export raw
grep -v '^#' "$here/sources.txt" | awk -F'|' '{print $2, $1}' | xargs -P8 -L1 sh -c \
  '[ -s "$raw/fs/$1.wav" ] || curl -sfL --retry 3 -m 90 -o "$raw/fs/$1.wav" "https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/ccf1acaff12f3f4a4c10052dddafbb6d22152c9b/clips/$0/$1.wav"'
echo "raw recordings in $raw: $(ls "$raw/k" | wc -l) Kenney, $(ls "$raw/fs" | wc -l) Freesound"
