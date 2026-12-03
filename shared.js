import { firebaseConfig } from './firebase-config.js';

export const params = new URLSearchParams(location.search);
export const DEMO = params.has('demo') || !firebaseConfig || !firebaseConfig.apiKey || !firebaseConfig.databaseURL;

/* ───────────── DB layer (Firebase RTDB or local demo) ───────────── */
let api = null;
export async function initDB() {
  if (api) return api;
  api = DEMO ? createLocalDB() : await createFirebaseDB();
  return api;
}

function clean(v) { return v === undefined ? null : JSON.parse(JSON.stringify(v)); }

async function createFirebaseDB() {
  const V = '10.12.2';
  const appMod = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const d = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-database.js`);
  const app = appMod.initializeApp(firebaseConfig);
  const db = d.getDatabase(app);
  let offset = 0;
  d.onValue(d.ref(db, '.info/serverTimeOffset'), s => { offset = s.val() || 0; });
  return {
    set: (p, v) => d.set(d.ref(db, p), clean(v)),
    update: (p, v) => d.update(d.ref(db, p), clean(v)),
    remove: (p) => d.remove(d.ref(db, p)),
    get: async (p) => (await d.get(d.ref(db, p))).val(),
    on: (p, cb) => d.onValue(d.ref(db, p), s => cb(s.val())),
    now: () => Date.now() + offset,
  };
}

function createLocalDB() {
  const KEY = 'facegame-demo-db';
  const ch = 'BroadcastChannel' in window ? new BroadcastChannel('facegame-demo') : null;
  const listeners = new Set();
  const split = p => p.split('/').filter(Boolean);
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const getAt = (t, p) => split(p).reduce((o, k) => (o == null ? undefined : o[k]), t);
  const setAt = (t, p, v) => {
    const ks = split(p); let o = t;
    for (let i = 0; i < ks.length - 1; i++) {
      if (typeof o[ks[i]] !== 'object' || o[ks[i]] === null) o[ks[i]] = {};
      o = o[ks[i]];
    }
    const last = ks[ks.length - 1];
    if (v === null || v === undefined) delete o[last]; else o[last] = clean(v);
  };
  const fire = () => {
    const t = read();
    listeners.forEach(l => {
      const v = getAt(t, l.p) ?? null; const s = JSON.stringify(v);
      if (s !== l.last) { l.last = s; l.cb(v); }
    });
  };
  const write = t => {
    try { localStorage.setItem(KEY, JSON.stringify(t)); }
    catch (e) { alert('데모 저장공간이 가득 찼어요. 진행자 화면에서 게임을 초기화해 주세요.'); }
    ch && ch.postMessage(1); fire();
  };
  if (ch) ch.onmessage = fire;
  window.addEventListener('storage', e => { if (e.key === KEY) fire(); });
  return {
    set(p, v) { const t = read(); setAt(t, p, v); write(t); return Promise.resolve(); },
    update(p, obj) { const t = read(); for (const [k, v] of Object.entries(obj)) setAt(t, p + '/' + k, v); write(t); return Promise.resolve(); },
    remove(p) { return this.set(p, null); },
    get: p => Promise.resolve(getAt(read(), p) ?? null),
    on(p, cb) {
      const l = { p, cb, last: undefined }; listeners.add(l);
      setTimeout(() => { const v = getAt(read(), p) ?? null; l.last = JSON.stringify(v); cb(v); }, 0);
      return () => listeners.delete(l);
    },
    now: () => Date.now(),
  };
}

/* ───────────── utils ───────────── */
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const roomPath = room => `rooms/${room}`;
export const DEFAULT_THEME = '나를 닮은 아바타 (자화상)';

/* Avatar markup: drawn head + body with name tag. Size is controlled by CSS var --s (head px). */
export function avatarHTML({ name = '', img = '', drawing = false, outfit = null } = {}) {
  return `
    <div class="av-bubble"></div>
    <div class="av-head">${img ? `<img src="${img}" alt="">` : '<div class="av-blank"></div>'}${drawing ? '<span class="av-pencil">✏️</span>' : ''}</div>
    <div class="av-body">${bodySVG(outfit)}<div class="av-tag"><i></i><span>${esc(name)}</span></div></div>`;
}

/* ───────────── outfits ───────────── */
export const OUTFITS = [
  { id: 'shirt', label: '셔츠' }, { id: 'hoodie', label: '후드티' }, { id: 'suit', label: '정장' },
  { id: 'dress', label: '드레스' }, { id: 'tee', label: '티셔츠' }, { id: 'stripe', label: '줄무늬' },
  { id: 'turtle', label: '목폴라' }, { id: 'knit', label: '니트' }, { id: 'short', label: '반팔티' },
  { id: 'space', label: '우주복' }, { id: 'tank', label: '나시티' }, { id: 'princess', label: '공주드레스' },
  { id: 'sequin', label: '반짝이의상' }, { id: 'puffer', label: '패딩' }, { id: 'vest', label: '패딩조끼' },
];
export const OUTFIT_COLORS = ['#4870f5', '#f4f5f7', '#2b2f3a', '#3b4a7a', '#8a8f99', '#e85d5d', '#ff9fc0', '#ffd34d', '#5cb85c', '#6ec6ff', '#9b6cf0'];
export const DEFAULT_OUTFIT = { type: 'shirt', color: '#f4f5f7' };
const shade = (hex, amt) => { const n = parseInt(hex.slice(1), 16); const c = v => Math.max(0, Math.min(255, v)); return '#' + ((1 << 24) | (c((n >> 16) + amt) << 16) | (c(((n >> 8) & 255) + amt) << 8) | c((n & 255) + amt)).toString(16).slice(1); };
const SKIN = '#f3d2b3', SKIN_D = '#ddb592';
const quilt = (ys, x1, x2, col) => ys.map(y => `<path d="M${x1} ${y} Q${(x1 + x2) / 2} ${y + 3} ${x2} ${y}" fill="none" stroke="${col}" stroke-width="1.4"/>`).join('');
export function bodySVG(outfit) {
  const o = outfit || {}; const t = OUTFITS.some(x => x.id === o.type) ? o.type : 'shirt';
  const c = /^#[0-9a-f]{6}$/i.test(o.color || '') ? o.color : '#f4f5f7';
  const light = c === '#f4f5f7';
  const d = shade(c, -30), dd = shade(c, -60), l = shade(c, 25);
  const torso = 'M6 76 L6 36 Q6 12 32 9 L68 9 Q94 12 94 36 L94 76 Z';
  const crew = col => `<path d="M35 8 Q50 24 65 8" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round"/>`;
  let pre = '', inner = '', post = '', base = c;
  switch (t) {
    case 'shirt':
      inner = `<path d="M36 7 L50 26 L42 31 L32 12 Z" fill="${l}" stroke="${d}" stroke-width="1"/><path d="M64 7 L50 26 L58 31 L68 12 Z" fill="${l}" stroke="${d}" stroke-width="1"/><line x1="50" y1="26" x2="50" y2="76" stroke="${d}" stroke-width="1"/>` + [36, 47, 58, 69].map(y => `<circle cx="50" cy="${y}" r="1.6" fill="${dd}"/>`).join(''); break;
    case 'hoodie':
      pre = `<path d="M22 20 Q18 0 50 0 Q82 0 78 20 Z" fill="${d}"/>`;
      inner = `<path d="M30 9 Q50 32 70 9" fill="${d}" stroke="${dd}" stroke-width="1.2"/><line x1="44" y1="24" x2="43" y2="42" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><line x1="56" y1="24" x2="57" y2="42" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path d="M28 77 L32 58 Q50 54 68 58 L72 77 Z" fill="${d}" opacity=".55"/>`; break;
    case 'suit':
      inner = `<path d="M37 8 L50 42 L63 8 Z" fill="#fff"/><path d="M47 13 L53 13 L55 19 L51.5 46 L48.5 46 L45 19 Z" fill="#d6333f"/><path d="M36 8 L50 46 L41 77 L33 77 L29 14 Z" fill="${d}"/><path d="M64 8 L50 46 L59 77 L67 77 L71 14 Z" fill="${d}"/><circle cx="50" cy="60" r="1.8" fill="${dd}"/><circle cx="50" cy="70" r="1.8" fill="${dd}"/>`; break;
    case 'dress':
      inner = `<path d="M36 8 L50 26 L64 8 Z" fill="${SKIN}"/><rect x="0" y="44" width="100" height="5" fill="${d}"/><circle cx="50" cy="46.5" r="3" fill="${l}" stroke="${dd}" stroke-width=".8"/>`;
      post = `<path d="M17 49 L83 49 L99 77 L1 77 Z" fill="${c}"/><path d="M17 49 L83 49 L99 77 L1 77 Z" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="1.2"/>` + [22, 36, 50, 64, 78].map(x => `<line x1="${50 + (x - 50) * 0.6}" y1="51" x2="${x}" y2="76" stroke="${d}" stroke-width="1"/>`).join(''); break;
    case 'tee':
      inner = crew(d) + `<path d="M50 34 l3 6.5 l7 .8 l-5.2 4.8 l1.4 7 l-6.2 -3.5 l-6.2 3.5 l1.4 -7 l-5.2 -4.8 l7 -.8 Z" fill="${light ? '#ffd34d' : l}"/>`; break;
    case 'stripe':
      base = '#f7f7f9'; inner = [20, 32, 44, 56, 68].map(y => `<rect x="0" y="${y}" width="100" height="5" fill="${light ? '#3b4a7a' : c}"/>`).join('') + crew('#d6d9e0'); break;
    case 'turtle':
      inner = Array.from({ length: 22 }, (_, i) => `<line x1="${6 + i * 4}" y1="14" x2="${6 + i * 4}" y2="76" stroke="${d}" stroke-width=".6" opacity=".6"/>`).join('');
      post = `<rect x="34" y="1" width="32" height="15" rx="5" fill="${c}" stroke="${d}" stroke-width="1"/>` + [38, 42, 46, 50, 54, 58, 62].map(x => `<line x1="${x}" y1="3" x2="${x}" y2="14" stroke="${d}" stroke-width=".8"/>`).join(''); break;
    case 'knit':
      inner = `<path d="M36 8 L50 30 L64 8 Z" fill="#fff"/><path d="M37 8 L50 27 L63 8" fill="none" stroke="${d}" stroke-width="4"/><rect x="0" y="64" width="100" height="12" fill="${d}"/>` + Array.from({ length: 24 }, (_, i) => `<line x1="${4 + i * 4}" y1="64" x2="${4 + i * 4}" y2="76" stroke="${dd}" stroke-width=".8"/>`).join(''); break;
    case 'short':
      base = SKIN;
      inner = `<path d="M0 40 L0 30 Q4 11 32 8 L68 8 Q96 11 100 30 L100 40 L82 43 L82 77 L18 77 L18 43 Z" fill="${c}"/><path d="M0 40 L18 43 M100 40 L82 43" stroke="${d}" stroke-width="2"/><line x1="18" y1="43" x2="18" y2="77" stroke="${d}" stroke-width="1"/><line x1="82" y1="43" x2="82" y2="77" stroke="${d}" stroke-width="1"/>` + crew(d); break;
    case 'space': {
      const acc = light ? '#e85d5d' : c; base = '#eef1f5';
      inner = `<rect x="0" y="58" width="100" height="5" fill="${acc}"/><rect x="34" y="30" width="32" height="20" rx="3" fill="#cfd6df" stroke="#9aa4b1" stroke-width="1"/><circle cx="41" cy="37" r="2.6" fill="${acc}"/><circle cx="50" cy="37" r="2.6" fill="#ffd34d"/><circle cx="59" cy="37" r="2.6" fill="#5cb85c"/><rect x="39" y="43" width="22" height="3" rx="1.5" fill="#9aa4b1"/><rect x="12" y="24" width="12" height="8" rx="1.5" fill="${acc}"/><line x1="12" y1="28" x2="24" y2="28" stroke="#fff" stroke-width="1"/><line x1="50" y1="50" x2="50" y2="76" stroke="#c5ccd6" stroke-width="1.2"/>`;
      post = `<ellipse cx="50" cy="10" rx="21" ry="7" fill="none" stroke="#9aa4b1" stroke-width="4"/>`; break;
    }
    case 'tank':
      base = SKIN;
      inner = `<path d="M24 77 L24 36 Q25 22 33 9 L40 9 Q42 28 50 30 Q58 28 60 9 L67 9 Q75 22 76 36 L76 77 Z" fill="${c}"/><path d="M24 77 L24 36 Q25 22 33 9 M67 9 Q75 22 76 36 L76 77" fill="none" stroke="${d}" stroke-width="1"/><path d="M40 9 Q42 28 50 30 Q58 28 60 9" fill="none" stroke="${d}" stroke-width="1.6"/>`; break;
    case 'princess':
      inner = `<path d="M28 8 Q38 24 50 16 Q62 24 72 8 Z" fill="${SKIN}"/>` + [26, 32, 38].map(y => `<path d="M45 ${y} L55 ${y + 4} M55 ${y} L45 ${y + 4}" stroke="${l}" stroke-width="1.2"/>`).join('') + `<path d="M50 46 l-9 -5 v10 Z M50 46 l9 -5 v10 Z" fill="${l}" stroke="${dd}" stroke-width=".8"/><circle cx="50" cy="46" r="2.6" fill="${dd}"/>`;
      post = `<path d="M15 50 L85 50 L99 77 L1 77 Z" fill="${c}"/>` + [1, 21, 41, 61, 81].map(x => `<path d="M${x} 77 Q${x + 9} 68 ${x + 18} 77" fill="${l}" opacity=".8"/>`).join('')
        + [[14, 24], [86, 24]].map(([cx, cy]) => `<ellipse cx="${cx}" cy="${cy}" rx="15" ry="13" fill="${l}" stroke="${d}" stroke-width="1.2"/><path d="M${cx - 9} ${cy - 5} Q${cx} ${cy + 3} ${cx + 9} ${cy - 5} M${cx - 11} ${cy + 3} Q${cx} ${cy + 10} ${cx + 11} ${cy + 3}" fill="none" stroke="${d}" stroke-width="1"/>`).join(''); break;
    case 'sequin': {
      const g = light ? '#c9a227' : c; base = g;
      const dots = Array.from({ length: 70 }, (_, i) => `<circle cx="${(i * 37 + 11) % 100}" cy="${((i * 53) % 66) + 10}" r="${1 + (i % 3) * 0.6}" fill="${i % 4 ? shade(g, 70) : '#fff'}" opacity="${0.55 + (i % 5) * 0.09}"/>`).join('');
      const stars = [[22, 30], [74, 26], [40, 58], [80, 62], [58, 42]].map(([x, y]) => `<path d="M${x} ${y - 5} L${x + 1.4} ${y - 1.4} L${x + 5} ${y} L${x + 1.4} ${y + 1.4} L${x} ${y + 5} L${x - 1.4} ${y + 1.4} L${x - 5} ${y} L${x - 1.4} ${y - 1.4} Z" fill="#fff"/>`).join('');
      inner = `<path d="M0 10 L100 60 L100 76 L0 26 Z" fill="#fff" opacity=".18"/>` + dots + stars + `<path d="M36 8 L50 24 L64 8 Z" fill="${SKIN}"/>`; break;
    }
    case 'puffer':
      inner = quilt([22, 34, 46, 58, 70], 0, 100, d) + [16, 28, 40, 52, 64].map(y => `<ellipse cx="30" cy="${y}" rx="14" ry="2.2" fill="${l}" opacity=".5"/><ellipse cx="72" cy="${y}" rx="14" ry="2.2" fill="${l}" opacity=".5"/>`).join('') + `<line x1="50" y1="12" x2="50" y2="76" stroke="${dd}" stroke-width="2"/>`;
      post = `<rect x="31" y="2" width="38" height="14" rx="6" fill="${c}" stroke="${d}" stroke-width="1.2"/><line x1="50" y1="3" x2="50" y2="16" stroke="${dd}" stroke-width="2"/>`; break;
    case 'vest': {
      base = light ? '#8a8f99' : '#f4f5f7';
      inner = `<path d="M21 77 L21 30 Q24 14 35 9 L44 9 L50 20 L56 9 L65 9 Q76 14 79 30 L79 77 Z" fill="${c}" stroke="${d}" stroke-width="1"/>` + quilt([30, 42, 54, 66], 21, 79, d) + `<line x1="50" y1="20" x2="50" y2="77" stroke="${dd}" stroke-width="2"/>`;
      post = `<path d="M35 9 L44 4 L50 14 L56 4 L65 9" fill="none" stroke="${d}" stroke-width="3" stroke-linejoin="round"/>`; break;
    }
  }
  return `<svg class="av-svg" viewBox="0 0 100 76" preserveAspectRatio="none" aria-hidden="true"><clipPath id="avclip"><path d="${torso}"/></clipPath>${pre}<path d="${torso}" fill="${base}"/><g clip-path="url(#avclip)">${inner}</g><path d="${torso}" fill="none" stroke="rgba(0,0,0,.2)" stroke-width="1.2"/>${post}</svg>`;
}
export function randomOutfit() { return { type: OUTFITS[Math.floor(Math.random() * OUTFITS.length)].id, color: OUTFIT_COLORS[Math.floor(Math.random() * OUTFIT_COLORS.length)] }; }

/* Procedural face for test participants */
const SKINS = ['#f6d7b8', '#f1c27d', '#e0ac69', '#ffe0c7'];
export function botFace(size = 400) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); const S = size; const r = (a, b) => a + Math.random() * (b - a);
  g.fillStyle = SKINS[Math.floor(Math.random() * SKINS.length)];
  g.beginPath(); g.arc(S / 2, S * 0.53, S * 0.4, 0, Math.PI * 2); g.fill();
  g.lineCap = g.lineJoin = 'round';
  const hair = ['#222', '#5b3a1e', '#c9a227', '#7a4b2a'][Math.floor(Math.random() * 4)];
  g.strokeStyle = hair; g.lineWidth = S * 0.03;
  for (let i = 0; i < 28; i++) { const a = r(Math.PI * 1.05, Math.PI * 1.95); const x = S / 2 + Math.cos(a) * S * 0.4, y = S * 0.53 + Math.sin(a) * S * 0.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r(-20, 20), y + r(10, 60)); g.stroke(); }
  g.strokeStyle = '#222'; g.lineWidth = S * 0.018;
  const ey = S * r(0.47, 0.52), ex = S * r(0.13, 0.17);
  [-1, 1].forEach(s => { g.beginPath(); g.arc(S / 2 + s * ex, ey, S * r(0.025, 0.045), 0, Math.PI * 2); g.stroke(); });
  if (Math.random() < 0.4) { [-1, 1].forEach(s => g.strokeRect(S / 2 + s * ex - S * 0.07, ey - S * 0.05, S * 0.14, S * 0.1)); g.beginPath(); g.moveTo(S / 2 - ex + S * 0.07, ey); g.lineTo(S / 2 + ex - S * 0.07, ey); g.stroke(); }
  g.beginPath(); g.moveTo(S / 2, S * 0.55); g.lineTo(S / 2 - S * 0.03, S * 0.62); g.lineTo(S / 2 + S * 0.02, S * 0.63); g.stroke();
  g.strokeStyle = Math.random() < 0.5 ? '#d33' : '#222'; g.lineWidth = S * 0.025;
  g.beginPath(); g.arc(S / 2, S * 0.66, S * r(0.06, 0.12), r(0.1, 0.4) * Math.PI, r(0.6, 0.9) * Math.PI); g.stroke();
  return c.toDataURL('image/png');
}
/* 게임 캐릭터 얼굴 (1·2번 게임용): seed + 성별로 매번 같은 얼굴이 나와요 */
function rng(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function seedOf(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const C_SKIN = ['#ffe3cf', '#fbd5b5', '#f6c89f', '#eeb98e', '#dca27a', '#c98e64'];
const C_HAIR_M = ['#1f1b1b', '#2e2420', '#4a3226', '#6b4426', '#8a5a33', '#3b3f58', '#c9a14a'];
const C_HAIR_F = ['#1f1b1b', '#3a2a22', '#5a3a26', '#7d4f2c', '#a8673a', '#d7a24f', '#b8566e', '#6a4c93'];
export function charFace(seed, gender) {
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)], ch = p => R() < p;
  const g = gender === 'f' || gender === 'm' ? gender : (R() < 0.5 ? 'f' : 'm'), F = g === 'f';
  const skin = pick(C_SKIN), hair = pick(F ? C_HAIR_F : C_HAIR_M);
  const dk = 'rgba(0,0,0,.18)', line = '#3a2a2a';
  let back = '', front = '', acc = '', extra = '';
  // ── 머리 모양 ──
  if (F) {
    const st = pick(['long', 'bob', 'pony', 'buns', 'wavy', 'side', 'twin']);
    if (st === 'long' || st === 'side') back = `<path d="M17 50 Q13 20 50 14 Q87 20 83 50 L86 96 Q70 100 60 92 L40 92 Q30 100 14 96 Z" fill="${hair}"/>`;
    if (st === 'wavy') back = `<path d="M17 48 Q13 18 50 14 Q87 18 83 48 Q90 62 84 74 Q91 86 82 96 Q70 100 62 90 L38 90 Q30 100 18 96 Q9 86 16 74 Q10 62 17 48 Z" fill="${hair}"/>`;
    if (st === 'bob') back = `<path d="M16 52 Q12 18 50 14 Q88 18 84 52 L85 78 Q80 84 72 80 L28 80 Q20 84 15 78 Z" fill="${hair}"/>`;
    if (st === 'pony') back = `<path d="M74 30 Q98 34 92 62 Q90 80 80 88 Q86 66 78 50 Z" fill="${hair}"/><circle cx="76" cy="30" r="5" fill="${pick(['#ff6b8b', '#4870f5', '#ffd34d', '#7bd389'])}"/>`;
    if (st === 'buns') back = `<circle cx="24" cy="22" r="12" fill="${hair}"/><circle cx="76" cy="22" r="12" fill="${hair}"/>`;
    if (st === 'twin') back = `<path d="M20 44 Q2 56 8 84 Q12 92 18 88 Q12 70 24 56 Z M80 44 Q98 56 92 84 Q88 92 82 88 Q88 70 76 56 Z" fill="${hair}"/>`;
    front = st === 'side'
      ? `<path d="M19 54 Q14 16 52 15 Q86 18 81 54 Q76 34 64 28 Q46 40 24 40 Q20 46 19 54 Z" fill="${hair}"/>`
      : `<path d="M19 54 Q14 16 50 15 Q86 16 81 54 Q78 40 70 34 L66 42 L60 33 L52 41 L46 32 L38 41 L33 33 Q24 40 19 54 Z" fill="${hair}"/>`;
    if (ch(0.45)) { const c = pick(['#ff6b8b', '#ff9fc0', '#4870f5', '#ffd34d', '#9b6cf0']); acc = ch(0.5)
      ? `<g transform="translate(70 26) rotate(20)"><path d="M0 0 L-9 -6 L-9 6 Z M0 0 L9 -6 L9 6 Z" fill="${c}"/><circle r="2.6" fill="${c}"/></g>`
      : `<path d="M24 30 Q50 12 76 30" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`; }
  } else {
    const st = pick(['short', 'spiky', 'part', 'buzz', 'curly', 'swept', 'cap']);
    if (st === 'short') front = `<path d="M19 52 Q16 17 50 15 Q84 17 81 52 Q76 36 62 33 Q52 38 40 33 Q26 37 19 52 Z" fill="${hair}"/>`;
    if (st === 'spiky') front = `<path d="M19 52 Q16 30 22 24 L20 14 L32 20 L36 8 L46 17 L54 6 L60 17 L70 9 L72 21 L82 18 L79 30 Q84 38 81 52 Q74 36 50 34 Q28 36 19 52 Z" fill="${hair}"/>`;
    if (st === 'part') front = `<path d="M19 54 Q15 16 52 15 Q85 18 81 54 Q79 38 72 31 Q54 37 33 28 Q24 38 19 54 Z" fill="${hair}"/>`;
    if (st === 'buzz') front = `<path d="M20 47 Q21 20 50 19 Q79 20 80 47 Q68 30 50 30 Q32 30 20 47 Z" fill="${hair}"/>`;
    if (st === 'curly') front = [[24, 34], [32, 24], [43, 19], [55, 18], [66, 22], [75, 31], [21, 45], [79, 44], [38, 30], [52, 28], [64, 30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8.5" fill="${hair}"/>`).join('');
    if (st === 'swept') front = `<path d="M19 52 Q14 16 54 14 Q90 18 82 50 Q80 36 74 30 Q60 26 44 36 Q34 42 24 40 Q20 46 19 52 Z" fill="${hair}"/>`;
    if (st === 'cap') { const c = pick(['#4870f5', '#e85d5d', '#2b2f3a', '#5cb85c', '#ffd34d']); front = `<path d="M19 50 Q18 40 24 38 L76 38 Q82 40 81 50 Q76 42 50 42 Q24 42 19 50 Z" fill="${hair}"/><path d="M18 40 Q18 12 50 12 Q82 12 82 40 Z" fill="${c}"/><path d="M50 38 Q74 36 92 42 Q78 46 50 44 Z" fill="${c}" stroke="${dk}" stroke-width="1"/><circle cx="50" cy="14" r="2.5" fill="${dk}"/>`; }
  }
  // ── 얼굴 ──
  const face = `<ellipse cx="22" cy="60" rx="5.5" ry="7" fill="${skin}"/><ellipse cx="78" cy="60" rx="5.5" ry="7" fill="${skin}"/>
    <path d="M20 50 Q20 30 50 30 Q80 30 80 50 L80 60 Q80 88 50 90 Q20 88 20 60 Z" fill="${skin}"/>`;
  // 눈
  const ey = 60, ex = [38, 62];
  const eT = pick(F ? ['big', 'big', 'sparkle', 'happy', 'wink', 'round'] : ['big', 'dot', 'happy', 'wink', 'round', 'cool']);
  const irisC = pick(['#2b1d16', '#3a2a22', '#24314f', '#2c4a2a', '#4a2a4a']);
  let eyes = '';
  const openEye = (x, big) => `<ellipse cx="${x}" cy="${ey}" rx="${big ? 5.6 : 4.4}" ry="${big ? 7 : 5.4}" fill="${irisC}"/><circle cx="${x + 1.8}" cy="${ey - 2.4}" r="${big ? 2.1 : 1.6}" fill="#fff"/><circle cx="${x - 1.6}" cy="${ey + 2.6}" r="1" fill="#fff" opacity=".8"/>`;
  const closed = x => `<path d="M${x - 5} ${ey + 1} Q${x} ${ey - 5} ${x + 5} ${ey + 1}" fill="none" stroke="${line}" stroke-width="2.4" stroke-linecap="round"/>`;
  ex.forEach((x, i) => {
    if (eT === 'big' || eT === 'sparkle') eyes += openEye(x, true) + (eT === 'sparkle' ? `<path d="M${x - 1} ${ey + 1} l1 -2 l1 2 l2 1 l-2 1 l-1 2 l-1 -2 l-2 -1 Z" fill="#fff"/>` : '');
    else if (eT === 'round') eyes += `<circle cx="${x}" cy="${ey}" r="5.5" fill="#fff" stroke="${line}" stroke-width="1.4"/><circle cx="${x + 0.8}" cy="${ey + 0.6}" r="3.2" fill="${irisC}"/><circle cx="${x + 1.8}" cy="${ey - 0.6}" r="1.1" fill="#fff"/>`;
    else if (eT === 'dot') eyes += `<ellipse cx="${x}" cy="${ey}" rx="2.8" ry="3.6" fill="${line}"/><circle cx="${x + 1}" cy="${ey - 1.2}" r=".9" fill="#fff"/>`;
    else if (eT === 'happy') eyes += closed(x);
    else if (eT === 'wink') eyes += i === 1 ? closed(x) : openEye(x, true);
    else if (eT === 'cool') eyes += `<path d="M${x - 5} ${ey} L${x + 5} ${ey}" stroke="${line}" stroke-width="2.6" stroke-linecap="round"/><circle cx="${x}" cy="${ey + 1.6}" r="2" fill="${line}"/>`;
    if (F && eT !== 'happy' && !(eT === 'wink' && i === 1)) { const s = i ? 1 : -1; eyes += `<path d="M${x + s * 4.5} ${ey - 5} l${s * 3} -2.5 M${x + s * 5.5} ${ey - 2.5} l${s * 3} -1" stroke="${line}" stroke-width="1.5" stroke-linecap="round"/>`; }
  });
  // 눈썹
  const bw = F ? 1.6 : 2.8, by = ey - (F ? 11 : 10), tilt = pick([0, 0, -2, 2]);
  const brows = ex.map((x, i) => { const s = i ? 1 : -1; return `<path d="M${x - 5} ${by + (i ? tilt : -tilt) * 0} Q${x} ${by - 3 - (F ? 0 : 0.5)} ${x + 5} ${by + (s * tilt)}" fill="none" stroke="${F ? hair : '#2b2020'}" stroke-width="${bw}" stroke-linecap="round" opacity=".9"/>`; }).join('');
  // 볼터치
  const blush = (F || ch(0.35)) ? `<ellipse cx="30" cy="71" rx="5.5" ry="3" fill="#ff8aa6" opacity="${F ? .55 : .35}"/><ellipse cx="70" cy="71" rx="5.5" ry="3" fill="#ff8aa6" opacity="${F ? .55 : .35}"/>` : '';
  // 코
  const nose = `<path d="M49 66 Q50 69 51.5 68" fill="none" stroke="${dk}" stroke-width="1.6" stroke-linecap="round"/>`;
  // 입
  const lip = F ? pick(['#e2557a', '#d94d6a', '#e86a6a']) : '#b8444a';
  const mT = pick(['smile', 'open', 'cat', 'grin', 'o', 'smile']);
  let mouth = '';
  if (mT === 'smile') mouth = `<path d="M43 76 Q50 82 57 76" fill="none" stroke="${F ? lip : line}" stroke-width="2.4" stroke-linecap="round"/>`;
  if (mT === 'open') mouth = `<path d="M42 75 Q50 76 58 75 Q57 85 50 85 Q43 85 42 75 Z" fill="#8a2b35"/><path d="M45 81 Q50 79 55 81 Q53 85 50 85 Q47 85 45 81 Z" fill="#ff8a9a"/>`;
  if (mT === 'cat') mouth = `<path d="M43 76 Q46.5 80 50 76 Q53.5 80 57 76" fill="none" stroke="${F ? lip : line}" stroke-width="2.2" stroke-linecap="round"/>`;
  if (mT === 'grin') mouth = `<path d="M41 75 Q50 76 59 75 Q58 84 50 84 Q42 84 41 75 Z" fill="#fff" stroke="${line}" stroke-width="1.6"/><path d="M42 78.5 L58 78.5" stroke="${line}" stroke-width="1"/>`;
  if (mT === 'o') mouth = `<ellipse cx="50" cy="78" rx="3.4" ry="4" fill="#8a2b35"/>`;
  // 안경 (남녀 모두 가끔)
  if (ch(F ? 0.18 : 0.3)) { const gc = pick(['#2b2f3a', '#7a4b2a', '#4870f5']); const sq = ch(0.5);
    extra += ex.map(x => sq ? `<rect x="${x - 8}" y="${ey - 7}" width="16" height="13" rx="3" fill="rgba(255,255,255,.18)" stroke="${gc}" stroke-width="2"/>` : `<circle cx="${x}" cy="${ey}" r="8" fill="rgba(255,255,255,.18)" stroke="${gc}" stroke-width="2"/>`).join('') + `<path d="M${ex[0] + 8} ${ey - 1} Q50 ${ey - 4} ${ex[1] - 8} ${ey - 1}" fill="none" stroke="${gc}" stroke-width="2"/>`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${back}${face}${blush}${eyes}${brows}${nose}${mouth}${extra}${front}${acc}</svg>`;
}
export function charFaceURL(seed, gender) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(charFace(seed, gender)); }
/* 팀게임 (테이블 대항) — 진행자 화면과 휴대폰이 같이 써요 */
export const TEAM_GAMES = [
  { icon: '🔍', name: '우리 테이블 공통점 찾기', score: '찾은 공통점 1개 = 1점', timers: [['⏱ 3분', 180]],
    rules: ['테이블 4명 <b>모두</b>에게 해당하는 공통점을 최대한 많이 찾아 적어요', '예) "MBTI 앞자리가 E", "아침을 안 먹는다"', '"다 사람이다" 같은 뻔한 건 빼요', '3분 뒤 <b>제일 많이 찾은 테이블</b>이 이겨요'] },
  { icon: '📡', name: '텔레파시 게임', score: '4명 모두 같은 답 = 1점', timers: [['⏱ 5초', 5]],
    rules: ['MC가 제시어를 말해요 (예: "치킨 하면?")', '"하나, 둘, 셋!"에 테이블 4명이 <b>동시에</b> 답을 외쳐요', '4명의 답이 <b>모두 같으면</b> 점수!'] },
  { icon: '👀', name: '바뀐 모습 찾기', score: '찾아낸 변화 1개 = 1점', timers: [['👀 관찰 30초', 30], ['🔄 변신 45초', 45], ['🔍 찾기 3분', 180]],
    rules: ['테이블을 <b>A·B 두 그룹</b>으로 나눠 마주 보고 서요', 'A 그룹은 <b>30초</b> 동안 B 그룹의 모습을 꼼꼼히 관찰해요', 'A 그룹이 뒤돌면 B 그룹은 <b>45초</b> 안에 겉모습을 최대한 바꿔요<br>(자리 바꾸기, 신발 바꿔 신기, 머리 모양 바꾸기…)', 'A 그룹이 돌아서서 바뀐 것을 찾아요 · 역할 바꿔 한 번 더!'] },
];
export const TG_PROMPTS = ['골프 스윙', '짱구', '하트', '치킨 먹기', '출근길', '여름휴가', '겨울휴가', '수영', '축구', '야구', '치킨 하면?', '회사 근처 점심 메뉴?', '여름 하면 떠오르는 것?', '야근 끝나고 먹고 싶은 것?', '라면에 꼭 넣는 것?', '휴가 가고 싶은 곳?', '겨울 간식 하면?', '회식 2차 장소?', '월요일 아침 하면?', '노래방 첫 곡 장르?', '편의점에서 꼭 사는 것?', '비 오는 날 생각나는 음식?'];
export const teamCount = st => Math.max(2, Math.min(12, +(st && st.teamN) || 5));
export const BOT_NAMES = ['김병철', '이화경', '박은경', '최민규', '정하늘', '김다윤', '오세훈', '한지민', '윤도현', '서지수', '장영호', '배수아'];
export const BOT_POINTS = ['후드티 쓴 훈남', '안경이 포인트', '월요일 아침 표정', '웃는 눈이 매력', '머리 자르기 전날', '회의 중 집중모드', '커피 수혈 직후', '야근 3일차', '퇴근 5분 전', '점심 메뉴 고민 중'];
