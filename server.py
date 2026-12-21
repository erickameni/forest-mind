# -*- coding: utf-8 -*-
"""FOREST-MIND Cameroun - serveur de démonstration.

Python 3.8+ uniquement (bibliothèque standard : aucune installation nécessaire).
  python server.py                 -> http://localhost:8000      (application mobile)
                                      http://localhost:8000/dashboard  (tableau de bord)
Options : --port 8000  --host 0.0.0.0

Hébergement web (PlanetHoster, cPanel, tout hébergeur Python « Passenger ») :
le fichier passenger_wsgi.py expose l'objet WSGI `application` défini en bas de ce fichier.
"""
import argparse, csv, io, json, math, os, socket, sqlite3, threading, time, uuid
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(ROOT, 'static')
DB_PATH = os.path.join(ROOT, 'data', 'forest_mind.db')
SEED_CSV = os.path.join(ROOT, 'seed', 'jeu_synthetique_forest_mind.csv')

# ------------------------------------------------------------------ référentiel (identique à l'application)
# essence : (diamètre habituel min, max en cm, coefficient de forme, nom scientifique)
# Plages et coefficients indicatifs pour la démonstration, à calibrer avec les données d'inventaire réelles.
ESS = {"Ayous": (60, 150, 0.60, "Triplochiton scleroxylon"), "Sapelli": (60, 160, 0.65, "Entandrophragma cylindricum"),
       "Iroko": (60, 140, 0.65, "Milicia excelsa"), "Azobé": (60, 130, 0.75, "Lophira alata"),
       "Fraké": (50, 110, 0.55, "Terminalia superba"), "Tali": (50, 120, 0.80, "Erythrophleum ivorense"),
       "Moabi": (70, 180, 0.65, "Baillonella toxisperma"), "Padouk": (60, 130, 0.65, "Pterocarpus soyauxii"),
       "Bubinga": (60, 160, 0.65, "Guibourtia tessmannii"), "Doussié": (60, 130, 0.65, "Afzelia bipindensis"),
       "Movingui": (50, 110, 0.65, "Distemonanthus benthamianus"), "Dibétou": (60, 130, 0.65, "Lovoa trichilioides"),
       "Okan": (60, 150, 0.70, "Cylicodiscus gabunensis")}
ESSENCES = {k: v[:3] for k, v in ESS.items()}
SCI = {k: v[3] for k, v in ESS.items()}

# défauts de l'arbre (codes enregistrés dans la fiche)
DEFAUTS = {"FIS": "Fissure du tronc", "CAV": "Cavité ou pourriture", "NOE": "Présence de nœuds",
           "ECO": "Écorce endommagée", "INS": "Attaque d'insectes",
           "CTF": "Base : contreforts très développés", "DEF": "Base : déformation à la base du tronc"}
DEFAUTS_MAJEURS = {"FIS", "CAV", "INS", "DEF"}


def classe_qualite(defauts, gravite):
    """Classe indicative du fût : A sans défaut, B défauts mineurs, C défaut majeur ou gravité forte.
    Règle de démonstration, à remplacer par la grille de classement retenue pour le pilote."""
    d = set(defauts or [])
    if not d:
        return "A"
    if d & DEFAUTS_MAJEURS or gravite == "forte":
        return "C"
    return "B"
PARCELLES = {"P1": (3.512, 11.490), "P2": (3.519, 11.503), "P3": (3.526, 11.497)}
CYCLE = ["inventorié", "suivi", "opération réalisée", "évacué", "stocké"]
LOCK = threading.Lock()
CLE_FICHIER = os.path.join(ROOT, 'cle_admin.txt')


def cle_admin():
    """Clé facultative qui protège les actions du gestionnaire (import, réinitialisation, validation) en ligne.
    Elle se définit dans la variable d'environnement FM_CLE_ADMIN ou dans le fichier cle_admin.txt."""
    k = os.environ.get('FM_CLE_ADMIN', '').strip()
    if not k and os.path.isfile(CLE_FICHIER):
        with open(CLE_FICHIER, encoding='utf-8') as f:
            k = f.read().strip()
    return k


def volume(d_cm, h_m, f):
    return math.pi / 4 * (d_cm / 100) ** 2 * h_m * f


def parcel_center(conn, code):
    if code in PARCELLES:
        return PARCELLES[code]
    row = conn.execute("SELECT lat, lon FROM parcels WHERE code=?", (code,)).fetchone()
    return (row[0], row[1]) if row else None


def alerts_for(conn, r):
    """Règles de contrôle R1 à R3 (R4 = doublon, traité à la synchronisation). Chaque alerte est expliquée."""
    out = []
    if r['essence'] in ESSENCES:
        dmin, dmax, _ = ESSENCES[r['essence']]
        if not (dmin * 0.5 <= r['diametre_cm'] <= dmax * 1.5):
            out.append({"regle": "R1", "message": f"Diamètre {r['diametre_cm']:.0f} cm hors de la plage plausible "
                        f"[{dmin*0.5:.0f} ; {dmax*1.5:.0f}] cm pour {r['essence']}"})
    if r['statut'] in ("évacué", "stocké") and int(r['version']) == 1:
        out.append({"regle": "R2", "message": f"Statut « {r['statut']} » sans les étapes précédentes (version 1)"})
    c = parcel_center(conn, r['parcelle'])
    if c and r.get('lat') is not None and r.get('lon') is not None:
        if abs(r['lat'] - c[0]) > 0.01 or abs(r['lon'] - c[1]) > 0.01:
            km = math.hypot((r['lat'] - c[0]) * 111.0, (r['lon'] - c[1]) * 111.0 * math.cos(math.radians(c[0])))
            out.append({"regle": "R3", "message": f"Position à {km:.1f} km du centre de la parcelle {r['parcelle']}"})
    return out


# ------------------------------------------------------------------ base de données
def db():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with db() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS records(
          uid TEXT PRIMARY KEY, code TEXT, agent TEXT, parcelle TEXT, essence TEXT,
          diametre_cm REAL, hauteur_m REAL, lat REAL, lon REAL, precision_m REAL,
          statut TEXT, version INTEGER, photo TEXT, note TEXT, created_at TEXT, updated_at TEXT,
          received_at TEXT, alerts TEXT, validated INTEGER DEFAULT 0, source TEXT DEFAULT 'mobile',
          nom_scientifique TEXT DEFAULT '', defauts TEXT DEFAULT '[]', gravite TEXT DEFAULT '', classe TEXT DEFAULT 'A',
          position_source TEXT DEFAULT '');
        CREATE TABLE IF NOT EXISTS events(
          id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, statut TEXT, version INTEGER, ts TEXT, agent TEXT);
        CREATE TABLE IF NOT EXISTS sync_log(
          id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, agent TEXT, received INTEGER, inserted INTEGER,
          updated INTEGER, rejected INTEGER);
        CREATE TABLE IF NOT EXISTS parcels(code TEXT PRIMARY KEY, lat REAL, lon REAL, label TEXT);
        CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
        """)
        # identifiant de la base : s'il change (serveur réinitialisé, disque effacé par l'hébergeur),
        # les téléphones le voient et renvoient automatiquement toutes leurs fiches
        c.execute("INSERT OR IGNORE INTO meta(k,v) VALUES('base_id',?)", (uuid.uuid4().hex[:12],))
        cols = {r[1] for r in c.execute("PRAGMA table_info(records)")}
        for col, typ in (("nom_scientifique", "TEXT DEFAULT ''"), ("defauts", "TEXT DEFAULT '[]'"),
                         ("gravite", "TEXT DEFAULT ''"), ("classe", "TEXT DEFAULT 'A'"),
                         ("position_source", "TEXT DEFAULT ''")):
            if col not in cols:
                c.execute(f"ALTER TABLE records ADD COLUMN {col} {typ}")


def now():
    return time.strftime('%Y-%m-%dT%H:%M:%S', time.gmtime())  # UTC, comme les téléphones


def upsert(conn, r, agent):
    """Synchronisation idempotente : identifiant unique + numéro de version.
    Nouvelle fiche -> insérée ; version plus récente -> mise à jour ; sinon -> doublon rejeté."""
    r = dict(r)
    r['diametre_cm'] = float(r['diametre_cm']); r['hauteur_m'] = float(r['hauteur_m'])
    r['lat'] = None if r.get('lat') in (None, '') else float(r['lat'])
    r['lon'] = None if r.get('lon') in (None, '') else float(r['lon'])
    r['version'] = int(r.get('version', 1))
    defs = r.get('defauts') or []
    if isinstance(defs, str):
        defs = [x for x in defs.replace('|', ',').split(',') if x.strip()]
    defs = [d.strip() for d in defs if d.strip() in DEFAUTS]
    grav = r.get('gravite') or ''
    sci = (r.get('nom_scientifique') or SCI.get(r['essence'], '')).strip()
    old = conn.execute("SELECT version FROM records WHERE uid=?", (r['uid'],)).fetchone()
    if old and r['version'] <= old['version']:
        return 'rejected'
    al = json.dumps(alerts_for(conn, r), ensure_ascii=False)
    vals = (r['uid'], r.get('code') or '', r.get('agent') or agent, r['parcelle'], r['essence'], r['diametre_cm'],
            r['hauteur_m'], r['lat'], r['lon'], r.get('precision_m'), r['statut'], r['version'], r.get('photo') or '',
            r.get('note') or '', r.get('created_at') or now(), r.get('updated_at') or now(), now(), al, r.get('source') or 'mobile',
            sci, json.dumps(defs), grav, classe_qualite(defs, grav), r.get('position_source') or '')
    conn.execute("""INSERT INTO records(uid,code,agent,parcelle,essence,diametre_cm,hauteur_m,lat,lon,precision_m,statut,
                    version,photo,note,created_at,updated_at,received_at,alerts,source,nom_scientifique,defauts,gravite,classe,
                    position_source)
                    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                    ON CONFLICT(uid) DO UPDATE SET code=excluded.code,agent=excluded.agent,parcelle=excluded.parcelle,
                    essence=excluded.essence,diametre_cm=excluded.diametre_cm,hauteur_m=excluded.hauteur_m,lat=excluded.lat,
                    lon=excluded.lon,precision_m=excluded.precision_m,statut=excluded.statut,version=excluded.version,
                    photo=CASE WHEN excluded.photo<>'' THEN excluded.photo ELSE records.photo END,note=excluded.note,
                    updated_at=excluded.updated_at,received_at=excluded.received_at,alerts=excluded.alerts,
                    nom_scientifique=excluded.nom_scientifique,defauts=excluded.defauts,gravite=excluded.gravite,
                    classe=excluded.classe,position_source=excluded.position_source""", vals)
    hist = r.get('history') or [{"statut": r['statut'], "version": r['version'], "ts": r.get('updated_at') or now()}]
    known = {row['version'] for row in conn.execute("SELECT version FROM events WHERE uid=?", (r['uid'],))}
    for h in hist:
        if int(h['version']) not in known:
            conn.execute("INSERT INTO events(uid,statut,version,ts,agent) VALUES(?,?,?,?,?)",
                         (r['uid'], h['statut'], int(h['version']), h.get('ts') or now(), r.get('agent') or agent))
    return 'updated' if old else 'inserted'


def row_to_dict(row, photo=False):
    d = dict(row)
    d['alerts'] = json.loads(d.get('alerts') or '[]')
    d['defauts'] = json.loads(d.get('defauts') or '[]')
    f = ESSENCES.get(d['essence'], (0, 0, 0.6))[2]
    d['volume_m3'] = round(volume(d['diametre_cm'], d['hauteur_m'], f), 2)
    d['has_photo'] = bool(d.get('photo'))
    if not photo:
        d.pop('photo', None)
    return d


def stats(conn):
    rows = [row_to_dict(r) for r in conn.execute("SELECT * FROM records")]
    open_alerts = [r for r in rows if r['alerts'] and not r['validated']]
    valid = [r for r in rows if not (r['alerts'] and not r['validated'])]
    by_status = {s: 0 for s in CYCLE}; vol_status = {s: 0.0 for s in CYCLE}; vol_parcel = {}
    for r in valid:
        by_status[r['statut']] = by_status.get(r['statut'], 0) + 1
        vol_status[r['statut']] = vol_status.get(r['statut'], 0) + r['volume_m3']
        vol_parcel[r['parcelle']] = vol_parcel.get(r['parcelle'], 0) + r['volume_m3']
    par_defaut = {k: 0 for k in DEFAUTS}
    for r in rows:
        for d in r['defauts']:
            par_defaut[d] = par_defaut.get(d, 0) + 1
    par_classe = {k: sum(1 for r in rows if (r.get('classe') or 'A') == k) for k in "ABC"}
    par_essence = {}
    for r in rows:
        par_essence[r['essence']] = par_essence.get(r['essence'], 0) + 1
    logs = [dict(x) for x in conn.execute("SELECT * FROM sync_log ORDER BY id DESC LIMIT 12")]
    tot = conn.execute("SELECT COALESCE(SUM(received),0) rc, COALESCE(SUM(inserted),0) ins, COALESCE(SUM(updated),0) up, "
                       "COALESCE(SUM(rejected),0) rej FROM sync_log").fetchone()
    parcels = {k: {"lat": v[0], "lon": v[1], "label": k} for k, v in PARCELLES.items()}
    for p in conn.execute("SELECT * FROM parcels"):
        parcels[p['code']] = {"lat": p['lat'], "lon": p['lon'], "label": p['label'] or p['code']}
    return {"fiches": len(rows), "validees": len(valid), "alertes_ouvertes": len(open_alerts),
            "geolocalisees": sum(1 for r in rows if r['lat'] is not None),
            "agents": sorted({r['agent'] for r in rows}), "volume_valide": round(sum(vol_parcel.values()), 1),
            "par_statut": by_status, "volume_par_statut": {k: round(v, 1) for k, v in vol_status.items()},
            "volume_par_parcelle": {k: round(v, 1) for k, v in sorted(vol_parcel.items())},
            "sync": dict(tot), "journal": logs, "parcelles": parcels, "cycle": CYCLE,
            "avec_defauts": sum(1 for r in rows if r['defauts']), "par_defaut": par_defaut, "libelles_defauts": DEFAUTS,
            "par_classe": par_classe, "par_essence": dict(sorted(par_essence.items(), key=lambda x: -x[1])),
            "noms_scientifiques": SCI}


def seed(conn, n_max=None):
    """Charge le jeu synthétique de la preuve de concept (240 fiches)."""
    n = 0
    with open(SEED_CSV, encoding='utf-8') as f:
        for r in csv.DictReader(f):
            v = int(r['version'])
            r['code'] = f"FM-{r['parcelle']}-{r['uid'][:6].upper()}"
            r['history'] = [{"statut": CYCLE[i], "version": i + 1, "ts": now()} for i in range(min(v, len(CYCLE)))
                            ] if r['statut'] != 'stocké' or v > 1 else [{"statut": r['statut'], "version": 1, "ts": now()}]
            r['source'] = 'jeu synthétique'
            r['nom_scientifique'] = SCI.get(r['essence'], '')
            h = int(r['uid'].replace('-', '')[:8], 16)          # tirage déterministe, reproductible
            defs = []
            if h % 100 < 38:
                pool = ["NOE", "ECO", "CTF", "FIS", "INS", "CAV", "DEF"]
                defs = [pool[(h >> 8) % 7]]
                if (h >> 16) % 4 == 0:
                    second = pool[(h >> 20) % 7]
                    if second not in defs and not ({second, defs[0]} == {"CTF", "DEF"}):
                        defs.append(second)
            r['defauts'] = defs
            r['gravite'] = ("légère", "moyenne", "forte")[(h >> 24) % 3] if defs else ''
            if upsert(conn, r, r['agent']) == 'inserted':
                n += 1
    conn.execute("INSERT INTO sync_log(ts,agent,received,inserted,updated,rejected) VALUES(?,?,?,?,?,?)",
                 (now(), 'import jeu synthétique', n, n, 0, 0))
    return n


# ------------------------------------------------------------------ HTTP
MIME = {'.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
        '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
        '.ico': 'image/x-icon'}


class H(BaseHTTPRequestHandler):
    server_version = 'FOREST-MIND/1.0'

    def log_message(self, fmt, *a):
        if '/api/' in (a[0] if a else ''):
            print('  ', self.address_string(), fmt % a)

    def send(self, code, body, ctype='application/json; charset=utf-8', extra=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False).encode()
        elif isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Cache-Control', 'no-store' if '/api/' in self.path else 'no-cache')
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        return json.loads(self.rfile.read(n) or b'{}')

    def static(self, rel):
        p = os.path.normpath(os.path.join(STATIC, rel))
        if not p.startswith(STATIC) or not os.path.isfile(p):
            return self.send(404, {"erreur": "introuvable"})
        with open(p, 'rb') as f:
            data = f.read()
        extra = {'Service-Worker-Allowed': '/'} if p.endswith('sw.js') else None
        self.send(200, data, MIME.get(os.path.splitext(p)[1], 'application/octet-stream'), extra)

    def do_GET(self):
        u = urlparse(self.path); path = u.path; q = parse_qs(u.query)
        if path in ('/', '/index.html'):
            return self.static('app/index.html')
        if path in ('/dashboard', '/dashboard/'):
            return self.static('dashboard/index.html')
        if path == '/sw.js':
            return self.static('app/sw.js')
        if path == '/api/info':
            if getattr(self, 'public_url', None):
                return self.send(200, {"urls": [self.public_url], "port": None, "heberge": True})
            port = self.server.server_address[1]
            return self.send(200, {"urls": [f"http://{ip}:{port}/" for ip in local_ips()], "port": port})
        if path == '/api/referentiel':
            return self.send(200, {"essences": {k: {"min": v[0], "max": v[1], "f": v[2], "scientifique": v[3]} for k, v in ESS.items()},
                                   "defauts": DEFAUTS})
        if path == '/api/ping':
            with db() as c:
                bid = c.execute("SELECT v FROM meta WHERE k='base_id'").fetchone()
            return self.send(200, {"ok": True, "ts": now(), "base_id": bid['v'] if bid else ''})
        if path == '/api/stats':
            with db() as c:
                return self.send(200, stats(c))
        if path == '/api/records':
            with db() as c:
                sql = "SELECT * FROM records"; args = []
                if q.get('parcelle'):
                    sql += " WHERE parcelle=?"; args.append(q['parcelle'][0])
                rows = [row_to_dict(r) for r in c.execute(sql + " ORDER BY received_at DESC", args)]
                return self.send(200, rows)
        if path.startswith('/api/record/'):
            key = path.split('/')[-1]
            with db() as c:
                r = c.execute("SELECT * FROM records WHERE uid=? OR code=?", (key, key)).fetchone()
                if not r:
                    return self.send(404, {"erreur": "fiche inconnue"})
                d = row_to_dict(r, photo=True)
                d['history'] = [dict(e) for e in c.execute("SELECT statut,version,ts,agent FROM events WHERE uid=? ORDER BY version", (d['uid'],))]
                return self.send(200, d)
        if path == '/api/export.csv':
            with db() as c:
                rows = [row_to_dict(r) for r in c.execute("SELECT * FROM records ORDER BY parcelle, code")]
            out = io.StringIO(); w = csv.writer(out, delimiter=';')
            cols = ['code', 'uid', 'agent', 'parcelle', 'essence', 'nom_scientifique', 'diametre_cm', 'hauteur_m', 'volume_m3', 'lat', 'lon',
                    'precision_m', 'source_position', 'statut', 'version', 'defauts', 'gravite', 'classe_indicative', 'observation', 'photo',
                    'alertes', 'validee', 'recu_le']
            w.writerow(cols)
            for r in rows:
                w.writerow([r['code'], r['uid'], r['agent'], r['parcelle'], r['essence'], r.get('nom_scientifique') or '', r['diametre_cm'],
                            r['hauteur_m'], r['volume_m3'], r['lat'], r['lon'], r.get('precision_m') or '', r.get('position_source') or '',
                            r['statut'], r['version'],
                            ' | '.join(DEFAUTS.get(d, d) for d in r['defauts']), r.get('gravite') or '', r.get('classe') or '',
                            r.get('note') or '', 'oui' if r.get('has_photo') else 'non',
                            ' | '.join(a['message'] for a in r['alerts']), r['validated'], r['received_at']])
            return self.send(200, '\ufeff' + out.getvalue(), 'text/csv; charset=utf-8',
                             {'Content-Disposition': 'attachment; filename="forest_mind_export.csv"'})
        if path.startswith('/static/'):
            return self.static(path[len('/static/'):])
        return self.static('app/' + path.lstrip('/'))

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            data = self.body()
        except Exception:
            return self.send(400, {"erreur": "JSON invalide"})
        if path in ('/api/seed', '/api/reset', '/api/validate'):
            k = cle_admin()
            if k and (data.get('cle') or '') != k:
                return self.send(403, {"erreur": "clé du gestionnaire requise", "cle_requise": True})
        with LOCK, db() as c:
            if path == '/api/sync':
                recs = data.get('records', []); agent = data.get('agent', '?')
                res = {"inserted": [], "updated": [], "rejected": []}
                for r in recs:
                    try:
                        res[upsert(c, r, agent)].append(r['uid'])
                    except Exception as e:
                        res['rejected'].append(r.get('uid'))
                        print('   fiche refusée :', e)
                c.execute("INSERT INTO sync_log(ts,agent,received,inserted,updated,rejected) VALUES(?,?,?,?,?,?)",
                          (now(), agent, len(recs), len(res['inserted']), len(res['updated']), len(res['rejected'])))
                alerts = {}
                for uid in res['inserted'] + res['updated']:
                    row = c.execute("SELECT alerts FROM records WHERE uid=?", (uid,)).fetchone()
                    alerts[uid] = json.loads(row['alerts'])
                res['alerts'] = alerts
                return self.send(200, res)
            if path == '/api/validate':
                c.execute("UPDATE records SET validated=1 WHERE uid=?", (data.get('uid'),))
                return self.send(200, {"ok": True})
            if path == '/api/parcel':
                code = (data.get('code') or 'DEMO').upper()[:12]
                c.execute("INSERT INTO parcels(code,lat,lon,label) VALUES(?,?,?,?) ON CONFLICT(code) DO UPDATE SET lat=excluded.lat, lon=excluded.lon, label=excluded.label",
                          (code, float(data['lat']), float(data['lon']), data.get('label') or code))
                return self.send(200, {"ok": True, "code": code})
            if path == '/api/seed':
                return self.send(200, {"ok": True, "importees": seed(c)})
            if path == '/api/reset':
                c.executescript("DELETE FROM records; DELETE FROM events; DELETE FROM sync_log; DELETE FROM parcels;")
                return self.send(200, {"ok": True})
        return self.send(404, {"erreur": "route inconnue"})


def local_ips():
    ips = set()
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(('8.8.8.8', 80)); ips.add(s.getsockname()[0]); s.close()
    except Exception:
        pass
    try:
        for i in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(i[4][0])
    except Exception:
        pass
    return sorted(i for i in ips if not i.startswith('127.'))


# ------------------------------------------------------------------ WSGI (hébergement Passenger : PlanetHoster, cPanel...)
class _Headers(dict):
    def get(self, k, d=None):
        return dict.get(self, k.lower(), d)


class _FakeServer:
    server_address = ('0.0.0.0', 0)


_DB_READY = False


def application(environ, start_response):
    """Point d'entrée WSGI : réutilise exactement la logique du serveur intégré."""
    global _DB_READY
    if not _DB_READY:
        init_db(); _DB_READY = True
    h = H.__new__(H)
    path = environ.get('PATH_INFO') or '/'
    qs = environ.get('QUERY_STRING')
    h.path = path + ('?' + qs if qs else '')
    h.headers = _Headers({'content-length': environ.get('CONTENT_LENGTH') or '0',
                          'content-type': environ.get('CONTENT_TYPE') or ''})
    h.rfile = environ['wsgi.input']
    h.server = _FakeServer()
    scheme = environ.get('HTTP_X_FORWARDED_PROTO') or environ.get('wsgi.url_scheme', 'http')
    host = environ.get('HTTP_HOST') or environ.get('SERVER_NAME', 'localhost')
    h.public_url = f"{scheme}://{host}{environ.get('SCRIPT_NAME', '')}/"
    status = ['200 OK']; headers = []; body = io.BytesIO()
    h.wfile = body

    def send_response(code, message=None):
        from http import HTTPStatus
        try:
            phrase = HTTPStatus(code).phrase
        except ValueError:
            phrase = ''
        status[0] = f"{code} {phrase}"
    h.send_response = send_response
    h.send_header = lambda k, v: headers.append((k, str(v)))
    h.end_headers = lambda: None
    method = environ.get('REQUEST_METHOD', 'GET').upper()
    try:
        {'GET': h.do_GET, 'HEAD': h.do_GET, 'POST': h.do_POST, 'OPTIONS': h.do_OPTIONS}.get(
            method, lambda: h.send(405, {"erreur": "méthode non prise en charge"}))()
    except Exception as e:  # erreur inattendue : réponse propre plutôt qu'une page 500 vide
        status[0] = '500 Internal Server Error'; headers[:] = [('Content-Type', 'application/json; charset=utf-8')]
        body = io.BytesIO(json.dumps({"erreur": str(e)}, ensure_ascii=False).encode())
    start_response(status[0], headers)
    data = body.getvalue()
    return [b'' if method == 'HEAD' else data]


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8000)
    ap.add_argument('--host', default='0.0.0.0')
    a = ap.parse_args()
    init_db()
    srv = ThreadingHTTPServer((a.host, a.port), H)
    print('\n  FOREST-MIND Cameroun - serveur de démonstration')
    print(f'  Sur cet ordinateur :  application  http://localhost:{a.port}/   tableau de bord  http://localhost:{a.port}/dashboard')
    for ip in local_ips():
        print(f'  Depuis un téléphone sur le même Wi-Fi :  http://{ip}:{a.port}/')
    print('  Arrêt : Ctrl+C\n')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print('\n  Serveur arrêté.')
