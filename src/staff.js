// 오선지 배치(layout)와 SVG 그리기
import {
  stepInfo, noteBeats, computeMeasures, checkManualBars, timeSig,
  chordById, MIN_STEP, MAX_STEP,
} from './music.js';

export const STEP = 14; // 선과 칸 사이 거리(반 칸)
export const TOP = 190; // 맨 윗줄(F5)의 y
export const H = 440;
export const HEADER_BOTTOM = 100;
export const NAMES_Y = 408;
export const PAN_Y = 386; // 이 아래(계이름 줄)는 손가락으로 끌면 화면이 옆으로 움직임

export const SECTION_COLORS = { A: '#ff8fb1', B: '#5fd0ff', C: '#8fe36b', D: '#ffc94d' };
export const SECTION_LETTERS = ['A', 'B', 'C', 'D'];

export const yOf = (step) => TOP + (10 - step) * STEP;
export const stepOf = (y) => Math.max(MIN_STEP, Math.min(MAX_STEP, Math.round((TOP - y) / STEP) + 10));

export function computeLayout(state, viewWidth) {
  const { notes, level } = state;
  const ts = timeSig(state.timeSig);
  const meas = computeMeasures(notes, ts.beats);
  const manual = level === 2 && state.barMode === 'manual';
  const showBars = level >= 2;
  const startX = showBars ? 180 : 130;
  let x = startX;
  const items = [];
  const bars = [];
  const barAfterIdx = new Map();
  notes.forEach((n, i) => {
    const beats = noteBeats(n);
    const accW = n.acc && !n.rest ? 18 : 0;
    const w = 46 + beats * 30 + accW + (n.dot ? 10 : 0);
    const cx = x + accW + 24;
    items.push({ n, i, x0: x, cx, x1: x + w, beats, measure: meas.noteMeasure[i], headY: n.rest ? yOf(6) : yOf(n.step) });
    x += w;
    let kind = null;
    if (showBars && !manual && meas.barAfter.has(i)) kind = meas.barAfter.get(i);
    if (manual && state.manualBars.has(n.id)) kind = 'manual';
    if (kind) {
      const bar = { x: x + 10, kind, afterIdx: i };
      bars.push(bar);
      barAfterIdx.set(i, bar);
      x += 30;
    }
  });
  const endX = x;
  const measureBoxes = meas.measures.map((m, k) => {
    const a = items[m.first];
    const b = items[m.last];
    const bar = barAfterIdx.get(m.last);
    return { k, x0: a.x0 - 8, x1: bar ? bar.x : b.x1 + 8, ...m };
  });
  let segs = null;
  if (manual) {
    segs = checkManualBars(notes, state.manualBars, ts.beats).map((s) => ({
      ...s,
      x0: items[s.first].x0,
      x1: barAfterIdx.get(s.last)?.x ?? items[s.last].x1,
    }));
  }
  const width = Math.max(endX + 380, viewWidth || 0);
  return { items, bars, endX, startX, width, meas, measureBoxes, segs, ts, manual, showBars };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function ledgers(cx, step) {
  let out = '';
  if (step <= 0) for (let s = 0; s >= step; s -= 2) out += `<line class="ledger" x1="${cx - 19}" x2="${cx + 19}" y1="${yOf(s)}" y2="${yOf(s)}"/>`;
  if (step >= 12) for (let s = 12; s <= step; s += 2) out += `<line class="ledger" x1="${cx - 19}" x2="${cx + 19}" y1="${yOf(s)}" y2="${yOf(s)}"/>`;
  return out;
}

function restSvg(item) {
  const { n, cx } = item;
  let s = '';
  if (n.dur === 'w') s = `<rect x="${cx - 13}" y="${yOf(8)}" width="26" height="11" rx="2" class="rest"/>`;
  else if (n.dur === 'h') s = `<rect x="${cx - 13}" y="${yOf(6) - 11}" width="26" height="11" rx="2" class="rest"/>`;
  else if (n.dur === 'q') s = `<text x="${cx}" y="${yOf(6) + 4}" class="restglyph q">𝄽</text>`;
  else s = `<text x="${cx}" y="${yOf(6) + 4}" class="restglyph e">𝄾</text>`;
  if (n.dot) s += `<circle cx="${cx + 20}" cy="${yOf(7)}" r="4" class="rest"/>`;
  return s;
}

function noteSvg(item, flags) {
  const { n, cx, headY } = item;
  const cls = ['note'];
  if (flags.selected) cls.push('selected');
  if (flags.playing) cls.push('playing');
  if (flags.dragging) cls.push('dragging');
  let s = `<g class="${cls.join(' ')}" data-id="${n.id}">`;
  if (flags.playing || flags.selected) {
    const col = n.rest ? '#999' : stepInfo(n.step).color;
    s += `<circle cx="${cx}" cy="${headY}" r="30" fill="${col}" class="halo"/>`;
  }
  if (flags.over) s += `<circle cx="${cx}" cy="${headY}" r="24" class="overring"/>`;
  if (n.rest) return s + restSvg(item) + '</g>';

  const info = stepInfo(n.step);
  s += ledgers(cx, n.step);
  const up = n.step < 6;
  if (n.dur !== 'w') {
    const sx = up ? cx + 10.5 : cx - 10.5;
    const y2 = up ? headY - 82 : headY + 82;
    s += `<line class="stem" x1="${sx}" x2="${sx}" y1="${headY}" y2="${y2}"/>`;
    if (n.dur === 'e') {
      s += up
        ? `<path class="flag" d="M${sx} ${y2} c3 14 24 22 15 48 c3-20-7-28-15-31z"/>`
        : `<path class="flag" d="M${sx} ${y2} c3 -14 24 -22 15 -48 c3 20 -7 28 -15 31z"/>`;
    }
  }
  const hollow = n.dur === 'w' || n.dur === 'h';
  const rx = n.dur === 'w' ? 14 : 12;
  s += `<ellipse class="head" cx="${cx}" cy="${headY}" rx="${rx}" ry="9" transform="rotate(-20 ${cx} ${headY})" fill="${info.color}"/>`;
  if (hollow) s += `<ellipse cx="${cx}" cy="${headY}" rx="${rx - 6}" ry="4" transform="rotate(-35 ${cx} ${headY})" fill="#fff"/>`;
  if (n.dot) {
    const dy = n.step % 2 === 0 ? -STEP / 2 : 0;
    s += `<circle cx="${cx + 21}" cy="${headY + dy}" r="4" fill="#333"/>`;
  }
  if (n.acc) s += `<text class="acc" x="${cx - 27}" y="${headY + 10}">${n.acc > 0 ? '♯' : '♭'}</text>`;
  return s + '</g>';
}

function nameText(n, mode) {
  if (n.rest) return '쉼';
  const info = stepInfo(n.step);
  const acc = n.acc > 0 ? '♯' : n.acc < 0 ? '♭' : '';
  return mode === 'letter' ? info.letter + acc : info.solfege + acc;
}

export function renderStaff(svg, state, L, scale) {
  const W = L.width;
  const { level } = state;
  const p = [];
  p.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/>`);

  // 구간(섹션) 배경
  if (level >= 3) {
    for (const mb of L.measureBoxes) {
      const sec = state.sections[mb.k];
      if (sec) p.push(`<rect x="${mb.x0}" y="${yOf(14) - 12}" width="${mb.x1 - mb.x0}" height="${yOf(-3) - yOf(14) + 24}" rx="14" fill="${SECTION_COLORS[sec]}" opacity=".16"/>`);
    }
  }

  // 화음 힌트 줄
  if (level >= 4) {
    for (const mb of L.measureBoxes) {
      const ch = chordById(state.chords[mb.k]);
      if (!ch) continue;
      for (let st = 0; st <= 11; st++) {
        const info = stepInfo(st);
        if (!ch.tones.includes(info.idx)) continue;
        p.push(`<rect class="hintbar" x="${mb.x0 + 4}" y="${yOf(st) - 5}" width="${mb.x1 - mb.x0 - 8}" height="10" rx="5" fill="${ch.color}"/>`);
        p.push(`<text class="hintlabel" x="${mb.x0 + 8}" y="${yOf(st) + 5}" fill="${ch.color}">${info.solfege}</text>`);
      }
    }
  }

  // 오선
  for (let s = 2; s <= 10; s += 2) p.push(`<line class="staffline" x1="20" x2="${W - 20}" y1="${yOf(s)}" y2="${yOf(s)}"/>`);
  p.push(`<line class="staffline thick" x1="20" x2="20" y1="${yOf(10)}" y2="${yOf(2)}"/>`);
  // 높은음자리표
  p.push(`<text class="clef" x="36" y="${yOf(2) + 15}">𝄞</text>`);
  // 박자표
  if (L.showBars) {
    p.push(`<text class="tsig" x="140" y="${yOf(8) + 17}">${L.ts.top}</text>`);
    p.push(`<text class="tsig" x="140" y="${yOf(4) + 17}">${L.ts.bottom}</text>`);
  }

  // 마디 머리(구간, 화음 칩)
  if (level >= 3) {
    for (const mb of L.measureBoxes) {
      const w = mb.x1 - mb.x0 - 6;
      const x = mb.x0 + 3;
      const sec = state.sections[mb.k];
      const pm = state.playingMeasure === mb.k ? ' playing' : '';
      if (sec) p.push(`<g class="chip${pm}"><rect x="${x}" y="8" width="${w}" height="36" rx="12" fill="${SECTION_COLORS[sec]}"/><text x="${x + w / 2}" y="34" class="chiptext">${sec}</text></g>`);
      else p.push(`<g class="chip empty"><rect x="${x}" y="8" width="${w}" height="36" rx="12"/><text x="${x + w / 2}" y="33" class="chiptext small">+ 구간</text></g>`);
      if (level >= 4) {
        const ch = chordById(state.chords[mb.k]);
        if (ch) p.push(`<g class="chip${pm}"><rect x="${x}" y="52" width="${w}" height="40" rx="12" fill="${ch.color}"/><text x="${x + w / 2}" y="80" class="chiptext white">${ch.emoji} ${ch.id}</text></g>`);
        else p.push(`<g class="chip empty"><rect x="${x}" y="52" width="${w}" height="40" rx="12"/><text x="${x + w / 2}" y="78" class="chiptext small">+ 화음</text></g>`);
      }
    }
  }

  // 마디선
  for (const b of L.bars) {
    const cls = b.kind === 'over' ? 'barline over' : b.kind === 'manual' ? 'barline manual' : 'barline';
    p.push(`<line class="${cls}" x1="${b.x}" x2="${b.x}" y1="${yOf(10)}" y2="${yOf(2)}"/>`);
  }
  if (L.showBars && state.notes.length && !L.manual) {
    // 마지막 마디가 다 찼으면 끝세로줄
    const lastM = L.meas.measures[L.meas.measures.length - 1];
    if (lastM && !lastM.partial) {
      const b = L.bars[L.bars.length - 1];
      p.push(`<line class="barline end" x1="${b.x + 6}" x2="${b.x + 6}" y1="${yOf(10)}" y2="${yOf(2)}"/>`);
    }
  }

  // 직접 그은 마디 확인 배지
  if (L.segs) {
    for (const s of L.segs) {
      const cx = (s.x0 + s.x1) / 2;
      const beats = Math.round(s.beats * 100) / 100;
      const cls = s.ok ? 'badge ok' : s.closed ? 'badge bad' : 'badge wip';
      const label = s.ok ? `⭐ ${beats}박` : `${beats}박`;
      p.push(`<g class="${cls}"><rect x="${cx - 42}" y="${yOf(14) - 30}" width="84" height="34" rx="17"/><text x="${cx}" y="${yOf(14) - 7}">${label}</text></g>`);
    }
  }

  // 음표
  const selected = state.selectedId;
  L.items.forEach((it) => {
    const over = L.showBars && !L.manual && L.meas.barAfter.get(it.i) === 'over';
    p.push(noteSvg(it, { selected: it.n.id === selected, playing: it.n.id === state.playingId, dragging: it.n.id === state.dragId, over }));
  });

  // 계이름
  if (state.nameMode !== 'none') {
    for (const it of L.items) {
      const col = it.n.rest ? '#aaa' : stepInfo(it.n.step).color;
      p.push(`<text class="notename" x="${it.cx}" y="${NAMES_Y}" fill="${col}">${esc(nameText(it.n, state.nameMode))}</text>`);
    }
  }

  // 이번 마디 박 채우기 점
  if (L.showBars && !L.manual) {
    const ms = L.meas.measures;
    const last = ms[ms.length - 1];
    const filled = last && last.partial ? last.len : 0;
    const total = L.ts.beats;
    const bx = L.endX + 30;
    p.push(`<g class="beatdots"><text x="${bx}" y="${yOf(14) - 6}" class="beatlabel">이번 마디</text>`);
    for (let k = 0; k < total; k++) {
      const f = Math.max(0, Math.min(1, filled - k));
      const cx = bx + 12 + k * 26;
      p.push(`<circle cx="${cx}" cy="${yOf(14) + 14}" r="10" class="dot-bg"/>`);
      if (f > 0) p.push(`<path d="${pie(cx, yOf(14) + 14, 10, f)}" class="dot-fill"/>`);
    }
    p.push('</g>');
  }

  // 여기 톡! 안내
  const gx = L.endX + 60;
  p.push(`<g class="addhint"><circle cx="${gx}" cy="${yOf(6)}" r="26"/><text x="${gx}" y="${yOf(6) + 9}">+</text>${state.notes.length === 0 ? `<text class="addtext" x="${gx + 40}" y="${yOf(6) + 8}">오선지를 톡! 눌러 보세요</text>` : ''}</g>`);

  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('width', W * scale);
  svg.setAttribute('height', H * scale);
  svg.innerHTML = p.join('');
}

function pie(cx, cy, r, f) {
  if (f >= 1) return `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const a = f * Math.PI * 2 - Math.PI / 2;
  const x = cx + r * Math.cos(a);
  const y = cy + r * Math.sin(a);
  return `M${cx} ${cy} L${cx} ${cy - r} A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${x} ${y} Z`;
}

export function hitNote(L, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const it of L.items) {
    const dx = Math.abs(x - it.cx);
    const dy = Math.abs(y - it.headY);
    const lim = it.n.rest ? 40 : 22;
    if (dx < 24 && dy < lim) {
      const d = dx + dy;
      if (d < bestD) { bestD = d; best = it; }
    }
  }
  return best;
}

export function insertIndex(L, x) {
  for (const it of L.items) if (x < it.cx) return it.i;
  return L.items.length;
}

export function hitMeasure(L, x) {
  return L.measureBoxes.find((m) => x >= m.x0 && x <= m.x1) || null;
}

/** 마디선 긋기: x에서 가장 가까운 음표 사이 틈(그 앞 음표의 index) */
export function nearestGap(L, x) {
  let best = -1;
  let bestD = 60;
  for (const it of L.items) {
    const gx = L.items[it.i + 1] ? (it.x1 + L.items[it.i + 1].x0) / 2 : it.x1 + 10;
    const d = Math.abs(x - gx);
    if (d < bestD) { bestD = d; best = it.i; }
  }
  return best;
}
