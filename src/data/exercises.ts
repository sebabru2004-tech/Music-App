import type { BackingNoteEvent, DrumHitEvent, Exercise, PianoNoteEvent } from '../types/music';

// Helper to assign IDs cleanly
function buildPianoNotes(raw: Omit<PianoNoteEvent, 'id'>[]): PianoNoteEvent[] {
  return raw.map((n, idx) => ({ ...n, id: `pn_${idx}` }));
}

function buildDrumHits(raw: Omit<DrumHitEvent, 'id'>[]): DrumHitEvent[] {
  return raw.map((h, idx) => ({ ...h, id: `dh_${idx}` }));
}

/* =========================================================================
   PIANO EXERCISES (ROLAND F107)
   ========================================================================= */

// 1. Ode an die Freude (Beethoven) – 8 Takte, Rechte & Linke Hand
const odeToJoyNotes = buildPianoNotes([
  // Takt 1 (C-Dur)
  { midi: 64, startBeat: 0, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'C' },
  { midi: 64, startBeat: 1, durationBeats: 1, hand: 'right', finger: 3 },
  { midi: 65, startBeat: 2, durationBeats: 1, hand: 'right', finger: 4 },
  { midi: 67, startBeat: 3, durationBeats: 1, hand: 'right', finger: 5 },
  { midi: 48, startBeat: 0, durationBeats: 2, hand: 'left', finger: 5 },
  { midi: 55, startBeat: 2, durationBeats: 2, hand: 'left', finger: 1 },

  // Takt 2 (G-Dur)
  { midi: 67, startBeat: 4, durationBeats: 1, hand: 'right', finger: 5, chordLabel: 'G' },
  { midi: 65, startBeat: 5, durationBeats: 1, hand: 'right', finger: 4 },
  { midi: 64, startBeat: 6, durationBeats: 1, hand: 'right', finger: 3 },
  { midi: 62, startBeat: 7, durationBeats: 1, hand: 'right', finger: 2 },
  { midi: 43, startBeat: 4, durationBeats: 2, hand: 'left', finger: 5 },
  { midi: 55, startBeat: 6, durationBeats: 2, hand: 'left', finger: 1 },

  // Takt 3 (C-Dur / Am)
  { midi: 60, startBeat: 8, durationBeats: 1, hand: 'right', finger: 1, chordLabel: 'C' },
  { midi: 60, startBeat: 9, durationBeats: 1, hand: 'right', finger: 1 },
  { midi: 62, startBeat: 10, durationBeats: 1, hand: 'right', finger: 2 },
  { midi: 64, startBeat: 11, durationBeats: 1, hand: 'right', finger: 3 },
  { midi: 48, startBeat: 8, durationBeats: 2, hand: 'left', finger: 5 },
  { midi: 52, startBeat: 10, durationBeats: 2, hand: 'left', finger: 3 },

  // Takt 4 (C -> G)
  { midi: 64, startBeat: 12, durationBeats: 1.5, hand: 'right', finger: 3, chordLabel: 'G7' },
  { midi: 62, startBeat: 13.5, durationBeats: 0.5, hand: 'right', finger: 2 },
  { midi: 62, startBeat: 14, durationBeats: 2, hand: 'right', finger: 2 },
  { midi: 43, startBeat: 12, durationBeats: 4, hand: 'left', finger: 5 },

  // Takt 5 (C-Dur)
  { midi: 64, startBeat: 16, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'C' },
  { midi: 64, startBeat: 17, durationBeats: 1, hand: 'right', finger: 3 },
  { midi: 65, startBeat: 18, durationBeats: 1, hand: 'right', finger: 4 },
  { midi: 67, startBeat: 19, durationBeats: 1, hand: 'right', finger: 5 },
  { midi: 48, startBeat: 16, durationBeats: 2, hand: 'left', finger: 5 },
  { midi: 55, startBeat: 18, durationBeats: 2, hand: 'left', finger: 1 },

  // Takt 6 (G-Dur)
  { midi: 67, startBeat: 20, durationBeats: 1, hand: 'right', finger: 5, chordLabel: 'G' },
  { midi: 65, startBeat: 21, durationBeats: 1, hand: 'right', finger: 4 },
  { midi: 64, startBeat: 22, durationBeats: 1, hand: 'right', finger: 3 },
  { midi: 62, startBeat: 23, durationBeats: 1, hand: 'right', finger: 2 },
  { midi: 43, startBeat: 20, durationBeats: 2, hand: 'left', finger: 5 },
  { midi: 55, startBeat: 22, durationBeats: 2, hand: 'left', finger: 1 },

  // Takt 7 (C / G)
  { midi: 60, startBeat: 24, durationBeats: 1, hand: 'right', finger: 1, chordLabel: 'C' },
  { midi: 60, startBeat: 25, durationBeats: 1, hand: 'right', finger: 1 },
  { midi: 62, startBeat: 26, durationBeats: 1, hand: 'right', finger: 2, chordLabel: 'G' },
  { midi: 64, startBeat: 27, durationBeats: 1, hand: 'right', finger: 3 },
  { midi: 48, startBeat: 24, durationBeats: 2, hand: 'left', finger: 5 },
  { midi: 43, startBeat: 26, durationBeats: 2, hand: 'left', finger: 5 },

  // Takt 8 (Schluss C-Dur Akkord)
  { midi: 62, startBeat: 28, durationBeats: 1.5, hand: 'right', finger: 2, chordLabel: 'C' },
  { midi: 60, startBeat: 29.5, durationBeats: 0.5, hand: 'right', finger: 1 },
  { midi: 60, startBeat: 30, durationBeats: 2, hand: 'right', finger: 1 },
  { midi: 48, startBeat: 28, durationBeats: 2, hand: 'left', finger: 5 },
  { midi: 48, startBeat: 30, durationBeats: 2, hand: 'left', finger: 5 },
  { midi: 52, startBeat: 30, durationBeats: 2, hand: 'left', finger: 3 },
  { midi: 55, startBeat: 30, durationBeats: 2, hand: 'left', finger: 1 },
]);

// 2. Pop-Playalong: C – G – Am – F (Akkord-Rhythmus & Arpeggio)
const popPlayalongNotes = buildPianoNotes([
  // Measure 1: C Major (C4 E4 G4 pulses over C3-G3)
  { midi: 48, startBeat: 0, durationBeats: 4, hand: 'left', finger: 5, chordLabel: 'C' },
  { midi: 55, startBeat: 0, durationBeats: 4, hand: 'left', finger: 1 },
  { midi: 60, startBeat: 0, durationBeats: 1, hand: 'right', finger: 1 },
  { midi: 64, startBeat: 0, durationBeats: 1, hand: 'right', finger: 3 },
  { midi: 67, startBeat: 0, durationBeats: 1, hand: 'right', finger: 5 },
  { midi: 60, startBeat: 1, durationBeats: 1, hand: 'right', finger: 1 },
  { midi: 64, startBeat: 2, durationBeats: 1, hand: 'right', finger: 3 },
  { midi: 67, startBeat: 2, durationBeats: 1, hand: 'right', finger: 5 },
  { midi: 64, startBeat: 3, durationBeats: 1, hand: 'right', finger: 3 },

  // Measure 2: G Major (B3 D4 G4 over G2-D3)
  { midi: 43, startBeat: 4, durationBeats: 4, hand: 'left', finger: 5, chordLabel: 'G' },
  { midi: 50, startBeat: 4, durationBeats: 4, hand: 'left', finger: 1 },
  { midi: 59, startBeat: 4, durationBeats: 1, hand: 'right', finger: 1 },
  { midi: 62, startBeat: 4, durationBeats: 1, hand: 'right', finger: 2 },
  { midi: 67, startBeat: 4, durationBeats: 1, hand: 'right', finger: 5 },
  { midi: 59, startBeat: 5, durationBeats: 1, hand: 'right', finger: 1 },
  { midi: 62, startBeat: 6, durationBeats: 1, hand: 'right', finger: 2 },
  { midi: 67, startBeat: 6, durationBeats: 1, hand: 'right', finger: 5 },
  { midi: 62, startBeat: 7, durationBeats: 1, hand: 'right', finger: 2 },

  // Measure 3: A Minor (C4 E4 A4 over A2-E3)
  { midi: 45, startBeat: 8, durationBeats: 4, hand: 'left', finger: 5, chordLabel: 'Am' },
  { midi: 52, startBeat: 8, durationBeats: 4, hand: 'left', finger: 1 },
  { midi: 60, startBeat: 8, durationBeats: 1, hand: 'right', finger: 1 },
  { midi: 64, startBeat: 8, durationBeats: 1, hand: 'right', finger: 2 },
  { midi: 69, startBeat: 8, durationBeats: 1, hand: 'right', finger: 5 },
  { midi: 60, startBeat: 9, durationBeats: 1, hand: 'right', finger: 1 },
  { midi: 64, startBeat: 10, durationBeats: 1, hand: 'right', finger: 2 },
  { midi: 69, startBeat: 10, durationBeats: 1, hand: 'right', finger: 5 },
  { midi: 64, startBeat: 11, durationBeats: 1, hand: 'right', finger: 2 },

  // Measure 4: F Major (A3 C4 F4 over F2-C3)
  { midi: 41, startBeat: 12, durationBeats: 4, hand: 'left', finger: 5, chordLabel: 'F' },
  { midi: 48, startBeat: 12, durationBeats: 4, hand: 'left', finger: 1 },
  { midi: 57, startBeat: 12, durationBeats: 1, hand: 'right', finger: 1 },
  { midi: 60, startBeat: 12, durationBeats: 1, hand: 'right', finger: 2 },
  { midi: 65, startBeat: 12, durationBeats: 1, hand: 'right', finger: 5 },
  { midi: 57, startBeat: 13, durationBeats: 1, hand: 'right', finger: 1 },
  { midi: 60, startBeat: 14, durationBeats: 2, hand: 'right', finger: 2 },
  { midi: 65, startBeat: 14, durationBeats: 2, hand: 'right', finger: 5 },
]);



const fullPopPlayalongNotes: PianoNoteEvent[] = buildPianoNotes(
  [0, 16, 32, 48].flatMap((offset, pass) =>
    popPlayalongNotes.map(({ id: _id, ...n }) => ({
      ...n,
      midi: pass === 2 && n.hand === 'right' ? n.midi + 12 : n.midi,
      startBeat: n.startBeat + offset,
    })),
  ),
);

// 4. Vollständiger 12-Takt C-Blues Shuffle & Synkopen-Workout (48 Beats / 12 Takte)
const TWELVE_BAR_ROOTS: { root: number; label: string; lickTranspose: number }[] = [
  { root: 48, label: 'C7', lickTranspose: 0 },
  { root: 48, label: 'C7', lickTranspose: 0 },
  { root: 48, label: 'C7', lickTranspose: 0 },
  { root: 48, label: 'C7', lickTranspose: 0 },
  { root: 41, label: 'F7', lickTranspose: 5 },
  { root: 41, label: 'F7', lickTranspose: 5 },
  { root: 48, label: 'C7', lickTranspose: 0 },
  { root: 48, label: 'C7', lickTranspose: 0 },
  { root: 43, label: 'G7', lickTranspose: 7 },
  { root: 41, label: 'F7', lickTranspose: 5 },
  { root: 48, label: 'C7', lickTranspose: 0 },
  { root: 43, label: 'G7', lickTranspose: 7 },
];

const bluesRhythmPianoNotes = buildPianoNotes(
  TWELVE_BAR_ROOTS.flatMap((bar, mIdx) => {
    const b0 = mIdx * 4;
    const r = bar.root;
    const t = bar.lickTranspose;
    return [
      { midi: r, startBeat: b0 + 0, durationBeats: 1, hand: 'left' as const, chordLabel: bar.label },
      { midi: r + 7, startBeat: b0 + 0, durationBeats: 1, hand: 'left' as const },
      { midi: r, startBeat: b0 + 1, durationBeats: 1, hand: 'left' as const },
      { midi: r + 9, startBeat: b0 + 1, durationBeats: 1, hand: 'left' as const },
      { midi: r, startBeat: b0 + 2, durationBeats: 1, hand: 'left' as const },
      { midi: r + 10, startBeat: b0 + 2, durationBeats: 1, hand: 'left' as const },
      { midi: r, startBeat: b0 + 3, durationBeats: 1, hand: 'left' as const },
      { midi: r + 9, startBeat: b0 + 3, durationBeats: 1, hand: 'left' as const },
      { midi: 63 + t, startBeat: b0 + 0.5, durationBeats: 0.5, hand: 'right' as const, finger: 2 },
      { midi: 64 + t, startBeat: b0 + 1, durationBeats: 1, hand: 'right' as const, finger: 3 },
      { midi: 67 + t, startBeat: b0 + 2, durationBeats: 0.5, hand: 'right' as const, finger: 4 },
      { midi: 72 + (t >= 5 ? t - 12 : t), startBeat: b0 + 2.5, durationBeats: 1.5, hand: 'right' as const, finger: 5 },
    ];
  }),
);

/* =========================================================================
   DRUM EXERCISES (YAMAHA DTX6K3-X) – RUDIMENTS, RHYTHM & PLAYALONGS
   ========================================================================= */

// 1. Rudiment: Single Paradiddle (R L R R | L R L L) – 2 Takte (16tel mit Kick-Puls)
const singleParadiddleHits: Omit<DrumHitEvent, 'id'>[] = [];
const paradiddleSticking: ('R' | 'L')[] = ['R', 'L', 'R', 'R', 'L', 'R', 'L', 'L'];
for (let measure = 0; measure < 2; measure++) {
  for (let step = 0; step < 16; step++) {
    const beat = measure * 4 + step * 0.25;
    const stick = paradiddleSticking[step % 8];
    const isAccent = step % 4 === 0;
    // Measure 2 orchestrates accents onto Tom 1 (R) and Floor Tom / Hi-Hat to utilize the whole DTX kit!
    const pad =
      measure === 1 && isAccent
        ? stick === 'R'
          ? 'tom_floor'
          : 'tom_high'
        : 'snare';
    singleParadiddleHits.push({
      pad,
      startBeat: beat,
      sticking: stick,
      accent: isAccent,
      ghost: !isAccent,
    });
    if (step % 4 === 0) {
      singleParadiddleHits.push({ pad: 'kick', startBeat: beat });
    }
  }
}

// 2. Rudiment: Double Stroke Roll & Six-Stroke Roll
const doubleAndSixStrokeHits: Omit<DrumHitEvent, 'id'>[] = [];
// Takt 1: Double Stroke Roll (R R L L R R L L) in 16teln
const doubleSticks: ('R' | 'L')[] = ['R', 'R', 'L', 'L'];
for (let i = 0; i < 16; i++) {
  doubleAndSixStrokeHits.push({
    pad: 'snare',
    startBeat: i * 0.25,
    sticking: doubleSticks[i % 4],
    accent: i % 4 === 0,
  });
}
// Takt 2: Six-Stroke Roll (R l l r r L - 16tel-basiert mit 2 Achtel-Akzenten: 0, 0.5, 0.75, 1.0, 1.25, 1.5)
for (let half = 0; half < 2; half++) {
  const base = 4 + half * 2;
  doubleAndSixStrokeHits.push(
    { pad: 'snare', startBeat: base + 0, sticking: 'R', accent: true },
    { pad: 'snare', startBeat: base + 0.5, sticking: 'L', ghost: true },
    { pad: 'snare', startBeat: base + 0.75, sticking: 'L', ghost: true },
    { pad: 'snare', startBeat: base + 1.0, sticking: 'R', ghost: true },
    { pad: 'snare', startBeat: base + 1.25, sticking: 'R', ghost: true },
    { pad: 'snare', startBeat: base + 1.5, sticking: 'L', accent: true },
  );
}

// 3. Rudiment: Flam Tap & Swiss Army Triplet
const flamRudimentHits = buildDrumHits([
  // Takt 1: Flam Accents / Flam Taps (8tel)
  { pad: 'snare', startBeat: 0, sticking: 'R', accent: true, flam: true },
  { pad: 'snare', startBeat: 0.5, sticking: 'R' },
  { pad: 'snare', startBeat: 1, sticking: 'L', accent: true, flam: true },
  { pad: 'snare', startBeat: 1.5, sticking: 'L' },
  { pad: 'snare', startBeat: 2, sticking: 'R', accent: true, flam: true },
  { pad: 'snare', startBeat: 2.5, sticking: 'R' },
  { pad: 'snare', startBeat: 3, sticking: 'L', accent: true, flam: true },
  { pad: 'snare', startBeat: 3.5, sticking: 'L' },
  // Takt 2: Flam Groove Orchestration across Snare & Toms
  { pad: 'tom_high', startBeat: 4, sticking: 'R', accent: true, flam: true },
  { pad: 'snare', startBeat: 4.5, sticking: 'R', ghost: true },
  { pad: 'tom_mid', startBeat: 5, sticking: 'L', accent: true, flam: true },
  { pad: 'snare', startBeat: 5.5, sticking: 'L', ghost: true },
  { pad: 'tom_floor', startBeat: 6, sticking: 'R', accent: true, flam: true },
  { pad: 'snare', startBeat: 6.5, sticking: 'R', ghost: true },
  { pad: 'snare', startBeat: 7, sticking: 'L', accent: true, flam: true },
  { pad: 'kick', startBeat: 7.5 },
]);

// 4. Playalong: Stadium Rock Groove & DTX Tom-Fill (4 Takte mit E-Bass Backing!)
const rockPlayalongHits: Omit<DrumHitEvent, 'id'>[] = [];
for (let m = 0; m < 3; m++) {
  const b = m * 4;
  // 8th Hi-Hats (Crash on beat 0 of measure 0)
  for (let eig = 0; eig < 8; eig++) {
    const t = b + eig * 0.5;
    if (m === 0 && eig === 0) {
      rockPlayalongHits.push({ pad: 'crash', startBeat: t, sticking: 'R', accent: true });
    } else if (m === 2 && eig === 7) {
      rockPlayalongHits.push({ pad: 'hihat_open', startBeat: t, sticking: 'R' });
    } else {
      rockPlayalongHits.push({ pad: 'hihat_closed', startBeat: t, sticking: 'R' });
    }
  }
  // Kick on 1, 2.5, 3 (classic syncopated rock groove)
  rockPlayalongHits.push(
    { pad: 'kick', startBeat: b + 0 },
    { pad: 'kick', startBeat: b + 2 },
    { pad: 'kick', startBeat: b + 2.5 },
  );
  // Snare backbeat on 2 & 4
  rockPlayalongHits.push(
    { pad: 'snare', startBeat: b + 1, sticking: 'L', accent: true },
    { pad: 'snare', startBeat: b + 3, sticking: 'L', accent: true },
  );
}
// Takt 4: Classic Groove Beats 1-2 + Full Tom Fill across Snare -> Tom 1 -> Tom 2 -> Floor Tom!
rockPlayalongHits.push(
  { pad: 'hihat_closed', startBeat: 12, sticking: 'R' },
  { pad: 'kick', startBeat: 12 },
  { pad: 'hihat_closed', startBeat: 12.5, sticking: 'R' },
  { pad: 'hihat_closed', startBeat: 13, sticking: 'R' },
  { pad: 'snare', startBeat: 13, sticking: 'L', accent: true },
  { pad: 'hihat_closed', startBeat: 13.5, sticking: 'R' },
  // 16th-note Tom Fill on Beats 3 & 4 (14.0 .. 15.75)
  { pad: 'snare', startBeat: 14.0, sticking: 'R', accent: true },
  { pad: 'snare', startBeat: 14.25, sticking: 'L' },
  { pad: 'tom_high', startBeat: 14.5, sticking: 'R', accent: true },
  { pad: 'tom_high', startBeat: 14.75, sticking: 'L' },
  { pad: 'tom_mid', startBeat: 15.0, sticking: 'R', accent: true },
  { pad: 'tom_mid', startBeat: 15.25, sticking: 'L' },
  { pad: 'tom_floor', startBeat: 15.5, sticking: 'R', accent: true },
  { pad: 'tom_floor', startBeat: 15.75, sticking: 'L' },
  { pad: 'kick', startBeat: 14.0 },
  { pad: 'kick', startBeat: 15.0 },
);

const rockPlayalongBacking: BackingNoteEvent[] = [
  // A-F-D-E Rock Bassline
  ...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((b) => ({ midi: 33, startBeat: b, durationBeats: 0.45, voice: 'bass' as const })),
  ...[4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5].map((b) => ({ midi: 29, startBeat: b, durationBeats: 0.45, voice: 'bass' as const })),
  ...[8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5].map((b) => ({ midi: 38, startBeat: b, durationBeats: 0.45, voice: 'bass' as const })),
  ...[12, 12.5, 13, 13.5, 14, 15].map((b) => ({ midi: 40, startBeat: b, durationBeats: 0.45, voice: 'bass' as const })),
  // Power chords
  { midi: 57, startBeat: 0, durationBeats: 3.8, voice: 'chord' },
  { midi: 53, startBeat: 4, durationBeats: 3.8, voice: 'chord' },
  { midi: 62, startBeat: 8, durationBeats: 3.8, voice: 'chord' },
  { midi: 64, startBeat: 12, durationBeats: 2.0, voice: 'chord' },
];

// 5. Playalong: 16tel Funk Pocket Groove (Ghost Notes & Offbeat Open Hi-Hat)
const funkPlayalongHits = buildDrumHits([
  // Measure 1
  { pad: 'hihat_closed', startBeat: 0, sticking: 'R' },
  { pad: 'kick', startBeat: 0 },
  { pad: 'hihat_closed', startBeat: 0.5, sticking: 'R' },
  { pad: 'snare', startBeat: 0.75, sticking: 'L', ghost: true },
  { pad: 'hihat_closed', startBeat: 1, sticking: 'R' },
  { pad: 'snare', startBeat: 1, sticking: 'L', accent: true },
  { pad: 'hihat_closed', startBeat: 1.5, sticking: 'R' },
  { pad: 'kick', startBeat: 1.75 },
  { pad: 'hihat_closed', startBeat: 2, sticking: 'R' },
  { pad: 'snare', startBeat: 2.25, sticking: 'L', ghost: true },
  { pad: 'hihat_closed', startBeat: 2.5, sticking: 'R' },
  { pad: 'kick', startBeat: 2.5 },
  { pad: 'hihat_closed', startBeat: 3, sticking: 'R' },
  { pad: 'snare', startBeat: 3, sticking: 'L', accent: true },
  { pad: 'hihat_open', startBeat: 3.5, sticking: 'R' },
  { pad: 'snare', startBeat: 3.75, sticking: 'L', ghost: true },

  // Measure 2 (Ride Bell variation + Kick syncopation)
  { pad: 'ride', startBeat: 4, sticking: 'R', accent: true },
  { pad: 'kick', startBeat: 4 },
  { pad: 'ride', startBeat: 4.5, sticking: 'R' },
  { pad: 'snare', startBeat: 4.75, sticking: 'L', ghost: true },
  { pad: 'ride', startBeat: 5, sticking: 'R' },
  { pad: 'snare', startBeat: 5, sticking: 'L', accent: true },
  { pad: 'ride', startBeat: 5.5, sticking: 'R' },
  { pad: 'kick', startBeat: 5.75 },
  { pad: 'kick', startBeat: 6.0 },
  { pad: 'ride', startBeat: 6, sticking: 'R' },
  { pad: 'ride', startBeat: 6.5, sticking: 'R' },
  { pad: 'snare', startBeat: 6.75, sticking: 'L', ghost: true },
  { pad: 'ride', startBeat: 7, sticking: 'R' },
  { pad: 'snare', startBeat: 7, sticking: 'L', accent: true },
  { pad: 'hihat_open', startBeat: 7.5, sticking: 'R' },
]);

const funkBacking: BackingNoteEvent[] = [
  { midi: 31, startBeat: 0, durationBeats: 0.6, voice: 'bass' }, // E1/G1 Funk slap
  { midi: 43, startBeat: 0.75, durationBeats: 0.25, voice: 'bass' },
  { midi: 34, startBeat: 1.75, durationBeats: 0.5, voice: 'bass' },
  { midi: 36, startBeat: 2.5, durationBeats: 0.5, voice: 'bass' },
  { midi: 31, startBeat: 4, durationBeats: 0.6, voice: 'bass' },
  { midi: 38, startBeat: 5.75, durationBeats: 0.25, voice: 'bass' },
  { midi: 39, startBeat: 6.0, durationBeats: 0.6, voice: 'bass' },
  { midi: 36, startBeat: 7.5, durationBeats: 0.4, voice: 'bass' },
];

// 6. Rhythmus-Pyramide: 4tel -> 8tel -> 8tel-Triolen -> 16tel (Präzisions-Timing-Workout)
const rhythmPyramidHits: Omit<DrumHitEvent, 'id'>[] = [];
// Takt 1: Viertel (1, 2, 3, 4)
for (let i = 0; i < 4; i++) {
  rhythmPyramidHits.push({
    pad: 'snare',
    startBeat: i,
    sticking: i % 2 === 0 ? 'R' : 'L',
    accent: i === 0,
  });
  rhythmPyramidHits.push({ pad: 'kick', startBeat: i });
}
// Takt 2: Achtel
for (let i = 0; i < 8; i++) {
  const b = 4 + i * 0.5;
  rhythmPyramidHits.push({
    pad: 'snare',
    startBeat: b,
    sticking: i % 2 === 0 ? 'R' : 'L',
    accent: i % 2 === 0,
  });
  if (i % 2 === 0) rhythmPyramidHits.push({ pad: 'kick', startBeat: b });
}
// Takt 3: Triolen (12 Schläge in 4 Beats)
for (let i = 0; i < 12; i++) {
  const b = 8 + i / 3;
  rhythmPyramidHits.push({
    pad: 'snare',
    startBeat: Number(b.toFixed(3)),
    sticking: i % 2 === 0 ? 'R' : 'L',
    accent: i % 3 === 0,
  });
  if (i % 3 === 0) rhythmPyramidHits.push({ pad: 'kick', startBeat: Number(b.toFixed(3)) });
}
// Takt 4: Sechzehntel (16 Schläge)
for (let i = 0; i < 16; i++) {
  const b = 12 + i * 0.25;
  rhythmPyramidHits.push({
    pad: 'snare',
    startBeat: b,
    sticking: i % 2 === 0 ? 'R' : 'L',
    accent: i % 4 === 0,
  });
  if (i % 4 === 0) rhythmPyramidHits.push({ pad: 'kick', startBeat: b });
}

export const BUILT_IN_EXERCISES: Exercise[] = [
  {
    id: 'piano-ode-to-joy',
    title: 'Ode an die Freude (Beethoven)',
    subtitle: 'Klassik · Beidhändig mit Akkorden',
    category: 'classic',
    instrument: 'piano',
    bpm: 96,
    beatsPerMeasure: 4,
    totalBeats: 32,
    description:
      'Ideal zum Einstieg mit dem Roland F107: Teste den Warte-Modus zum Tastenlernen oder schalte zwischen Notenblatt und fallenden Balken um.',
    pianoNotes: odeToJoyNotes,
  },
  {
    id: 'piano-pop-playalong',
    title: 'Pop-Ballade Playalong (C – G – Am – F)',
    composer: 'TaktWerk Studio',
    subtitle: 'Modern Playalong · 16 Takte Akkord-Rhythmus & Begleitung',
    era: 'Modern',
    difficultyLevel: 1,
    category: 'playalong',
    instrument: 'piano',
    bpm: 88,
    beatsPerMeasure: 4,
    totalBeats: 64,
    measuresCount: 16,
    durationLabel: '0:45 Min.',
    description:
      'Die meistgespielte Akkordfolge der Popmusik über 16 Takte inklusive hoher Oktav-Steigerung. Isoliere Rechte oder Linke Hand – TaktWerk spielt die andere Hand mit!',
    pianoNotes: fullPopPlayalongNotes,
  },
  {
    id: 'piano-blues-rhythm',
    title: '12-Takt C-Blues Shuffle & Synkopen',
    composer: 'TaktWerk Studio',
    subtitle: 'Modern Blues · Komplettes 12-Bar-Blues Schema (C7 – F7 – G7)',
    era: 'Modern',
    difficultyLevel: 2,
    category: 'rhythm',
    instrument: 'piano',
    bpm: 94,
    beatsPerMeasure: 4,
    totalBeats: 48,
    measuresCount: 12,
    durationLabel: '0:40 Min.',
    description:
      'Das vollständige klassische 12-Bar-Blues-Schema am Klavier: Linke Hand hält den Boogie-Puls, rechte Hand spielt synkopierte Blues-Licks über C7, F7 und G7.',
    pianoNotes: bluesRhythmPianoNotes,
  },

  // DRUM EXERCISES
  {
    id: 'drums-rock-playalong',
    title: 'Stadium Rock Playalong + DTX Tom-Fill',
    subtitle: 'Playalong · Mit E-Bass Backing-Track',
    category: 'playalong',
    instrument: 'drums',
    bpm: 102,
    beatsPerMeasure: 4,
    totalBeats: 16,
    description:
      '8tel-Rock-Groove mit Bass-Begleitung, offener Hi-Hat vor Takt 4 und einem 16tel-Fill über Snare, High Tom, Mid Tom und Floor Tom.',
    drumHits: buildDrumHits(rockPlayalongHits),
    backingNotes: rockPlayalongBacking,
  },
  {
    id: 'drums-single-paradiddle',
    title: 'Single Paradiddle (R L R R · L R L L)',
    subtitle: 'Rudiment · Handsatz & Kit-Orchestrierung',
    category: 'rudiment',
    instrument: 'drums',
    bpm: 84,
    beatsPerMeasure: 4,
    totalBeats: 8,
    autoSpeedUpBpm: 4,
    description:
      'Takt 1 auf der XP80 Snare mit Akzent auf der 1, Takt 2 verteilt die Akzente auf Floor Tom (R) und High Tom (L). Optional mit Auto-Tempo-Steigerung!',
    drumHits: buildDrumHits(singleParadiddleHits),
  },
  {
    id: 'drums-rhythm-pyramid',
    title: 'Rhythmus-Pyramide (4tel → 8tel → Triolen → 16tel)',
    subtitle: 'Rhythmus-Übung · Timing-Präzision',
    category: 'rhythm',
    instrument: 'drums',
    bpm: 78,
    beatsPerMeasure: 4,
    totalBeats: 16,
    description:
      'Wechsle nahtlos zwischen Vierteln, Achteln, Achtel-Triolen und Sechzehnteln ohne schneller oder langsamer zu werden.',
    drumHits: buildDrumHits(rhythmPyramidHits),
  },
  {
    id: 'drums-double-six-stroke',
    title: 'Double Stroke & Six-Stroke Roll',
    subtitle: 'Rudiment · Rebound & Ghost-Notes',
    category: 'rudiment',
    instrument: 'drums',
    bpm: 80,
    beatsPerMeasure: 4,
    totalBeats: 8,
    autoSpeedUpBpm: 4,
    description:
      'Takt 1: Saubere Doppelschläge (R R L L). Takt 2: Six-Stroke Roll (R l l r r L) mit akzentuierten Einzelschlägen.',
    drumHits: buildDrumHits(doubleAndSixStrokeHits),
  },
  {
    id: 'drums-flam-rudiment',
    title: 'Flam Tap & Tom-Flams',
    subtitle: 'Rudiment · Vorschlag-Kontrolle',
    category: 'rudiment',
    instrument: 'drums',
    bpm: 76,
    beatsPerMeasure: 4,
    totalBeats: 8,
    autoSpeedUpBpm: 3,
    description:
      'Kontrolliere den engen Vorschlag (Flam) auf der Snare in Takt 1 und über alle drei Toms des Yamaha DTX6K3-X in Takt 2.',
    drumHits: flamRudimentHits,
  },
  {
    id: 'drums-funk-playalong',
    title: '16tel Funk Pocket Playalong',
    subtitle: 'Playalong · Ghost-Notes, Ride & Funk-Bass',
    category: 'playalong',
    instrument: 'drums',
    bpm: 94,
    beatsPerMeasure: 4,
    totalBeats: 8,
    description:
      'Dynamik-Training mit leisen Ghost-Notes auf der Snare, offener Hi-Hat auf „4-und“ und Wechsel aufs Ride-Becken.',
    drumHits: funkPlayalongHits,
    backingNotes: funkBacking,
  },
];
