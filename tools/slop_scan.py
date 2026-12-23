#!/usr/bin/env python3
"""python3 tools/slop_scan.py [paths...]   (default: .)  -> file:line  rule  -> what to do instead
Deterministic scan for the patterns that make a UI read as AI-made. It cannot judge taste: a finding
is a question ("did the concept ask for this?"), not an automatic fix. Silence a deliberate case with a
`slop-ok: <reason>` comment on the same line. Exit 1 when anything is found. Standard library only."""
import os, re, sys

R = [  # (rule id, regex, instead)
 ('purple-blue-gradient', r'gradient\([^)]*(#(7c3aed|8b5cf6|a855f7|6366f1|9333ea|4f46e5|ec4899)|purple|violet|indigo)', 'flat surface, or a gradient that depicts light/material from the subject (art-direction §5)'),
 ('gradient-no-oklch', r'(linear|radial|conic)-gradient\((?![^)]*in okl)', 'interpolate "in oklch" and keep hue span narrow, or use a flat colour'),
 ('gradient-text', r'background-clip\s*:\s*text|bg-clip-text', 'emphasis through weight or size'),
 ('glass', r'backdrop-filter|backdrop-blur', 'an opaque surface one step lighter/darker'),
 ('glow', r'box-shadow\s*:[^;]*\b0(px)?\s+0(px)?\s+\d{2,}px\s+(#|rgb|oklch|hsl)(?![^;]*rgb\(0 0 0)', 'an offset shadow with blur, or no shadow'),
 ('blur-blob', r'filter\s*:\s*blur\(\s*[4-9]\dpx|blur-3xl|blur-\[\d{2,}px\]', 'remove the light with no source'),
 ('instrument-serif', r'Instrument Serif|DM Serif|Playfair Display(?![^;\n]*vi)', 'a face picked for the concept, with Vietnamese glyphs (web-ui-multidevice fonts)'),
 ('no-vietnamese-font', r'\b(Sora|Syne|Outfit|Rubik|Figtree|DM Sans|Inter Display|Press Start 2P|Silkscreen)\b', 'this font lacks Vietnamese: pick one from the verified list'),
 ('eyebrow', r'uppercase[^}\n]*(tracking|letter-spacing)|letter-spacing[^}\n]*uppercase|(tracking-\[?0?\.[1-9]|tracking-widest)[^\n]*uppercase', 'delete the label above the heading; let the heading speak'),
 ('italic-accent', r'<h[1-3][^>]*>[^<]*<(em|i)\b', 'one style per headline; emphasis by weight or size'),
 ('side-stripe', r'border-left\s*:\s*[2-9]px\s+solid|border-l-[2-8]\b', 'full border, a tint, or a leading icon'),
 ('pill-everything', r'border-radius\s*:\s*(9999|999|100)px|rounded-full', 'pills only for small chips/toggles; buttons get the concept\'s radius'),
 ('hard-offset-shadow', r'box-shadow\s*:\s*-?\d+px\s+-?\d+px\s+0(px)?\s', 'only inside a deliberately neobrutalist world'),
 ('emoji', '[\U0001F300-\U0001FAFF✨⭐✅❌\U0001F680]', 'icons from one library (Lucide/Phosphor/Tabler), one stroke'),
 ('sparkle', r'Sparkles|sparkle|✨', 'only on a feature that is actually AI, and even then a plain label'),
 ('arrow-on-button', r'>[^<>\n]{2,40}\s(→|↗|->)\s*<', 'a label that says what happens; arrows only for navigation'),
 ('interpunct-chain', r'\S\s·\s\S+\s·\s\S', 'a real list, a line break, or fewer facts'),
 ('section-number', r'>\s*0[1-9]\s*[<./—-]|>\s*(i|ii|iii|iv)\.\s*<', 'number only real sequences (steps the user follows)'),
 ('pulsing-dot', r'animate-ping|animate-pulse|@keyframes\s+pulse', 'a static status with text; motion only for real live data'),
 ('fade-up-on-scroll', r'(whileInView|IntersectionObserver|data-aos|ScrollReveal|animate-fade-up|fadeInUp)', 'one authored moment; content visible by default'),
 ('transition-all', r'transition\s*:\s*all|transition-all\b', 'list the properties: transform, opacity'),
 ('scale-from-zero', r'scale\(\s*0\s*\)|scale:\s*0[,;\s]', 'start from 0.95 with opacity 0'),
 ('ease-in-ui', r'(ease-in(?!-out)|cubic-bezier\(\s*0?\.[4-9]\d*,\s*0\s*,\s*1)', 'ease-out for enter/exit, ease-in-out for moves'),
 ('100vh', r'100vh|h-screen\b', '100dvh (or var(--vh100) from web-ui-multidevice boot.js)'),
 ('user-scalable', r'user-scalable\s*=\s*no|maximum-scale\s*=\s*1', 'never block zoom; use touch-action on the play area'),
 ('outline-none', r'outline\s*:\s*none|outline-none', 'a :focus-visible ring in the palette'),
 ('tiny-input', r'<input[^>]*text-(xs|sm)\b|input\s*\{[^}]*font-size\s*:\s*(1[0-5]|[0-9])px', '16px+ inputs (iOS zooms otherwise)'),
 ('hint-box', r'(Mẹo|Tip|Pro tip|Lưu ý)\s*:', 'the UI explains itself; remove the hint'),
 ('filler-copy', r'\b(seamless|effortless|supercharge|unlock|elevate|quiet|game-?changer|next-level)\b|liền mạch|đột phá|bùng nổ|siêu đỉnh|cực chất|trải nghiệm tuyệt vời', 'say the specific thing the product does'),
 ('made-up-stat', r'99\.9+%|\b\d+[KMB]\+\s*(users|người dùng|teams|steps)', 'real numbers from the user, or no number'),
]
EXT = ('.html', '.htm', '.css', '.scss', '.jsx', '.tsx', '.vue', '.svelte', '.astro', '.js', '.ts')
SKIP = {'node_modules', '.git', 'dist', 'build', '.next', 'out', 'vendor'}
paths = sys.argv[1:] or ['.']; files = []
for p in paths:
    if os.path.isfile(p): files.append(p); continue
    for root, dirs, fs in os.walk(p):
        dirs[:] = [d for d in dirs if d not in SKIP]
        files += [os.path.join(root, f) for f in fs if f.endswith(EXT) and not f.endswith('.min.js')]
rx = [(i, re.compile(r, re.I), w) for i, r, w in R]
hits = {}
for f in files:
    try: lines = open(f, encoding='utf-8', errors='ignore').read().split('\n')
    except OSError: continue
    for n, line in enumerate(lines, 1):
        if 'slop-ok' in line or len(line) > 2000: continue
        for i, r, w in rx:
            if r.search(line):
                hits.setdefault(i, []).append(f'{f}:{n}'); print(f'{f}:{n}  {i}  -> {w}')
if hits:
    print('\n' + ', '.join(f'{k} x{len(v)}' for k, v in sorted(hits.items(), key=lambda kv: -len(kv[1]))))
    print(f'slop_scan: {sum(map(len, hits.values()))} findings in {len(files)} files'); sys.exit(1)
print(f'slop_scan: clean ({len(files)} files)')
