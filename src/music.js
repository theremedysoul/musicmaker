// 음악 이론 도우미: 음 높이, 박자, 마디, 화음

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const SOLFEGE = ['도', '레', '미', '파', '솔', '라', '시'];
// 붐웨커(Boomwhacker) 색과 비슷한 무지개 색: 도=빨강 … 시=분홍
export const NOTE_COLORS = ['#ff4d4d', '#ff9f1c', '#f5c400', '#3cc35f', '#22b5f0', '#7b61ff', '#ff5fa2'];
const SEMI = [0, 2, 4, 5, 7, 9, 11];
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// step 0 = 가온 도(C4). 1칸 올라갈 때마다 +1 (선/칸 하나)
export const MIN_STEP = -3; // G3
export const MAX_STEP = 14; // C6

export function stepInfo(step) {
  const idx = ((step % 7) + 7) % 7;
  const oct = 4 + Math.floor(step / 7);
  return { idx, oct, letter: LETTERS[idx], solfege: SOLFEGE[idx], color: NOTE_COLORS[idx] };
}

export function stepToMidi(step, acc = 0) {
  const { idx, oct } = stepInfo(step);
  return 12 * (oct + 1) + SEMI[idx] + acc;
}

export function midiToName(m) {
  return SHARP_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
}

export const DURATIONS = {
  w: { beats: 4, label: '온음표', short: '온' },
  h: { beats: 2, label: '2분음표', short: '2분' },
  q: { beats: 1, label: '4분음표', short: '4분' },
  e: { beats: 0.5, label: '8분음표', short: '8분' },
};

export function noteBeats(n) {
  return DURATIONS[n.dur].beats * (n.dot ? 1.5 : 1);
}

export const TIME_SIGS = [
  { id: '2/4', top: 2, bottom: 4, beats: 2 },
  { id: '3/4', top: 3, bottom: 4, beats: 3 },
  { id: '4/4', top: 4, bottom: 4, beats: 4 },
];

export function timeSig(id) {
  return TIME_SIGS.find((t) => t.id === id) || TIME_SIGS[2];
}

const EPS = 1e-6;

/**
 * 자동 마디 나누기.
 * 마디를 넘치는 음표가 있으면 그 음표에서 마디를 끝내고(빨간 표시) 다음 마디를 새로 시작한다.
 * 반환: { noteMeasure[], notePos[], barAfter: Map(index -> 'ok'|'over'), measures: [{start, len, first, last, full}] }
 */
export function computeMeasures(notes, bpb) {
  const noteMeasure = [];
  const notePos = [];
  const barAfter = new Map();
  const measures = [];
  let m = 0;
  let acc = 0;
  let start = 0;
  let first = 0;
  const close = (lastIdx, kind) => {
    measures.push({ start, len: acc, first, last: lastIdx, full: Math.abs(acc - bpb) < EPS, over: kind === 'over' });
    barAfter.set(lastIdx, kind);
    start += acc;
    acc = 0;
    m++;
    first = lastIdx + 1;
  };
  notes.forEach((n, i) => {
    noteMeasure[i] = m;
    notePos[i] = acc;
    acc += noteBeats(n);
    if (acc > bpb + EPS) close(i, 'over');
    else if (Math.abs(acc - bpb) < EPS) close(i, 'ok');
  });
  if (acc > EPS) {
    measures.push({ start, len: acc, first, last: notes.length - 1, full: false, partial: true });
  }
  return { noteMeasure, notePos, barAfter, measures };
}

/** 사용자가 직접 그은 마디선으로 구간을 나누고 각 구간의 박 수를 확인 */
export function checkManualBars(notes, barIds, bpb) {
  const segs = [];
  let acc = 0;
  let first = 0;
  notes.forEach((n, i) => {
    acc += noteBeats(n);
    if (barIds.has(n.id)) {
      segs.push({ first, last: i, beats: acc, ok: Math.abs(acc - bpb) < EPS, closed: true });
      acc = 0;
      first = i + 1;
    }
  });
  if (first < notes.length) segs.push({ first, last: notes.length - 1, beats: acc, ok: Math.abs(acc - bpb) < EPS, closed: false });
  return segs;
}

/** 정답 마디선: 박이 딱 맞게 채워지는 음표 뒤 */
export function autoBarIds(notes, bpb) {
  const ids = new Set();
  let acc = 0;
  notes.forEach((n) => {
    acc += noteBeats(n);
    if (Math.abs(acc - bpb) < EPS || acc > bpb) {
      ids.add(n.id);
      acc = 0;
    }
  });
  return ids;
}

// 다장조의 기본 화음들. tones = 음계 번호(0=도), pcs = 반음 단위 음 이름
export const CHORDS = [
  { id: 'C', roman: 'I', tones: [0, 2, 4], color: '#ff4d4d', emoji: '🏠', nick: '집 화음' },
  { id: 'F', roman: 'IV', tones: [3, 5, 0], color: '#3cc35f', emoji: '🌳', nick: '나들이 화음' },
  { id: 'G', roman: 'V', tones: [4, 6, 1], color: '#22b5f0', emoji: '🚀', nick: '두근두근 화음' },
  { id: 'G7', roman: 'V7', tones: [4, 6, 1, 3], color: '#1688c9', emoji: '🎢', nick: '빨리 집에 가고 싶은 화음' },
  { id: 'Am', roman: 'vi', tones: [5, 0, 2], color: '#7b61ff', emoji: '🌙', nick: '살짝 슬픈 화음' },
  { id: 'Dm', roman: 'ii', tones: [1, 3, 5], color: '#ff9f1c', emoji: '🍂', nick: '포근한 화음' },
  { id: 'Em', roman: 'iii', tones: [2, 4, 6], color: '#f5c400', emoji: '☁️', nick: '꿈꾸는 화음' },
];

export function chordById(id) {
  return CHORDS.find((c) => c.id === id);
}

export function chordPcs(chord) {
  return chord.tones.map((t) => SEMI[t]);
}

export function chordSolfege(chord) {
  return chord.tones.map((t) => SOLFEGE[t]).join('');
}

/** 반주용 음: 낮은 음(베이스) + 화음 음들 */
export function chordVoicing(chord) {
  const pcs = chordPcs(chord);
  const root = 48 + pcs[0]; // C3 근처
  const notes = [];
  let prev = root - 1;
  for (const pc of pcs) {
    let n = 48 + pc;
    while (n <= prev) n += 12;
    notes.push(n);
    prev = n;
  }
  return { bass: root - 12, notes };
}

/** 마디 안의 음들과 가장 잘 어울리는 화음 추천 */
export function suggestChord(measureNotes, { isFirst, isLast, prev } = {}) {
  const pref = ['C', 'G', 'F', 'Am', 'Dm', 'Em'];
  let best = null;
  let bestScore = -Infinity;
  for (const id of pref) {
    const chord = chordById(id);
    const pcs = chordPcs(chord);
    let score = 0;
    measureNotes.forEach((n, k) => {
      if (n.rest) return;
      const pc = ((stepToMidi(n.step, n.acc) % 12) + 12) % 12;
      const w = noteBeats(n) * (k === 0 ? 1.5 : 1);
      score += pcs.includes(pc) ? w : -0.6 * w;
    });
    score -= pref.indexOf(id) * 0.05;
    if ((isFirst || isLast) && id === 'C') score += 0.8;
    if (prev && prev === id) score += 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

let _id = 1;
export function newId() {
  return 'n' + Date.now().toString(36) + (_id++).toString(36);
}

/** "G4q E4q E4h | r q" 같은 짧은 표기를 음표 배열로 */
export function parseMelody(str) {
  return str
    .split(/\s+/)
    .filter((t) => t && t !== '|')
    .map((tok) => {
      const dot = tok.endsWith('.');
      const t = dot ? tok.slice(0, -1) : tok;
      if (t[0] === 'r') return { id: newId(), rest: true, step: 6, acc: 0, dur: t[1], dot };
      const m = t.match(/^([A-G])([#b]?)(\d)([whqe])$/);
      if (!m) throw new Error('bad token ' + tok);
      const idx = LETTERS.indexOf(m[1]);
      const step = (Number(m[3]) - 4) * 7 + idx;
      return { id: newId(), rest: false, step, acc: m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0, dur: m[4], dot };
    });
}
