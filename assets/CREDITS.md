# Credits (every third-party asset, font, skill: source + licence)
| Item | Source | Licence | Where used |
|---|---|---|---|
| Mascot rabbit (source PNGs) | made by the project owner with Gemini | owner's | assets/brand/source |
| Skills gsap-core/react/timeline/performance | github.com/greensock/gsap-skills | MIT (GreenSock) | .claude/skills/gsap-* |
| Skills emil-animate/improve-animations/remove-animations/gestures | github.com/emilkowalski/skills | MIT (Emil Kowalski) | .claude/skills/emil-* |
| Font Archivo, static cuts of the variable font by `tools/fonts.py` (npm @fontsource-variable/archivo) | Google Fonts / Fontsource | SIL OFL 1.1 | apps/web (self-hosted) |
| Font Unbounded (npm @fontsource/unbounded) | Google Fonts / Fontsource | SIL OFL 1.1 | signs in the 3D maps only (tools/3d/signs.html) |
| Skeleton and clips in apps/web/public/3d/map/standin.glb | KayKit Character Pack Adventures 1.0 (Kay Lousberg), commit 672074b | CC0 | hide-and-seek 3D |
| Car, sofa, standing lamp in apps/web/public/3d/map/{yard,home}.glb (recoloured; everything else in the maps is our own code) | KayKit City Builder Bits 6397691, Furniture Bits 96d5930 | CC0 | hide-and-seek 3D |
| three.js 0.188 (npm three), host only; three-mesh-bvh (map builder) | three.js authors; Garrett Johnson | MIT | apps/web host, tools/3d |
| GSAP 3.15.1 (npm gsap), host only | GreenSock | GreenSock standard licence (free) | apps/web host |
| Foley: cards, chips, books, cloth, leather, wood, impacts, footsteps | Kenney (kenney.nl) Casino Audio, RPG Audio, Impact Sounds, via github.com/kapishdima/soundcn | CC0 1.0 | apps/web/public/sfx (built by tools/sfx/build.py) |
| "Leather.wav" by romulofs | freesound.org/s/127555/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| "leafpilehit.wav" by j1987 | freesound.org/s/106130/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| "Crumpling Leaves" by Hjkloom11 | freesound.org/s/411070/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| "Car Door Open and Close 01.wav" by DCPoke | freesound.org/s/387983/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| "Car Door Porter Closing Muffled.wav" by RutgerMuller | freesound.org/s/50698/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| "Car Door Handle.wav" by RutgerMuller | freesound.org/s/50697/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| "Door (cabinet) opening and closing" by giddster | freesound.org/s/386445/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| "clothes into rucksack and zip up 002.WAV" by uwesoundboiz | freesound.org/s/60381/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| "01-29 Footsteps, Wood, Barefoot, Running 1.wav" by SpliceSound | freesound.org/s/369639/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| "tlf-walking_running_gravel_02.wav" by islandan | freesound.org/s/394859/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| "Clock Tick (Tik Tak)" by Skullfire2099 | freesound.org/s/403001/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| "running in grass" by ETM654 | freesound.org/s/411148/, via FSD50K | CC0 1.0 | apps/web/public/sfx |
| FSD50K dataset (index and mirror of the clips above) | Fonseca et al., zenodo.org/records/4060432 | CC BY 4.0 (dataset); each clip CC0 | source of the clips |
| Eight dances: takes 15_05, 20_01, 55_12, 55_20, 55_25, 60_08 of the CMU Graphics Lab Motion Capture Database, BVH conversion by Bruce Hahne, via github.com/una-dinosauria/cmu-mocap. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. | mocap.cs.cmu.edu | free for research and commercial use | apps/web/public/3d/avatar/dances.glb (tools/3d/build-dances.mjs) |
| Avatar skeleton, rest pose and 12 clips (Adventurers pack, commit 672074b) | github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 (Kay Lousberg) | CC0 1.0 | apps/web/public/3d/avatar; meshes, faces, clothes, the other clips and yard props are our own (tools/blender) |

- `apps/web/public/ground/{class,hill,track}*.webp`: made by the user with Gemini (2026-12-23), turned grey and resized by `tools/ground.py`. `silk` and `blocks` are drawn by the same script.
- `apps/web/public/3d/cut/*.webp`: renders of our own avatars and boost card.

- `apps/web/public/music/*.mp3`: fourteen countdown tracks made by the user (2026-12-25), original files: 10-1 … 10-5, 15-1, 15-2, 20-1 … 20-4, 25-1, 25-2, 30-1; and `rope` (tug), `race` (race), `duel` (cup).
- `apps/web/public/hare/hare.webp`: "Scrub Hare (Lepus saxatilis) close-up (30544290256) (2)", Bernard Dupont, Wikimedia Commons / Flickr, CC BY-SA 2.0 (licence as listed for his series on eol.org; the file page itself could not be opened from here); made smaller.
