#!/usr/bin/env python3
"""python3 tools/sfx_audition.py <dir> [-o audition.html] [--mp3]
One self-contained page: play, Ưng / Không ưng, note, download, filter, export. Groups = subfolder, else file name
without its trailing number. Marks are kept in the browser per output name. --mp3 shrinks the page (needs ffmpeg)."""
import argparse, base64, glob, json, os, re, subprocess, tempfile
ap = argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('-o', default='sfx-audition.html'); ap.add_argument('--mp3', action='store_true'); a = ap.parse_args()
MIME = {'.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg'}
items = []
for p in sorted(glob.glob(os.path.join(a.dir, '**', '*'), recursive=True)):
    stem, ext = os.path.splitext(os.path.basename(p))
    if ext.lower() not in MIME: continue
    sub = os.path.relpath(os.path.dirname(p), a.dir)
    src, ext = p, ext.lower()
    if a.mp3:
        tmp = tempfile.mktemp(suffix='.mp3'); subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', p, '-b:a', '160k', tmp], check=True); src, ext = tmp, '.mp3'
    items.append({'id': os.path.relpath(p, a.dir), 'name': stem, 'file': stem + ext, 'group': sub if sub != '.' else re.sub(r'-\d+$', '', stem),
                  'src': f'data:{MIME[ext]};base64,' + base64.b64encode(open(src, 'rb').read()).decode()})
data = json.dumps(items).replace('</', '<\\/')
page = '''<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nghe thử âm thanh</title><style>
:root{color-scheme:light dark}body{font:15px/1.5 system-ui,sans-serif;margin:0 auto;max-width:760px;padding:16px}
button,input,a.dl,textarea{font:inherit;min-height:44px;border:1px solid #8886;border-radius:9px;padding:0 12px;background:Canvas;color:CanvasText}
button{cursor:pointer;touch-action:manipulation}button[aria-pressed=true]{background:CanvasText;color:Canvas}
.row{display:flex;flex-wrap:wrap;gap:6px;padding:10px 0;border-top:1px solid #8884}.row[hidden]{display:none}.play{flex:1 1 200px;text-align:left;font-weight:600}
.note{flex:1 1 200px;min-width:0}a.dl{display:inline-flex;align-items:center;text-decoration:none}nav{display:flex;flex-wrap:wrap;gap:6px}textarea{width:100%;height:240px;padding:10px;box-sizing:border-box}</style>
<h1>Nghe thử âm thanh</h1><nav><button data-f="all" aria-pressed="true">Tất cả</button><button data-f="like">Ưng</button><button data-f="dis">Không ưng</button><button data-f="none">Chưa chấm</button><button id="ex">Xuất danh sách</button></nav>
<textarea id="out" hidden readonly></textarea><main></main><script>
const ITEMS=__DATA__, KEY='audition:'+__KEY__; let st={},filter='all',cur;
try{st=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}}, get=id=>st[id]||(st[id]={m:'',n:''});
const el=(t,p={},...c)=>{const n=Object.assign(document.createElement(t),p);n.append(...c);return n};
const main=document.querySelector('main'); let group;
const show=()=>ITEMS.forEach(i=>{const m=get(i.id).m;i.row.hidden=!(filter==='all'||(filter==='none'?!m:m===filter))});
ITEMS.forEach(i=>{if(i.group!==group)main.append(el('h2',{textContent:group=i.group}));
 const audio=new Audio(i.src), play=el('button',{className:'play',textContent:i.name,onclick:()=>{cur&&cur.pause();cur=audio;audio.currentTime=0;audio.play()}});
 const marks=[['like','Ưng'],['dis','Không ưng']].map(([v,t])=>{const b=el('button',{textContent:t});b.setAttribute('aria-pressed',get(i.id).m===v);
   b.onclick=()=>{const s=get(i.id);s.m=s.m===v?'':v;save();marks.forEach((x,k)=>x.setAttribute('aria-pressed',s.m===['like','dis'][k]));show()};return b});
 const note=el('input',{className:'note',placeholder:'Ghi chú',value:get(i.id).n});note.oninput=()=>{get(i.id).n=note.value;save()};
 i.row=el('div',{className:'row'},play,...marks,note,el('a',{className:'dl',href:i.src,download:i.file,textContent:'Tải'}));main.append(i.row)});
document.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{filter=b.dataset.f;document.querySelectorAll('[data-f]').forEach(x=>x.setAttribute('aria-pressed',x===b));show()});
document.getElementById('ex').onclick=()=>{const part=(t,l)=>t+' ('+l.length+')\\n'+(l.map(i=>'- '+i.id+(get(i.id).n?' — '+get(i.id).n:'')).join('\\n')||'- (trống)');
 const out=document.getElementById('out');out.hidden=false;
 out.value=[part('KHÔNG ƯNG',ITEMS.filter(i=>get(i.id).m==='dis')),part('ƯNG',ITEMS.filter(i=>get(i.id).m==='like')),part('CHƯA CHẤM, CÓ GHI CHÚ',ITEMS.filter(i=>!get(i.id).m&&get(i.id).n))].join('\\n\\n');
 out.select();navigator.clipboard?navigator.clipboard.writeText(out.value).catch(()=>document.execCommand('copy')):document.execCommand('copy')};
</script></html>'''
page = page.replace('__KEY__', json.dumps(os.path.basename(a.o))).replace('__DATA__', data)
open(a.o, 'w', encoding='utf-8').write(page); print(a.o, len(items), 'sounds', os.path.getsize(a.o) // 1024, 'KB')
