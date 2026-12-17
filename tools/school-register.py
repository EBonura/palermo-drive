"""Audit MIM Palermo G273 registry rows against OSM school sites. No geocoding or game edits.
Run python3 tools/school-register.py. Source MIM Open Data 2026/27, IODL 2.0.
Records are administrative and may share a campus. Name/street candidates need
manual confirmation before mapping. Only the school's game coordinates are used.
"""
from pathlib import Path
from collections import Counter
import csv, re, json, subprocess, unicodedata

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data/reconstruction/register72'
OUT.mkdir(parents=True, exist_ok=True)
BASE = 'https://dati.istruzione.it/opendata/opendata/catalogo/elements1/'
CITY = 'https://www.comune.palermo.it/wp-content/uploads/2026/02/6868b17e-fb2b-4f59-ae91-920450845284.pdf'
# Manual crosswalk of all 11 municipal kindergarten rows in the cited list.
CITY_ROWS = {
 'PA1A09700E':'Largo dello Storno 11','PA1A101001':'Via G. Paratore 13',
 'PA1A06800E':'Via C. del Prete','PA1A056008':'Via Di Bella 2136',
 'PA1A08300L':'Via Palmerino 1','PA1A06300B':'V.le Regione Siciliana 2257',
 'PA1A06900A':'Via Zisa 17','PA1A885001':'Via Germania 8',
 'PA1A06600V':'Via G. Galilei 36','PA1A007003':'Via Fileti 13','PA1A065003':'Via Raffaello 1/3'
}
STOP = set('DI DEL DEI DELLA DELLE DEGLI DELLO VIA VIALE LARGO VICOLO CORSO PIAZZA PIAZZALE VLE LE SNC PALERMO ISTITUTO IST COMPRENSIVO COMPRENSIVA STATALE SCUOLA INFANZIA SCUOLE PARITARIA PARITARIO TECNICO LICEO CLASSICO IISS ICS MEDIA ELEMENTARE PRIMARIA SEDE CENTRALE SUPERIORE SECONDARIA CIRCOLO DIREZIONE DIDATTICA SETTORE SCIENTIFICO PLESSO SCOLASTICO ASILO NIDO MATERNA MUSICALE'.split())
def words(text):
    tokens = re.findall('[A-Z]{3,}', unicodedata.normalize('NFD',text.upper()))
    return set(tokens)-STOP
def read_records():
    for kind in ['STAT','PAR']:
        filename = 'SCUANAGRAFE'+kind+'20262720260901.csv'
        path = OUT/filename
        url = BASE+filename
        if not path.exists():
            subprocess.run(['curl','-fsSL','--retry','2',url,'-o',str(path)],check=True)
        with path.open(encoding='utf-8-sig',newline='') as stream:
            for row in csv.DictReader(stream):
                if row['CODICECOMUNESCUOLA']!='G273': continue
                code = row['CODICESCUOLA']
                name = row['DENOMINAZIONESCUOLA']
                record = dict(code=code,name=name,address=row['INDIRIZZOSCUOLA'],
                              source=url,registry=kind,grade=row['DESCRIZIONETIPOLOGIAGRADOISTRUZIONESCUOLA'],
                              parent=row.get('DENOMINAZIONEISTITUTORIFERIMENTO',''),
                              url='https://unica.istruzione.gov.it/cercalatuascuola/istituti/'+code+'/'+re.sub('[^a-z0-9]+','-',name.lower()).strip('-')+'/')
                if code in CITY_ROWS: record.update(citySource=CITY,cityAddress=CITY_ROWS[code])
                yield record

def street_match(site,street):
    # A common forename (Via Giovanni Meli and Piazza Giovanni Paolo II)
    # never establishes street identity. Require the last significant token.
    tokens = re.findall('[A-Z]{3,}', unicodedata.normalize('NFD',(site.get('street') or '').upper()))
    tokens = [t for t in tokens if t not in STOP]
    return set(tokens)&street if tokens and tokens[-1] in street else set()

WEAK = set('SAN SANTA SANTO MARIA GIUSEPPE GIOVANNI ANTONIO FRANCESCO MARCO PIETRO LEONARDO VITTORIO ROSARIO DON VINCENZO DELLA SCHOOL INFANZIA BAMBINI PRIMAVERA'.split())

def score(site,names,street):
    school = words(' '.join(site['n']))
    overlap = school & names
    adjacent = street_match(site,street)
    if not (overlap-WEAK) and not adjacent and len(overlap)<2: return 0
    if not overlap and any(site['n']): return 0
    return 10*len(overlap) + 6*len(adjacent) + (2 if school and school==names else 0)

def audit():
    text=(ROOT/'src/landmarks/schools-data.js').read_text()
    sites=[]
    for line in text.splitlines():
        if not line.startswith('{'): continue
        raw=json.loads(line.rstrip(','))
        if raw['k']=='hosp': continue
        s={key:raw.get(key) for key in ['osm','n','k','street','x','z','wb']}
        s.update(matches=[],confidence='outside-scope' if s['k'] in ['uni','music'] else 'unmatched')
        sites.append(s)
    records=list(read_records())
    assert len(records)==len(set(r['code'] for r in records)) and len(records)>600
    assert set(CITY_ROWS)<=set(r['code'] for r in records)
    for record in records:
        names,street=words(record['name']),words(record['address'])
        record.update(x=None,z=None,osm=None,confidence='unmatched',reason='No unique name or unnamed street candidate')
        choices=[(score(s,names,street),s) for s in sites if s['confidence']!='outside-scope']
        best=max(a for a,_ in choices)
        if not best: continue
        top=[s for a,s in choices if a==best]
        if len(top)>1:
            record.update(reason='Ambiguous',alternatives=[s['osm'] for s in top])
            continue
        s=top[0]
        n=words(' '.join(s['n']))&names
        a=street_match(s,street)
        # De Cosmi lists two entrances on Via Ruggeri. Defer to the civic lookup.
        confidence='confirmed' if n and a and len(n|a)>=2 and 'RUGGERI' not in a else 'candidate'
        record.update(confidence=confidence,reason=' + '.join(filter(None,['name '+' '.join(sorted(n)) if n else '', 'street '+' '.join(sorted(a)) if a else ''])),osm=s['osm'],x=s['x'],z=s['z'])
        s['matches'].append(record)
        if s['confidence']!='confirmed': s['confidence']=confidence
    for name,rows in [('records',records),('sites',sites)]:
        (OUT/(name+'.json')).write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
        print(name,len(rows),Counter(r['confidence'] for r in rows))
if __name__=='__main__': audit()
