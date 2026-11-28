// 예제 노래 (모두 오래된 전래/민요 선율)
export const EXAMPLES = [
  {
    title: '반짝반짝 작은별',
    timeSig: '4/4',
    tempo: 100,
    melody: `C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h |
             G4q G4q F4q F4q | E4q E4q D4h | G4q G4q F4q F4q | E4q E4q D4h |
             C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h`,
    sections: ['A', 'A', 'A', 'A', 'B', 'B', 'B', 'B', 'A', 'A', 'A', 'A'],
    chords: ['C', 'F', 'C', 'G', 'C', 'G', 'C', 'G', 'C', 'F', 'C', 'G'],
  },
  {
    title: '나비야',
    timeSig: '4/4',
    tempo: 110,
    melody: `G4q E4q E4h | F4q D4q D4h | C4q D4q E4q F4q | G4q G4q G4h |
             G4q E4q E4q E4q | F4q D4q D4q D4q | C4q E4q G4q G4q | E4q E4q E4h |
             D4q D4q D4q D4q | D4q E4q F4h | E4q E4q E4q E4q | E4q F4q G4h |
             G4q E4q E4h | F4q D4q D4h | C4q E4q G4q G4q | C4w`,
    sections: ['A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'B', 'B', 'B', 'B', 'A', 'A', 'A', 'A'],
    chords: ['C', 'G', 'C', 'C', 'C', 'G', 'C', 'C', 'G', 'G', 'C', 'C', 'C', 'G', 'C', 'C'],
  },
  {
    title: '떴다 떴다 비행기',
    timeSig: '4/4',
    tempo: 110,
    melody: `E4q D4q C4q D4q | E4q E4q E4h | D4q D4q D4h | E4q G4q G4h |
             E4q D4q C4q D4q | E4q E4q E4h | D4q D4q E4q D4q | C4w`,
    sections: ['A', 'A', 'A', 'A', 'B', 'B', 'B', 'B'],
    chords: ['C', 'C', 'G', 'C', 'C', 'C', 'G', 'C'],
  },
  {
    title: '쿵짝 왈츠 (3박자 연습)',
    timeSig: '3/4',
    tempo: 120,
    melody: `C4h E4q | G4h. | A4q G4q E4q | G4h. | F4q E4q D4q | E4q D4q C4q | D4h G4q | C4h.`,
    sections: [],
    chords: ['C', 'C', 'F', 'C', 'G', 'C', 'G', 'C'],
  },
];
