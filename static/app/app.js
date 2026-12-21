/* FOREST-MIND Cameroun - application mobile "hors ligne d'abord" (prototype de démonstration). */
'use strict';

// ------------------------------------------------------------------ référentiel
// essence : [diamètre habituel min, max (cm), coefficient de forme, nom scientifique] (valeurs indicatives de démonstration)
const ESSENCES = { 'Ayous': [60, 150, 0.60, 'Triplochiton scleroxylon'], 'Sapelli': [60, 160, 0.65, 'Entandrophragma cylindricum'],
  'Iroko': [60, 140, 0.65, 'Milicia excelsa'], 'Azobé': [60, 130, 0.75, 'Lophira alata'], 'Fraké': [50, 110, 0.55, 'Terminalia superba'],
  'Tali': [50, 120, 0.80, 'Erythrophleum ivorense'], 'Moabi': [70, 180, 0.65, 'Baillonella toxisperma'],
  'Padouk': [60, 130, 0.65, 'Pterocarpus soyauxii'], 'Bubinga': [60, 160, 0.65, 'Guibourtia tessmannii'],
  'Doussié': [60, 130, 0.65, 'Afzelia bipindensis'], 'Movingui': [50, 110, 0.65, 'Distemonanthus benthamianus'],
  'Dibétou': [60, 130, 0.65, 'Lovoa trichilioides'], 'Okan': [60, 150, 0.70, 'Cylicodiscus gabunensis'] };
const AUTRE = '__autre__';
const DEFAUTS = { FIS: 'Fissure du tronc', CAV: 'Cavité ou pourriture', NOE: 'Présence de nœuds', ECO: 'Écorce endommagée',
  INS: 'Attaque d’insectes', CTF: 'Base : contreforts très développés', DEF: 'Base : déformation à la base du tronc' };
const MAJEURS = ['FIS', 'CAV', 'INS', 'DEF'];
// conseils d'aide à la décision (FOREST-AI) : lisibles, jamais imposés
const CONSEILS = {
  FIS: 'Fissure : risque d’éclatement à l’abattage ; prévoir une coupe adaptée et noter la longueur fissurée.',
  CAV: 'Cavité ou pourriture : sonder le tronc (son creux) ; le volume utile sera inférieur au volume calculé.',
  NOE: 'Nœuds : défaut d’aspect ; vérifier sur quelle longueur de fût ils se trouvent.',
  ECO: 'Écorce endommagée : porte d’entrée des champignons et insectes ; surveiller au prochain passage.',
  INS: 'Attaque d’insectes : signaler pour traitement et isoler les grumes au parc à bois.',
  CTF: 'Contreforts très développés : mesurer le diamètre au-dessus des contreforts, et non à 1,30 m.',
  DEF: 'Base déformée : mesurer au-dessus de la déformation ; la bille de pied peut être déclassée.' };
const classeQualite = (d, g) => !d || !d.length ? 'A' : (d.some(x => MAJEURS.includes(x)) || g === 'forte' ? 'C' : 'B');
const CLASSE_LBL = { A: 'Classe A · sans défaut', B: 'Classe B · défauts mineurs', C: 'Classe C · défaut majeur' };
const BASE_PARCELS = { P1: [3.512, 11.490], P2: [3.519, 11.503], P3: [3.526, 11.497] };
const CYCLE = ['inventorié', 'suivi', 'opération réalisée', 'évacué', 'stocké'];
const ST_COL = { 'inventorié': '#1F5C3D', 'suivi': '#5E9C76', 'opération réalisée': '#D9A520', 'évacué': '#B5651D', 'stocké': '#7A4A1E' };
const ST_LBL = { 'inventorié': 'Inventorié', 'suivi': 'Suivi', 'opération réalisée': 'Opération réalisée', 'évacué': 'Évacué', 'stocké': 'Stocké' };
const API = location.origin;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nowIso = () => new Date().toISOString().slice(0, 19);
const fmt = (x, d = 1) => Number(x).toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
  const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const volume = (d, h, f) => Math.PI / 4 * (d / 100) ** 2 * h * f;

// ------------------------------------------------------------------ stockage local (IndexedDB)
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('forest-mind', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'uid' }); r.result.createObjectStore('meta'); };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode); const s = t.objectStore(store); const out = fn(s);
      t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out); t.onerror = () => rej(t.error);
    });
  },
  all() { return this.tx('records', 'readonly', s => s.getAll()); },
  put(r) { return this.tx('records', 'readwrite', s => s.put(r)); },
  get(k) { return this.tx('meta', 'readonly', s => s.get(k)); },
  set(k, v) { return this.tx('meta', 'readwrite', s => s.put(v, k)); },
};

// ------------------------------------------------------------------ état
const S = { agent: '', parcel: 'P1', records: [], parcels: { ...BASE_PARCELS }, pos: null, photo: '', online: false,
  simOff: false, syncing: false, lastBatch: [], log: [] };

function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); }

// ------------------------------------------------------------------ règles de contrôle (expliquées)
function alertsFor(r) {
  const out = []; const e = ESSENCES[r.essence];
  if (e && !(e[0] * 0.5 <= r.diametre_cm && r.diametre_cm <= e[1] * 1.5))
    out.push({ regle: 'R1', message: `Diamètre ${fmt(r.diametre_cm, 0)} cm hors de la plage plausible [${e[0] * 0.5} ; ${e[1] * 1.5}] cm pour ${r.essence}` });
  if ((r.statut === 'évacué' || r.statut === 'stocké') && r.version === 1)
    out.push({ regle: 'R2', message: `Statut « ${r.statut} » sans les étapes précédentes` });
  const c = S.parcels[r.parcelle];
  if (c && r.lat != null && (Math.abs(r.lat - c[0]) > 0.01 || Math.abs(r.lon - c[1]) > 0.01)) {
    const km = Math.hypot((r.lat - c[0]) * 111, (r.lon - c[1]) * 111 * Math.cos(c[0] * Math.PI / 180));
    out.push({ regle: 'R3', message: `Position à ${fmt(km, 1)} km du centre de la parcelle ${r.parcelle}` });
  }
  return out;
}

// ------------------------------------------------------------------ démarrage
async function boot() {
  await DB.open();
  const cfg = await DB.get('cfg');
  const extra = await DB.get('parcels'); if (extra) Object.assign(S.parcels, extra);
  S.log = (await DB.get('log')) || [];
  S.lastBatch = (await DB.get('lastBatch')) || [];
  fillParcels();
  const es = $('#f-ess'); es.innerHTML = Object.keys(ESSENCES).map(e => `<option value="${e}">${e}</option>`).join('') + `<option value="${AUTRE}">Autre essence…</option>`;
  $('#q-st').innerHTML += CYCLE.map(s => `<option value="${s}">${ST_LBL[s]}</option>`).join('');
  $('#f-sci').value = ESSENCES[es.value][3];
  if (cfg && cfg.agent) { S.agent = cfg.agent; S.parcel = cfg.parcel; enter(); }
  $('#l-go').onclick = async () => {
    const a = $('#l-agent').value.trim(); if (!a) return toast('Indiquez le nom de l’agent');
    S.agent = a; S.parcel = $('#l-parcel').value; await DB.set('cfg', { agent: S.agent, parcel: S.parcel }); enter();
  };
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});
}

function fillParcels() {
  const opts = Object.keys(S.parcels).map(p => `<option value="${p}">${p}${p === 'DEMO' ? ' (démonstration)' : ''}</option>`).join('');
  $('#l-parcel').innerHTML = opts; $('#f-par').innerHTML = opts;
  $('#f-par').value = S.parcel in S.parcels ? S.parcel : 'P1';
}

async function enter() {
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  $('#who').textContent = `${S.agent} · parcelle ${S.parcel}`; $('#srv-url').textContent = API;
  fillParcels();
  S.records = await DB.all();
  wire(); updateRange(); defautsUI(); live(); renderAll();
  ping(); setInterval(ping, 5000);
}

// ------------------------------------------------------------------ navigation
function show(v) {
  document.querySelectorAll('.view').forEach(x => x.classList.toggle('hidden', x.id !== v));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'v-map') drawMap(); if (v === 'v-list') renderList(); if (v !== 'v-scan') stopScan();
  window.scrollTo(0, 0);
}

function wire() {
  if (wire.done) return; wire.done = true;
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => show(b.dataset.v));
  ['#f-ess', '#f-par', '#f-d', '#f-h'].forEach(s => $(s).addEventListener('input', () => { updateRange(); live(); }));
  $('#f-ess').addEventListener('change', () => { const e = ESSENCES[$('#f-ess').value]; $('#f-sci').value = e ? e[3] : ''; updateRange(); live(); });
  $('#f-ess-autre').addEventListener('input', live);
  document.querySelectorAll('#f-defauts input, #f-bas-detail input, #f-grav').forEach(i => i.addEventListener('change', defautsUI));
  $('#gps-btn').onclick = gps; $('#gps-demo').onclick = demoPos;
  $('#f-photo').onchange = photo; $('#save').onclick = save;
  $('#q').oninput = renderList; $('#q-st').onchange = renderList;
  $('#sync-btn').onclick = () => sync(true);
  $('#sim-off').onchange = e => { S.simOff = e.target.checked; ping(); addLog(S.simOff ? 'Coupure réseau simulée' : 'Réseau rétabli'); };
  $('#resend').onclick = resend;
  $('#demo-parcel').onclick = demoParcel;
  $('#logout').onclick = async () => { await DB.set('cfg', null); location.reload(); };
  $('#scan-btn').onclick = scan; $('#scan-stop').onclick = stopScan;
  $('#code-go').onclick = () => openByCode($('#code-in').value);
  $('#sheet').onclick = e => { if (e.target.id === 'sheet') $('#sheet').classList.add('hidden'); };
}

// ------------------------------------------------------------------ saisie
function updateRange() {
  const v = $('#f-ess').value, e = ESSENCES[v];
  $('#f-autre').classList.toggle('hidden', !!e);
  if (e && !$('#f-sci').value) $('#f-sci').value = e[3];
  $('#f-range').innerHTML = e ? `Plage habituelle pour <b>${v}</b> (<i>${e[3]}</i>) : ${e[0]} à ${e[1]} cm · coefficient de forme ${e[2]}`
    : 'Essence hors référentiel : saisissez son nom commun et son nom scientifique. Coefficient de forme par défaut 0,6 ; pas de contrôle de plage.';
}

function defautsSel() {
  const out = [];
  document.querySelectorAll('#f-defauts input:checked').forEach(i => { if (i.value !== 'BAS') out.push(i.value); });
  if ($('#f-bas').checked) out.push(document.querySelector('#f-bas-detail input:checked').value);
  return out;
}

function defautsUI() {
  $('#f-bas-detail').classList.toggle('hidden', !$('#f-bas').checked);
  const d = defautsSel(); $('#f-grav-box').classList.toggle('hidden', !d.length);
  const c = classeQualite(d, d.length ? $('#f-grav').value : '');
  $('#f-classe').className = 'pill cl-' + c; $('#f-classe').textContent = CLASSE_LBL[c];
  $('#f-conseils').innerHTML = d.map(x => `<div class="conseil">${esc(CONSEILS[x])}</div>`).join('');
}

function resetDefauts() {
  document.querySelectorAll('#f-defauts input').forEach(i => i.checked = false);
  document.querySelector('#f-bas-detail input[value="CTF"]').checked = true; $('#f-grav').value = 'moyenne'; defautsUI();
}

function draft() {
  const v = $('#f-ess').value, autre = v === AUTRE; const d = defautsSel();
  return { essence: autre ? ($('#f-ess-autre').value.trim() || 'Autre') : v, nom_scientifique: $('#f-sci').value.trim(),
    defauts: d, gravite: d.length ? $('#f-grav').value : '', classe: classeQualite(d, d.length ? $('#f-grav').value : ''),
    parcelle: $('#f-par').value, diametre_cm: parseFloat($('#f-d').value),
    hauteur_m: parseFloat($('#f-h').value), lat: S.pos ? S.pos.lat : null, lon: S.pos ? S.pos.lon : null, statut: 'inventorié', version: 1 };
}
const coef = ess => (ESSENCES[ess] || [0, 0, 0.6])[2];

function live() {
  const r = draft(); const box = $('#live');
  if (!(r.diametre_cm > 0) || !(r.hauteur_m > 0)) { box.innerHTML = ''; return; }
  const v = volume(r.diametre_cm, r.hauteur_m, coef(r.essence));
  const al = alertsFor(r);
  box.innerHTML = `<div class="ok"><b>Volume estimé : ${fmt(v, 2)} m³</b>V = π/4 × D² × H × f</div>` +
    al.map(a => `<div class="al"><b>Alerte ${a.regle}</b>${esc(a.message)}. Vérifiez la saisie ; la fiche peut être enregistrée et sera signalée au gestionnaire.</div>`).join('');
}

function gps() {
  if (!('geolocation' in navigator)) return toast('GPS indisponible sur cet appareil');
  if (!window.isSecureContext) toast('Le navigateur bloque le GPS sur une adresse http : voir le guide (réglage Chrome) ou utiliser la position de démonstration', 5000);
  $('#gps-txt').textContent = 'Recherche des satellites…'; $('#gps-acc').className = 'pill warn'; $('#gps-acc').textContent = '…';
  navigator.geolocation.getCurrentPosition(p => {
    S.pos = { lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy), demo: false };
    showPos(); live();
  }, err => { $('#gps-txt').textContent = 'Position non obtenue : ' + err.message; $('#gps-acc').className = 'pill bad'; $('#gps-acc').textContent = 'échec'; },
  { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 });
}

function demoPos() {
  const c = S.parcels[$('#f-par').value] || BASE_PARCELS.P1;
  S.pos = { lat: +(c[0] + (Math.random() - .5) * 0.006).toFixed(6), lon: +(c[1] + (Math.random() - .5) * 0.006).toFixed(6), acc: null, demo: true };
  showPos(); live();
}

function showPos() {
  $('#gps-txt').textContent = `${S.pos.lat.toFixed(6)} N   ${S.pos.lon.toFixed(6)} E`;
  const a = $('#gps-acc');
  if (S.pos.demo) { a.className = 'pill warn'; a.textContent = 'démonstration'; }
  else { a.className = 'pill ' + (S.pos.acc <= 15 ? '' : S.pos.acc <= 40 ? 'warn' : 'bad'); a.textContent = `± ${S.pos.acc} m`; }
}

function photo(e) {
  const f = e.target.files[0]; if (!f) return;
  const img = new Image(); img.onload = () => {
    const k = Math.min(1, 800 / Math.max(img.width, img.height)); const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    S.photo = c.toDataURL('image/jpeg', 0.6); $('#photo-prev').src = S.photo; $('#photo-prev').classList.remove('hidden'); $('#photo-lbl').textContent = '📷 Reprendre la photo';
    URL.revokeObjectURL(img.src);
  }; img.src = URL.createObjectURL(f);
}

async function save() {
  const d = draft();
  if (!(d.diametre_cm > 0)) return toast('Saisissez le diamètre'); if (!(d.hauteur_m > 0)) return toast('Saisissez la hauteur');
  if (!S.pos) return toast('Relevez la position GPS (ou la position de démonstration)');
  if ($('#f-ess').value === AUTRE && !$('#f-ess-autre').value.trim()) return toast('Indiquez le nom commun de l’essence');
  const uid = uuid(); const t = nowIso();
  const r = Object.assign(d, { uid, code: `FM-${d.parcelle}-${uid.slice(0, 6).toUpperCase()}`, agent: S.agent, precision_m: S.pos.acc, position_source: S.pos.demo ? 'démonstration' : 'gps',
    photo: S.photo, note: $('#f-note').value.trim(), created_at: t, updated_at: t, history: [{ statut: 'inventorié', version: 1, ts: t }], synced_version: 0 });
  r.alerts = alertsFor(r);
  await DB.put(r); S.records.push(r);
  ['#f-d', '#f-h', '#f-note'].forEach(s => $(s).value = ''); resetDefauts(); S.photo = ''; S.pos = null; $('#photo-prev').classList.add('hidden');
  $('#photo-lbl').textContent = '📷 Prendre une photo'; $('#gps-txt').textContent = 'Position non relevée'; $('#gps-acc').className = 'pill'; $('#gps-acc').textContent = '—';
  $('#f-photo').value = ''; live();
  addLog(`Fiche ${r.code} enregistrée sur le téléphone` + (r.alerts.length ? ` (${r.alerts.map(a => a.regle).join(', ')})` : '') + (r.defauts.length ? ` · ${r.defauts.length} défaut(s), classe ${r.classe}` : ''));
  toast(S.online ? 'Fiche enregistrée, envoi en cours…' : 'Fiche enregistrée hors ligne : elle partira au retour du réseau');
  renderAll(); openSheet(r); if (S.online) sync();
}

// ------------------------------------------------------------------ cycle de vie
async function advance(uid) {
  const r = S.records.find(x => x.uid === uid); const i = CYCLE.indexOf(r.statut);
  if (i >= CYCLE.length - 1) return toast('Cycle terminé : le lot est stocké');
  r.statut = CYCLE[i + 1]; r.version += 1; r.updated_at = nowIso(); r.history.push({ statut: r.statut, version: r.version, ts: r.updated_at });
  r.alerts = alertsFor(r); await DB.put(r);
  addLog(`${r.code} : ${ST_LBL[r.statut]} (version ${r.version})`); toast(`${r.code} → ${ST_LBL[r.statut]}`);
  renderAll(); openSheet(r); if (S.online) sync();
}

// ------------------------------------------------------------------ fiche détaillée + QR
function qrSvg(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }

function openSheet(r) {
  const i = CYCLE.indexOf(r.statut); const v = volume(r.diametre_cm, r.hauteur_m, coef(r.essence));
  const defs = r.defauts || []; const cl = r.classe || classeQualite(defs, r.gravite);
  const sync = r.synced_version >= r.version ? '<span class="pill">synchronisée</span>' : '<span class="pill warn">en attente d’envoi</span>';
  $('#sheet-in').innerHTML = `
    <div class="row between"><h3>${esc(r.code)}</h3>${sync}</div>
    <div class="muted small">${esc(r.essence)}${r.nom_scientifique ? ' (<i>' + esc(r.nom_scientifique) + '</i>)' : ''} · parcelle ${esc(r.parcelle)} · agent ${esc(r.agent)}</div>
    <div class="qr">${qrSvg(r.code)}<div><b>Étiquette QR</b><div class="muted small">À imprimer et fixer sur l’arbre ou le lot. Le scan ouvre cette fiche.</div>
      <button class="btn ghost mt" onclick="window.print()">Imprimer</button></div></div>
    <div class="cycle">${CYCLE.map((s, k) => `<div class="${k <= i ? 'done' : ''}" style="${k <= i ? 'background:' + ST_COL[s] : ''}">${ST_LBL[s]}</div>`).join('')}</div>
    ${i < CYCLE.length - 1 ? `<button class="btn primary big" onclick="advance('${r.uid}')">Passer à : ${ST_LBL[CYCLE[i + 1]]}</button>` : '<div class="pill" style="display:block;text-align:center;padding:10px">Cycle terminé</div>'}
    ${(r.alerts || []).map(a => `<div class="live"><div class="al mt"><b>Alerte ${a.regle}</b>${esc(a.message)}</div></div>`).join('')}
    <div class="card mt"><div class="row between"><b>Défauts de l’arbre</b><span class="pill cl-${cl}">${CLASSE_LBL[cl]}</span></div>
      ${defs.length ? `<div class="dtags">${defs.map(d => `<span class="dtag">${esc(DEFAUTS[d] || d)}</span>`).join('')}</div>
      <div class="muted small" style="margin-top:6px">Gravité d’ensemble : ${esc(r.gravite || '—')}</div>
      ${defs.map(d => CONSEILS[d] ? `<div class="conseil">${esc(CONSEILS[d])}</div>` : '').join('')}` : '<div class="muted small">Aucun défaut observé</div>'}</div>
    <div class="card mt"><dl class="kv">
      <dt>Nom scientifique</dt><dd><i>${esc(r.nom_scientifique || '—')}</i></dd><dt>Diamètre</dt><dd>${fmt(r.diametre_cm, 0)} cm</dd><dt>Hauteur</dt><dd>${fmt(r.hauteur_m, 1)} m</dd>
      <dt>Volume</dt><dd>${fmt(v, 2)} m³</dd><dt>Position</dt><dd>${r.lat != null ? r.lat.toFixed(5) + ' N, ' + r.lon.toFixed(5) + ' E' : '—'}${r.precision_m ? ' (± ' + r.precision_m + ' m)' : ''}${r.position_source === 'démonstration' ? ' · démonstration' : ''}</dd>
      <dt>Version</dt><dd>${r.version}</dd>${r.note ? `<dt>Note</dt><dd>${esc(r.note)}</dd>` : ''}</dl></div>
    ${r.photo ? `<img src="${r.photo}" class="photo-prev" alt="">` : ''}
    <div class="card"><b>Historique</b><ul class="timeline">${r.history.slice().reverse().map(h => `<li><b>${h.action === 'attributs' ? 'Attributs modifiés' : (ST_LBL[h.statut] || h.statut)}</b> · v${h.version} · ${new Date(h.ts + 'Z').toLocaleString('fr-FR')}</li>`).join('')}</ul></div>
    <button class="btn big" onclick="editAttrs('${r.uid}')">✎ Modifier les attributs de l’arbre</button>
    <button class="btn ghost big mt" onclick="document.getElementById('sheet').classList.add('hidden')">Fermer</button>`;
  $('#sheet').classList.remove('hidden');
}

// ------------------------------------------------------------------ modification des attributs d'un arbre déjà enregistré
function editAttrs(uid) {
  const r = S.records.find(x => x.uid === uid); if (!r) return;
  const d = r.defauts || []; const bas = d.includes('DEF') ? 'DEF' : 'CTF'; const hasBas = d.includes('CTF') || d.includes('DEF');
  const chip = (v, t) => `<label class="chip"><input type="checkbox" value="${v}" ${(v === 'BAS' ? hasBas : d.includes(v)) ? 'checked' : ''}><span>${t}</span></label>`;
  $('#sheet-in').innerHTML = `
    <div class="row between"><h3>${esc(r.code)}</h3><span class="pill">modification</span></div>
    <div class="muted small">${esc(r.essence)} · parcelle ${esc(r.parcelle)} · version ${r.version} → ${r.version + 1}</div>
    <div class="card mt">
      <label>Nom scientifique<input id="e-sci" class="sci" value="${esc(r.nom_scientifique || '')}" autocomplete="off"></label>
      <div class="grid2">
        <label>Diamètre (cm)<input id="e-d" type="number" inputmode="decimal" min="1" step="1" value="${r.diametre_cm}"></label>
        <label>Hauteur (m)<input id="e-h" type="number" inputmode="decimal" min="1" step="0.5" value="${r.hauteur_m}"></label>
      </div>
    </div>
    <div class="card">
      <div class="row between"><b>Défauts de l’arbre</b><span class="pill" id="e-classe"></span></div>
      <div class="chips mt" id="e-defauts">${chip('FIS', 'Fissure du tronc')}${chip('CAV', 'Cavité ou pourriture')}${chip('NOE', 'Présence de nœuds')}${chip('ECO', 'Écorce endommagée')}${chip('INS', 'Attaque d’insectes')}${chip('BAS', 'Déformation de la base')}</div>
      <div id="e-bas-detail" class="sub ${hasBas ? '' : 'hidden'}"><b class="small">Type de déformation de la base</b>
        <label class="radio"><input type="radio" name="ebas" value="CTF" ${bas === 'CTF' ? 'checked' : ''}> Contreforts très développés</label>
        <label class="radio"><input type="radio" name="ebas" value="DEF" ${bas === 'DEF' ? 'checked' : ''}> Déformation à la base du tronc</label></div>
      <div id="e-grav-box" class="${d.length ? '' : 'hidden'}" style="margin-top:10px"><label>Gravité d’ensemble<select id="e-grav">
        ${['légère', 'moyenne', 'forte'].map(g => `<option value="${g}" ${(r.gravite || 'moyenne') === g ? 'selected' : ''}>${g[0].toUpperCase() + g.slice(1)}</option>`).join('')}</select></label></div>
      <div id="e-conseils"></div>
    </div>
    <div class="card"><label>Observation<input id="e-note" value="${esc(r.note || '')}" autocomplete="off"></label></div>
    <button class="btn primary big" onclick="saveAttrs('${r.uid}')">Enregistrer les modifications</button>
    <button class="btn ghost big mt" onclick="openSheet(S.records.find(x=>x.uid==='${r.uid}'))">Annuler</button>`;
  document.querySelectorAll('#e-defauts input, #e-bas-detail input, #e-grav').forEach(i => i.addEventListener('change', editUI));
  editUI(); $('#sheet-in').scrollTop = 0;
}
function editSel() {
  const out = [];
  document.querySelectorAll('#e-defauts input:checked').forEach(i => { if (i.value !== 'BAS') out.push(i.value); });
  if (document.querySelector('#e-defauts input[value="BAS"]').checked) out.push(document.querySelector('#e-bas-detail input:checked').value);
  return out;
}
function editUI() {
  $('#e-bas-detail').classList.toggle('hidden', !document.querySelector('#e-defauts input[value="BAS"]').checked);
  const d = editSel(); $('#e-grav-box').classList.toggle('hidden', !d.length);
  const c = classeQualite(d, d.length ? $('#e-grav').value : '');
  $('#e-classe').className = 'pill cl-' + c; $('#e-classe').textContent = CLASSE_LBL[c];
  $('#e-conseils').innerHTML = d.map(x => `<div class="conseil">${esc(CONSEILS[x])}</div>`).join('');
}
async function saveAttrs(uid) {
  const r = S.records.find(x => x.uid === uid); const dd = parseFloat($('#e-d').value), hh = parseFloat($('#e-h').value);
  if (!(dd > 0) || !(hh > 0)) return toast('Diamètre et hauteur doivent être positifs');
  const d = editSel();
  Object.assign(r, { nom_scientifique: $('#e-sci').value.trim(), diametre_cm: dd, hauteur_m: hh, defauts: d,
    gravite: d.length ? $('#e-grav').value : '', note: $('#e-note').value.trim() });
  r.classe = classeQualite(r.defauts, r.gravite); r.version += 1; r.updated_at = nowIso();
  r.history.push({ statut: r.statut, version: r.version, ts: r.updated_at, action: 'attributs' }); r.alerts = alertsFor(r);
  await DB.put(r); addLog(`${r.code} : attributs modifiés (version ${r.version}, classe ${r.classe})`);
  toast('Attributs enregistrés' + (S.online ? ', envoi en cours…' : ' : envoi au retour du réseau'));
  renderAll(); openSheet(r); if (S.online) sync();
}

async function openByCode(code) {
  code = (code || '').trim().toUpperCase(); if (!code) return;
  const r = S.records.find(x => x.code.toUpperCase() === code || x.uid.toUpperCase() === code);
  if (r) { stopScan(); return openSheet(r); }
  if (S.online) {
    try {
      const x = await (await fetch(`${API}/api/record/${encodeURIComponent(code)}`)).json();
      if (x.uid) { x.synced_version = x.version; x.history = x.history || []; S.records.push(x); await DB.put(x); stopScan(); renderAll(); return openSheet(x); }
    } catch (e) { /* hors ligne */ }
  }
  $('#scan-msg').textContent = `Code ${code} inconnu sur ce téléphone` + (S.online ? ' et sur le serveur.' : ' (serveur injoignable).');
}

let stream = null, scanTimer = null;
async function scan() {
  if (!('BarcodeDetector' in window)) { $('#scan-msg').textContent = 'Lecture de QR non prise en charge par ce navigateur : saisissez le code imprimé sous l’étiquette.'; return; }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = $('#cam'); v.srcObject = stream; v.classList.remove('hidden'); await v.play();
    $('#scan-stop').classList.remove('hidden'); $('#scan-msg').textContent = 'Visez l’étiquette QR…';
    const det = new BarcodeDetector({ formats: ['qr_code'] });
    scanTimer = setInterval(async () => { try { const c = await det.detect(v); if (c.length) openByCode(c[0].rawValue); } catch (e) {} }, 350);
  } catch (e) { $('#scan-msg').textContent = 'Caméra indisponible : ' + e.message + ' (adresse https ou réglage Chrome nécessaire, voir le guide).'; }
}
function stopScan() { clearInterval(scanTimer); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; $('#cam').classList.add('hidden'); $('#scan-stop').classList.add('hidden'); }

// ------------------------------------------------------------------ synchronisation idempotente
async function ping() {
  let ok = false;
  if (!S.simOff && navigator.onLine !== false) {
    try {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), 2500);
      const res = await fetch(`${API}/api/ping`, { signal: c.signal, cache: 'no-store' }); clearTimeout(t); ok = res.ok;
      if (ok) await checkBase((await res.json()).base_id);
    } catch (e) { ok = false; }
  }
  const was = S.online; S.online = ok;
  $('#net').className = 'net ' + (ok ? 'on' : 'off'); $('#net span').textContent = ok ? 'En ligne' : (S.simOff ? 'Coupure simulée' : 'Hors ligne');
  $('#srv-state').className = 'pill ' + (ok ? '' : 'bad'); $('#srv-state').textContent = ok ? 'joignable' : 'injoignable';
  if (ok && !was) { refreshParcels(); if (queue().length) { addLog('Réseau revenu : envoi automatique'); sync(); } }
}

// si la base du serveur a changé (redémarrage chez un hébergeur gratuit, réinitialisation),
// le téléphone renvoie toutes ses fiches : rien n'est perdu
async function checkBase(id) {
  if (!id) return; const known = await DB.get('base_id');
  if (known && known !== id && S.records.length) {
    for (const r of S.records) { r.synced_version = 0; await DB.put(r); }
    addLog(`Nouvelle base sur le serveur : renvoi des ${S.records.length} fiche(s) du téléphone`);
  }
  if (known !== id) { await DB.set('base_id', id); if (S.online && queue().length) sync(); }
}

const queue = () => S.records.filter(r => (r.synced_version || 0) < r.version);
const strip = r => { const { synced_version, ...x } = r; return x; };

async function sync(manual) {
  if (S.syncing) return; if (!S.online) { if (manual) toast('Serveur injoignable : les fiches restent en attente sur le téléphone'); return; }
  const q = queue(); if (!q.length) { if (manual) toast('Rien à envoyer : tout est synchronisé'); return; }
  S.syncing = true; $('#sync-btn').disabled = true;
  try {
    const batch = q.map(strip);
    const res = await (await fetch(`${API}/api/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent: S.agent, records: batch }) })).json();
    for (const r of q) { r.synced_version = r.version; if (res.alerts && res.alerts[r.uid]) r.alerts = res.alerts[r.uid]; await DB.put(r); }
    S.lastBatch = batch; await DB.set('lastBatch', batch);
    addLog(`Envoi de ${batch.length} fiche(s) : ${res.inserted.length} nouvelle(s), ${res.updated.length} mise(s) à jour, ${res.rejected.length} doublon(s) rejeté(s)`);
    $('#last-sync').textContent = 'Dernière synchronisation : ' + new Date().toLocaleTimeString('fr-FR');
    toast(`${batch.length} fiche(s) synchronisée(s)`);
  } catch (e) { addLog('Échec de l’envoi : ' + e.message + ' (nouvel essai automatique)'); }
  S.syncing = false; $('#sync-btn').disabled = false; renderAll();
}

async function resend() {
  if (!S.lastBatch.length) return toast('Aucun lot envoyé pour l’instant');
  if (!S.online) return toast('Serveur injoignable');
  const res = await (await fetch(`${API}/api/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent: S.agent, records: S.lastBatch }) })).json();
  addLog(`Renvoi du dernier lot (${S.lastBatch.length}) : ${res.rejected.length} doublon(s) rejeté(s), ${res.inserted.length} nouvelle(s) : aucune fiche en double`);
  toast(`${res.rejected.length} doublon(s) rejeté(s) par le serveur`);
}

async function refreshParcels() {
  try {
    const st = await (await fetch(`${API}/api/stats`)).json();
    const extra = {}; for (const [k, v] of Object.entries(st.parcelles)) if (!BASE_PARCELS[k]) extra[k] = [v.lat, v.lon];
    Object.assign(S.parcels, extra); await DB.set('parcels', extra); fillParcels();
  } catch (e) {}
}

async function demoParcel() {
  if (!navigator.geolocation) return toast('GPS indisponible');
  toast('Relevé de la position pour créer la parcelle DEMO…');
  navigator.geolocation.getCurrentPosition(async p => {
    const lat = +p.coords.latitude.toFixed(6), lon = +p.coords.longitude.toFixed(6);
    S.parcels.DEMO = [lat, lon]; const extra = (await DB.get('parcels')) || {}; extra.DEMO = [lat, lon]; await DB.set('parcels', extra);
    if (S.online) await fetch(`${API}/api/parcel`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'DEMO', lat, lon, label: 'Parcelle de démonstration' }) });
    fillParcels(); $('#f-par').value = 'DEMO'; S.parcel = 'DEMO'; await DB.set('cfg', { agent: S.agent, parcel: 'DEMO' });
    $('#who').textContent = `${S.agent} · parcelle DEMO`; addLog(`Parcelle DEMO créée autour de ${lat}, ${lon}`); toast('Parcelle DEMO créée à votre position');
  }, e => toast('Position non obtenue : ' + e.message, 4000), { enableHighAccuracy: true, timeout: 20000 });
}

function addLog(m) { S.log.unshift({ t: new Date().toLocaleTimeString('fr-FR'), m }); S.log = S.log.slice(0, 60); DB.set('log', S.log); renderLog(); }
function renderLog() { $('#log').innerHTML = S.log.map(l => `<li><time>${l.t}</time>${esc(l.m)}</li>`).join('') || '<li class="muted">Aucun évènement</li>'; }

// ------------------------------------------------------------------ affichages
function renderAll() {
  const q = queue().length; $('#k-total').textContent = S.records.length; $('#k-queue').textContent = q;
  $('#k-alert').textContent = S.records.filter(r => (r.alerts || []).length).length;
  $('#badge').textContent = q; $('#badge').classList.toggle('hidden', !q); renderLog();
  if (!$('#v-list').classList.contains('hidden')) renderList();
  if (!$('#v-map').classList.contains('hidden')) drawMap();
}

function renderList() {
  const q = $('#q').value.trim().toLowerCase(), st = $('#q-st').value;
  const rows = S.records.filter(r => (!st || r.statut === st) && (!q || (r.code + ' ' + r.essence + ' ' + (r.nom_scientifique || '') + ' ' + r.parcelle + ' ' + (r.defauts || []).map(d => DEFAUTS[d]).join(' ')).toLowerCase().includes(q)))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  $('#list').innerHTML = rows.map(r => `<div class="item" onclick="openSheet(S.records.find(x=>x.uid==='${r.uid}'))">
      <i class="dot" style="background:${ST_COL[r.statut]}"></i>
      <div class="t"><b>${esc(r.code)}</b><span>${esc(r.essence)} · ⌀ ${fmt(r.diametre_cm, 0)} cm · ${esc(r.parcelle)}</span>${(r.defauts || []).length ? `<span class="dtags"><span class="dtag">${r.defauts.length} défaut(s) · classe ${esc(r.classe || classeQualite(r.defauts, r.gravite))}</span></span>` : ''}</div>
      <div class="r"><span class="st" style="background:${ST_COL[r.statut]}">${ST_LBL[r.statut]}</span><br>
      ${(r.alerts || []).length ? '<span class="pill bad">' + r.alerts.map(a => a.regle).join(' ') + '</span> ' : ''}${(r.synced_version || 0) < r.version ? '<span class="pill warn">à envoyer</span>' : '<span class="muted">✓ envoyée</span>'}</div></div>`).join('')
    || '<div class="empty">Aucune fiche. Commencez par l’onglet Saisie.</div>';
}

function drawMap() {
  const P = S.parcels; const keys = Object.keys(P);
  const sel = S.records; let la = [], lo = [];
  keys.forEach(k => { la.push(P[k][0] - .0045, P[k][0] + .0045); lo.push(P[k][1] - .0045, P[k][1] + .0045); });
  const inside = r => r.lat != null && keys.some(k => Math.abs(r.lat - P[k][0]) < .02 && Math.abs(r.lon - P[k][1]) < .02);
  sel.filter(inside).forEach(r => { la.push(r.lat); lo.push(r.lon); });
  const a0 = Math.min(...la), a1 = Math.max(...la), o0 = Math.min(...lo), o1 = Math.max(...lo);
  const sp = Math.max(a1 - a0, (o1 - o0)) * 1.08, ca = (a0 + a1) / 2, co = (o0 + o1) / 2;
  const X = lon => 180 + (lon - co) / sp * 340, Y = lat => 180 - (lat - ca) / sp * 340;
  let s = '';
  keys.forEach(k => { const [y, x] = P[k]; const w = .007 / sp * 340;
    s += `<rect x="${X(x) - w / 2}" y="${Y(y) - w / 2}" width="${w}" height="${w}" fill="#fff" fill-opacity=".55" stroke="#1F5C3D" stroke-dasharray="4 3" rx="6"/><text x="${X(x) - w / 2 + 5}" y="${Y(y) - w / 2 + 14}" font-size="12" font-weight="700" fill="#123B27">${k}</text>`; });
  sel.forEach(r => {
    if (r.lat == null) return; const al = (r.alerts || []).length;
    if (!inside(r)) { s += `<text x="12" y="${20 + 14 * (al ? 1 : 0)}" font-size="11" fill="#B3261E">▲ ${esc(r.code)} : position hors carte</text>`; return; }
    s += `<circle cx="${X(r.lon)}" cy="${Y(r.lat)}" r="5.5" fill="${ST_COL[r.statut]}" stroke="#fff" stroke-width="1.2" onclick="openSheet(S.records.find(x=>x.uid==='${r.uid}'))"/>`;
    if (al) s += `<circle cx="${X(r.lon)}" cy="${Y(r.lat)}" r="9.5" fill="none" stroke="#B3261E" stroke-width="2"/>`;
  });
  $('#map').innerHTML = s;
  $('#map-leg').innerHTML = CYCLE.map(k => `<span><i style="background:${ST_COL[k]}"></i>${ST_LBL[k]}</span>`).join('') + '<span><i style="border:2px solid #B3261E;background:none"></i>Alerte</span>';
}

window.addEventListener('online', ping); window.addEventListener('offline', ping);
boot();
