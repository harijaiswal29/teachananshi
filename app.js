(() => {
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const wait = ms => new Promise(r => setTimeout(r, ms));
const slug = w => w.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* ---------------- saved progress ---------------- */
const KEY = 'ananshi-phonics-v1';
const S = { stars: 0, level: 1, lessons: {}, traced: {}, tricky: {}, read: {}, stickers: 0, played: 0 };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

/* ---------------- audio ---------------- */
const AC = window.AudioContext || window.webkitAudioContext;
let ctx = null, gen = 0;
const bufs = new Map(), live = new Set();
const A = {
  s: id => `audio/s/${id}.mp3`,
  a: id => `audio/a/${id}.mp3`,
  p: k => `audio/p/${k}.mp3`,
  w: w => `audio/w/${w === 'I' ? 'i-word' : slug(w)}.mp3`,
  t: i => `audio/t/${i}.mp3`,
};
function unlock() {
  try { if (!ctx && AC) ctx = new AC(); if (ctx && ctx.state === 'suspended') ctx.resume(); } catch (e) { ctx = null; }
}
function getBuf(url) {
  if (!ctx) return Promise.reject(new Error('no audio context'));
  if (!bufs.has(url)) {
    const p = fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); })
      .then(ab => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)));
    p.catch(() => bufs.delete(url));
    bufs.set(url, p);
  }
  return bufs.get(url);
}
const preload = urls => { if (ctx) urls.forEach(u => getBuf(u).catch(() => {})); };
function playOne(url, g) {
  return new Promise(async res => {
    if (g !== gen) return res(false);
    if (ctx) {
      try {
        const b = await getBuf(url);
        if (g !== gen) return res(false);
        const src = ctx.createBufferSource();
        src.buffer = b; src.connect(ctx.destination);
        src.onended = () => { live.delete(src); res(true); };
        live.add(src); src.start();
        return;
      } catch (e) { /* fall back to an audio element */ }
    }
    const el = new Audio(url);
    const end = () => { live.delete(el); res(true); };
    el.onended = end; el.onerror = end; live.add(el);
    el.play().catch(end);
  });
}
function stop() {
  gen++;
  for (const p of live) { try { p.stop ? p.stop() : p.pause(); } catch (e) {} }
  live.clear();
}
/* play a list: strings are audio urls, numbers are pauses (ms), functions run in order */
async function say(list) {
  stop();
  const g = gen;
  for (const item of [].concat(list)) {
    if (g !== gen) return false;
    if (typeof item === 'number') await wait(item);
    else if (typeof item === 'function') item();
    else if (item) await playOne(item, g);
  }
  return g === gen;
}
const PRAISE = ['praise1','praise2','praise3','praise4','praise5','praise6','praise7','praise8'].map(A.p);
const RETRY = ['retry1','retry2','retry3'].map(A.p);
const praise = () => pick(PRAISE), retry = () => pick(RETRY);

/* ---------------- content ---------------- */
let C, SOUNDS = [], BY = {}, TRICKY = new Set();
const ICON = {
  speaker: '<svg viewBox="0 0 24 24" width="64" height="64" aria-hidden="true"><path d="M4 9.5h3.5L12.5 5v14l-5-4.5H4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  small: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 9.5h3.5L12.5 5v14l-5-4.5H4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.6 2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5L2.6 9.4l6.5-.8z" fill="#ffd23f" stroke="#c98a00" stroke-width="1.4" stroke-linejoin="round"/></svg>',
};
const STICKERS = ['🦁','🐼','🦄','🐬','🦋','🐢','🦒','🐧','🦊','🐨','🐙','🦉','🐳','🦜','🐝','🐞','🐸','🦩','🐯','🐰','🦕','🐻','🐱','🐶','🐵','🦓','🐘','🦔','🐿️','🌈','🚀','🌟'];
const ALT_SOUND = { c: 'k', k: 'k', ck: 'k', ss: 's', ll: 'l', ff: 'f', zz: 'z' };
const tok = w => w.split('.').map(t => { const [d, id] = t.split('='); return { d, id: id || ALT_SOUND[d] || d }; });
const wordOf = w => tok(w).map(t => t.d).join('');
const colourOf = id => (BY[id] ? BY[id].colour : 'var(--sky)');
const firstG = s => s.g.split(' ')[0];
const unlockedSounds = () => SOUNDS.filter(s => s.group <= S.level);
function blendPool(withPic) {
  const out = [];
  for (let g = 1; g <= S.level; g++) for (const w of C.blend[g] || []) {
    const word = wordOf(w);
    if (withPic && !C.pictures[word]) continue;
    out.push({ key: w, word, t: tok(w), g, pic: C.pictures[word] || '' });
  }
  return out;
}

/* ---------------- rewards ---------------- */
const starEl = $('#star-count');
const showStars = () => { starEl.textContent = S.stars; };
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 1800);
}
function confetti(n = 40) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#e8473f','#f28c28','#ffd23f','#2fa84f','#1f9bd1','#6a5acd','#d0408a'];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i'); c.className = 'confetti';
    c.style.left = Math.random() * 100 + 'vw'; c.style.background = pick(cols);
    c.style.animationDelay = Math.random() * 0.5 + 's'; c.style.borderRadius = Math.random() > .5 ? '50%' : '3px';
    document.body.appendChild(c); setTimeout(() => c.remove(), 2400);
  }
}
/* returns audio to play after praise, e.g. a sticker announcement */
function addStar(n = 1) {
  S.stars += n; showStars();
  const due = Math.floor(S.stars / 10);
  if (due > S.stickers && S.stickers < STICKERS.length) {
    S.stickers = Math.min(due, STICKERS.length); save();
    toast('New sticker! ' + STICKERS[S.stickers - 1]); confetti(60);
    return [400, A.p('sticker')];
  }
  save();
  return [];
}

/* ---------------- router ---------------- */
const titleEl = $('#title'), homeBtn = $('#home-btn');
homeBtn.onclick = () => { location.hash = 'home'; };
function screen(title, html) {
  titleEl.textContent = title;
  homeBtn.hidden = title === "Ananshi's Phonics";
  app.innerHTML = html;
  window.scrollTo(0, 0);
}
const ROUTES = {};
function route() {
  stop();
  const h = decodeURIComponent(location.hash.slice(1)) || 'home';
  const i = h.indexOf('-');
  const name = i < 0 ? h : h.slice(0, i), arg = i < 0 ? '' : h.slice(i + 1);
  (ROUTES[name] || ROUTES.home)(arg);
}
window.addEventListener('hashchange', route);

/* ---------------- home ---------------- */
function nextLesson() { return SOUNDS.find(s => !S.lessons[s.id]) || SOUNDS[0]; }
ROUTES.home = () => {
  const n = nextLesson();
  const learned = SOUNDS.filter(s => S.lessons[s.id]).length;
  const art = (letters, cols) => letters.map((l, i) => `<span style="background:${cols[i % cols.length]}">${esc(l)}</span>`).join('');
  const G = ['var(--g1)','var(--g2)','var(--g3)','var(--g4)','var(--g5)','var(--g6)','var(--g7)'];
  const tiles = [
    ['learn', 'Learn sounds', 'All 42 sounds with actions', art(['s','a','t'], G)],
    ['listen', 'Sound hunt', 'Hear a sound, find the letter', art(['?'], ['var(--g5)']) + `<span style="background:var(--g4)">${ICON.small}</span>`],
    ['first', 'First sound', 'What does the word start with?', art(['d','o','g'], ['var(--g2)','#9aa9c0','#9aa9c0'])],
    ['blend', 'Blend & read', 'Say the sounds, read the word', art(['c','a','t'], ['var(--g6)'])],
    ['spell', 'Spell it', 'Build words from sounds', art(['s','u','n'], ['var(--g3)'])],
    ['tricky', 'Tricky words', 'the, was, said and more', art(['the'], ['var(--g7)'])],
    ['read', 'Read sentences', 'a cat in a hat', art(['a','cat'], ['var(--g1)','var(--g4)'])],
    ['write', 'Write letters', 'Trace with your finger', art(['a'], ['var(--g4)']) + '<span style="background:var(--g3)">✎</span>'],
    ['more', 'More spellings', 'ai ay a_e, ee ea…', art(['ai','ay'], ['var(--g4)','var(--g5)'])],
    ['stickers', 'Sticker book', `${S.stickers} of ${STICKERS.length} stickers`, art(['★'], ['var(--sun)'])],
  ];
  screen("Ananshi's Phonics", `
    <section class="hero">
      <div>
        <h2>Hi Ananshi!</h2>
        <p>You know <b>${learned}</b> of 42 sounds. Learning one new sound each day is perfect.</p>
        <div class="row">
          <a class="big-btn" href="#sound-${n.id}" style="text-decoration:none">Today's sound</a>
          <a class="btn" href="#learn" style="text-decoration:none">All sounds</a>
        </div>
        <p class="muted" style="margin-top:14px;font-size:16px">Playing sounds from group ${S.level}${S.level > 1 ? ' and earlier' : ''}. <a href="#grownups">Grown-ups</a></p>
      </div>
      <a class="today" href="#sound-${n.id}" style="background:${n.colour};text-decoration:none" aria-label="Today's sound ${esc(n.g)}">
        <small>Group ${n.group}</small><span class="glyph">${esc(n.g)}</span>
      </a>
    </section>
    <div class="tiles">
      ${tiles.map(([h, t, p, a]) => `<a class="tile" href="#${h}" style="text-decoration:none;color:inherit"><div class="art">${a}</div><h3>${t}</h3><p>${p}</p></a>`).join('')}
      <a class="tile grown" href="#grownups" style="text-decoration:none;color:inherit"><h3>Grown-ups</h3><p>Choose which groups to practise, see progress and teaching tips.</p></a>
    </div>`);
  preload([A.s(n.id), A.a(n.id)]);
};

/* ---------------- learn: all groups ---------------- */
ROUTES.learn = () => {
  screen('Learn sounds', C.groups.map(g => `
    <section class="group">
      <div class="group-head"><span class="pill" style="background:${g.colour}">Group ${g.n}</span>
        <span class="muted">${g.sounds.map(s => esc(s.g)).join(' · ')}</span></div>
      <div class="cards">${g.sounds.map(s => `
        <a class="scard" href="#sound-${s.id}" style="background:${g.colour};text-decoration:none" aria-label="Sound ${esc(s.g)}">
          ${esc(s.g)}${s.long ? '<span class="tag">long</span>' : ''}${s.short ? '<span class="tag">little</span>' : ''}${s.voiced ? '<span class="tag">this</span>' : ''}${s.id === 'th' ? '<span class="tag">thumb</span>' : ''}
          ${S.lessons[s.id] ? `<span class="done">${ICON.star}</span>` : ''}
        </a>`).join('')}</div>
    </section>`).join(''));
};

/* ---------------- one sound lesson ---------------- */
function highlight(word, s, colour) {
  const keys = s.id === 'k' ? ['ck', 'c', 'k'] : s.id === 'dh' || s.id === 'th' ? ['th'] : [firstG(s)];
  const lw = word.toLowerCase();
  for (const k of keys) {
    const i = lw.indexOf(k);
    if (i >= 0) return esc(word.slice(0, i)) + `<span class="hl" style="color:${colour}">${esc(word.slice(i, i + k.length))}</span>` + esc(word.slice(i + k.length));
  }
  return esc(word);
}
ROUTES.sound = id => {
  const s = BY[id]; if (!s) { location.hash = 'learn'; return; }
  const i = SOUNDS.indexOf(s), prev = SOUNDS[i - 1], next = SOUNDS[i + 1];
  const letters = s.g.split(' ');
  screen(`Sound ${s.g}`, `
    <div class="lesson">
      <div class="panel">
        <button class="biglet" id="big" style="background:${s.colour}" aria-label="Hear the sound ${esc(s.g)}">
          ${esc(s.g)}<span class="hint">${ICON.small} Tap to hear</span></button>
        <p class="action">${esc(s.action)}, and say <b style="color:${s.colour}">${esc(s.g)}</b>!</p>
        <div class="row">
          <button class="btn primary" id="act">Do the action</button>
          <button class="btn" id="hear">${ICON.small} Sound</button>
          <button class="btn" id="three">Say it 3 times</button>
        </div>
      </div>
      <div class="panel">
        <h3 style="font-size:24px;margin-bottom:10px">Words with <span style="color:${s.colour}">${esc(s.g)}</span></h3>
        <div class="words">${s.words.map(([w, e]) => `
          <button class="wcard" data-w="${esc(w)}"><span class="pic">${e}</span><span class="w">${highlight(w, s, s.colour)}</span></button>`).join('')}</div>
      </div>
      <div class="panel" style="grid-column:1/-1">
        <div class="row" style="margin-bottom:10px"><h3 style="font-size:24px">Write it</h3>
          ${letters.length > 1 ? letters.map((l, j) => `<button class="tab${j ? '' : ' on'}" data-l="${esc(l)}">${esc(l)}</button>`).join('') : ''}</div>
        <div id="tracer"></div>
      </div>
    </div>
    <div class="nav">
      ${prev ? `<a class="btn" href="#sound-${prev.id}" style="text-decoration:none">◀ ${esc(prev.g)}</a>` : '<span></span>'}
      <button class="big-btn" id="know">${S.lessons[s.id] ? 'Learned! ★' : 'I know it!'}</button>
      ${next ? `<a class="btn" href="#sound-${next.id}" style="text-decoration:none">${esc(next.g)} ▶</a>` : '<span></span>'}
    </div>`);
  const snd = A.s(s.id);
  const action = () => say([A.a(s.id), 150, snd, 500, snd]);
  $('#big').onclick = () => say([snd]);
  $('#hear').onclick = () => say([snd]);
  $('#three').onclick = () => say([snd, 450, snd, 450, snd]);
  $('#act').onclick = action;
  $$('.wcard').forEach(b => b.onclick = () => {
    $$('.wcard').forEach(x => x.classList.remove('playing')); b.classList.add('playing');
    say([A.w(b.dataset.w), () => b.classList.remove('playing')]);
  });
  const mount = l => tracer($('#tracer'), l, s.colour, () => { S.traced[l] = (S.traced[l] || 0) + 1; say([A.p('trace_good'), ...addStar()]); confetti(30); });
  mount(letters[0]);
  $$('.tab[data-l]').forEach(t => t.onclick = () => { $$('.tab[data-l]').forEach(x => x.classList.toggle('on', x === t)); mount(t.dataset.l); });
  $('#know').onclick = () => {
    const first = !S.lessons[s.id];
    S.lessons[s.id] = Date.now();
    if (s.group > S.level) S.level = s.group;
    const extra = first ? addStar(2) : [];
    save();
    $('#know').textContent = 'Learned! ★'; confetti();
    say([praise(), ...(first ? [300, A.p('star')] : []), ...extra]);
  };
  preload([snd, ...s.words.map(([w]) => A.w(w)), A.p('trace_good'), ...PRAISE]);
  action();
};

/* ---------------- letter tracing ---------------- */
const START = { a:[.82,.18], b:[.12,0], c:[.85,.2], d:[.78,.48], e:[.1,.55], f:[.85,.1], g:[.8,.08], h:[.12,0], i:[.5,.4], j:[.62,.36],
  k:[.12,0], l:[.5,0], m:[.08,.05], n:[.1,.05], o:[.6,.04], p:[.12,.04], q:[.82,.08], r:[.12,.05], s:[.85,.18], t:[.4,0],
  u:[.1,.04], v:[.03,.05], w:[.03,.05], x:[.06,.05], y:[.06,.05], z:[.06,.06] };
function tracer(host, text, colour, done) {
  host.innerHTML = `<div class="trace-wrap"><canvas aria-label="Trace the letters ${esc(text)}"></canvas></div>
    <div class="trace-bar"><div class="meter"><i></i></div>
      <button class="btn" data-a="clear">Clear</button><button class="btn" data-a="hear">${ICON.small} Hear</button></div>`;
  const wrap = $('.trace-wrap', host), cv = $('canvas', host), meter = $('.meter i', host);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let W, H, g, ink, inkG, maskPts = [], dots = [], drawing = false, last = null, finished = false, fs, brush;
  const guideCol = () => { const t = document.createElement('i'); t.style.color = 'var(--guide)'; host.appendChild(t); const c = getComputedStyle(t).color; t.remove(); return c || '#d5e3f3'; };
  function setup() {
    W = wrap.clientWidth; H = Math.min(420, Math.max(260, Math.round(W * 0.6)));
    wrap.style.height = H + 'px';
    cv.width = W * dpr; cv.height = H * dpr;
    g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink = document.createElement('canvas'); ink.width = cv.width; ink.height = cv.height;
    inkG = ink.getContext('2d'); inkG.setTransform(dpr, 0, 0, dpr, 0, 0);
    // letter mask
    const m = document.createElement('canvas'); m.width = cv.width; m.height = cv.height;
    const mg = m.getContext('2d'); mg.setTransform(dpr, 0, 0, dpr, 0, 0);
    fs = H * 0.78;
    mg.font = `700 ${fs}px Andika, sans-serif`;
    let tw = mg.measureText(text).width;
    if (tw > W * 0.86) { fs *= (W * 0.86) / tw; mg.font = `700 ${fs}px Andika, sans-serif`; tw = mg.measureText(text).width; }
    brush = Math.max(14, fs * 0.17);
    const x0 = (W - tw) / 2, base = H * 0.72;
    mg.fillStyle = '#000'; mg.textBaseline = 'alphabetic'; mg.fillText(text, x0, base);
    const data = mg.getImageData(0, 0, m.width, m.height).data, step = Math.round(4 * dpr);
    maskPts = [];
    for (let y = 0; y < m.height; y += step) for (let x = 0; x < m.width; x += step) if (data[(y * m.width + x) * 4 + 3] > 128) maskPts.push([x, y]);
    // start dots per letter, nudged onto the stroke
    dots = [];
    [...text].forEach((ch, i) => {
      const st = START[ch]; if (!st) return;
      const ox = x0 + mg.measureText(text.slice(0, i)).width, mm = mg.measureText(ch);
      const bx0 = ox - (mm.actualBoundingBoxLeft || 0), bx1 = ox + (mm.actualBoundingBoxRight || mm.width);
      const by0 = base - (mm.actualBoundingBoxAscent || fs * .7), by1 = base + (mm.actualBoundingBoxDescent || 0);
      let px = (bx0 + st[0] * (bx1 - bx0)) * dpr, py = (by0 + st[1] * (by1 - by0)) * dpr, best = null, bd = 1e12;
      for (const [x, y] of maskPts) { const d = (x - px) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; best = [x, y]; } }
      if (best) dots.push([best[0] / dpr, best[1] / dpr]);
    });
    host._mask = { x0, base };
    paint();
  }
  function paint() {
    g.clearRect(0, 0, W, H);
    const gc = guideCol();
    g.strokeStyle = gc; g.lineWidth = 2; g.setLineDash([8, 8]);
    const base = H * 0.72, xh = base - fs * 0.5;
    [base, xh].forEach(y => { g.beginPath(); g.moveTo(12, y); g.lineTo(W - 12, y); g.stroke(); });
    g.setLineDash([]);
    g.font = `700 ${fs}px Andika, sans-serif`; g.fillStyle = gc; g.textBaseline = 'alphabetic';
    g.fillText(text, host._mask.x0, base);
    g.drawImage(ink, 0, 0, W, H);
    dots.forEach(([x, y], i) => {
      g.beginPath(); g.arc(x, y, 13, 0, 7); g.fillStyle = '#2fa84f'; g.fill();
      g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
      if (dots.length > 1) { g.fillStyle = '#fff'; g.font = '700 15px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, x, y + 1); g.textAlign = 'start'; g.textBaseline = 'alphabetic'; }
    });
  }
  function check() {
    const d = inkG.getImageData(0, 0, ink.width, ink.height).data;
    let hit = 0;
    for (const [x, y] of maskPts) if (d[(y * ink.width + x) * 4 + 3] > 0) hit++;
    const cov = maskPts.length ? hit / maskPts.length : 0;
    meter.style.width = Math.round(Math.min(1, cov / 0.8) * 100) + '%';
    if (cov >= 0.8 && !finished) { finished = true; done(); }
  }
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); unlock(); drawing = true; last = pos(e); cv.setPointerCapture(e.pointerId); line(last, last); });
  cv.addEventListener('pointermove', e => { if (!drawing) return; const p = pos(e); line(last, p); last = p; });
  const up = () => { if (drawing) { drawing = false; check(); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  function line(a, b) {
    inkG.strokeStyle = colour; inkG.lineWidth = brush; inkG.lineCap = 'round'; inkG.lineJoin = 'round';
    inkG.beginPath(); inkG.moveTo(a[0], a[1]); inkG.lineTo(b[0], b[1]); inkG.stroke();
    paint();
  }
  $('[data-a=clear]', host).onclick = () => { inkG.clearRect(0, 0, W, H); finished = false; meter.style.width = '0'; paint(); };
  $('[data-a=hear]', host).onclick = () => { const id = ALT_SOUND[text] || (BY[text] ? text : null) || (SOUNDS.find(s => s.g.split(' ').includes(text)) || {}).id; if (id) say([A.s(id)]); };
  const start = () => { if (host.isConnected) setup(); };
  (document.fonts && document.fonts.load ? document.fonts.load(`700 60px Andika`).catch(() => {}) : Promise.resolve()).then(start);
  let rw = 0;
  const ro = new ResizeObserver(() => { if (wrap.clientWidth && Math.abs(wrap.clientWidth - rw) > 30) { rw = wrap.clientWidth; start(); } });
  ro.observe(wrap);
}

/* ---------------- shared game bits ---------------- */
const dotsHTML = (i, n) => `<div class="progress" aria-label="Question ${i + 1} of ${n}">${Array.from({ length: n }, (_, k) => `<i class="${k < i ? 'on' : ''}"></i>`).join('')}</div>`;
function finish(title, again, earned) {
  S.played++; save();
  screen(title, `<div class="game">
    <div class="picture" aria-hidden="true">🏆</div>
    <h2 style="font-size:40px">You finished!</h2>
    <p class="prompt">You earned ${earned} star${earned === 1 ? '' : 's'}.</p>
    <div class="row center"><button class="big-btn" id="again">Play again</button><a class="btn" href="#home" style="text-decoration:none">Home</a></div></div>`);
  confetti(70);
  $('#again').onclick = again;
  say([A.p('finish')]);
}
const listenBtn = label => `<button class="listen-btn" id="listen" aria-label="${esc(label)}">${ICON.speaker}</button>`;

/* ---------------- sound hunt ---------------- */
ROUTES.listen = () => {
  const pool = unlockedSounds(), N = 10;
  let i = 0, earned = 0, lastId = null;
  const round = () => {
    if (i >= N) return finish('Sound hunt', ROUTES.listen, earned);
    let target; do { target = pick(pool); } while (pool.length > 1 && target.id === lastId);
    lastId = target.id;
    const others = shuffle(pool.filter(s => s.g !== target.g && firstG(s) !== firstG(target))).slice(0, 3);
    const opts = shuffle([target, ...others]);
    let tries = 0;
    screen('Sound hunt', `<div class="game">${dotsHTML(i, N)}
      <p class="prompt">Which letter makes this sound?</p>${listenBtn('Hear the sound again')}
      <div class="choices">${opts.map(o => `<button class="choice" data-id="${o.id}" style="color:${o.colour}">${esc(o.g)}</button>`).join('')}</div></div>`);
    const play = () => say([A.s(target.id)]);
    $('#listen').onclick = play;
    $$('.choice').forEach(b => b.onclick = async () => {
      if (b.dataset.id === target.id) {
        b.classList.add('right'); b.style.color = '#fff';
        $$('.choice').forEach(x => x.disabled = true);
        const extra = tries === 0 ? (earned++, addStar()) : [];
        i++;
        if (await say([A.s(target.id), 200, praise(), ...extra, 300])) round();
      } else {
        tries++; b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
        say([retry(), 250, A.s(target.id)]);
      }
    });
    say(i === 0 ? [A.p('listen_find'), 300, A.s(target.id)] : [A.s(target.id)]);
  };
  preload([...pool.map(s => A.s(s.id)), ...PRAISE, ...RETRY]);
  round();
};

/* ---------------- first sound ---------------- */
ROUTES.first = () => {
  const ids = new Set(unlockedSounds().map(s => s.id));
  const pool = blendPool(true).filter(w => ids.has(w.t[0].id));
  const N = 8;
  let i = 0, earned = 0;
  const order = shuffle(pool);
  const round = () => {
    if (i >= N || !order.length) return finish('First sound', ROUTES.first, earned);
    const w = order[i % order.length], first = w.t[0];
    const others = shuffle(unlockedSounds().filter(s => s.id !== first.id && firstG(s) !== first.d)).slice(0, 2);
    const opts = shuffle([{ id: first.id, d: first.d }, ...others.map(s => ({ id: s.id, d: firstG(s) }))]);
    let tries = 0;
    screen('First sound', `<div class="game">${dotsHTML(i, N)}
      <p class="prompt">What sound does it start with?</p>
      <button class="picbtn" id="listen" aria-label="Hear the word"><span class="picture">${w.pic}</span></button>
      <div class="choices" style="margin-top:18px">${opts.map(o => `<button class="choice" data-id="${o.id}" style="color:${colourOf(o.id)}">${esc(o.d)}</button>`).join('')}</div>
      <div class="reveal" id="rev" style="min-height:70px"></div></div>`);
    $('#listen').onclick = () => say([A.w(w.word)]);
    $$('.choice').forEach(b => b.onclick = async () => {
      if (b.dataset.id === first.id) {
        b.classList.add('right'); b.style.color = '#fff'; $$('.choice').forEach(x => x.disabled = true);
        $('#rev').innerHTML = `<div class="prompt" style="font:700 48px var(--letter)"><span style="color:${colourOf(first.id)}">${esc(first.d)}</span>${esc(w.word.slice(first.d.length))}</div>`;
        const extra = tries === 0 ? (earned++, addStar()) : [];
        i++;
        if (await say([A.s(first.id), 250, A.w(w.word), 250, praise(), ...extra, 300])) round();
      } else {
        tries++; b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
        say([retry(), 250, A.w(w.word)]);
      }
    });
    say(i === 0 ? [A.p('first_sound'), 300, A.w(w.word)] : [A.w(w.word)]);
  };
  preload(order.slice(0, N).map(w => A.w(w.word)));
  round();
};

/* ---------------- blend & read ---------------- */
const markHTML = t => `<span class="mark">${t.d.length > 1 ? '<i class="dash"></i>' : '<i class="dot"></i>'}</span>`;
ROUTES.blend = () => {
  const all = blendPool(false);
  const latest = all.filter(w => w.g === S.level);
  const order = shuffle(latest).concat(shuffle(all.filter(w => w.g !== S.level))).slice(0, 8);
  const N = order.length;
  let i = 0, earned = 0;
  const round = () => {
    if (i >= N) return finish('Blend & read', ROUTES.blend, earned);
    const w = order[i];
    let blended = false;
    screen('Blend & read', `<div class="game">${dotsHTML(i, N)}
      <p class="prompt">Tap each sound, then blend!</p>
      <div class="blendword">${w.t.map((t, k) => `<button class="gph" data-k="${k}" style="color:${colourOf(t.id)}">${esc(t.d)}${markHTML(t)}</button>`).join('')}</div>
      <div class="row center"><button class="big-btn" id="go">Blend it</button></div>
      <div class="reveal" id="rev"></div>
      <div class="row center" id="after" hidden><button class="btn" id="hear">${ICON.small} Hear the word</button><button class="btn go" id="next">Next word ▶</button></div></div>`);
    const g = $$('.gph');
    const on = k => g.forEach((x, j) => x.classList.toggle('on', j === k));
    g.forEach((b, k) => b.onclick = () => say([() => on(k), A.s(w.t[k].id), () => on(-1)]));
    $('#go').onclick = async () => {
      const steps = [];
      w.t.forEach((t, k) => steps.push(() => on(k), A.s(t.id), 250));
      steps.push(() => on(-1), 350);
      w.t.forEach((t, k) => steps.push(() => on(k), A.s(t.id), 30));
      steps.push(() => { on(-1); g.forEach(x => x.classList.add('on')); }, 250);
      steps.push(() => { $('#rev').innerHTML = `${w.pic ? `<div class="picture">${w.pic}</div>` : ''}<div style="font:700 44px var(--letter)">${esc(w.word)}</div>`; }, A.w(w.word), () => g.forEach(x => x.classList.remove('on')));
      let extra = [];
      if (!blended) { blended = true; earned++; extra = addStar(); }
      steps.push(300, praise(), ...extra);
      $('#after').hidden = false;
      say(steps);
    };
    $('#hear').onclick = () => say([A.w(w.word)]);
    $('#next').onclick = () => { i++; round(); };
    preload([...w.t.map(t => A.s(t.id)), A.w(w.word)]);
    if (i === 0) say([A.p('blend')]);
  };
  round();
};

/* ---------------- spell it ---------------- */
ROUTES.spell = () => {
  const pool = blendPool(true);
  const order = shuffle(pool.filter(w => w.g === S.level)).concat(shuffle(pool.filter(w => w.g !== S.level))).slice(0, 6);
  const N = order.length;
  let i = 0, earned = 0;
  const round = () => {
    if (i >= N) return finish('Spell it', ROUTES.spell, earned);
    const w = order[i], need = w.t.length, ids = new Set(w.t.map(t => t.id));
    const extras = shuffle(unlockedSounds().filter(s => !ids.has(s.id))).slice(0, Math.max(2, 5 - need)).map(s => ({ d: firstG(s), id: s.id }));
    const bank = shuffle([...w.t.map(t => ({ ...t })), ...extras]);
    const slots = Array(need).fill(null);
    let tries = 0;
    screen('Spell it', `<div class="game">${dotsHTML(i, N)}
      <p class="prompt">Listen, then build the word.</p>
      <button class="picbtn" id="listen" aria-label="Hear the word"><span class="picture">${w.pic}</span></button>
      <div class="slots">${slots.map((_, k) => `<button class="slot" data-k="${k}" aria-label="Sound ${k + 1}"></button>`).join('')}</div>
      <div class="tilebank">${bank.map((b, k) => `<button class="ltile" data-k="${k}" style="background:${colourOf(b.id)}">${esc(b.d)}</button>`).join('')}</div>
      <div class="row center" style="margin-top:18px"><button class="btn" id="sounds">${ICON.small} Hear the sounds</button></div></div>`);
    const tiles = $$('.ltile'), sl = $$('.slot');
    const render = () => sl.forEach((s, k) => { s.textContent = slots[k] ? bank[slots[k].b].d : ''; s.classList.toggle('full', !!slots[k]); });
    tiles.forEach(t => t.onclick = async () => {
      const k = slots.indexOf(null); if (k < 0) return;
      const b = +t.dataset.k; slots[k] = { b }; t.disabled = true; render();
      say([A.s(bank[b].id)]);
      if (!slots.includes(null)) {
        await wait(450);
        const okAll = slots.every((s, j) => bank[s.b].d === w.t[j].d);
        if (okAll) {
          sl.forEach(s => s.classList.add('right'));
          const extra = tries === 0 ? (earned++, addStar()) : [];
          i++;
          if (await say([A.w(w.word), 250, praise(), ...extra, 500])) round();
        } else {
          tries++;
          slots.forEach((s, j) => { if (bank[s.b].d !== w.t[j].d) { tiles[s.b].disabled = false; slots[j] = null; } });
          render(); say([retry(), 250, A.w(w.word)]);
        }
      }
    });
    sl.forEach(s => s.onclick = () => { const k = +s.dataset.k; if (!slots[k]) return; tiles[slots[k].b].disabled = false; slots[k] = null; render(); });
    $('#listen').onclick = () => say([A.w(w.word)]);
    $('#sounds').onclick = () => { const st = []; w.t.forEach(t => st.push(A.s(t.id), 350)); st.push(A.w(w.word)); say(st); };
    preload([...bank.map(b => A.s(b.id)), A.w(w.word)]);
    say(i === 0 ? [A.p('spell'), 300, A.w(w.word)] : [A.w(w.word)]);
  };
  round();
};

/* ---------------- tricky words ---------------- */
ROUTES.tricky = arg => {
  const set = Math.min(C.tricky.length, Math.max(1, +arg || 1)), words = C.tricky[set - 1];
  screen('Tricky words', `
    <div class="tabs">${C.tricky.map((_, k) => `<a class="tab${k + 1 === set ? ' on' : ''}" href="#tricky-${k + 1}" style="text-decoration:none">Set ${k + 1}</a>`).join('')}</div>
    <p class="prompt center" style="text-align:center">Tap a word to hear it. Tricky words can't be sounded out, so we learn them by heart.</p>
    <div class="tricky-grid">${words.map(w => `<button class="tcard" data-w="${esc(w)}"><span class="ok">${(S.tricky[w] || 0) >= 2 ? '✔ known' : ''}</span>${esc(w)}</button>`).join('')}</div>
    <div class="row center" style="margin-top:22px"><button class="big-btn" id="play">Play: find the word</button></div>`);
  $$('.tcard').forEach(b => b.onclick = () => { $$('.tcard').forEach(x => x.classList.remove('playing')); b.classList.add('playing'); say([A.w(b.dataset.w), () => b.classList.remove('playing')]); });
  $('#play').onclick = () => trickyGame(set);
  preload(words.map(A.w));
};
function trickyGame(set) {
  const words = C.tricky[set - 1], N = 8;
  let i = 0, earned = 0, lastW = null;
  const round = () => {
    if (i >= N) return finish('Tricky words', () => trickyGame(set), earned);
    let w; do { w = pick(words); } while (w === lastW); lastW = w;
    const opts = shuffle([w, ...shuffle(words.filter(x => x !== w)).slice(0, 3)]);
    let tries = 0;
    screen('Tricky words', `<div class="game">${dotsHTML(i, N)}
      <p class="prompt">Can you find this tricky word?</p>${listenBtn('Hear the word again')}
      <div class="choices">${opts.map(o => `<button class="choice word" data-w="${esc(o)}" style="color:var(--g7)">${esc(o)}</button>`).join('')}</div></div>`);
    $('#listen').onclick = () => say([A.w(w)]);
    $$('.choice').forEach(b => b.onclick = async () => {
      if (b.dataset.w === w) {
        b.classList.add('right'); b.style.color = '#fff'; $$('.choice').forEach(x => x.disabled = true);
        let extra = [];
        if (tries === 0) { S.tricky[w] = (S.tricky[w] || 0) + 1; earned++; extra = addStar(); }
        i++;
        if (await say([A.w(w), 200, praise(), ...extra, 300])) round();
      } else {
        tries++; b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
        say([retry(), 250, A.w(w)]);
      }
    });
    say(i === 0 ? [A.p('tricky_find'), 300, A.w(w)] : [A.w(w)]);
  };
  round();
}

/* ---------------- read sentences ---------------- */
ROUTES.read = arg => {
  const list = C.sentences.map((s, k) => ({ ...s, k })).filter(s => s.g <= S.level);
  if (!list.length) { screen('Read sentences', '<p class="prompt">Learn some sounds first!</p>'); return; }
  const idx = Math.min(list.length - 1, Math.max(0, +arg || 0)), s = list[idx];
  const words = s.t.split(' ');
  screen('Read sentences', `<div class="game">
    <p class="prompt">Sentence ${idx + 1} of ${list.length}. Tap a word to hear it.</p>
    <div class="sentence">${words.map((w, k) => { const clean = w.replace(/[^A-Za-z']/g, ''); return `<button data-k="${k}" data-w="${esc(clean)}" class="${TRICKY.has(clean) || TRICKY.has(clean.toLowerCase()) ? 'tricky' : ''}">${esc(w)}</button>`; }).join('')}</div>
    <p class="muted">Pink words are tricky words.</p>
    <div class="row center">
      <button class="btn" id="wbw">Word by word</button>
      <button class="btn primary" id="all">${ICON.small} Read it to me</button>
      <button class="big-btn" id="did">I read it!</button>
    </div>
    <div class="nav">
      ${idx > 0 ? `<a class="btn" href="#read-${idx - 1}" style="text-decoration:none">◀ Back</a>` : '<span></span>'}<span></span>
      ${idx < list.length - 1 ? `<a class="btn" href="#read-${idx + 1}" style="text-decoration:none">Next ▶</a>` : '<span></span>'}
    </div></div>`);
  const bs = $$('.sentence button');
  const on = k => bs.forEach((b, j) => b.classList.toggle('on', j === k));
  bs.forEach((b, k) => b.onclick = () => say([() => on(k), A.w(b.dataset.w), () => on(-1)]));
  $('#wbw').onclick = () => { const st = []; bs.forEach((b, k) => st.push(() => on(k), A.w(b.dataset.w), 200)); st.push(() => on(-1)); say(st); };
  $('#all').onclick = () => say([A.t(s.k)]);
  $('#did').onclick = () => {
    let extra = [];
    if (!S.read[s.k]) { S.read[s.k] = 1; extra = addStar(); }
    save(); confetti(30);
    say([praise(), ...extra]);
  };
  preload([A.t(s.k), ...bs.map(b => A.w(b.dataset.w))]);
  if (idx === 0 && !arg) say([A.p('sentence')]);
};

/* ---------------- more spellings ---------------- */
ROUTES.more = () => {
  screen('More spellings', `
    <p class="prompt" style="text-align:center">The same sound can be written in different ways. Tap a word to hear it.</p>
    <div class="alt">${C.alt.map(a => { const s = BY[a.sound]; return `
      <section class="altcard">
        <h3><button class="btn" data-s="${a.sound}" aria-label="Hear the sound">${ICON.small}</button>
          The <span style="color:${s.colour};font-family:var(--letter)">${esc(firstG(s))}</span> sound</h3>
        <div class="spells">${a.spellings.map(sp => `
          <div class="spell"><div class="sp">${esc(sp.sp)}</div>
            <div class="ws">${sp.words.map(([w, e]) => `<button data-w="${esc(w.replace(/[\[\]]/g, ''))}"><span class="pic">${e}</span><span>${esc(w).replace(/\[(.*?)\]/g, `<span class="hl" style="color:${s.colour}">$1</span>`)}</span></button>`).join('')}</div></div>`).join('')}</div>
      </section>`; }).join('')}</div>`);
  $$('[data-s]').forEach(b => b.onclick = () => say([A.s(b.dataset.s)]));
  $$('.ws button').forEach(b => b.onclick = () => say([A.w(b.dataset.w)]));
  if (!S.seenMore) { S.seenMore = 1; save(); say([A.p('alt_intro')]); }
};

/* ---------------- write ---------------- */
function graphemes() {
  const out = [];
  for (const s of SOUNDS) for (const l of s.g.split(' ')) if (!out.some(o => o.l === l)) out.push({ l, s });
  return out;
}
ROUTES.write = arg => {
  const G = graphemes();
  const cur = G.find(o => o.l === arg);
  if (!cur) {
    screen('Write letters', `<p class="prompt" style="text-align:center">Pick a letter to trace.</p>
      <div class="cards">${G.map(o => `<a class="scard" href="#write-${encodeURIComponent(o.l)}" style="background:${o.s.colour};text-decoration:none">${esc(o.l)}${S.traced[o.l] ? `<span class="done">${ICON.star}</span>` : ''}</a>`).join('')}</div>`);
    return;
  }
  const k = G.indexOf(cur), prev = G[k - 1], next = G[k + 1];
  screen(`Write ${cur.l}`, `<div class="panel"><div class="row" style="margin-bottom:10px">
      <button class="scard" id="snd" style="background:${cur.s.colour};width:80px;font-size:44px" aria-label="Hear the sound">${esc(cur.l)}</button>
      <p class="prompt" style="margin:0">Start at the green dot and trace the letter.</p></div><div id="tracer"></div></div>
    <div class="nav">${prev ? `<a class="btn" href="#write-${encodeURIComponent(prev.l)}" style="text-decoration:none">◀ ${esc(prev.l)}</a>` : '<span></span>'}
      <a class="btn" href="#write" style="text-decoration:none">All letters</a>
      ${next ? `<a class="btn" href="#write-${encodeURIComponent(next.l)}" style="text-decoration:none">${esc(next.l)} ▶</a>` : '<span></span>'}</div>`);
  $('#snd').onclick = () => say([A.s(cur.s.id)]);
  tracer($('#tracer'), cur.l, cur.s.colour, () => { S.traced[cur.l] = (S.traced[cur.l] || 0) + 1; confetti(30); say([A.p('trace_good'), ...addStar()]); });
  say([A.s(cur.s.id), 300, A.p('trace')]);
};

/* ---------------- stickers ---------------- */
ROUTES.stickers = () => {
  const toNext = 10 - (S.stars % 10);
  screen('Sticker book', `
    <p class="prompt" style="text-align:center">${S.stickers >= STICKERS.length ? 'You collected every sticker!' : `${toNext} more star${toNext === 1 ? '' : 's'} for the next sticker.`}</p>
    <div class="stickers">${STICKERS.map((e, k) => `<div class="sticker${k < S.stickers ? '' : ' locked'}" aria-label="${k < S.stickers ? 'Sticker' : 'Locked sticker'}">${e}</div>`).join('')}</div>`);
};

/* ---------------- grown-ups ---------------- */
ROUTES.grownups = () => {
  const learned = SOUNDS.filter(s => S.lessons[s.id]).length;
  const knownTricky = Object.values(S.tricky).filter(v => v >= 2).length;
  screen('Grown-ups', `<div class="parent">
    <h2 class="section-title">Which groups has Ananshi learned?</h2>
    <p>The games use sounds from the chosen group and every group before it. This moves up by itself when a lesson from a new group is marked as learned.</p>
    <div class="levelpick">${C.groups.map(g => `<button data-g="${g.n}" class="${g.n === S.level ? 'on' : ''}" style="background:${g.colour}" aria-label="Group ${g.n}">${g.n}</button>`).join('')}</div>
    <p class="muted" id="lvl-sounds">${unlockedSounds().map(s => esc(s.g)).join(' · ')}</p>
    <h2 class="section-title">Progress</h2>
    <div class="stat"><div><b>${learned}/42</b>sounds learned</div><div><b>${S.stars}</b>stars</div><div><b>${knownTricky}/72</b>tricky words known</div><div><b>${S.stickers}</b>stickers</div><div><b>${Object.keys(S.traced).length}</b>letters traced</div></div>
    <h2 class="section-title">How to use this app</h2>
    <ol>
      <li><b>One new sound a day.</b> Open "Today's sound", do the action together and say the sound. Keep sounds pure and short: "sss", not "suh".</li>
      <li><b>Write it.</b> Trace the letter in the lesson, starting at the green dot.</li>
      <li><b>Listen and find.</b> Play "Sound hunt" and "First sound" to practise hearing sounds.</li>
      <li><b>Blend.</b> Once she knows the first group (s a t i p n), use "Blend & read": say each sound, then push them together to hear the word.</li>
      <li><b>Spell.</b> "Spell it" works the other way round: hear a word and pick its sounds.</li>
      <li><b>Tricky words and sentences</b> come next, along with "More spellings" for sounds written in more than one way.</li>
    </ol>
    <p>Little and often works best: 10 to 15 minutes a day. All the voice clips are recorded in advance with a natural British English voice, so every sound is the same each time.</p>
    <h2 class="section-title">Start again</h2>
    <p>This clears stars, stickers and lessons on this device only.</p>
    <button class="btn" id="reset">Reset progress</button>
  </div>`);
  $$('.levelpick button').forEach(b => b.onclick = () => {
    S.level = +b.dataset.g; save();
    $$('.levelpick button').forEach(x => x.classList.toggle('on', x === b));
    $('#lvl-sounds').textContent = unlockedSounds().map(s => s.g).join(' · ');
  });
  const r = $('#reset');
  r.onclick = () => {
    if (!r.dataset.sure) { r.dataset.sure = 1; r.textContent = 'Tap again to clear everything'; r.style.borderColor = 'var(--bad)'; return; }
    for (const k of Object.keys(S)) delete S[k];
    Object.assign(S, { stars: 0, level: 1, lessons: {}, traced: {}, tricky: {}, read: {}, stickers: 0, played: 0 });
    save(); showStars(); toast('Progress cleared'); ROUTES.grownups();
  };
};

/* ---------------- start ---------------- */
async function init() {
  try {
    C = await fetch('data/content.json').then(r => r.json());
  } catch (e) {
    app.innerHTML = '<p class="loading">Could not load the lessons. Please open this app from a web address (not a file on disk).</p>';
    $('#start').hidden = true;
    return;
  }
  C.groups.forEach(g => g.sounds.forEach(s => { s.group = g.n; s.colour = g.colour; SOUNDS.push(s); BY[s.id] = s; }));
  C.tricky.flat().forEach(w => { TRICKY.add(w); TRICKY.add(w.toLowerCase()); });
  showStars();
  route();
}
$('#start-btn').onclick = () => {
  unlock();
  $('#start').hidden = true;
  if (!location.hash || location.hash === '#home') say([A.p('hello')]); else route();
};
init();
})();
