"""Rebuild the local review index after new captures or register checks."""
import json
from pathlib import Path
from html import escape as esc
from collections import Counter
D=Path(__file__).resolve().parents[1]/'data/reconstruction'
R=D/'register72'
G=D/'gallery73'
read=lambda p:json.loads(p.read_text())
schools=read(R/'sites-final.json')
records=read(R/'records-final.json')
evidence=read(D/'photos72/evidence.json')
bycode=read(D/'photos72/official.json')
counts=Counter(r['confidence'] for r in records)
def link(url,label):
    if not url or not url.startswith(('https://','http://')):return ''
    return f'<a target="_blank" rel="noreferrer" href="{esc(url)}">{esc(label)}</a>'
def pair(key):
    suffix=next((s for s in 'dca' if (G/(key+s+'.jpg')).exists()),None)
    if not suffix or not (G/(key+'b.jpg')).exists():return ''
    return ''.join(f'<a href="gallery73/{key}{s}.jpg"><img alt="{t}" loading="lazy" src="gallery73/{key}{s}.jpg"><span>{t}</span></a>' for s,t in [('b','Prima'),(suffix,'Dopo')])
def status(e):
    return ('Foto esaminata' if e.get('method')=='Mapillary' else 'Riscontro indiretto') if e.get('status')=='verified' else ('Vista da verificare' if e.get('photo') else 'Foto mancante')
labels={'confirmed':'Riscontro','candidate':'Da confermare','unmatched':'Senza riscontro','outside-scope':'Fuori registro'}
def entry(row):
    key=row['osm']; e=evidence.get(key,{})
    title=' · '.join(row['n'] or []) or {'w155784076':'G. E. Nuccio','w279324067':'G. A. Colozza'}.get(key,key)
    ref=link(e.get('url'),'Fonte')
    photo=e.get('photo','') or ''
    preview=''
    if photo.startswith('photos72/') and (D/photo).exists():
        if e.get('status')=='verified':
            preview=f'<a href="{esc(photo)}"><img loading="lazy" alt="Foto" src="{esc(photo)}"><span>Foto · {esc(e.get("author",""))}</span></a>'
        ref+=f' <a href="{esc(photo)}">Foto · {esc(e.get("author",""))}</a>'
    elif photo:ref+=' '+link(photo,'Fotografia')
    matches=' '.join(link(m.get('url'),m['code']) for m in row.get('matches',[]))
    kind='Nuovo ingresso' if row.get('addition') else 'Esistente'
    return f'''<article id="{key}"><small>{kind} · {labels[row['confidence']]} · {status(e)}</small>
<h3>{esc(title)}</h3>{esc(row.get('street') or '')} {matches}
<div class="pair" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr))">{preview}{pair(key) or 'Ripresa non disponibile'}</div>
{ref} {esc(e.get('notes') or '')} <a href="#{key}">#{key}</a></article>'''
def record(r):
    ref=bycode.get(r['code'],{})
    key=r.get('osm')
    anchor=f'<a href="#{key}">{key}</a>' if key else ''
    return f'<tr><td>{link(r["url"],r["code"])}</td><td>{esc(r["name"])}<br>{esc(r["address"])}</td><td>{labels[r["confidence"]]} {anchor} {link(ref.get("url"),"Possibile foto")}</td></tr>'
def score(s):
    return (0 if s['osm']=='w965254400' else 1 if s['osm']=='w681858005' else 2 if s.get('addition') else 3 if evidence.get(s['osm'],{}).get('status')=='verified' else 4)
sitecounts=Counter(status(evidence.get(s['osm'],{})) for s in schools)
html='''<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Palermo Drive · Molo e scuole</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;background:#101218;color:#edece8;max-width:1400px;padding:4vw 3vw;font:16px/1.5 system-ui}a{color:#90dbd7;text-underline-offset:4px}h1{font-size:clamp(36px,5vw,84px);line-height:1.03;letter-spacing:-.05em;margin:15px 0}small,nav,summary{color:#ffacb9;font-weight:700}h3,h2{margin:.4em 0}article,details{padding:20px 0;border-top:1px solid #383842;scroll-margin-top:90px}article:target{background:#252531}nav{display:flex;gap:24px;flex-wrap:wrap}section,.pair{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}.pair a{position:relative}.pair span{position:absolute;top:10px;left:10px;border-radius:7px;background:#14141ee6;color:white;padding:4px 9px}img{display:block;width:100%;aspect-ratio:820/465;border-radius:10px}summary{cursor:pointer}aside{position:sticky;top:0;padding:12px 0;z-index:4;background:#101218}input,select{font:inherit;color:white;background:#262732;border:1px solid #454554;padding:10px;border-radius:8px;max-width:46%}input{width:420px}table{width:100%;font-size:14px;text-align:left}td{border-top:1px solid #333;padding:6px;overflow-wrap:anywhere}section p{padding:16px;border-left:3px solid #ffacb9;margin:0;background:#1d202b}b{display:block;font-size:24px} @media(max-width:670px){section,.pair{grid-template-columns:1fr}td{font-size:12px}}
</style><small>PALERMO DRIVE　 /　 VERIFICA 2026–27</small><h1>Il Molo e le scuole</h1>'''
html+=f'''<nav><a href="#molo">Molo Trapezoidale</a><a href="#scuole">Confronti</a><a href="#registro">Registro MIM</a></nav>
<section><p><b>{counts['confirmed']} / {len(records)} codici abbinati</b>{counts['candidate']} da confermare · {counts['unmatched']} senza riscontro. Più codici possono indicare un solo edificio.</p>
<p><b>{sum(bool(s.get('addition')) for s in schools)} nuovi ingressi</b>{len(schools)} siti nell’area di gioco, inclusi comuni vicini, università e scuole di musica.</p></section>
<p>{' · '.join(f'{k} {v}' for k,v in sitecounts.items())}</p>
<details><summary>Metodo e limiti</summary><a href="register72/additional.json">Verifica integrativa degli edifici 2024/25</a> · Il confronto riguarda le scuole statali e paritarie del Comune di Palermo. Gli abbinamenti usano nome e via o posizione del civico. Per gli ingressi nuovi il civico identifica una sola facciata compatibile. La foto esaminata è una vista Mapillary. Il riscontro indiretto deriva da titolo e descrizione di una foto. Una vista da verificare può mostrare un altro edificio. Le riprese automatiche possono avere ostacoli o dettagli ancora in caricamento. Le modifiche riguardano soprattutto gli ingressi. Fonti {link("https://dati.istruzione.it/opendata/opendata/catalog/SCUANAGRAFESTAT","MIM statali")} · {link("https://dati.istruzione.it/opendata/opendata/catalog/SCUANAGRAFEPAR","MIM paritarie")} · {link("https://opendata.comune.palermo.it/opendata-dataset.php?dataset=1782","Civici del Comune")}.</details>
<h2 id="molo">Molo Trapezoidale</h2>{link("https://www.archilovers.com/projects/320012/marina-fontana-danzante-musicale-palermo-marina-yachting.html","La fontana reale")} · {link("https://www.promisedlands.it/studio-architettura-Provenzano-associati","Architettura del porto")}'''
for k in ['lake','marina','marinaAir','quay']:html+='<div class="pair">'+pair(k)+'</div>'
html+='''<h2 id="scuole">Scuole e altri siti didattici</h2><aside><input id="query" type="search" placeholder="Nome, via o codice"><select id="filter"><option value="">Tutti i siti</option><option>Nuovo ingresso</option><option>Foto esaminata</option><option>Riscontro indiretto</option><option>Vista da verificare</option><option>Foto mancante</option></select> <output></output></aside>'''
html+=''.join(map(entry,sorted(schools,key=score)))
html+='<details id="registro"><summary>Elenco completo · 701 codici MIM</summary><table>'+''.join(map(record,records))+'</table></details>'
html+='''<script>
const q=document.querySelector('input'),s=document.querySelector('select'),a=[...document.querySelectorAll('article')],r=[...document.querySelectorAll('tr')];
function search(){let n=0;for(const el of a){el.hidden=!el.textContent.toLowerCase().includes(q.value.toLowerCase())||!el.querySelector('small').textContent.includes(s.value);if(!el.hidden)n++}for(const el of r)el.hidden=!el.textContent.toLowerCase().includes(q.value.toLowerCase());document.querySelector('output').value=n+' siti'}
function jump(){let e=document.getElementById(location.hash.slice(1));if(!e)return;if(e.tagName==='DETAILS')e.open=true;if(e.hidden){q.value=s.value='';search()}e.scrollIntoView()}
q.oninput=s.onchange=search;onhashchange=jump;search();jump()</script>'''
(D/'Molo-Scuole.html').write_text(html)
