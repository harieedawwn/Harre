#!/usr/bin/env bash
# bash tools/sfx_fetch.sh [out_dir=public/sfx]
# Real recorded Foley from Kenney's CC0 packs (kenney.nl), pulled from the soundcn GitHub repo
# (GitHub is reachable from the sandbox and Claude Code cloud; asset sites usually are not).
# Converts the useful ones to 48 kHz WAV with plain names. Skips the arcade/sci-fi/jingle/voice packs on purpose.
set -euo pipefail
OUT="${1:-public/sfx}"; TMP="$(mktemp -d)"; mkdir -p "$OUT"
git clone -q --depth 1 --filter=blob:none --sparse https://github.com/kapishdima/soundcn "$TMP/s"
# only the Kenney (CC0) folders: the repo also holds non-CC0 game sounds
git -C "$TMP/s" sparse-checkout set assets/kenney_casino-audio assets/kenney_rpg-audio assets/kenney_impact-sounds assets/kenney_interface-sounds
A="$TMP/s/assets"
conv() { ffmpeg -loglevel error -y -i "$1" -ar 48000 -ac 2 -c:a pcm_s24le "$OUT/$2.wav" && echo "$OUT/$2.wav"; }
i=1; for f in "$A"/kenney_rpg-audio/bookFlip*.ogg;   do conv "$f" "page-turn-$i"; i=$((i+1)); done
conv "$A/kenney_rpg-audio/bookOpen.ogg"  book-open
conv "$A/kenney_rpg-audio/bookClose.ogg" book-close
i=1; for f in "$A"/kenney_rpg-audio/bookPlace*.ogg;  do conv "$f" "book-place-$i"; i=$((i+1)); done
i=1; for f in "$A"/kenney_rpg-audio/cloth*.ogg;      do conv "$f" "cloth-$i"; i=$((i+1)); done
i=1; for f in "$A"/kenney_casino-audio/card-slide-*.ogg; do conv "$f" "card-slide-$i"; i=$((i+1)); done
i=1; for f in "$A"/kenney_casino-audio/card-place-*.ogg; do conv "$f" "card-place-$i"; i=$((i+1)); done
conv "$A"/kenney_casino-audio/card-fan-1.ogg card-fan
conv "$A"/kenney_casino-audio/card-shuffle.ogg card-shuffle
for w in Wood_light Wood_medium Soft_medium Plate_light Glass_light; do
  lw="$(echo "$w" | tr 'A-Z_' 'a-z-')"; i=1
  for f in $(ls "$A"/kenney_impact-sounds/impact${w}_00*.ogg | head -3); do conv "$f" "impact-$lw-$i"; i=$((i+1)); done
done
for n in click switch toggle select drop scroll; do
  i=1; for f in $(ls "$A"/kenney_interface-sounds/${n}_00*.ogg 2>/dev/null | head -3); do conv "$f" "ui-$n-$i"; i=$((i+1)); done
done
echo "Kenney sounds are CC0; credit 'kenney.nl' in assets/CREDITS.md (optional, polite)."
rm -rf "$TMP"
