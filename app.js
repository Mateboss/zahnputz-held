'use strict';

/* ---------- Einstellungen ---------- */
const TOTAL = 120;            // Sekunden Putzzeit
const QUARTER = TOTAL / 4;    // 30 s pro Kieferbereich
const MILESTONE = 10;         // alle 10 Sticker eine Feier
const STORE_KEY = 'zahnputz-held-v1';

const STICKERS = ['🦁','🐯','🐻','🐼','🐨','🐸','🦊','🐰','🦄','🐳','🐙','🦖','🦕','🐢','🦋','🐞',
  '🐬','🐧','🦉','🐝','🚀','🚒','🚜','🚂','⭐','🌈','🍓','🍉','⚽','🏀','🎈','🦀'];
const AVATARS = ['🦖','🐳','🦁','🐻','🦊','🐰','🐼','🦄','🚀','🚒','🐙','🐸'];
const COLORS = ['#f97316','#a855f7','#ef4444','#22c55e','#0ea5e9','#ec4899','#eab308','#14b8a6'];
const QUAD_NAMES = ['Oben links', 'Oben rechts', 'Unten links', 'Unten rechts'];

/* Bakterien auf dem Zahn, je 3 pro Bereich (oben links, oben rechts, unten links, unten rechts) */
const GERMS = [
  [[48,42],[86,30],[36,96]],
  [[152,42],[114,30],[164,96]],
  [[44,130],[60,156],[72,190]],
  [[156,130],[140,156],[128,190]],
];
const GERM_COLORS = ['#84cc16','#a16207','#65a30d','#ca8a04'];

/* ---------- Speicher ---------- */
function defaultData() {
  return {
    kids: [
      { name: 'Kind 1', avatar: '🦖', color: '#f97316', stickers: [] },
      { name: 'Kind 2', avatar: '🐳', color: '#a855f7', stickers: [] },
    ],
  };
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE_KEY));
    if (d && Array.isArray(d.kids) && d.kids.length === 2) return d;
  } catch (e) { /* kaputte Daten ignorieren */ }
  return defaultData();
}
let data = load();
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(data)); }

// Speicher möglichst dauerhaft machen (Safari löscht sonst evtl. nach langer Nichtnutzung)
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

/* ---------- Hilfen ---------- */
const $ = (s) => document.querySelector(s);
const pad = (n) => String(n).padStart(2, '0');
function dayKey(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function slotNow() { return new Date().getHours() < 14 ? 'm' : 'a'; }
function shuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  window.scrollTo(0, 0);
}
let currentKid = 0;
function setKidColor(i) { document.documentElement.style.setProperty('--kid', data.kids[i].color); }

/* ---------- Ton ---------- */
let ac = null;
function audio() {
  if (!ac) {
    try {
      // iOS: Ton auch bei Stummschalter abspielen (iOS 17+)
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      ac = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { return null; }
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(freq, start, dur, type = 'sine', vol = 0.25) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + start;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.05);
}
const sounds = {
  pop()     { tone(500, 0, .12, 'triangle', .3); tone(900, .05, .1, 'triangle', .2); },
  switch()  { [523, 659, 784].forEach((f, i) => tone(f, i * .12, .25, 'sine', .3)); },
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * .14, .35, 'triangle', .3)); },
  tap()     { tone(660, 0, .08, 'sine', .15); },
};

/* ---------- Startbildschirm ---------- */
function renderHome() {
  const box = $('#kid-buttons');
  box.innerHTML = '';
  const today = dayKey();
  data.kids.forEach((k, i) => {
    const todays = k.stickers.filter((s) => s.d === today);
    const card = document.createElement('div');
    card.className = 'kid-card';
    card.style.setProperty('--c', k.color);
    card.setAttribute('role', 'button');
    card.innerHTML = `
      <div class="done-today">${todays.some((s) => s.s === 'm') ? '☀️' : ''}${todays.some((s) => s.s === 'a') ? '🌙' : ''}</div>
      <div class="avatar">${k.avatar}</div>
      <div class="name"></div>
      <div class="stars">${k.stickers.length} Sticker</div>
      <button class="album-btn" aria-label="Sticker-Album">📒</button>`;
    card.querySelector('.name').textContent = k.name;
    card.addEventListener('click', (e) => {
      sounds.tap();
      if (e.target.closest('.album-btn')) openAlbum(i); else openTimer(i);
    });
    box.appendChild(card);
  });
  $('#setup-note').hidden = !(data.kids[0].name === 'Kind 1' && data.kids[1].name === 'Kind 2');
}

/* Elternbereich: Zahnrad 1 Sekunde gedrückt halten */
(function parentLongPress() {
  const b = $('#btn-parents');
  let t = null;
  const start = (e) => { e.preventDefault(); b.classList.add('holding'); t = setTimeout(() => { cancel(); openParents(); }, 1000); };
  const cancel = () => { clearTimeout(t); b.classList.remove('holding'); };
  b.addEventListener('touchstart', start, { passive: false });
  b.addEventListener('mousedown', start);
  ['touchend', 'touchcancel', 'mouseup', 'mouseleave'].forEach((ev) => b.addEventListener(ev, cancel));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
})();

/* ---------- Timer ---------- */
const RING_LEN = 2 * Math.PI * 138;
const ringFg = $('#ring-fg');
ringFg.style.strokeDasharray = RING_LEN;

let timer = { running: false, elapsed: 0, startedAt: 0, raf: 0, popped: 0, quad: -1, quitArmed: false };
let wakeLock = null;

function buildGerms() {
  const g = $('#germs');
  g.innerHTML = '';
  GERMS.forEach((quad, q) => quad.forEach(([x, y], i) => {
    const c = GERM_COLORS[(q + i) % GERM_COLORS.length];
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    el.setAttribute('class', 'germ wobble');
    el.dataset.idx = q * 3 + i;
    el.style.animationDelay = `${(q * 3 + i) * 0.17}s`;
    el.innerHTML = `
      <g transform="translate(${x} ${y})">
        <path d="M-11 0 L-15 -4 M11 0 L15 -4 M0 -11 L0 -15 M-8 8 L-11 12 M8 8 L11 12" stroke="${c}" stroke-width="3" stroke-linecap="round"/>
        <circle r="11" fill="${c}"/>
        <circle cx="-4" cy="-2" r="3" fill="#fff"/><circle cx="4" cy="-2" r="3" fill="#fff"/>
        <circle cx="-4" cy="-1.5" r="1.5" fill="#111"/><circle cx="4" cy="-1.5" r="1.5" fill="#111"/>
        <path d="M-4 5 Q0 2 4 5" stroke="#111" stroke-width="1.5" fill="none" stroke-linecap="round"/>
      </g>`;
    g.appendChild(el);
  }));
}
function sparkleAt(x, y) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  s.setAttribute('x', x); s.setAttribute('y', y + 8);
  s.setAttribute('text-anchor', 'middle'); s.setAttribute('font-size', '24');
  s.setAttribute('class', 'sparkle');
  s.textContent = '✨';
  $('#sparkles').appendChild(s);
  setTimeout(() => s.remove(), 1100);
}
function setMouth(happy) {
  $('#mouth').setAttribute('d', happy ? 'M70 108 Q100 150 130 108' : 'M78 112 Q100 122 122 112');
}

function openTimer(i) {
  currentKid = i;
  setKidColor(i);
  const k = data.kids[i];
  $('#timer-kid').textContent = `${k.avatar} ${k.name}`;
  resetTimer();
  show('screen-timer');
}
function resetTimer() {
  cancelAnimationFrame(timer.raf);
  timer = { running: false, elapsed: 0, startedAt: 0, raf: 0, popped: 0, quad: -1, quitArmed: false };
  buildGerms();
  setMouth(false);
  ringFg.style.strokeDashoffset = RING_LEN;
  document.querySelectorAll('.mouth-map .q').forEach((q) => { q.className = 'q'; q.textContent = '🦷🦷🦷'; });
  $('#tooth-wrap').classList.remove('brushing');
  $('#timer-label').textContent = 'Hilf dem Zahn! Weg mit den Bakterien!';
  $('#btn-start').hidden = false;
  $('#btn-start').textContent = "▶️ Los geht's!";
  $('#btn-pause').hidden = true;
}
async function lockScreen(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}
function startTimer() {
  audio();
  timer.running = true;
  timer.quitArmed = false;
  timer.startedAt = performance.now() - timer.elapsed * 1000;
  $('#btn-start').hidden = true;
  $('#btn-pause').hidden = false;
  $('#tooth-wrap').classList.add('brushing');
  lockScreen(true);
  tick();
}
function pauseTimer(label) {
  if (!timer.running) return;
  timer.running = false;
  cancelAnimationFrame(timer.raf);
  $('#tooth-wrap').classList.remove('brushing');
  $('#btn-pause').hidden = true;
  $('#btn-start').hidden = false;
  $('#btn-start').textContent = '▶️ Weiter';
  $('#timer-label').textContent = label || 'Pause';
  lockScreen(false);
}
function tick() {
  if (!timer.running) return;
  timer.elapsed = Math.min(TOTAL, (performance.now() - timer.startedAt) / 1000);
  const e = timer.elapsed;
  ringFg.style.strokeDashoffset = RING_LEN * (1 - e / TOTAL);

  const quad = Math.min(3, Math.floor(e / QUARTER));
  if (quad !== timer.quad) {
    timer.quad = quad;
    if (quad > 0) sounds.switch();
    document.querySelectorAll('.mouth-map .q').forEach((q, idx) => {
      q.classList.toggle('active', idx === quad);
      q.classList.toggle('done', idx < quad);
    });
  }
  // alle 10 Sekunden verschwindet eine Bakterie
  const shouldPop = Math.min(12, Math.floor(e / 10));
  while (timer.popped < shouldPop) {
    const el = document.querySelector(`.germ[data-idx="${timer.popped}"]`);
    if (el) {
      el.classList.remove('wobble'); el.classList.add('gone');
      const q = Math.floor(timer.popped / 3), i = timer.popped % 3;
      sparkleAt(GERMS[q][i][0], GERMS[q][i][1]);
    }
    timer.popped++;
    if (timer.popped < 12) sounds.pop();
  }
  const left = Math.ceil(TOTAL - e);
  const germsLeft = 12 - timer.popped;
  $('#timer-label').textContent = germsLeft > 0
    ? `${QUAD_NAMES[quad]} · noch ${germsLeft} 🦠 · ${Math.floor(left / 60)}:${pad(left % 60)}`
    : 'Geschafft!';

  if (e >= TOTAL) return finishTimer();
  timer.raf = requestAnimationFrame(tick);
}
function finishTimer() {
  timer.running = false;
  $('#tooth-wrap').classList.remove('brushing');
  setMouth(true);
  document.querySelectorAll('.mouth-map .q').forEach((q) => { q.classList.remove('active'); q.classList.add('done'); });
  lockScreen(false);
  sounds.fanfare();
  confetti(120);
  setTimeout(openReward, 1600);
}
$('#btn-start').addEventListener('click', startTimer);
$('#btn-pause').addEventListener('click', () => pauseTimer());
$('#btn-timer-back').addEventListener('click', () => {
  // Schutz vor versehentlichem Abbruch: erster Tipp pausiert, zweiter beendet
  if (timer.elapsed > 0 && timer.elapsed < TOTAL && !timer.quitArmed) {
    pauseTimer('Aufhören? Dann nochmal ✖️ drücken');
    timer.quitArmed = true;
    return;
  }
  pauseTimer();
  resetTimer();
  goHome();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseTimer();
  else if (wakeLock === null && timer.running) lockScreen(true);
});

/* ---------- Sticker ---------- */
function openReward() {
  const k = data.kids[currentKid];
  $('#reward-title').textContent = `Super geputzt, ${k.name}!`;
  $('#milestone').hidden = true;
  const box = $('#sticker-choice');
  box.innerHTML = '';
  shuffle(STICKERS).slice(0, 3).forEach((em) => {
    const b = document.createElement('button');
    b.textContent = em;
    b.addEventListener('click', () => pickSticker(em, b), { once: true });
    box.appendChild(b);
  });
  show('screen-reward');
}
function pickSticker(em, btn) {
  document.querySelectorAll('#sticker-choice button').forEach((b) => { b.disabled = true; if (b !== btn) b.style.opacity = '.25'; });
  btn.classList.add('picked');
  sounds.pop();
  const k = data.kids[currentKid];
  k.stickers.push({ e: em, d: dayKey(), s: slotNow(), t: Date.now() });
  save();
  const n = k.stickers.length;
  if (n % MILESTONE === 0) {
    const m = $('#milestone');
    m.innerHTML = `<span class="trophy">🏆</span>${n} Sticker!<br>Du bist ein echter Zahnputz-Held!`;
    m.hidden = false;
    sounds.fanfare();
    confetti(250);
    setTimeout(() => openAlbum(currentKid, true), 4500);
  } else {
    setTimeout(() => openAlbum(currentKid, true), 900);
  }
}

/* ---------- Album ---------- */
function openAlbum(i, highlightNew) {
  currentKid = i;
  setKidColor(i);
  const k = data.kids[i];
  $('#album-kid').textContent = `${k.avatar} ${k.name}`;

  // Wochenplan Mo bis So
  const week = $('#week');
  week.innerHTML = '';
  const now = new Date();
  const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const names = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  for (let d = 0; d < 7; d++) {
    const day = new Date(monday); day.setDate(monday.getDate() + d);
    const key = dayKey(day);
    const m = k.stickers.find((s) => s.d === key && s.s === 'm');
    const a = k.stickers.find((s) => s.d === key && s.s === 'a');
    const el = document.createElement('div');
    el.className = 'day' + (key === dayKey() ? ' today' : '');
    el.innerHTML = `<div>${names[d]}</div>
      <div class="slot ${m ? '' : 'empty'}">${m ? m.e : '☀️'}</div>
      <div class="slot ${a ? '' : 'empty'}">${a ? a.e : '🌙'}</div>`;
    week.appendChild(el);
  }

  $('#album-count').textContent = k.stickers.length
    ? `${k.stickers.length} Sticker gesammelt` : 'Noch keine Sticker. Los geht\'s!';
  const album = $('#album');
  album.innerHTML = '';
  k.stickers.slice().reverse().forEach((s, idx) => {
    const nr = k.stickers.length - idx;
    const el = document.createElement('div');
    el.className = 'st' + (nr % MILESTONE === 0 ? ' gold' : '') + (highlightNew && idx === 0 ? ' new' : '');
    el.textContent = s.e;
    album.appendChild(el);
  });
  show('screen-album');
}
$('#btn-album-back').addEventListener('click', goHome);
$('#btn-album-brush').addEventListener('click', () => openTimer(currentKid));

function goHome() { renderHome(); show('screen-home'); }

/* ---------- Elternbereich ---------- */
function openParents() {
  const box = $('#parent-forms');
  box.innerHTML = '';
  data.kids.forEach((k, i) => {
    const f = document.createElement('div');
    f.className = 'pform';
    f.innerHTML = `
      <label for="name-${i}">Name Kind ${i + 1}</label>
      <input id="name-${i}" maxlength="14" autocomplete="off">
      <label>Figur</label><div class="chips avatars"></div>
      <label>Farbe</label><div class="chips colors"></div>
      <button class="big-btn small" data-reset>🗑️ Sticker zurücksetzen (${k.stickers.length})</button>`;
    const inp = f.querySelector('input');
    inp.value = k.name;
    inp.addEventListener('input', () => { k.name = inp.value.trim() || `Kind ${i + 1}`; save(); });
    const av = f.querySelector('.avatars');
    AVATARS.forEach((a) => {
      const b = document.createElement('button');
      b.textContent = a; if (a === k.avatar) b.classList.add('sel');
      b.addEventListener('click', () => { k.avatar = a; save(); av.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b)); });
      av.appendChild(b);
    });
    const co = f.querySelector('.colors');
    COLORS.forEach((c) => {
      const b = document.createElement('button');
      b.style.setProperty('--c', c); b.setAttribute('aria-label', c);
      if (c === k.color) b.classList.add('sel');
      b.addEventListener('click', () => { k.color = c; save(); co.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b)); });
      co.appendChild(b);
    });
    f.querySelector('[data-reset]').addEventListener('click', () => {
      ask(`Alle ${k.stickers.length} Sticker von ${k.name} löschen?`, () => { k.stickers = []; save(); openParents(); });
    });
    box.appendChild(f);
  });
  show('screen-parents');
}
$('#btn-parents-back').addEventListener('click', goHome);

function ask(text, onYes) {
  $('#modal-text').textContent = text;
  $('#modal').hidden = false;
  $('#modal-yes').onclick = () => { $('#modal').hidden = true; onYes(); };
  $('#modal-no').onclick = () => { $('#modal').hidden = true; };
}

/* ---------- Konfetti ---------- */
function confetti(count) {
  const cv = $('#confetti');
  const ctx = cv.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);
  const cols = ['#f97316', '#22c55e', '#eab308', '#ec4899', '#0ea5e9', '#a855f7', '#fff'];
  const parts = Array.from({ length: count }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .45,
    vx: (Math.random() - .5) * 14, vy: -Math.random() * 16 - 4,
    r: Math.random() * 6 + 4, c: cols[Math.floor(Math.random() * cols.length)],
    rot: Math.random() * 6, vr: (Math.random() - .5) * .4,
  }));
  const t0 = performance.now();
  (function frame(t) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts.forEach((p) => {
      p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 1.6);
      ctx.restore();
    });
    if (t - t0 < 3500) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(t0);
}

/* ---------- Start ---------- */
renderHome();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
