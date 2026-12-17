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
local=read(D/'photo79.json') if (D/'photo79.json').exists() else {}
for lane in sorted(D.glob('check81-?.json')):
    local.update(read(lane))
for key,ref in read(D.parents[1]/'docs/faithfulness/school-photos.json').items():
    candidate=local.get(key,evidence.get(key,{}))
    photo=candidate.get('photo') if candidate.get('url')==ref.get('url') else None
    evidence[key]={**ref,'photo':photo or ref.get('image')}
# The older MIM building register is corroboration only for matching civic numbers.
sites={s['osm']:s for s in schools}
index={r['code']:r for r in records}
if (R/'additional.json').exists():
    reviewed={'PAAA8AY021','PAIC8AS004','PAEE8AB038','PAAA8AD03P','PAEE8AD063','PAMM8AL011',
              'PAIC85100P','PAEE8AY026','PAMM8AS015','PAEE85102T','PAEE85303E','PAAA85102L'}
    for row in read(R/'additional.json')['records']:
        if not row.get('corroborated') or row['code'] not in reviewed:continue
        building=row['buildings'][0]
        if len(building['existing'])!=1:continue
        site=sites[building['existing'][0]]
        r=index[row['code']]
        if r['confidence']!='unmatched':continue
        r.update(confidence='confirmed',osm=site['osm'],building=building['url'])
        site['matches'].append(r)
        site['confidence']='confirmed'
bycode=read(D/'photos72/official.json')
bycode.update(read(D.parents[1]/'docs/faithfulness/school-campus-photos.json'))
counts=Counter(r['confidence'] for r in records)
def link(url,label):
    if not url or not url.startswith(('https://','http://')):return ''
    return f'<a target="_blank" rel="noreferrer" href="{esc(url)}">{esc(label)}</a>'
def pair(key):
    for before,suffix in ('jk','hi','be','bd','bc','ba'):
        if all((G/(key+s+'.jpg')).is_file() for s in (before,suffix)):break
    else:return ''
    return ''.join(f'<a href="gallery73/{key}{s}.jpg"><img alt="{t}" loading="lazy" src="gallery73/{key}{s}.jpg"><span>{t}</span></a>' for s,t in [(before,'Prima'),(suffix,'Dopo')])
def status(e):
    return ('Foto esaminata' if e.get('method') in ('Mapillary','Visual review','Official site','Direct photo','Web photo') else 'Riscontro indiretto') if e.get('status')=='verified' else ('Vista da verificare' if e.get('photo') else 'Foto mancante')
labels={'confirmed':'Riscontro','candidate':'Da confermare','unmatched':'Senza riscontro','outside-scope':'Fuori registro'}
def entry(row):
    key=row['osm']; e=evidence.get(key,{})
    if key in ('n9991099206','w416871479'):row['n']=[e['name']]
    title=' · '.join(row['n'] or []) or e.get('name') or {'w155784076':'G. E. Nuccio','w279324067':'G. A. Colozza'}.get(key,key)
    ref=link(e.get('url'),'Fonte')
    aerial=e.get('aerial')
    detail=''
    if aerial:
        survey='Sagoma compatibile' if aerial['aligned'] else 'Sagoma incerta'
        detail=f'<p>{link(aerial["source"],"Ortofoto SITR 2012–13")} · {survey} · {esc(aerial["note"])}</p>'
    if aerial and e['status']!='verified':
        detail+='<p>Da confermare con una foto della sede attuale.</p>'
    if e.get('scope') in ('host','host-only'):detail+='<p>Visibile solo l’edificio. Sede da confermare.</p>'
    photo=e.get('photo','') or ''
    preview=''
    if photo and D in (D/photo).resolve().parents and (D/photo).is_file():
        if e.get('status')=='verified':
            preview=f'<a href="{esc(photo)}"><img loading="lazy" alt="Foto" src="{esc(photo)}"><span>Foto · {esc(e.get("author",""))}</span></a>'
        ref+=f' <a href="{esc(photo)}">Foto · {esc(e.get("author",""))}</a>'
    elif photo:ref+=' '+link(photo,'Fotografia')
    matches=' '.join(link(m.get('url'),m['code']) for m in row.get('matches',[]))
    kind='Nuovo ingresso' if row.get('addition') else 'Esistente'
    return f'''<article id="{key}"><small>{kind} · {labels[row['confidence']]} · {status(e)}{(" · Facciata da confermare" if aerial and e['status']!='verified' else "")}{(" · Verifica 128" if aerial else "")}{(" · Nuovo confronto" if (G/(key+"i.jpg")).exists() else "")}</small>
<h3>{esc(title)}</h3>{esc(row.get('street') or '')} {matches}
<div class="pair" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr))">{preview}{pair(key) or 'Ripresa non disponibile'}</div>
{ref} {esc(e.get('notes') or '')} <a href="#{key}">#{key}</a>{detail}</article>'''
def record(r):
    ref=bycode.get(r['code'],{})
    key=r.get('osm')
    anchor=f'<a href="#{key}">{key}</a>' if key else ''
    return f'<tr><td>{link(r["url"],r["code"])}</td><td>{esc(r["name"])}<br>{esc(r["address"])}</td><td>{labels[r["confidence"]]} {anchor} {link(r.get("building"),"Edificio MIM")} {link(ref.get("url"),"Foto del plesso" if ref.get("method")=="Web photo" else "Possibile foto")}</td></tr>'
def score(s):
    return (-2 if s['osm']=='w279170275' else -1 if (G/(s['osm']+'i.jpg')).exists() else 0 if s['osm']=='w965254400' else 1 if s['osm']=='w681858005' else 2 if evidence.get(s['osm'],{}).get('status')=='verified' else 3 if s.get('addition') else 4)
direct=sum(status(evidence.get(s['osm'],{}))=='Foto esaminata' for s in schools if s['k'] in ('school','asilo'))
total=sum(s['k'] in ('school','asilo') for s in schools)
sitecounts=Counter(status(evidence.get(s['osm'],{})) for s in schools)
html='''<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Palermo Drive · Molo e scuole</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;background:#101218;color:#edece8;max-width:1400px;padding:4vw 3vw;font:16px/1.5 system-ui}a{color:#90dbd7;text-underline-offset:4px}h1{font-size:clamp(36px,5vw,84px);line-height:1.03;letter-spacing:-.05em;margin:15px 0}small,nav,summary{color:#ffacb9;font-weight:700}h3,h2{margin:.4em 0}article,details{padding:20px 0;border-top:1px solid #383842;scroll-margin-top:90px}article:target{background:#252531}nav{display:flex;gap:24px;flex-wrap:wrap}section,.pair{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}.pair a{position:relative}.pair span{position:absolute;top:10px;left:10px;border-radius:7px;background:#14141ee6;color:white;padding:4px 9px}img{display:block;width:100%;aspect-ratio:820/465;object-fit:contain;background:#080a10;border-radius:10px}summary{cursor:pointer}aside{position:sticky;top:0;padding:12px 0;z-index:4;background:#101218}input,select{font:inherit;color:white;background:#262732;border:1px solid #454554;padding:10px;border-radius:8px;max-width:46%}input{width:420px}table{width:100%;font-size:14px;text-align:left}td{border-top:1px solid #333;padding:6px;overflow-wrap:anywhere}section p{padding:16px;border-left:3px solid #ffacb9;margin:0;background:#1d202b}b{display:block;font-size:24px} @media(max-width:670px){section,.pair{grid-template-columns:1fr}td{font-size:12px}}
</style><small>PALERMO DRIVE　 /　 VERIFICA 2026–27</small><h1>Il Molo e le scuole</h1>'''
html+=f'''<nav><a href="#molo">Molo Trapezoidale</a><a href="#scuole">Confronti</a><a href="#registro">Registro MIM</a></nav>
<section><p><b>{counts['confirmed']} / {len(records)} codici abbinati</b>{counts['candidate']} da confermare · {counts['unmatched']} senza riscontro. Più codici possono indicare un solo edificio.</p>
<p><b>{sum(bool(s.get('addition')) for s in schools)} nuovi ingressi</b>{len(schools)} siti nell’area di gioco, inclusi comuni vicini, università e scuole di musica.</p></section>
<p><b>{direct} / {total} scuole e asili con riscontro fotografico</b>Il controllo delle 128 sedi rimanenti ha aggiunto 16 riscontri diretti. Le ortofoto storiche mostrano 104 sagome compatibili e 24 incerte. Mancano ancora 112 conferme della sede attuale. Fonte Regione Siciliana, SITR, ATA 2012–13. Alcune foto coprono solo un lato o una vista aerea.</p>
<p>{' · '.join(f'{k} {v}' for k,v in sitecounts.items())}</p>
<details><summary>Metodo e limiti</summary><a href="register72/additional.json">Verifica integrativa degli edifici 2024/25</a> · Il confronto riguarda le scuole statali e paritarie del Comune di Palermo. Gli abbinamenti usano nome e via o posizione del civico. Per gli ingressi nuovi il civico identifica una sola facciata compatibile. Le immagini provengono da Mapillary, dai siti scolastici e da fonti locali. La verifica riguarda ciò che si vede nella foto, anche quando la vista è parziale. Il riscontro indiretto deriva da titolo e descrizione di una foto. Una vista da verificare può mostrare un altro edificio. Le riprese automatiche possono avere ostacoli o dettagli ancora in caricamento. Le modifiche riguardano soprattutto gli ingressi. Fonti {link("https://dati.istruzione.it/opendata/opendata/catalog/SCUANAGRAFESTAT","MIM statali")} · {link("https://dati.istruzione.it/opendata/opendata/catalog/SCUANAGRAFEPAR","MIM paritarie")} · {link("https://opendata.comune.palermo.it/opendata-dataset.php?dataset=1782","Civici del Comune")}.</details>
<h2 id="molo">Molo Trapezoidale</h2>{link("https://www.archilovers.com/projects/320012/marina-fontana-danzante-musicale-palermo-marina-yachting.html","La fontana reale")} · {link("https://www.promisedlands.it/studio-architettura-Provenzano-associati","Architettura del porto")}'''
for k in ['lake','marina','marinaAir','quay']:html+='<div class="pair">'+pair(k)+'</div>'
html+='''<h2 id="scuole">Scuole e altri siti didattici</h2><aside><input id="query" type="search" placeholder="Nome, via o codice"><select id="filter"><option value="">Tutti i siti</option><option>Nuovo confronto</option><option>Facciata da confermare</option><option>Verifica 128</option><option>Nuovo ingresso</option><option>Foto esaminata</option><option>Riscontro indiretto</option><option>Vista da verificare</option><option>Foto mancante</option></select> <output></output></aside>'''
html+=''.join(map(entry,sorted(schools,key=score)))
html+='<details id="registro"><summary>Elenco completo · 701 codici MIM</summary><table>'+''.join(map(record,records))+'</table></details>'
html+='''<script>
const q=document.querySelector('input'),s=document.querySelector('select'),a=[...document.querySelectorAll('article')],r=[...document.querySelectorAll('tr')];
function search(){let n=0;for(const el of a){el.hidden=!el.textContent.toLowerCase().includes(q.value.toLowerCase())||!el.querySelector('small').textContent.includes(s.value);if(!el.hidden)n++}for(const el of r)el.hidden=!el.textContent.toLowerCase().includes(q.value.toLowerCase());document.querySelector('output').value=n+' siti'}
function jump(){let e=document.getElementById(location.hash.slice(1));if(!e)return;if(e.tagName==='DETAILS')e.open=true;if(e.hidden){q.value=s.value='';search()}e.scrollIntoView()}
q.oninput=s.onchange=search;onhashchange=jump;search();jump()</script>'''
(D/'Molo-Scuole.html').write_text(html)
