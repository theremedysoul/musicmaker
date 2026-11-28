import './style.css';
import {
  stepToMidi, noteBeats, computeMeasures, timeSig, TIME_SIGS, CHORDS, chordById,
  chordVoicing, chordSolfege, suggestChord, autoBarIds, newId, parseMelody, DURATIONS, midiToName as midiName,
} from './music.js';
import {
  computeLayout, renderStaff, hitNote, insertIndex, hitMeasure, nearestGap, stepOf,
  H, HEADER_BOTTOM, PAN_Y, SECTION_COLORS, SECTION_LETTERS,
} from './staff.js';
import {
  INSTRUMENTS, instrumentById, getInstrument, ensureStarted, previewNote, playEvents,
  stopAll, waitReady,
} from './audio.js';
import { EXAMPLES } from './songs.js';

const $ = (id) => document.getElementById(id);
const svg = $('staff');
const scroller = $('scroller');
const stage = $('stage');
const popup = $('popup');
const sheet = $('sheet');

const LEVELS = [
  { n: 1, emoji: '🎈', name: '음표 그리기', hint: '오선지를 <b>톡!</b> 누르면 음표가 생겨요. 누른 채로 <b>위아래로</b> 움직이면 높이가 바뀌어요. 아래 계이름 줄을 옆으로 밀면 화면이 움직여요.' },
  { n: 2, emoji: '📏', name: '마디', hint: '박자표 숫자만큼 박을 모으면 <b>한 마디</b>! 오른쪽 점이 다 차면 마디선이 생겨요. <b>내가 긋기</b>로 직접 마디선을 그어 볼 수도 있어요.' },
  { n: 3, emoji: '🧩', name: '구간', hint: '마디 위 띠를 눌러 <b>A·B·C 구간</b>을 정해요. 아래에서 <b>연주 순서</b>(예: A A B A)를 만들면 그 순서대로 연주해요.' },
  { n: 4, emoji: '🌈', name: '화음', hint: '마디 위 <b>+ 화음</b>을 눌러 화음을 골라요. <b>빛나는 줄</b> 위에 음표를 그리면 화음과 잘 어울려요. ✨추천을 눌러 봐도 좋아요!' },
];

const SAVE_KEY = 'musicmaker.current.v1';
const SAVES_KEY = 'musicmaker.saves.v1';

const S = {
  // 노래
  title: '나의 노래',
  notes: [],
  timeSig: '4/4',
  manualBars: new Set(),
  sections: {},
  chords: {},
  form: [],
  tempo: 100,
  // 화면/설정
  level: 1,
  barMode: 'auto',
  tool: 'pencil',
  dur: 'q',
  dot: false,
  acc: 0,
  restMode: false,
  nameMode: 'solfege',
  instrument: 'acoustic_grand_piano',
  accompInst: 'acoustic_grand_piano',
  accompStyle: 'oompah',
  metronome: false,
  loop: false,
  hintOpen: true,
  // 일시적
  selectedId: null,
  dragId: null,
  playingId: null,
  playingMeasure: null,
  playing: false,
};

let L = null;
let scale = 1;
const history = [];

// ---------- 저장 ----------
function songData() {
  return {
    title: S.title, notes: S.notes, timeSig: S.timeSig, manualBars: [...S.manualBars],
    sections: S.sections, chords: S.chords, form: S.form, tempo: S.tempo,
  };
}
function loadSong(d) {
  S.title = d.title || '나의 노래';
  S.notes = (d.notes || []).map((n) => ({ ...n }));
  S.timeSig = d.timeSig || '4/4';
  S.manualBars = new Set(d.manualBars || []);
  S.sections = { ...(d.sections || {}) };
  S.chords = { ...(d.chords || {}) };
  S.form = [...(d.form || [])];
  S.tempo = d.tempo || 100;
  S.selectedId = null;
}
function prefs() {
  const { level, barMode, nameMode, instrument, accompInst, accompStyle, metronome, loop, dur, hintOpen } = S;
  return { level, barMode, nameMode, instrument, accompInst, accompStyle, metronome, loop, dur, hintOpen };
}
let saveTimer;
function autosave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ song: songData(), prefs: prefs() })); } catch {}
  }, 300);
}
function restore() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (d?.song) loadSong(d.song);
    if (d?.prefs) Object.assign(S, d.prefs);
  } catch {}
  if (!S.notes.length && !localStorage.getItem(SAVE_KEY)) loadExample(EXAMPLES[0], false);
}
function getSaves() {
  try { return JSON.parse(localStorage.getItem(SAVES_KEY)) || []; } catch { return []; }
}
function setSaves(list) {
  localStorage.setItem(SAVES_KEY, JSON.stringify(list));
}

function pushHistory() {
  history.push(JSON.stringify(songData()));
  if (history.length > 150) history.shift();
}
function undo() {
  const h = history.pop();
  if (!h) return;
  loadSong(JSON.parse(h));
  closePopup();
  render();
  autosave();
}

function loadExample(ex, withHistory = true) {
  if (withHistory) pushHistory();
  const notes = parseMelody(ex.melody);
  const sections = {};
  const chords = {};
  (ex.sections || []).forEach((s, i) => { if (s) sections[i] = s; });
  (ex.chords || []).forEach((c, i) => { if (c) chords[i] = c; });
  loadSong({ title: ex.title, notes, timeSig: ex.timeSig, sections, chords, form: [], tempo: ex.tempo });
}

// ---------- 그리기 ----------
function computeScale() {
  const h = scroller.clientHeight - 16;
  return Math.max(0.7, Math.min(1.7, h / H));
}

function render() {
  renderPalette();
  renderTop();
  scale = computeScale();
  L = computeLayout(S, scroller.clientWidth / scale);
  renderStaff(svg, S, L, scale);
}

function renderTop() {
  $('levels').innerHTML = LEVELS.map((l) =>
    `<button class="lvl ${S.level === l.n ? 'on' : ''}" data-level="${l.n}"><i>${l.emoji}</i><span>${l.n}. ${l.name}</span></button>`).join('');
  const inst = instrumentById(S.instrument);
  $('instBtn').innerHTML = `${inst.emoji}<span>${inst.name}</span>`;
  $('tempo').value = S.tempo;
  $('tempoVal').textContent = S.tempo;
  $('loopBtn').classList.toggle('on', S.loop);
  $('metroBtn').classList.toggle('on', S.metronome);
  $('playBtn').innerHTML = S.playing ? '■<span>멈춤</span>' : '▶<span>연주</span>';
  $('playBtn').classList.toggle('stop', S.playing);
  const lv = LEVELS[S.level - 1];
  $('hint').innerHTML = S.hintOpen
    ? `<div class="hintbox"><b>${lv.emoji}</b> ${lv.hint}<button class="x" data-act="hint-close">✕</button></div>`
    : `<button class="hintmini" data-act="hint-open">💡</button>`;
  renderLevelOpts();
}

function renderLevelOpts() {
  const el = $('levelOpts');
  if (S.level < 2) { el.innerHTML = ''; el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  let h = `<div class="group"><label>박자표</label>${TIME_SIGS.map((t) =>
    `<button class="chipbtn ${S.timeSig === t.id ? 'on' : ''}" data-ts="${t.id}"><b>${t.top}</b><small>${t.bottom}</small></button>`).join('')}</div>`;
  if (S.level === 2) {
    h += `<div class="group"><label>마디선</label>
      <button class="chipbtn ${S.barMode === 'auto' ? 'on' : ''}" data-barmode="auto">🤖 자동</button>
      <button class="chipbtn ${S.barMode === 'manual' ? 'on' : ''}" data-barmode="manual">✏️ 내가 긋기</button>
      ${S.barMode === 'manual' ? `<button class="chipbtn" data-act="bars-answer">👀 정답 보기</button><button class="chipbtn" data-act="bars-clear">🧽 다시</button>` : ''}
    </div>`;
  }
  if (S.level >= 3) {
    h += `<div class="group"><label>연주 순서</label>
      <div class="formseq">${S.form.length ? S.form.map((f, i) =>
        `<button class="formchip" style="background:${SECTION_COLORS[f]}" data-formdel="${i}">${f}</button>`).join('') : '<span class="muted">처음부터 끝까지</span>'}</div>
      ${SECTION_LETTERS.map((l) => `<button class="chipbtn add" style="border-color:${SECTION_COLORS[l]}" data-formadd="${l}">+${l}</button>`).join('')}
      ${S.form.length ? '<button class="chipbtn" data-act="form-clear">🧽</button>' : ''}
    </div>`;
  }
  if (S.level >= 4) {
    const ai = instrumentById(S.accompInst);
    h += `<div class="group"><label>반주</label>
      <button class="chipbtn star" data-act="suggest">✨ 화음 추천</button>
      ${[['off', '🔇 끄기'], ['block', '〰️ 길게'], ['oompah', '🐘 쿵짝'], ['arp', '🌊 펼침']].map(([k, t]) =>
        `<button class="chipbtn ${S.accompStyle === k ? 'on' : ''}" data-style="${k}">${t}</button>`).join('')}
      <button class="chipbtn" data-act="accomp-inst">${ai.emoji} ${ai.name}</button>
    </div>`;
  }
  el.innerHTML = h;
}

function durIcon(dur, rest, dot) {
  let g;
  if (rest) {
    if (dur === 'w') g = '<line x1="8" x2="40" y1="18" y2="18" stroke="#888" stroke-width="2"/><rect x="14" y="18" width="20" height="8" fill="#333"/>';
    else if (dur === 'h') g = '<line x1="8" x2="40" y1="28" y2="28" stroke="#888" stroke-width="2"/><rect x="14" y="20" width="20" height="8" fill="#333"/>';
    else if (dur === 'q') g = '<text x="24" y="38" font-family="Noto Music" font-size="40" text-anchor="middle" fill="#333">𝄽</text>';
    else g = '<text x="24" y="36" font-family="Noto Music" font-size="40" text-anchor="middle" fill="#333">𝄾</text>';
  } else {
    const hollow = dur === 'w' || dur === 'h';
    g = `<ellipse cx="20" cy="38" rx="${dur === 'w' ? 10 : 8.5}" ry="6.5" transform="rotate(-20 20 38)" fill="#333"/>`;
    if (hollow) g += `<ellipse cx="20" cy="38" rx="${dur === 'w' ? 5.5 : 4.5}" ry="2.8" transform="rotate(-35 20 38)" fill="#fff"/>`;
    if (dur !== 'w') g += '<line x1="27.5" x2="27.5" y1="37" y2="6" stroke="#333" stroke-width="2.6"/>';
    if (dur === 'e') g += '<path d="M27.5 6 c2 9 16 13 10 30 c2-13-5-17-10-19z" fill="#333"/>';
  }
  if (dot) g += '<circle cx="40" cy="36" r="3.2" fill="#333"/>';
  return `<svg viewBox="0 0 48 48" class="ico">${g}</svg>`;
}

function renderPalette() {
  const manual = S.level === 2 && S.barMode === 'manual';
  if (!manual && S.tool === 'bar') S.tool = 'pencil';
  const nameLabel = { solfege: '도레미', letter: 'CDE', none: '이름 끔' }[S.nameMode];
  $('palette').innerHTML = `
    <div class="group tools">
      <button class="pbtn ${S.tool === 'pencil' ? 'on' : ''}" data-tool="pencil">🖍️<span>그리기</span></button>
      <button class="pbtn ${S.tool === 'eraser' ? 'on' : ''}" data-tool="eraser">🧽<span>지우개</span></button>
      ${manual ? `<button class="pbtn ${S.tool === 'bar' ? 'on' : ''}" data-tool="bar">📏<span>마디선</span></button>` : ''}
    </div>
    <div class="group durs">
      ${Object.entries(DURATIONS).map(([k, d]) =>
        `<button class="pbtn ${S.dur === k ? 'on' : ''}" data-dur="${k}">${durIcon(k, S.restMode, S.dot)}<span>${d.short}${S.dot ? '+점' : ''}</span></button>`).join('')}
      <button class="pbtn small ${S.dot ? 'on' : ''}" data-act="dot"><b class="big">•</b><span>점</span></button>
      <button class="pbtn small ${S.restMode ? 'on' : ''}" data-act="rest"><b class="big">💤</b><span>쉼표</span></button>
    </div>
    <div class="group accs">
      ${[[-1, '♭'], [0, '♮'], [1, '♯']].map(([v, t]) =>
        `<button class="pbtn small ${S.acc === v ? 'on' : ''}" data-acc="${v}"><b class="big acc">${t}</b><span>${v === 0 ? '제자리' : v > 0 ? '올림' : '내림'}</span></button>`).join('')}
    </div>
    <div class="group">
      <button class="pbtn small" data-act="names"><b class="big">🔤</b><span>${nameLabel}</span></button>
      <button class="pbtn small" data-act="scroll-start"><b class="big">⏮</b><span>처음</span></button>
      <button class="pbtn small" data-act="scroll-end"><b class="big">⏭</b><span>끝</span></button>
    </div>`;
}

// ---------- 오선지 터치 ----------
function svgPoint(e) {
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}
function toScreen(x, y) {
  const pt = svg.createSVGPoint();
  pt.x = x;
  pt.y = y;
  return pt.matrixTransform(svg.getScreenCTM());
}

const melodyInst = () => getInstrument(S.instrument, 'melody', onInstReady);
function onInstReady(ok) {
  setStatus(ok ? '' : '⚠️ 악기 소리를 못 불러와서 기본 소리로 연주해요 (인터넷 연결 확인)');
}
function preview(n) {
  if (n.rest) return;
  previewNote(melodyInst(), stepToMidi(n.step, n.acc));
}

let drag = null;
let pan = null;

svg.addEventListener('pointerdown', async (e) => {
  ensureStarted();
  if (popup.contains(e.target)) return;
  const wasPopup = !popup.classList.contains('hidden');
  closePopup();
  const p = svgPoint(e);

  if (p.y > PAN_Y || e.button === 1) {
    pan = { x: e.clientX, left: scroller.scrollLeft, id: e.pointerId };
    svg.setPointerCapture(e.pointerId);
    return;
  }
  if (S.level >= 3 && p.y < HEADER_BOTTOM) {
    const mb = hitMeasure(L, p.x);
    if (!mb) return;
    if (p.y < 48) cycleSection(mb.k);
    else if (S.level >= 4) openChordPicker(mb);
    return;
  }
  if (S.tool === 'bar') {
    const gi = nearestGap(L, p.x);
    if (gi >= 0) {
      pushHistory();
      const id = S.notes[gi].id;
      if (S.manualBars.has(id)) S.manualBars.delete(id);
      else S.manualBars.add(id);
      render();
      autosave();
    }
    return;
  }
  const hit = hitNote(L, p.x, p.y);
  if (S.tool === 'eraser') {
    pushHistory();
    drag = { erase: true, id: e.pointerId };
    if (hit) removeNote(hit.n.id);
    svg.setPointerCapture(e.pointerId);
    return;
  }
  if (hit) {
    drag = { id: hit.n.id, isNew: false, moved: false, startY: p.y, histPushed: false, wasSelected: wasPopup && S.selectedId === hit.n.id };
    S.dragId = hit.n.id;
    preview(hit.n);
  } else {
    pushHistory();
    const n = { id: newId(), step: stepOf(p.y), acc: S.acc, dur: S.dur, dot: S.dot, rest: S.restMode };
    if (n.rest) n.step = 6;
    S.notes.splice(insertIndex(L, p.x), 0, n);
    S.selectedId = null;
    drag = { id: n.id, isNew: true, moved: false, startY: p.y };
    S.dragId = n.id;
    preview(n);
  }
  svg.setPointerCapture(e.pointerId);
  render();
});

svg.addEventListener('pointermove', (e) => {
  if (pan) {
    scroller.scrollLeft = pan.left - (e.clientX - pan.x);
    return;
  }
  if (!drag) return;
  const p = svgPoint(e);
  if (drag.erase) {
    const hit = hitNote(L, p.x, p.y);
    if (hit) removeNote(hit.n.id);
    return;
  }
  const n = S.notes.find((x) => x.id === drag.id);
  if (!n || n.rest) return;
  const st = stepOf(p.y);
  if (Math.abs(p.y - drag.startY) > 6 || drag.moved) {
    if (st !== n.step) {
      if (!drag.isNew && !drag.histPushed) { pushHistory(); drag.histPushed = true; }
      n.step = st;
      drag.moved = true;
      preview(n);
      render();
    }
  }
});

function endDrag(cancel) {
  if (pan) { pan = null; return; }
  if (!drag) return;
  const d = drag;
  drag = null;
  S.dragId = null;
  if (d.erase) { autosave(); return; }
  if (cancel && d.isNew) {
    // 화면을 옆으로 미는 동작이었다면 방금 만든 음표는 취소
    const h = history.pop();
    if (h) loadSong(JSON.parse(h));
  } else if (!d.isNew && !d.moved && !cancel) {
    if (d.wasSelected) S.selectedId = null;
    else {
      S.selectedId = d.id;
      render();
      openNotePopup(d.id);
      return;
    }
  }
  render();
  autosave();
  if (d.isNew && !cancel) keepVisible(d.id);
}
svg.addEventListener('pointerup', () => endDrag(false));
svg.addEventListener('pointercancel', () => endDrag(true));

function removeNote(id) {
  const idx = S.notes.findIndex((n) => n.id === id);
  if (idx < 0) return;
  S.notes.splice(idx, 1);
  S.manualBars.delete(id);
  if (S.selectedId === id) S.selectedId = null;
  render();
}

function keepVisible(id) {
  const it = L.items.find((x) => x.n.id === id);
  if (!it) return;
  const sx = it.cx * scale;
  const left = scroller.scrollLeft;
  const w = scroller.clientWidth;
  if (sx > left + w - 160) scroller.scrollTo({ left: sx - w + 240, behavior: 'smooth' });
  else if (sx < left + 80) scroller.scrollTo({ left: Math.max(0, sx - 160), behavior: 'smooth' });
}

function cycleSection(k) {
  pushHistory();
  const cur = S.sections[k];
  const i = cur ? SECTION_LETTERS.indexOf(cur) + 1 : 0;
  if (i >= SECTION_LETTERS.length) delete S.sections[k];
  else S.sections[k] = SECTION_LETTERS[i];
  render();
  autosave();
}

// ---------- 팝업 ----------
function placePopup(x, y) {
  const r = toScreen(x, y);
  popup.classList.remove('hidden');
  const pw = popup.offsetWidth;
  const ph = popup.offsetHeight;
  let left = r.x - pw / 2;
  let top = r.y - ph - 40;
  if (top < 10) top = r.y + 50;
  left = Math.max(8, Math.min(window.innerWidth - pw - 8, left));
  top = Math.max(8, Math.min(window.innerHeight - ph - 8, top));
  popup.style.left = left + 'px';
  popup.style.top = top + 'px';
}

function closePopup() {
  popup.classList.add('hidden');
  popup.innerHTML = '';
  if (S.selectedId) { S.selectedId = null; if (L) render(); }
}

function openNotePopup(id) {
  const n = S.notes.find((x) => x.id === id);
  if (!n) return;
  popup.innerHTML = `
    <div class="prow">${Object.keys(DURATIONS).map((k) =>
      `<button class="pbtn mini ${n.dur === k ? 'on' : ''}" data-ndur="${k}">${durIcon(k, n.rest, n.dot)}</button>`).join('')}
      <button class="pbtn mini ${n.dot ? 'on' : ''}" data-nact="dot"><b class="big">•</b></button>
    </div>
    <div class="prow">
      ${n.rest ? '' : [[-1, '♭'], [0, '♮'], [1, '♯']].map(([v, t]) =>
        `<button class="pbtn mini ${n.acc === v ? 'on' : ''}" data-nacc="${v}"><b class="big acc">${t}</b></button>`).join('')}
      <button class="pbtn mini" data-nact="rest" title="쉼표/음표 바꾸기"><b class="big">${n.rest ? '🎵' : '💤'}</b></button>
      <button class="pbtn mini danger" data-nact="del"><b class="big">🗑</b></button>
    </div>`;
  const it = L.items.find((x) => x.n.id === id);
  placePopup(it.cx, it.headY);
}

popup.addEventListener('pointerdown', (e) => e.stopPropagation());
popup.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.chord !== undefined) return pickChord(b.dataset.chord);
  const id = S.selectedId;
  const n = S.notes.find((x) => x.id === id);
  if (!n) return;
  pushHistory();
  if (b.dataset.ndur) n.dur = b.dataset.ndur;
  if (b.dataset.nacc) n.acc = Number(b.dataset.nacc);
  if (b.dataset.nact === 'dot') n.dot = !n.dot;
  if (b.dataset.nact === 'rest') { n.rest = !n.rest; if (!n.rest) n.step = 6; }
  if (b.dataset.nact === 'del') { closePopup(); removeNote(id); autosave(); return; }
  preview(n);
  render();
  openNotePopup(id);
  autosave();
});

let chordTarget = null;
function openChordPicker(mb) {
  chordTarget = mb.k;
  const m = L.meas.measures[mb.k];
  const sug = suggestChord(S.notes.slice(m.first, m.last + 1), { isFirst: mb.k === 0, isLast: mb.k === L.meas.measures.length - 1 });
  popup.innerHTML = `<div class="ptitle">${mb.k + 1}번째 마디 화음</div><div class="chordgrid">${CHORDS.map((c) =>
    `<button class="chordbtn ${S.chords[mb.k] === c.id ? 'on' : ''}" data-chord="${c.id}" style="--c:${c.color}">
       <b>${c.emoji} ${c.id}</b><small>${chordSolfege(c)}</small><em>${c.nick}</em>${c.id === sug ? '<i class="sug">✨추천</i>' : ''}
     </button>`).join('')}
    <button class="chordbtn none" data-chord="">✕ 없음</button></div>`;
  S.selectedId = null;
  placePopup((mb.x0 + mb.x1) / 2, 70);
}

function pickChord(id) {
  pushHistory();
  if (id) S.chords[chordTarget] = id;
  else delete S.chords[chordTarget];
  if (id) previewChord(id);
  popup.classList.add('hidden');
  render();
  autosave();
}

function previewChord(id) {
  const v = chordVoicing(chordById(id));
  const entry = getInstrument(S.accompInst, 'chord');
  const node = entry.ready ? entry.node : null;
  if (node) node.triggerAttackRelease([v.bass, ...v.notes].map((m) => midiName(m)), 1.2);
  else previewNote(entry, v.notes[0]);
}

// ---------- 연주 ----------
function buildPlayback() {
  const ts = timeSig(S.timeSig);
  const meas = computeMeasures(S.notes, ts.beats);
  const all = meas.measures.map((_, k) => k);
  let order = all;
  if (S.level >= 3 && S.form.length) {
    order = S.form.flatMap((letter) => all.filter((k) => S.sections[k] === letter));
    if (!order.length) order = all;
  }
  const events = [];
  let t = 0;
  for (const k of order) {
    const m = meas.measures[k];
    for (let i = m.first; i <= m.last; i++) {
      const n = S.notes[i];
      const id = n.id;
      events.push({
        kind: 'note', beat: t + meas.notePos[i], beats: noteBeats(n),
        midis: n.rest ? [] : [stepToMidi(n.step, n.acc)],
        onStart: () => { S.playingId = id; S.playingMeasure = k; render(); keepVisible(id); },
      });
    }
    const ch = S.level >= 4 && S.accompStyle !== 'off' ? chordById(S.chords[k]) : null;
    if (ch) {
      const v = chordVoicing(ch);
      const len = m.len;
      if (S.accompStyle === 'block') {
        events.push({ kind: 'chord', beat: t, beats: len, midis: [v.bass, ...v.notes], vel: 0.7 });
      } else if (S.accompStyle === 'oompah') {
        for (let b = 0; b < len; b++) {
          if (b === 0) events.push({ kind: 'chord', beat: t, beats: 1, midis: [v.bass], vel: 0.9 });
          else events.push({ kind: 'chord', beat: t + b, beats: 0.7, midis: v.notes, vel: 0.55 });
        }
      } else {
        const pat = [v.bass, v.notes[0], v.notes[1], v.notes[2] ?? v.notes[0] + 12, v.notes[0] + 12, v.notes[2] ?? v.notes[1], v.notes[1], v.notes[0]];
        for (let s = 0; s < len * 2; s++) events.push({ kind: 'chord', beat: t + s / 2, beats: 1, midis: [pat[s % pat.length]], vel: 0.6 });
      }
    }
    if (S.metronome) for (let b = 0; b < m.len; b++) events.push({ kind: 'click', beat: t + b, strong: b === 0 });
    t += m.len;
  }
  return { events, total: t };
}

async function play() {
  await ensureStarted();
  if (S.playing) return stop();
  if (!S.notes.length) { setStatus('먼저 오선지에 음표를 그려 보세요 🎵'); return; }
  const mel = melodyInst();
  const chd = getInstrument(S.accompInst, 'chord');
  if (!mel.ready || (S.level >= 4 && !chd.ready)) {
    setStatus('🎶 악기 소리를 불러오는 중이에요…');
    await Promise.all([waitReady(mel), S.level >= 4 ? waitReady(chd) : true]);
    setStatus(mel.failed ? '⚠️ 악기 소리를 못 불러와서 기본 소리로 연주해요' : '');
  }
  const { events, total } = buildPlayback();
  S.playing = true;
  closePopup();
  scroller.scrollTo({ left: 0, behavior: 'smooth' });
  playEvents(events, { bpm: S.tempo, melody: mel, chord: chd, loop: S.loop, totalBeats: total, onEnd: finished });
  render();
}
function finished() {
  S.playing = false;
  S.playingId = null;
  S.playingMeasure = null;
  render();
}
function stop() {
  stopAll();
  finished();
}

function setStatus(msg) {
  const el = $('status');
  el.textContent = msg;
  el.classList.toggle('show', !!msg);
  clearTimeout(setStatus.t);
  if (msg && !msg.includes('불러오는')) setStatus.t = setTimeout(() => el.classList.remove('show'), 3500);
}

// ---------- 시트(노래 / 악기) ----------
function openSheet(html) {
  sheet.innerHTML = `<div class="sheetbox">${html}<button class="x close" data-act="sheet-close">✕</button></div>`;
  sheet.classList.remove('hidden');
}
function closeSheet() {
  sheet.classList.add('hidden');
  sheet.innerHTML = '';
}

let instRole = 'melody';
function openInstrumentSheet(role) {
  instRole = role;
  const cur = role === 'melody' ? S.instrument : S.accompInst;
  openSheet(`<h2>${role === 'melody' ? '🎼 멜로디 악기 고르기' : '🎹 반주 악기 고르기'}</h2>
    <div class="instgrid">${INSTRUMENTS.map((i) =>
      `<button class="instbtn ${cur === i.id ? 'on' : ''}" data-inst="${i.id}"><b>${i.emoji}</b><span>${i.name}</span></button>`).join('')}</div>`);
}

function openSongSheet() {
  const saves = getSaves();
  openSheet(`<h2>📂 노래</h2>
    <div class="songtitle"><label>노래 이름</label><input id="titleInput" value="${S.title.replace(/"/g, '&quot;')}" maxlength="30"/>
      <button class="chipbtn on" data-act="save">💾 저장</button></div>
    <h3>💾 내가 만든 노래</h3>
    <div class="songlist">${saves.length ? saves.map((s, i) =>
      `<div class="songitem"><button class="load" data-load="${i}">🎵 ${s.title}<small>${new Date(s.savedAt).toLocaleDateString('ko-KR')}</small></button><button class="del" data-delsave="${i}">🗑</button></div>`).join('') : '<p class="muted">아직 저장한 노래가 없어요.</p>'}</div>
    <h3>📚 따라 해 볼 노래</h3>
    <div class="songlist">${EXAMPLES.map((ex, i) => `<div class="songitem"><button class="load" data-example="${i}">⭐ ${ex.title}<small>${ex.timeSig}</small></button></div>`).join('')}</div>
    <div class="sheetfoot"><button class="chipbtn" data-act="new">✨ 새 노래 시작</button></div>`);
}

sheet.addEventListener('click', (e) => {
  if (e.target === sheet) return closeSheet();
  const b = e.target.closest('button');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'sheet-close') return closeSheet();
  if (b.dataset.inst) {
    if (instRole === 'melody') S.instrument = b.dataset.inst;
    else S.accompInst = b.dataset.inst;
    const entry = getInstrument(b.dataset.inst, instRole, (ok) => {
      if (ok) previewNote(entry, 60), setTimeout(() => previewNote(entry, 64), 180), setTimeout(() => previewNote(entry, 67), 360);
    });
    if (!entry.ready) setStatus('🎶 악기 소리를 불러오는 중이에요…');
    autosave();
    closeSheet();
    render();
    entry.ready || waitReady(entry).then((ok) => setStatus(ok ? '' : '⚠️ 악기 소리를 못 불러왔어요'));
    return;
  }
  if (act === 'save') {
    S.title = $('titleInput').value.trim() || '나의 노래';
    const saves = getSaves();
    const i = saves.findIndex((s) => s.title === S.title);
    const entry = { title: S.title, savedAt: Date.now(), song: songData() };
    if (i >= 0) saves[i] = entry;
    else saves.unshift(entry);
    setSaves(saves);
    autosave();
    setStatus(`💾 "${S.title}" 저장했어요!`);
    return openSongSheet();
  }
  if (b.dataset.load) {
    pushHistory();
    loadSong(getSaves()[Number(b.dataset.load)].song);
  } else if (b.dataset.delsave) {
    const saves = getSaves();
    if (!confirm(`"${saves[Number(b.dataset.delsave)].title}" 노래를 지울까요?`)) return;
    saves.splice(Number(b.dataset.delsave), 1);
    setSaves(saves);
    return openSongSheet();
  } else if (b.dataset.example) {
    loadExample(EXAMPLES[Number(b.dataset.example)]);
  } else if (act === 'new') {
    pushHistory();
    loadSong({ title: '나의 노래', notes: [] });
  } else return;
  closeSheet();
  if (S.playing) stop();
  scroller.scrollLeft = 0;
  render();
  autosave();
});

// ---------- 버튼들 ----------
document.addEventListener('pointerdown', () => ensureStarted(), { once: true });

document.body.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || sheet.contains(b) || popup.contains(b)) return;
  const d = b.dataset;
  let changed = true;
  if (d.level) {
    S.level = Number(d.level);
    S.hintOpen = true;
    closePopup();
  } else if (d.tool) S.tool = d.tool;
  else if (d.dur) { S.dur = d.dur; if (S.tool !== 'pencil') S.tool = 'pencil'; }
  else if (d.acc !== undefined) S.acc = Number(d.acc);
  else if (d.ts) { pushHistory(); S.timeSig = d.ts; }
  else if (d.barmode) { S.barMode = d.barmode; S.tool = d.barmode === 'manual' ? 'bar' : 'pencil'; }
  else if (d.formadd) { pushHistory(); S.form.push(d.formadd); }
  else if (d.formdel !== undefined) { pushHistory(); S.form.splice(Number(d.formdel), 1); }
  else if (d.style) S.accompStyle = d.style;
  else {
    switch (d.act) {
      case 'dot': S.dot = !S.dot; break;
      case 'rest': S.restMode = !S.restMode; break;
      case 'names': S.nameMode = { solfege: 'letter', letter: 'none', none: 'solfege' }[S.nameMode]; break;
      case 'scroll-start': scroller.scrollTo({ left: 0, behavior: 'smooth' }); changed = false; break;
      case 'scroll-end': scroller.scrollTo({ left: L.endX * scale - scroller.clientWidth / 2, behavior: 'smooth' }); changed = false; break;
      case 'hint-close': S.hintOpen = false; break;
      case 'hint-open': S.hintOpen = true; break;
      case 'bars-answer': pushHistory(); S.manualBars = autoBarIds(S.notes, timeSig(S.timeSig).beats); break;
      case 'bars-clear': pushHistory(); S.manualBars = new Set(); break;
      case 'form-clear': pushHistory(); S.form = []; break;
      case 'suggest': suggestAll(); break;
      case 'accomp-inst': openInstrumentSheet('chord'); changed = false; break;
      default: changed = false;
    }
  }
  if (changed) { render(); autosave(); }
});

function suggestAll() {
  pushHistory();
  const ts = timeSig(S.timeSig);
  const meas = computeMeasures(S.notes, ts.beats);
  let prev = null;
  meas.measures.forEach((m, k) => {
    const id = suggestChord(S.notes.slice(m.first, m.last + 1), { isFirst: k === 0, isLast: k === meas.measures.length - 1, prev });
    S.chords[k] = id;
    prev = id;
  });
  setStatus('✨ 마디마다 어울리는 화음을 골라 봤어요! 마음에 안 들면 바꿔 보세요.');
}

$('playBtn').addEventListener('click', play);
$('loopBtn').addEventListener('click', () => { S.loop = !S.loop; render(); autosave(); });
$('metroBtn').addEventListener('click', () => { S.metronome = !S.metronome; render(); autosave(); });
$('instBtn').addEventListener('click', () => openInstrumentSheet('melody'));
$('songBtn').addEventListener('click', () => { if (S.playing) stop(); openSongSheet(); });
$('undoBtn').addEventListener('click', undo);
$('clearBtn').addEventListener('click', () => {
  if (!S.notes.length) return;
  if (!confirm('음표를 모두 지울까요? (되돌리기로 다시 살릴 수 있어요)')) return;
  pushHistory();
  loadSong({ ...songData(), notes: [], manualBars: [], sections: {}, chords: {}, form: [] });
  render();
  autosave();
});
$('tempo').addEventListener('input', (e) => {
  S.tempo = Number(e.target.value);
  $('tempoVal').textContent = S.tempo;
  autosave();
});
$('tempo').addEventListener('change', () => { if (S.playing) { stop(); play(); } });

window.addEventListener('resize', () => render());
document.fonts?.ready.then(() => render());
// 화면 확대(더블탭/핀치) 막기
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

restore();
render();
getInstrument(S.instrument, 'melody', onInstReady);
