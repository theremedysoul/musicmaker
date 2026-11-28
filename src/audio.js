// 소리 담당: Tone.js + 무료 사운드폰트(gleitz/midi-js-soundfonts, FluidR3_GM)
import * as Tone from 'tone';
import { midiToName } from './music.js';

const BASE = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/';

export const INSTRUMENTS = [
  { id: 'acoustic_grand_piano', name: '피아노', emoji: '🎹' },
  { id: 'xylophone', name: '실로폰', emoji: '🪇' },
  { id: 'marimba', name: '마림바', emoji: '🥢' },
  { id: 'music_box', name: '오르골', emoji: '🎁' },
  { id: 'kalimba', name: '칼림바', emoji: '🫧' },
  { id: 'acoustic_guitar_nylon', name: '기타', emoji: '🎸' },
  { id: 'violin', name: '바이올린', emoji: '🎻' },
  { id: 'cello', name: '첼로', emoji: '🪕' },
  { id: 'flute', name: '플루트', emoji: '🪈' },
  { id: 'clarinet', name: '클라리넷', emoji: '🎷' },
  { id: 'trumpet', name: '트럼펫', emoji: '🎺' },
  { id: 'church_organ', name: '오르간', emoji: '⛪' },
  { id: 'synth', name: '로봇 소리', emoji: '🤖' },
];

export function instrumentById(id) {
  return INSTRUMENTS.find((i) => i.id === id) || INSTRUMENTS[0];
}

const SAMPLE_NOTES = ['C', 'Eb', 'Gb', 'A'];
const SHARP = { C: 'C', Eb: 'D#', Gb: 'F#', A: 'A' };

function sampleUrls() {
  const urls = {};
  for (let o = 2; o <= 6; o++) for (const n of SAMPLE_NOTES) urls[SHARP[n] + o] = `${n}${o}.mp3`;
  return urls;
}

const cache = new Map(); // key -> { node, ready }
let fallback;
let clickSynth;
let started = false;

export async function ensureStarted() {
  if (started) return;
  await Tone.start();
  started = true;
}

function makeSynth(volume) {
  return new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.01, decay: 0.2, sustain: 0.4, release: 0.6 },
    volume,
  }).toDestination();
}

function getFallback() {
  if (!fallback) fallback = makeSynth(-10);
  return fallback;
}

/** role: 'melody' | 'chord' — 반주는 따로 만들어 소리 크기를 낮춘다 */
export function getInstrument(id, role = 'melody', onReady) {
  const key = id + ':' + role;
  const volume = role === 'chord' ? -14 : -4;
  if (cache.has(key)) {
    const c = cache.get(key);
    if (c.ready) onReady?.(true);
    else c.waiters.push(onReady);
    return c;
  }
  const entry = { node: null, ready: false, failed: false, waiters: [onReady] };
  cache.set(key, entry);
  if (id === 'synth') {
    entry.node = makeSynth(volume - 4);
    entry.ready = true;
    onReady?.(true);
    return entry;
  }
  const done = (ok) => {
    entry.ready = ok;
    entry.failed = !ok;
    entry.waiters.forEach((w) => w?.(ok));
    entry.waiters = [];
  };
  entry.node = new Tone.Sampler({
    urls: sampleUrls(),
    baseUrl: `${BASE}${id}-mp3/`,
    release: 1,
    volume,
    onload: () => done(true),
    onerror: () => done(false),
  }).toDestination();
  setTimeout(() => {
    if (!entry.ready && !entry.failed) done(false);
  }, 15000);
  return entry;
}

function playable(entry) {
  return entry && entry.ready ? entry.node : getFallback();
}

export function waitReady(entry) {
  if (entry.ready || entry.failed) return Promise.resolve(entry.ready);
  return new Promise((res) => entry.waiters.push(res));
}

export function previewNote(entry, midi) {
  if (!started) return;
  playable(entry).triggerAttackRelease(midiToName(midi), 0.45);
}

function getClick() {
  if (!clickSynth) {
    clickSynth = new Tone.Synth({
      oscillator: { type: 'square' },
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.02 },
      volume: -18,
    }).toDestination();
  }
  return clickSynth;
}

let playing = false;

/**
 * events: [{ beat, beats, kind: 'note'|'chord'|'click', midis?, strong?, onStart? }]
 */
export function playEvents(events, { bpm, melody, chord, loop, totalBeats, onEnd }) {
  stopAll();
  const transport = Tone.getTransport();
  const draw = Tone.getDraw();
  const spb = 60 / bpm;
  const mel = playable(melody);
  const chd = playable(chord);
  const click = getClick();

  for (const ev of events) {
    transport.schedule((time) => {
      if (ev.kind === 'note' && ev.midis?.length) {
        mel.triggerAttackRelease(ev.midis.map(midiToName), Math.max(0.1, ev.beats * spb * 0.92), time);
      } else if (ev.kind === 'chord' && ev.midis?.length) {
        chd.triggerAttackRelease(ev.midis.map(midiToName), Math.max(0.1, ev.beats * spb * 0.95), time, ev.vel ?? 0.8);
      } else if (ev.kind === 'click') {
        click.triggerAttackRelease(ev.strong ? 'C7' : 'G6', 0.03, time);
      }
      if (ev.onStart) draw.schedule(() => ev.onStart(), time);
    }, ev.beat * spb);
  }
  const endTime = totalBeats * spb;
  if (loop) {
    transport.loop = true;
    transport.loopStart = 0;
    transport.loopEnd = endTime;
  } else {
    transport.loop = false;
    transport.schedule((time) => {
      draw.schedule(() => {
        stopAll();
        onEnd?.();
      }, time + 0.3);
    }, endTime);
  }
  playing = true;
  transport.start('+0.08', 0);
}

export function stopAll() {
  const transport = Tone.getTransport();
  transport.stop();
  transport.cancel(0);
  transport.loop = false;
  for (const c of cache.values()) c.node?.releaseAll?.();
  fallback?.releaseAll();
  playing = false;
}

export function isPlaying() {
  return playing;
}
