import type { Exercise, PianoNoteEvent } from '../types/music';
import { FULL_CLASSICAL_PIANO_CATALOG } from './songCatalog';

export type PianoDifficulty = 'very_easy' | 'easy' | 'original';

/**
 * Easy-Piano Simplifier Engine:
 * Automatically transforms ANY full-length piano score (Mutopia classical work, imported MIDI, or MusicXML)
 * into a beginner-friendly version while preserving the recognizable melody and harmony across the entire piece.
 */
export function simplifyPianoNotes(
  rawNotes: PianoNoteEvent[],
  difficulty: PianoDifficulty,
  beatsPerMeasure: number,
  easyKeyWhiteOnly = false,
): PianoNoteEvent[] {
  if (!rawNotes || rawNotes.length === 0) return [];

  // Optional Easy-Key transposition: find semitone shift (-5..+6) that minimizes black keys
  let notes = rawNotes.map((n) => ({ ...n }));
  if (easyKeyWhiteOnly) {
    const blackPitchClasses = new Set([1, 3, 6, 8, 10]);
    let bestShift = 0;
    let lowestBlackCount = Infinity;

    for (let shift = -5; shift <= 6; shift++) {
      let blackCount = 0;
      for (const n of notes) {
        const pc = (((n.midi + shift) % 12) + 12) % 12;
        if (blackPitchClasses.has(pc)) blackCount++;
      }
      if (
        blackCount < lowestBlackCount ||
        (blackCount === lowestBlackCount && Math.abs(shift) < Math.abs(bestShift))
      ) {
        lowestBlackCount = blackCount;
        bestShift = shift;
      }
    }

    if (bestShift !== 0) {
      notes = notes.map((n) => ({ ...n, midi: n.midi + bestShift }));
    }
  }

  if (difficulty === 'original') {
    return notes;
  }

  const rightNotes = notes
    .filter((n) => n.hand === 'right')
    .sort((a, b) => a.startBeat - b.startBeat || b.midi - a.midi);
  const leftNotes = notes
    .filter((n) => n.hand === 'left')
    .sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);

  // Simplify Right Hand:
  // 1) Keep only top melody voice on simultaneous chords
  // 2) In 'very_easy', also thin out rapid 32nd-note trills/grace ornaments (< 0.22 beats apart)
  const minMelodyGap = difficulty === 'very_easy' ? 0.22 : 0.06;
  const simplifiedRight: PianoNoteEvent[] = [];
  for (const n of rightNotes) {
    const prevIdx = simplifiedRight.length - 1;
    if (prevIdx >= 0 && Math.abs(simplifiedRight[prevIdx].startBeat - n.startBeat) < 0.06) {
      if (n.midi > simplifiedRight[prevIdx].midi) {
        simplifiedRight[prevIdx] = {
          ...n,
          chordLabel: simplifiedRight[prevIdx].chordLabel || n.chordLabel,
        };
      }
      continue;
    }
    if (
      difficulty === 'very_easy' &&
      prevIdx >= 0 &&
      n.startBeat - simplifiedRight[prevIdx].startBeat < minMelodyGap &&
      n.durationBeats < 0.24
    ) {
      // Skip fast ornamental trill sub-notes in 'Sehr leicht'
      continue;
    }
    simplifiedRight.push(n);
  }

  // Simplify Left Hand:
  // - 'very_easy': 1 sustained root bass note per measure
  // - 'easy': Single finger bass/accompaniment max twice per measure
  const simplifiedLeft: PianoNoteEvent[] = [];
  if (difficulty === 'very_easy') {
    const seenMeasures = new Set<number>();
    for (const n of leftNotes) {
      const mIdx = Math.floor((n.startBeat + 0.06) / beatsPerMeasure);
      if (!seenMeasures.has(mIdx)) {
        seenMeasures.add(mIdx);
        simplifiedLeft.push({
          ...n,
          startBeat: mIdx * beatsPerMeasure,
          durationBeats: beatsPerMeasure,
          finger: 5,
        });
      }
    }
  } else {
    const grid = beatsPerMeasure === 3 ? 1.5 : Math.max(1, beatsPerMeasure / 2);
    const seenSlots = new Set<number>();
    for (const n of leftNotes) {
      const slot = Math.floor((n.startBeat + 0.06) / grid);
      if (!seenSlots.has(slot)) {
        seenSlots.add(slot);
        simplifiedLeft.push({
          ...n,
          durationBeats: Math.min(grid, Math.max(0.5, n.durationBeats)),
        });
      }
    }
  }

  return [...simplifiedRight, ...simplifiedLeft]
    .sort((a, b) => a.startBeat - b.startBeat || b.midi - a.midi)
    .map((n, idx) => ({ ...n, id: `sp_${idx}` }));
}

type RawNote = Omit<PianoNoteEvent, 'id'>;
const p = (items: RawNote[]): PianoNoteEvent[] => items.map((item, idx) => ({ ...item, id: `fn_${idx}` }));

function shiftSection(notes: RawNote[], beatOffset: number, pitchOffset = 0, handFilter?: 'right' | 'left'): RawNote[] {
  return notes
    .filter((n) => !handFilter || n.hand === handFilter)
    .map((n) => ({
      ...n,
      midi: n.midi + pitchOffset,
      startBeat: Number((n.startBeat + beatOffset).toFixed(3)),
    }));
}

/* =========================================================================
   1. ODE AN DIE FREUDE – VOLLSTÄNDIGE KONZERTFASSUNG (32 Takte / 128 Beats)
   A (1–8) · B Mittelteil (9–16) · A' Arpeggio (17–24) · Finale Oktave (25–32)
   ========================================================================= */
function buildFullOdeToJoy(): PianoNoteEvent[] {
  const themeA8: RawNote[] = [
    // M1 (C)
    { midi: 64, startBeat: 0, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'C' },
    { midi: 64, startBeat: 1, durationBeats: 1, hand: 'right', finger: 3 },
    { midi: 65, startBeat: 2, durationBeats: 1, hand: 'right', finger: 4 },
    { midi: 67, startBeat: 3, durationBeats: 1, hand: 'right', finger: 5 },
    { midi: 48, startBeat: 0, durationBeats: 2, hand: 'left', finger: 5 },
    { midi: 55, startBeat: 2, durationBeats: 2, hand: 'left', finger: 1 },
    // M2 (G)
    { midi: 67, startBeat: 4, durationBeats: 1, hand: 'right', finger: 5, chordLabel: 'G' },
    { midi: 65, startBeat: 5, durationBeats: 1, hand: 'right', finger: 4 },
    { midi: 64, startBeat: 6, durationBeats: 1, hand: 'right', finger: 3 },
    { midi: 62, startBeat: 7, durationBeats: 1, hand: 'right', finger: 2 },
    { midi: 43, startBeat: 4, durationBeats: 2, hand: 'left', finger: 5 },
    { midi: 55, startBeat: 6, durationBeats: 2, hand: 'left', finger: 1 },
    // M3 (C)
    { midi: 60, startBeat: 8, durationBeats: 1, hand: 'right', finger: 1, chordLabel: 'C' },
    { midi: 60, startBeat: 9, durationBeats: 1, hand: 'right', finger: 1 },
    { midi: 62, startBeat: 10, durationBeats: 1, hand: 'right', finger: 2 },
    { midi: 64, startBeat: 11, durationBeats: 1, hand: 'right', finger: 3 },
    { midi: 48, startBeat: 8, durationBeats: 2, hand: 'left', finger: 5 },
    { midi: 52, startBeat: 10, durationBeats: 2, hand: 'left', finger: 3 },
    // M4 (G)
    { midi: 64, startBeat: 12, durationBeats: 1.5, hand: 'right', finger: 3, chordLabel: 'G' },
    { midi: 62, startBeat: 13.5, durationBeats: 0.5, hand: 'right', finger: 2 },
    { midi: 62, startBeat: 14, durationBeats: 2, hand: 'right', finger: 2 },
    { midi: 43, startBeat: 12, durationBeats: 4, hand: 'left', finger: 5 },
    // M5 (C)
    { midi: 64, startBeat: 16, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'C' },
    { midi: 64, startBeat: 17, durationBeats: 1, hand: 'right', finger: 3 },
    { midi: 65, startBeat: 18, durationBeats: 1, hand: 'right', finger: 4 },
    { midi: 67, startBeat: 19, durationBeats: 1, hand: 'right', finger: 5 },
    { midi: 48, startBeat: 16, durationBeats: 2, hand: 'left', finger: 5 },
    { midi: 55, startBeat: 18, durationBeats: 2, hand: 'left', finger: 1 },
    // M6 (G)
    { midi: 67, startBeat: 20, durationBeats: 1, hand: 'right', finger: 5, chordLabel: 'G' },
    { midi: 65, startBeat: 21, durationBeats: 1, hand: 'right', finger: 4 },
    { midi: 64, startBeat: 22, durationBeats: 1, hand: 'right', finger: 3 },
    { midi: 62, startBeat: 23, durationBeats: 1, hand: 'right', finger: 2 },
    { midi: 43, startBeat: 20, durationBeats: 2, hand: 'left', finger: 5 },
    { midi: 55, startBeat: 22, durationBeats: 2, hand: 'left', finger: 1 },
    // M7 (C -> G)
    { midi: 60, startBeat: 24, durationBeats: 1, hand: 'right', finger: 1, chordLabel: 'C' },
    { midi: 60, startBeat: 25, durationBeats: 1, hand: 'right', finger: 1 },
    { midi: 62, startBeat: 26, durationBeats: 1, hand: 'right', finger: 2, chordLabel: 'G' },
    { midi: 64, startBeat: 27, durationBeats: 1, hand: 'right', finger: 3 },
    { midi: 48, startBeat: 24, durationBeats: 2, hand: 'left', finger: 5 },
    { midi: 43, startBeat: 26, durationBeats: 2, hand: 'left', finger: 5 },
    // M8 (C)
    { midi: 62, startBeat: 28, durationBeats: 1.5, hand: 'right', finger: 2, chordLabel: 'C' },
    { midi: 60, startBeat: 29.5, durationBeats: 0.5, hand: 'right', finger: 1 },
    { midi: 60, startBeat: 30, durationBeats: 2, hand: 'right', finger: 1 },
    { midi: 48, startBeat: 28, durationBeats: 4, hand: 'left', finger: 5 },
  ];

  // Authentic Beethoven B-Section (Measures 9-16: D D E C | D E-F E C | D E-F E D | C D G -> A reprise)
  const sectionB: RawNote[] = [
    // M9 (G)
    { midi: 62, startBeat: 32, durationBeats: 1, hand: 'right', finger: 2, chordLabel: 'G' },
    { midi: 62, startBeat: 33, durationBeats: 1, hand: 'right', finger: 2 },
    { midi: 64, startBeat: 34, durationBeats: 1, hand: 'right', finger: 3 },
    { midi: 60, startBeat: 35, durationBeats: 1, hand: 'right', finger: 1 },
    { midi: 43, startBeat: 32, durationBeats: 2, hand: 'left', finger: 5 },
    { midi: 55, startBeat: 34, durationBeats: 2, hand: 'left', finger: 1 },
    // M10 (G -> C)
    { midi: 62, startBeat: 36, durationBeats: 1, hand: 'right', finger: 2 },
    { midi: 64, startBeat: 37, durationBeats: 0.5, hand: 'right', finger: 3 },
    { midi: 65, startBeat: 37.5, durationBeats: 0.5, hand: 'right', finger: 4 },
    { midi: 64, startBeat: 38, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'C' },
    { midi: 60, startBeat: 39, durationBeats: 1, hand: 'right', finger: 1 },
    { midi: 43, startBeat: 36, durationBeats: 2, hand: 'left', finger: 5 },
    { midi: 48, startBeat: 38, durationBeats: 2, hand: 'left', finger: 3 },
    // M11 (Dm -> G)
    { midi: 62, startBeat: 40, durationBeats: 1, hand: 'right', finger: 2, chordLabel: 'Dm' },
    { midi: 64, startBeat: 41, durationBeats: 0.5, hand: 'right', finger: 3 },
    { midi: 65, startBeat: 41.5, durationBeats: 0.5, hand: 'right', finger: 4 },
    { midi: 64, startBeat: 42, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'G' },
    { midi: 62, startBeat: 43, durationBeats: 1, hand: 'right', finger: 2 },
    { midi: 50, startBeat: 40, durationBeats: 2, hand: 'left', finger: 2 },
    { midi: 43, startBeat: 42, durationBeats: 2, hand: 'left', finger: 5 },
    // M12 (C -> D7 -> G)
    { midi: 60, startBeat: 44, durationBeats: 1, hand: 'right', finger: 1, chordLabel: 'C' },
    { midi: 62, startBeat: 45, durationBeats: 1, hand: 'right', finger: 2, chordLabel: 'D7' },
    { midi: 55, startBeat: 46, durationBeats: 2, hand: 'right', finger: 1, chordLabel: 'G' },
    { midi: 48, startBeat: 44, durationBeats: 1, hand: 'left', finger: 3 },
    { midi: 50, startBeat: 45, durationBeats: 1, hand: 'left', finger: 2 },
    { midi: 43, startBeat: 46, durationBeats: 2, hand: 'left', finger: 5 },
    // M13-16: Concluding half of Theme A
    ...shiftSection(themeA8.filter((n) => n.startBeat >= 16), 32),
  ];

  // M17-24: Flowing Alberti/Arpeggio Left Hand Variation
  const sectionA2Rh = shiftSection(themeA8, 64, 0, 'right');
  const sectionA2Lh: RawNote[] = [];
  const lhProg = [
    [48, 52, 55, 52],
    [43, 50, 55, 50],
    [48, 52, 55, 52],
    [43, 50, 55, 50],
    [48, 52, 55, 52],
    [43, 50, 55, 50],
    [48, 55, 43, 55],
    [48, 52, 55, 48],
  ];
  lhProg.forEach((pitches, m) => {
    pitches.forEach((midi, b) => {
      sectionA2Lh.push({
        midi,
        startBeat: 64 + m * 4 + b,
        durationBeats: 1,
        hand: 'left',
      });
    });
  });

  // M25-32: Grand Radiant Finale an Octave Higher!
  const finaleRh = shiftSection(themeA8, 96, 12, 'right');
  const finaleLh = shiftSection(themeA8, 96, 0, 'left');
  finaleLh.push({ midi: 52, startBeat: 126, durationBeats: 2, hand: 'left' });
  finaleLh.push({ midi: 55, startBeat: 126, durationBeats: 2, hand: 'left' });

  return p([...themeA8, ...sectionB, ...sectionA2Rh, ...sectionA2Lh, ...finaleRh, ...finaleLh]);
}

/* =========================================================================
   2. CANON IN D (C-DUR KONZERT-VARIATIONEN) – 32 Takte / 128 Beats
   ========================================================================= */
function buildFullCanonInC(): PianoNoteEvent[] {
  const chords = [
    { bass: 48, fifth: 55, third: 64, top: 76, label: 'C' },
    { bass: 43, fifth: 50, third: 62, top: 74, label: 'G' },
    { bass: 45, fifth: 52, third: 60, top: 72, label: 'Am' },
    { bass: 40, fifth: 47, third: 59, top: 71, label: 'Em' },
    { bass: 41, fifth: 48, third: 57, top: 69, label: 'F' },
    { bass: 48, fifth: 55, third: 55, top: 67, label: 'C' },
    { bass: 41, fifth: 48, third: 57, top: 69, label: 'F' },
    { bass: 43, fifth: 50, third: 59, top: 71, label: 'G' },
  ];
  const notes: RawNote[] = [];

  // Variation 1 (Takt 1-8, Beats 0..32): Calm Choral Half-Note Theme
  chords.forEach((c, i) => {
    const b = i * 4;
    notes.push(
      { midi: c.bass, startBeat: b, durationBeats: 2, hand: 'left', finger: 5, chordLabel: c.label },
      { midi: c.fifth, startBeat: b + 2, durationBeats: 2, hand: 'left', finger: 1 },
      { midi: c.top, startBeat: b, durationBeats: 4, hand: 'right', finger: 4 },
    );
  });

  // Variation 2 (Takt 9-16, Beats 32..64): Quarter-Note Singing Counterpoint
  const var2Mel = [
    [72, 76, 79, 76],
    [71, 74, 79, 74],
    [69, 72, 76, 72],
    [67, 71, 76, 71],
    [65, 69, 72, 69],
    [64, 67, 72, 67],
    [65, 69, 74, 72],
    [71, 72, 74, 71],
  ];
  chords.forEach((c, i) => {
    const b = 32 + i * 4;
    notes.push(
      { midi: c.bass, startBeat: b, durationBeats: 1, hand: 'left', chordLabel: c.label },
      { midi: c.fifth, startBeat: b + 1, durationBeats: 1, hand: 'left' },
      { midi: c.bass + 12, startBeat: b + 2, durationBeats: 2, hand: 'left' },
    );
    var2Mel[i].forEach((m, q) => {
      notes.push({ midi: m, startBeat: b + q, durationBeats: 1, hand: 'right' });
    });
  });

  // Variation 3 (Takt 17-24, Beats 64..96): Famous Cascading Melodic Variation!
  const var3Mel = [
    [79, 76, 77, 79, 76, 77, 79, 67],
    [69, 71, 72, 74, 76, 77, 76, 74],
    [72, 74, 76, 64, 65, 67, 69, 67],
    [65, 64, 65, 71, 69, 67, 69, 64],
    [65, 67, 69, 65, 69, 72, 74, 72],
    [71, 67, 72, 71, 69, 67, 65, 64],
    [65, 69, 67, 69, 71, 72, 74, 76],
    [74, 71, 72, 74, 76, 77, 79, 74],
  ];
  chords.forEach((c, i) => {
    const b = 64 + i * 4;
    notes.push(
      { midi: c.bass, startBeat: b, durationBeats: 2, hand: 'left', chordLabel: c.label },
      { midi: c.fifth, startBeat: b + 2, durationBeats: 2, hand: 'left' },
    );
    var3Mel[i].forEach((m, e) => {
      notes.push({ midi: m, startBeat: b + e * 0.5, durationBeats: 0.5, hand: 'right' });
    });
  });

  // Variation 4 (Takt 25-32, Beats 96..128): Broad Lyrical Finale & C-Major Resolution
  chords.forEach((c, i) => {
    const b = 96 + i * 4;
    notes.push(
      { midi: c.bass, startBeat: b, durationBeats: 1, hand: 'left', chordLabel: c.label },
      { midi: c.fifth, startBeat: b + 1, durationBeats: 1, hand: 'left' },
      { midi: c.bass + 12, startBeat: b + 2, durationBeats: 2, hand: 'left' },
    );
    if (i < 7) {
      notes.push(
        { midi: c.top, startBeat: b, durationBeats: 1.5, hand: 'right' },
        { midi: c.top - 2, startBeat: b + 1.5, durationBeats: 0.5, hand: 'right' },
        { midi: c.top + 3, startBeat: b + 2, durationBeats: 2, hand: 'right' },
      );
    } else {
      notes.push(
        { midi: 74, startBeat: b, durationBeats: 1, hand: 'right' },
        { midi: 71, startBeat: b + 1, durationBeats: 1, hand: 'right' },
        { midi: 72, startBeat: b + 2, durationBeats: 2, hand: 'right', chordLabel: 'C' },
        { midi: 48, startBeat: b + 2, durationBeats: 2, hand: 'left' },
      );
    }
  });

  return p(notes);
}

/* =========================================================================
   3. BELLA CIAO – KOMPLETTES MEHRSTROPHIGES ARRANGEMENT (28 Takte / 112 Beats)
   ========================================================================= */
function buildFullBellaCiao(): PianoNoteEvent[] {
  // Complete 8-bar Bella Ciao stanza (32 beats):
  // M1: E A B C | A - - E | M2: A B C A | - - - E | M3: A B C B | A C B A | M4: E' E' E' D-E |
  // M5: F F - F-E | D F E - | M6: E E - D-C | B E - - | M7: C B A - | E7 -> Am!
  const stanza: RawNote[] = [
    // M1 (Am)
    { midi: 64, startBeat: 0, durationBeats: 0.5, hand: 'right', chordLabel: 'Am' },
    { midi: 69, startBeat: 0.5, durationBeats: 0.5, hand: 'right' },
    { midi: 71, startBeat: 1, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 1.5, durationBeats: 0.5, hand: 'right' },
    { midi: 69, startBeat: 2, durationBeats: 2, hand: 'right' },
    { midi: 45, startBeat: 0, durationBeats: 2, hand: 'left' },
    { midi: 52, startBeat: 2, durationBeats: 2, hand: 'left' },
    // M2 (Am)
    { midi: 64, startBeat: 4, durationBeats: 0.5, hand: 'right', chordLabel: 'Am' },
    { midi: 69, startBeat: 4.5, durationBeats: 0.5, hand: 'right' },
    { midi: 71, startBeat: 5, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 5.5, durationBeats: 0.5, hand: 'right' },
    { midi: 69, startBeat: 6, durationBeats: 2, hand: 'right' },
    { midi: 45, startBeat: 4, durationBeats: 2, hand: 'left' },
    { midi: 52, startBeat: 6, durationBeats: 2, hand: 'left' },
    // M3 (Am)
    { midi: 64, startBeat: 8, durationBeats: 0.5, hand: 'right', chordLabel: 'Am' },
    { midi: 69, startBeat: 8.5, durationBeats: 0.5, hand: 'right' },
    { midi: 71, startBeat: 9, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 9.5, durationBeats: 1, hand: 'right' },
    { midi: 71, startBeat: 10.5, durationBeats: 0.5, hand: 'right' },
    { midi: 69, startBeat: 11, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 11.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 8, durationBeats: 2, hand: 'left' },
    { midi: 52, startBeat: 10, durationBeats: 2, hand: 'left' },
    // M4 ("O bella ciao, bella ciao, bella ciao ciao ciao!" -> E5 E5 E5)
    { midi: 71, startBeat: 12, durationBeats: 0.5, hand: 'right', chordLabel: 'E7' },
    { midi: 69, startBeat: 12.5, durationBeats: 0.5, hand: 'right' },
    { midi: 76, startBeat: 13, durationBeats: 1, hand: 'right', chordLabel: 'Am' },
    { midi: 76, startBeat: 14, durationBeats: 1, hand: 'right' },
    { midi: 76, startBeat: 15, durationBeats: 0.5, hand: 'right' },
    { midi: 74, startBeat: 15.5, durationBeats: 0.5, hand: 'right' },
    { midi: 40, startBeat: 12, durationBeats: 1, hand: 'left' },
    { midi: 45, startBeat: 13, durationBeats: 3, hand: 'left' },
    // M5 (Dm: "Una mattina mi son svegliato")
    { midi: 77, startBeat: 16, durationBeats: 1, hand: 'right', chordLabel: 'Dm' },
    { midi: 77, startBeat: 17, durationBeats: 1.5, hand: 'right' },
    { midi: 77, startBeat: 18.5, durationBeats: 0.5, hand: 'right' },
    { midi: 76, startBeat: 19, durationBeats: 0.5, hand: 'right' },
    { midi: 74, startBeat: 19.5, durationBeats: 0.5, hand: 'right' },
    { midi: 50, startBeat: 16, durationBeats: 2, hand: 'left' },
    { midi: 57, startBeat: 18, durationBeats: 2, hand: 'left' },
    // M6 (Am)
    { midi: 77, startBeat: 20, durationBeats: 1, hand: 'right', chordLabel: 'Am' },
    { midi: 76, startBeat: 21, durationBeats: 2, hand: 'right' },
    { midi: 76, startBeat: 23, durationBeats: 0.5, hand: 'right' },
    { midi: 74, startBeat: 23.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 20, durationBeats: 2, hand: 'left' },
    { midi: 52, startBeat: 22, durationBeats: 2, hand: 'left' },
    // M7 (E7: "e ho trovato l'invasor")
    { midi: 72, startBeat: 24, durationBeats: 1, hand: 'right', chordLabel: 'E7' },
    { midi: 71, startBeat: 25, durationBeats: 1, hand: 'right' },
    { midi: 76, startBeat: 26, durationBeats: 1, hand: 'right' },
    { midi: 72, startBeat: 27, durationBeats: 1, hand: 'right' },
    { midi: 40, startBeat: 24, durationBeats: 2, hand: 'left' },
    { midi: 52, startBeat: 26, durationBeats: 2, hand: 'left' },
    // M8 (Am resolution)
    { midi: 71, startBeat: 28, durationBeats: 1, hand: 'right' },
    { midi: 69, startBeat: 29, durationBeats: 3, hand: 'right', chordLabel: 'Am' },
    { midi: 40, startBeat: 28, durationBeats: 1, hand: 'left' },
    { midi: 45, startBeat: 29, durationBeats: 3, hand: 'left' },
  ];

  // Intro (4 bars = 16 beats) + Stanza 1 (32 beats) + Stanza 2 March Bass (32 beats) + Stanza 3 High Octave Climax (32 beats) = 112 beats (28 bars)
  const intro: RawNote[] = [
    { midi: 45, startBeat: 0, durationBeats: 2, hand: 'left', chordLabel: 'Am' },
    { midi: 52, startBeat: 2, durationBeats: 2, hand: 'left' },
    { midi: 45, startBeat: 4, durationBeats: 2, hand: 'left' },
    { midi: 52, startBeat: 6, durationBeats: 2, hand: 'left' },
    { midi: 69, startBeat: 8, durationBeats: 2, hand: 'right', chordLabel: 'Am' },
    { midi: 72, startBeat: 10, durationBeats: 2, hand: 'right' },
    { midi: 45, startBeat: 8, durationBeats: 2, hand: 'left' },
    { midi: 52, startBeat: 10, durationBeats: 2, hand: 'left' },
    { midi: 71, startBeat: 12, durationBeats: 2, hand: 'right', chordLabel: 'E7' },
    { midi: 69, startBeat: 14, durationBeats: 2, hand: 'right', chordLabel: 'Am' },
    { midi: 40, startBeat: 12, durationBeats: 2, hand: 'left' },
    { midi: 45, startBeat: 14, durationBeats: 2, hand: 'left' },
  ];

  const verse1 = shiftSection(stanza, 16);
  // Verse 2: Energetic quarter-note rhythmic bass
  const verse2Rh = shiftSection(stanza, 48, 0, 'right');
  const verse2Lh: RawNote[] = [];
  const v2Roots = [45, 45, 45, 40, 50, 45, 40, 45];
  v2Roots.forEach((root, m) => {
    for (let b = 0; b < 4; b++) {
      verse2Lh.push({
        midi: b % 2 === 0 ? root : root + 7,
        startBeat: 48 + m * 4 + b,
        durationBeats: 1,
        hand: 'left',
      });
    }
  });

  // Verse 3: Climax 1 octave higher in RH!
  const verse3Rh = shiftSection(stanza, 80, 12, 'right');
  const verse3Lh = shiftSection(stanza, 80, 0, 'left');

  return p([...intro, ...verse1, ...verse2Rh, ...verse2Lh, ...verse3Rh, ...verse3Lh]);
}

/* =========================================================================
   4. GREENSLEEVES – KOMPLETTE BALLADE MIT STROPHE & REFRAIN (32 Takte / 96 Beats)
   ========================================================================= */
function buildFullGreensleeves(): PianoNoteEvent[] {
  // Strophe (16 bars = 48 beats in 3/4): First half ends on E7 (bar 8), second half resolves to Am (bar 16)
  const verseHalf1: RawNote[] = [
    // M1 (Am)
    { midi: 69, startBeat: 0, durationBeats: 1, hand: 'right', chordLabel: 'Am' },
    { midi: 72, startBeat: 1, durationBeats: 2, hand: 'right' },
    { midi: 45, startBeat: 0, durationBeats: 3, hand: 'left' },
    // M2 (C)
    { midi: 74, startBeat: 3, durationBeats: 1, hand: 'right', chordLabel: 'C' },
    { midi: 76, startBeat: 4, durationBeats: 1.5, hand: 'right' },
    { midi: 77, startBeat: 5.5, durationBeats: 0.5, hand: 'right' },
    { midi: 48, startBeat: 3, durationBeats: 3, hand: 'left' },
    // M3 (G)
    { midi: 76, startBeat: 6, durationBeats: 1, hand: 'right', chordLabel: 'G' },
    { midi: 74, startBeat: 7, durationBeats: 2, hand: 'right' },
    { midi: 43, startBeat: 6, durationBeats: 3, hand: 'left' },
    // M4 (G)
    { midi: 71, startBeat: 9, durationBeats: 1, hand: 'right' },
    { midi: 67, startBeat: 10, durationBeats: 1.5, hand: 'right' },
    { midi: 69, startBeat: 11.5, durationBeats: 0.5, hand: 'right' },
    { midi: 43, startBeat: 9, durationBeats: 3, hand: 'left' },
    // M5 (Am)
    { midi: 71, startBeat: 12, durationBeats: 1, hand: 'right', chordLabel: 'Am' },
    { midi: 72, startBeat: 13, durationBeats: 2, hand: 'right' },
    { midi: 45, startBeat: 12, durationBeats: 3, hand: 'left' },
    // M6 (Am)
    { midi: 69, startBeat: 15, durationBeats: 1, hand: 'right' },
    { midi: 69, startBeat: 16, durationBeats: 1.5, hand: 'right' },
    { midi: 68, startBeat: 17.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 15, durationBeats: 3, hand: 'left' },
    // M7 (E7)
    { midi: 69, startBeat: 18, durationBeats: 1, hand: 'right', chordLabel: 'E7' },
    { midi: 71, startBeat: 19, durationBeats: 2, hand: 'right' },
    { midi: 40, startBeat: 18, durationBeats: 3, hand: 'left' },
    // M8 (E7 half cadence)
    { midi: 68, startBeat: 21, durationBeats: 1, hand: 'right' },
    { midi: 64, startBeat: 22, durationBeats: 2, hand: 'right' },
    { midi: 40, startBeat: 21, durationBeats: 3, hand: 'left' },
  ];

  // Second half of verse (M9-16, beats 24..48): resolves to Am in M15-16
  const verseHalf2: RawNote[] = [
    ...shiftSection(verseHalf1.filter((n) => n.startBeat < 15), 24),
    // M14 (E7)
    { midi: 69, startBeat: 39, durationBeats: 1, hand: 'right', chordLabel: 'E7' },
    { midi: 68, startBeat: 40, durationBeats: 1.5, hand: 'right' },
    { midi: 66, startBeat: 41.5, durationBeats: 0.5, hand: 'right' },
    { midi: 40, startBeat: 39, durationBeats: 3, hand: 'left' },
    // M15 (E7 -> Am)
    { midi: 68, startBeat: 42, durationBeats: 1, hand: 'right' },
    { midi: 69, startBeat: 43, durationBeats: 2, hand: 'right', chordLabel: 'Am' },
    { midi: 40, startBeat: 42, durationBeats: 1, hand: 'left' },
    { midi: 45, startBeat: 43, durationBeats: 2, hand: 'left' },
    // M16 (Am)
    { midi: 69, startBeat: 45, durationBeats: 3, hand: 'right' },
    { midi: 45, startBeat: 45, durationBeats: 1, hand: 'left' },
    { midi: 52, startBeat: 46, durationBeats: 2, hand: 'left' },
  ];

  // Authentic Refrain ("Greensleeves was all my joy" in C Major -> E7 -> Am, 16 bars = 48 beats: 48..96)
  const chorusHalf1: RawNote[] = [
    // M17 (C: High G5!)
    { midi: 79, startBeat: 48, durationBeats: 3, hand: 'right', chordLabel: 'C' },
    { midi: 48, startBeat: 48, durationBeats: 1, hand: 'left' },
    { midi: 55, startBeat: 49, durationBeats: 2, hand: 'left' },
    // M18 (C)
    { midi: 79, startBeat: 51, durationBeats: 1.5, hand: 'right' },
    { midi: 78, startBeat: 52.5, durationBeats: 0.5, hand: 'right' },
    { midi: 76, startBeat: 53, durationBeats: 1, hand: 'right' },
    { midi: 48, startBeat: 51, durationBeats: 3, hand: 'left' },
    // M19 (G)
    { midi: 74, startBeat: 54, durationBeats: 3, hand: 'right', chordLabel: 'G' },
    { midi: 43, startBeat: 54, durationBeats: 1, hand: 'left' },
    { midi: 50, startBeat: 55, durationBeats: 2, hand: 'left' },
    // M20 (G)
    { midi: 71, startBeat: 57, durationBeats: 1, hand: 'right' },
    { midi: 67, startBeat: 58, durationBeats: 1.5, hand: 'right' },
    { midi: 69, startBeat: 59.5, durationBeats: 0.5, hand: 'right' },
    { midi: 43, startBeat: 57, durationBeats: 3, hand: 'left' },
    // M21 (Am)
    { midi: 71, startBeat: 60, durationBeats: 1, hand: 'right', chordLabel: 'Am' },
    { midi: 72, startBeat: 61, durationBeats: 2, hand: 'right' },
    { midi: 45, startBeat: 60, durationBeats: 3, hand: 'left' },
    // M22 (Am)
    { midi: 69, startBeat: 63, durationBeats: 1, hand: 'right' },
    { midi: 69, startBeat: 64, durationBeats: 1.5, hand: 'right' },
    { midi: 68, startBeat: 65.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 63, durationBeats: 3, hand: 'left' },
    // M23-24 (E7)
    { midi: 69, startBeat: 66, durationBeats: 1, hand: 'right', chordLabel: 'E7' },
    { midi: 71, startBeat: 67, durationBeats: 2, hand: 'right' },
    { midi: 40, startBeat: 66, durationBeats: 3, hand: 'left' },
    { midi: 68, startBeat: 69, durationBeats: 1, hand: 'right' },
    { midi: 64, startBeat: 70, durationBeats: 2, hand: 'right' },
    { midi: 40, startBeat: 69, durationBeats: 3, hand: 'left' },
  ];

  const chorusHalf2: RawNote[] = [
    ...shiftSection(chorusHalf1.filter((n) => n.startBeat < 63), 24),
    // M30 (E7)
    { midi: 69, startBeat: 87, durationBeats: 1, hand: 'right', chordLabel: 'E7' },
    { midi: 68, startBeat: 88, durationBeats: 1.5, hand: 'right' },
    { midi: 66, startBeat: 89.5, durationBeats: 0.5, hand: 'right' },
    { midi: 40, startBeat: 87, durationBeats: 3, hand: 'left' },
    // M31-32 (Am Final Resolution)
    { midi: 68, startBeat: 90, durationBeats: 1, hand: 'right' },
    { midi: 69, startBeat: 91, durationBeats: 5, hand: 'right', chordLabel: 'Am' },
    { midi: 40, startBeat: 90, durationBeats: 1, hand: 'left' },
    { midi: 45, startBeat: 91, durationBeats: 2, hand: 'left' },
    { midi: 45, startBeat: 93, durationBeats: 3, hand: 'left' },
    { midi: 52, startBeat: 93, durationBeats: 3, hand: 'left' },
  ];

  return p([...verseHalf1, ...verseHalf2, ...chorusHalf1, ...chorusHalf2]);
}

/* =========================================================================
   5. SCHWANENSEE (TSCHAIKOWSKY) – HAUPTTHEMA, B-TEIL & REPRISE (24 Takte / 96 Beats)
   ========================================================================= */
function buildFullSwanLake(): PianoNoteEvent[] {
  const themeA: RawNote[] = [
    // M1-4 (Phrase 1 ending on half cadence B4/E7)
    { midi: 76, startBeat: 0, durationBeats: 2, hand: 'right', chordLabel: 'Am' },
    { midi: 69, startBeat: 2, durationBeats: 0.5, hand: 'right' },
    { midi: 71, startBeat: 2.5, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 3, durationBeats: 0.5, hand: 'right' },
    { midi: 74, startBeat: 3.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 0, durationBeats: 2, hand: 'left' },
    { midi: 52, startBeat: 2, durationBeats: 2, hand: 'left' },

    { midi: 76, startBeat: 4, durationBeats: 1.5, hand: 'right', chordLabel: 'Dm/A' },
    { midi: 72, startBeat: 5.5, durationBeats: 0.5, hand: 'right' },
    { midi: 76, startBeat: 6, durationBeats: 1.5, hand: 'right' },
    { midi: 72, startBeat: 7.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 4, durationBeats: 2, hand: 'left' },
    { midi: 53, startBeat: 6, durationBeats: 2, hand: 'left' },

    { midi: 76, startBeat: 8, durationBeats: 1.5, hand: 'right', chordLabel: 'Am' },
    { midi: 69, startBeat: 9.5, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 10, durationBeats: 1, hand: 'right', chordLabel: 'F' },
    { midi: 69, startBeat: 11, durationBeats: 0.5, hand: 'right' },
    { midi: 65, startBeat: 11.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 8, durationBeats: 2, hand: 'left' },
    { midi: 41, startBeat: 10, durationBeats: 2, hand: 'left' },

    { midi: 72, startBeat: 12, durationBeats: 2, hand: 'right', chordLabel: 'E7' },
    { midi: 71, startBeat: 14, durationBeats: 2, hand: 'right' },
    { midi: 40, startBeat: 12, durationBeats: 4, hand: 'left' },

    // M5-8 (Phrase 2 resolving to A4/Am)
    { midi: 76, startBeat: 16, durationBeats: 2, hand: 'right', chordLabel: 'Am' },
    { midi: 69, startBeat: 18, durationBeats: 0.5, hand: 'right' },
    { midi: 71, startBeat: 18.5, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 19, durationBeats: 0.5, hand: 'right' },
    { midi: 74, startBeat: 19.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 16, durationBeats: 2, hand: 'left' },
    { midi: 52, startBeat: 18, durationBeats: 2, hand: 'left' },

    { midi: 76, startBeat: 20, durationBeats: 1.5, hand: 'right', chordLabel: 'Dm/A' },
    { midi: 72, startBeat: 21.5, durationBeats: 0.5, hand: 'right' },
    { midi: 76, startBeat: 22, durationBeats: 1.5, hand: 'right' },
    { midi: 72, startBeat: 23.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 20, durationBeats: 2, hand: 'left' },
    { midi: 53, startBeat: 22, durationBeats: 2, hand: 'left' },

    { midi: 76, startBeat: 24, durationBeats: 1.5, hand: 'right', chordLabel: 'Am' },
    { midi: 69, startBeat: 25.5, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 26, durationBeats: 1, hand: 'right', chordLabel: 'Dm' },
    { midi: 71, startBeat: 27, durationBeats: 0.5, hand: 'right' },
    { midi: 69, startBeat: 27.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 24, durationBeats: 2, hand: 'left' },
    { midi: 50, startBeat: 26, durationBeats: 2, hand: 'left' },

    { midi: 68, startBeat: 28, durationBeats: 2, hand: 'right', chordLabel: 'E7' },
    { midi: 69, startBeat: 30, durationBeats: 2, hand: 'right', chordLabel: 'Am' },
    { midi: 40, startBeat: 28, durationBeats: 2, hand: 'left' },
    { midi: 45, startBeat: 30, durationBeats: 2, hand: 'left' },
  ];

  // Dramatic Soaring B-Section (M9-16, beats 32..64)
  const sectionB: RawNote[] = [
    // M9-10 (Rising scale A-B-C-D-E -> F-E-D)
    { midi: 69, startBeat: 32, durationBeats: 1, hand: 'right', chordLabel: 'Am' },
    { midi: 71, startBeat: 33, durationBeats: 1, hand: 'right' },
    { midi: 72, startBeat: 34, durationBeats: 1, hand: 'right' },
    { midi: 74, startBeat: 35, durationBeats: 1, hand: 'right' },
    { midi: 45, startBeat: 32, durationBeats: 2, hand: 'left' },
    { midi: 52, startBeat: 34, durationBeats: 2, hand: 'left' },

    { midi: 76, startBeat: 36, durationBeats: 1.5, hand: 'right', chordLabel: 'Dm' },
    { midi: 77, startBeat: 37.5, durationBeats: 0.5, hand: 'right' },
    { midi: 76, startBeat: 38, durationBeats: 1, hand: 'right' },
    { midi: 74, startBeat: 39, durationBeats: 1, hand: 'right' },
    { midi: 50, startBeat: 36, durationBeats: 2, hand: 'left' },
    { midi: 57, startBeat: 38, durationBeats: 2, hand: 'left' },

    // M11-12 (C Major climb C-D-E-F -> G-A-G-F)
    { midi: 72, startBeat: 40, durationBeats: 1, hand: 'right', chordLabel: 'C' },
    { midi: 74, startBeat: 41, durationBeats: 1, hand: 'right' },
    { midi: 76, startBeat: 42, durationBeats: 1, hand: 'right' },
    { midi: 77, startBeat: 43, durationBeats: 1, hand: 'right' },
    { midi: 48, startBeat: 40, durationBeats: 2, hand: 'left' },
    { midi: 55, startBeat: 42, durationBeats: 2, hand: 'left' },

    { midi: 79, startBeat: 44, durationBeats: 1.5, hand: 'right', chordLabel: 'G' },
    { midi: 81, startBeat: 45.5, durationBeats: 0.5, hand: 'right' },
    { midi: 79, startBeat: 46, durationBeats: 1, hand: 'right' },
    { midi: 77, startBeat: 47, durationBeats: 1, hand: 'right' },
    { midi: 43, startBeat: 44, durationBeats: 2, hand: 'left' },
    { midi: 55, startBeat: 46, durationBeats: 2, hand: 'left' },

    // M13-16 (F -> Dm -> Bm7b5 -> E7 dramatic climax)
    { midi: 76, startBeat: 48, durationBeats: 1.5, hand: 'right', chordLabel: 'F' },
    { midi: 77, startBeat: 49.5, durationBeats: 0.5, hand: 'right' },
    { midi: 76, startBeat: 50, durationBeats: 1, hand: 'right' },
    { midi: 74, startBeat: 51, durationBeats: 1, hand: 'right' },
    { midi: 41, startBeat: 48, durationBeats: 4, hand: 'left' },

    { midi: 72, startBeat: 52, durationBeats: 1.5, hand: 'right', chordLabel: 'Dm' },
    { midi: 74, startBeat: 53.5, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 54, durationBeats: 1, hand: 'right' },
    { midi: 71, startBeat: 55, durationBeats: 1, hand: 'right' },
    { midi: 50, startBeat: 52, durationBeats: 4, hand: 'left' },

    { midi: 69, startBeat: 56, durationBeats: 1, hand: 'right', chordLabel: 'Am' },
    { midi: 72, startBeat: 57, durationBeats: 1, hand: 'right' },
    { midi: 76, startBeat: 58, durationBeats: 2, hand: 'right' },
    { midi: 45, startBeat: 56, durationBeats: 4, hand: 'left' },

    { midi: 75, startBeat: 60, durationBeats: 1, hand: 'right', chordLabel: 'E7' },
    { midi: 76, startBeat: 61, durationBeats: 3, hand: 'right' },
    { midi: 40, startBeat: 60, durationBeats: 4, hand: 'left' },
  ];

  // Reprise (M17-24, beats 64..96)
  const reprise = shiftSection(themeA, 64);

  return p([...themeA, ...sectionB, ...reprise]);
}

/* =========================================================================
   6. HOUSE OF THE RISING SUN – VOLLSTÄNDIGE BALLADE (30 Takte / 90 Beats)
   ========================================================================= */
function buildFullRisingSun(): PianoNoteEvent[] {
  // Complete 12-measure folk stanza (36 beats in 3/4):
  // Am | C | D | F | Am | C | E7 | E7 | Am | C | D | F | Am | E7 | Am | E7 (16 bars = 48 beats!)
  // Let's build Intro (4 bars = 12 beats) + Strophe 1 (16 bars = 48 beats) + Strophe 2 High Octave (16 bars = 48 beats) = 36 bars (108 beats)!
  const intro: RawNote[] = [
    { midi: 45, startBeat: 0, durationBeats: 3, hand: 'left', chordLabel: 'Am' },
    { midi: 60, startBeat: 1, durationBeats: 1, hand: 'right' },
    { midi: 64, startBeat: 2, durationBeats: 1, hand: 'right' },
    { midi: 48, startBeat: 3, durationBeats: 3, hand: 'left', chordLabel: 'C' },
    { midi: 64, startBeat: 4, durationBeats: 1, hand: 'right' },
    { midi: 67, startBeat: 5, durationBeats: 1, hand: 'right' },
    { midi: 41, startBeat: 6, durationBeats: 3, hand: 'left', chordLabel: 'F' },
    { midi: 65, startBeat: 7, durationBeats: 1, hand: 'right' },
    { midi: 69, startBeat: 8, durationBeats: 1, hand: 'right' },
    { midi: 40, startBeat: 9, durationBeats: 3, hand: 'left', chordLabel: 'E7' },
    { midi: 68, startBeat: 10, durationBeats: 1, hand: 'right' },
    { midi: 69, startBeat: 11, durationBeats: 1, hand: 'right' },
  ];

  const verse16: RawNote[] = [
    // Line 1: Am - C - D - F ("There is a house in New Orleans")
    { midi: 45, startBeat: 0, durationBeats: 3, hand: 'left', chordLabel: 'Am' },
    { midi: 69, startBeat: 0, durationBeats: 2, hand: 'right' },
    { midi: 69, startBeat: 2, durationBeats: 1, hand: 'right' },
    { midi: 48, startBeat: 3, durationBeats: 3, hand: 'left', chordLabel: 'C' },
    { midi: 72, startBeat: 3, durationBeats: 2, hand: 'right' },
    { midi: 74, startBeat: 5, durationBeats: 1, hand: 'right' },
    { midi: 50, startBeat: 6, durationBeats: 3, hand: 'left', chordLabel: 'D' },
    { midi: 76, startBeat: 6, durationBeats: 2, hand: 'right' },
    { midi: 72, startBeat: 8, durationBeats: 1, hand: 'right' },
    { midi: 41, startBeat: 9, durationBeats: 3, hand: 'left', chordLabel: 'F' },
    { midi: 69, startBeat: 9, durationBeats: 3, hand: 'right' },

    // Line 2: Am - C - E7 - E7 ("They call the Rising Sun")
    { midi: 45, startBeat: 12, durationBeats: 3, hand: 'left', chordLabel: 'Am' },
    { midi: 76, startBeat: 12, durationBeats: 2, hand: 'right' },
    { midi: 76, startBeat: 14, durationBeats: 1, hand: 'right' },
    { midi: 48, startBeat: 15, durationBeats: 3, hand: 'left', chordLabel: 'C' },
    { midi: 76, startBeat: 15, durationBeats: 2, hand: 'right' },
    { midi: 72, startBeat: 17, durationBeats: 1, hand: 'right' },
    { midi: 40, startBeat: 18, durationBeats: 3, hand: 'left', chordLabel: 'E7' },
    { midi: 74, startBeat: 18, durationBeats: 2, hand: 'right' },
    { midi: 71, startBeat: 20, durationBeats: 1, hand: 'right' },
    { midi: 40, startBeat: 21, durationBeats: 3, hand: 'left' },
    { midi: 71, startBeat: 21, durationBeats: 2, hand: 'right' },
    { midi: 76, startBeat: 23, durationBeats: 1, hand: 'right' },

    // Line 3: Am - C - D - F ("And it's been the ruin of many a poor boy")
    { midi: 45, startBeat: 24, durationBeats: 3, hand: 'left', chordLabel: 'Am' },
    { midi: 81, startBeat: 24, durationBeats: 2, hand: 'right' },
    { midi: 76, startBeat: 26, durationBeats: 1, hand: 'right' },
    { midi: 48, startBeat: 27, durationBeats: 3, hand: 'left', chordLabel: 'C' },
    { midi: 79, startBeat: 27, durationBeats: 2, hand: 'right' },
    { midi: 76, startBeat: 29, durationBeats: 1, hand: 'right' },
    { midi: 50, startBeat: 30, durationBeats: 3, hand: 'left', chordLabel: 'D' },
    { midi: 74, startBeat: 30, durationBeats: 2, hand: 'right' },
    { midi: 72, startBeat: 32, durationBeats: 1, hand: 'right' },
    { midi: 41, startBeat: 33, durationBeats: 3, hand: 'left', chordLabel: 'F' },
    { midi: 69, startBeat: 33, durationBeats: 2, hand: 'right' },
    { midi: 69, startBeat: 35, durationBeats: 1, hand: 'right' },

    // Line 4: Am - E7 - Am - Am ("And God, I know I'm one")
    { midi: 45, startBeat: 36, durationBeats: 3, hand: 'left', chordLabel: 'Am' },
    { midi: 72, startBeat: 36, durationBeats: 2, hand: 'right' },
    { midi: 69, startBeat: 38, durationBeats: 1, hand: 'right' },
    { midi: 40, startBeat: 39, durationBeats: 3, hand: 'left', chordLabel: 'E7' },
    { midi: 71, startBeat: 39, durationBeats: 2, hand: 'right' },
    { midi: 68, startBeat: 41, durationBeats: 1, hand: 'right' },
    { midi: 45, startBeat: 42, durationBeats: 6, hand: 'left', chordLabel: 'Am' },
    { midi: 69, startBeat: 42, durationBeats: 6, hand: 'right' },
  ];

  // Strophe 2 with rolling left-hand arpeggio
  const v2Rh = shiftSection(verse16, 60, 0, 'right');
  const v2Lh: RawNote[] = [];
  const roots = [45, 48, 50, 41, 45, 48, 40, 40, 45, 48, 50, 41, 45, 40, 45, 45];
  roots.forEach((r, m) => {
    const b = 60 + m * 3;
    v2Lh.push(
      { midi: r, startBeat: b, durationBeats: 1, hand: 'left' },
      { midi: r + 7, startBeat: b + 1, durationBeats: 1, hand: 'left' },
      { midi: r + 12, startBeat: b + 2, durationBeats: 1, hand: 'left' },
    );
  });

  return p([...intro, ...shiftSection(verse16, 12), ...v2Rh, ...v2Lh]);
}

/* =========================================================================
   7. AMAZING GRACE – VOLLSTÄNDIGE HYMNE MIT 2 STROPHEN (33 Takte / 99 Beats)
   ========================================================================= */
function buildFullAmazingGrace(): PianoNoteEvent[] {
  // Complete 16-bar Hymn (48 beats, starting with pickup on beat 2 of bar 0)
  const verse16: RawNote[] = [
    // Pickup
    { midi: 67, startBeat: 2, durationBeats: 1, hand: 'right' },
    // M1-4 ("Amazing grace, how sweet the sound")
    { midi: 72, startBeat: 3, durationBeats: 2, hand: 'right', chordLabel: 'C' },
    { midi: 76, startBeat: 5, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 5.5, durationBeats: 0.5, hand: 'right' },
    { midi: 48, startBeat: 3, durationBeats: 3, hand: 'left' },

    { midi: 76, startBeat: 6, durationBeats: 2, hand: 'right', chordLabel: 'C7' },
    { midi: 74, startBeat: 8, durationBeats: 1, hand: 'right' },
    { midi: 48, startBeat: 6, durationBeats: 3, hand: 'left' },

    { midi: 72, startBeat: 9, durationBeats: 2, hand: 'right', chordLabel: 'F' },
    { midi: 69, startBeat: 11, durationBeats: 1, hand: 'right' },
    { midi: 41, startBeat: 9, durationBeats: 3, hand: 'left' },

    { midi: 67, startBeat: 12, durationBeats: 2, hand: 'right', chordLabel: 'C' },
    { midi: 67, startBeat: 14, durationBeats: 1, hand: 'right' },
    { midi: 48, startBeat: 12, durationBeats: 3, hand: 'left' },

    // M5-8 ("That saved a wretch like me")
    { midi: 72, startBeat: 15, durationBeats: 2, hand: 'right', chordLabel: 'Am' },
    { midi: 76, startBeat: 17, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 17.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 15, durationBeats: 3, hand: 'left' },

    { midi: 76, startBeat: 18, durationBeats: 2, hand: 'right', chordLabel: 'D7' },
    { midi: 74, startBeat: 20, durationBeats: 1, hand: 'right' },
    { midi: 50, startBeat: 18, durationBeats: 3, hand: 'left' },

    { midi: 79, startBeat: 21, durationBeats: 3, hand: 'right', chordLabel: 'G' },
    { midi: 43, startBeat: 21, durationBeats: 3, hand: 'left' },

    { midi: 79, startBeat: 24, durationBeats: 2, hand: 'right' },
    { midi: 76, startBeat: 26, durationBeats: 1, hand: 'right' },
    { midi: 43, startBeat: 24, durationBeats: 3, hand: 'left' },

    // M9-12 ("I once was lost, but now am found")
    { midi: 79, startBeat: 27, durationBeats: 2, hand: 'right', chordLabel: 'C' },
    { midi: 76, startBeat: 29, durationBeats: 0.5, hand: 'right' },
    { midi: 79, startBeat: 29.5, durationBeats: 0.5, hand: 'right' },
    { midi: 48, startBeat: 27, durationBeats: 3, hand: 'left' },

    { midi: 76, startBeat: 30, durationBeats: 2, hand: 'right', chordLabel: 'C7' },
    { midi: 74, startBeat: 32, durationBeats: 1, hand: 'right' },
    { midi: 48, startBeat: 30, durationBeats: 3, hand: 'left' },

    { midi: 72, startBeat: 33, durationBeats: 2, hand: 'right', chordLabel: 'F' },
    { midi: 69, startBeat: 35, durationBeats: 1, hand: 'right' },
    { midi: 41, startBeat: 33, durationBeats: 3, hand: 'left' },

    { midi: 67, startBeat: 36, durationBeats: 2, hand: 'right', chordLabel: 'C' },
    { midi: 67, startBeat: 38, durationBeats: 1, hand: 'right' },
    { midi: 48, startBeat: 36, durationBeats: 3, hand: 'left' },

    // M13-16 ("Was blind, but now I see")
    { midi: 72, startBeat: 39, durationBeats: 2, hand: 'right', chordLabel: 'Am' },
    { midi: 76, startBeat: 41, durationBeats: 0.5, hand: 'right' },
    { midi: 72, startBeat: 41.5, durationBeats: 0.5, hand: 'right' },
    { midi: 45, startBeat: 39, durationBeats: 3, hand: 'left' },

    { midi: 76, startBeat: 42, durationBeats: 2, hand: 'right', chordLabel: 'G7' },
    { midi: 74, startBeat: 44, durationBeats: 1, hand: 'right' },
    { midi: 43, startBeat: 42, durationBeats: 3, hand: 'left' },

    { midi: 72, startBeat: 45, durationBeats: 5, hand: 'right', chordLabel: 'C' },
    { midi: 48, startBeat: 45, durationBeats: 3, hand: 'left' },
    { midi: 55, startBeat: 48, durationBeats: 2, hand: 'left' },
  ];

  // Strophe 2 (beats 48..99) with warm arpeggiated Gospel Left Hand
  const v2Rh = shiftSection(verse16, 48, 0, 'right');
  const v2Lh = shiftSection(verse16, 48, 0, 'left').flatMap((n) => [
    { ...n, durationBeats: 1 },
    { ...n, midi: n.midi + 7, startBeat: n.startBeat + 1, durationBeats: 2 },
  ]);

  return p([...verse16, ...v2Rh, ...v2Lh]);
}

const FULL_ARRANGEMENT_PIANO_SONGS: Exercise[] = [
  {
    id: 'piano-ode-to-joy',
    title: 'Ode an die Freude (Konzertfassung)',
    composer: 'Ludwig van Beethoven',
    subtitle: 'Ludwig van Beethoven · 32 Takte (Komplettes Thema & Variationen)',
    era: 'Klassik',
    difficultyLevel: 1,
    category: 'classic',
    instrument: 'piano',
    bpm: 96,
    beatsPerMeasure: 4,
    totalBeats: 128,
    measuresCount: 32,
    durationLabel: '1:30 Min.',
    keySignatureFifths: 0,
    license: 'Public Domain (TaktWerk Vollarrangement)',
    description:
      'Die vollständige Hymne aus der 9. Sinfonie mit originalem B-Mittelteil, fließender Arpeggio-Variation und strahlendem Oktav-Finale.',
    sections: [
      { label: 'Hauptthema A', startMeasure: 1, endMeasure: 8 },
      { label: 'Original-Mittelteil B', startMeasure: 9, endMeasure: 16 },
      { label: 'Arpeggio-Variation', startMeasure: 17, endMeasure: 24 },
      { label: 'Oktav-Finale', startMeasure: 25, endMeasure: 32 },
    ],
    pianoNotes: buildFullOdeToJoy(),
  },
  {
    id: 'piano-canon-in-c',
    title: 'Canon in D (Vollständige C-Dur Fassung)',
    composer: 'Johann Pachelbel',
    subtitle: 'Johann Pachelbel · 32 Takte (4 Steigerungs-Variationen)',
    era: 'Barock',
    difficultyLevel: 1,
    category: 'classic',
    instrument: 'piano',
    bpm: 74,
    beatsPerMeasure: 4,
    totalBeats: 128,
    measuresCount: 32,
    durationLabel: '1:45 Min.',
    keySignatureFifths: 0,
    license: 'Public Domain (TaktWerk C-Dur Klavierfassung)',
    description:
      'Pachelbels berühmter Kanon komplett auf weiße Tasten (C-Dur) übertragen – vom ruhigen Choral-Beginn bis zur berühmten Achtel-Melodie!',
    sections: [
      { label: '1. Choral-Thema', startMeasure: 1, endMeasure: 8 },
      { label: '2. Viertel-Variation', startMeasure: 9, endMeasure: 16 },
      { label: '3. Berühmte Achtel-Melodie', startMeasure: 17, endMeasure: 24 },
      { label: '4. Lyrisches Finale', startMeasure: 25, endMeasure: 32 },
    ],
    pianoNotes: buildFullCanonInC(),
  },
  {
    id: 'piano-bella-ciao',
    title: 'Bella Ciao (Vollständiges Arrangement)',
    composer: 'Traditionell (Italien)',
    subtitle: 'Traditionell · 28 Takte (Intro + 3 Strophen mit Steigerung)',
    era: 'Traditionell',
    difficultyLevel: 1,
    category: 'playalong',
    instrument: 'piano',
    bpm: 108,
    beatsPerMeasure: 4,
    totalBeats: 112,
    measuresCount: 28,
    durationLabel: '1:10 Min.',
    keySignatureFifths: 0,
    license: 'Public Domain (Traditionelles Volkslied)',
    description:
      'Das komplette Lied mit Intro, vollständiger Strophe & Refrain, rhythmischem Marsch-Bass und kraftvollem Oktav-Finale.',
    sections: [
      { label: 'Intro', startMeasure: 1, endMeasure: 4 },
      { label: '1. Strophe komplett', startMeasure: 5, endMeasure: 12 },
      { label: '2. Strophe (Marsch-Bass)', startMeasure: 13, endMeasure: 20 },
      { label: '3. Strophe (Oktav-Finale)', startMeasure: 21, endMeasure: 28 },
    ],
    pianoNotes: buildFullBellaCiao(),
  },
  {
    id: 'piano-greensleeves',
    title: 'Greensleeves (Strophe & Refrain komplett)',
    composer: 'Traditionell (England, 16. Jh.)',
    subtitle: 'Traditionell · 32 Takte (Komplette Ballade im 3/4-Takt)',
    era: 'Traditionell',
    difficultyLevel: 1,
    category: 'classic',
    instrument: 'piano',
    bpm: 86,
    beatsPerMeasure: 3,
    totalBeats: 96,
    measuresCount: 32,
    durationLabel: '1:15 Min.',
    keySignatureFifths: 0,
    license: 'Public Domain (Traditionell)',
    description:
      'Die vollständige englische Renaissance-Ballade inklusive beider Strophenhälften und dem strahlenden C-Dur-Refrain („Greensleeves was all my joy“).',
    sections: [
      { label: 'Strophe (a-Moll, Takt 1–16)', startMeasure: 1, endMeasure: 16 },
      { label: 'Refrain (C-Dur, Takt 17–32)', startMeasure: 17, endMeasure: 32 },
    ],
    pianoNotes: buildFullGreensleeves(),
  },
  {
    id: 'piano-swan-lake',
    title: 'Schwanensee – Hauptthema & Mittelteil',
    composer: 'Pjotr I. Tschaikowsky',
    subtitle: 'P. I. Tschaikowsky · 24 Takte (Thema, B-Teil & Reprise)',
    era: 'Romantik',
    difficultyLevel: 2,
    category: 'classic',
    instrument: 'piano',
    bpm: 80,
    beatsPerMeasure: 4,
    totalBeats: 96,
    measuresCount: 24,
    durationLabel: '1:20 Min.',
    keySignatureFifths: 0,
    license: 'Public Domain (Op. 20 Klavierfassung)',
    description:
      'Tschaikowskys berühmte Oboen-Melodie am Schwanensee komplett mit dem dramatisch aufsteigenden Mittelteil und der Reprise.',
    sections: [
      { label: 'Hauptthema A', startMeasure: 1, endMeasure: 8 },
      { label: 'Dramatischer Mittelteil B', startMeasure: 9, endMeasure: 16 },
      { label: 'Reprise A’', startMeasure: 17, endMeasure: 24 },
    ],
    pianoNotes: buildFullSwanLake(),
  },
  {
    id: 'piano-rising-sun',
    title: 'House of the Rising Sun (Komplette Ballade)',
    composer: 'Traditionell (Folk Ballade)',
    subtitle: 'Traditionell · 36 Takte (Intro + 2 vollständige Strophen)',
    era: 'Traditionell',
    difficultyLevel: 1,
    category: 'playalong',
    instrument: 'piano',
    bpm: 82,
    beatsPerMeasure: 3,
    totalBeats: 108,
    measuresCount: 36,
    durationLabel: '1:25 Min.',
    keySignatureFifths: 0,
    license: 'Public Domain (Traditioneller US-Folk)',
    description:
      'Vollständige Fassung mit Arpeggio-Intro, der gesamten 16-taktigen Gesangsstrophe und einer zweiten Strophe mit rollender Begleitung.',
    sections: [
      { label: 'Intro', startMeasure: 1, endMeasure: 4 },
      { label: '1. Strophe komplett', startMeasure: 5, endMeasure: 20 },
      { label: '2. Strophe (Arpeggio-Bass)', startMeasure: 21, endMeasure: 36 },
    ],
    pianoNotes: buildFullRisingSun(),
  },
  {
    id: 'piano-amazing-grace',
    title: 'Amazing Grace (Vollständige Hymne)',
    composer: 'John Newton / Traditionell (1779)',
    subtitle: 'Traditionell · 33 Takte (2 Strophen mit Gospel-Begleitung)',
    era: 'Traditionell',
    difficultyLevel: 1,
    category: 'playalong',
    instrument: 'piano',
    bpm: 74,
    beatsPerMeasure: 3,
    totalBeats: 99,
    measuresCount: 33,
    durationLabel: '1:25 Min.',
    keySignatureFifths: 0,
    license: 'Public Domain (Traditionelle Hymne)',
    description:
      'Die komplette 16-taktige Melodie in zwei Strophen: erst schlicht und innig, dann mit warmer Gospel-Arpeggio-Begleitung.',
    sections: [
      { label: '1. Strophe (Innig)', startMeasure: 1, endMeasure: 16 },
      { label: '2. Strophe (Gospel-Begleitung)', startMeasure: 17, endMeasure: 33 },
    ],
    pianoNotes: buildFullAmazingGrace(),
  },
];

/**
 * Combined Full-Length Curated Piano Library (35 Complete Works across 6 Eras!)
 */
export const FAMOUS_PIANO_SONGS: Exercise[] = [
  ...FULL_CLASSICAL_PIANO_CATALOG,
  ...FULL_ARRANGEMENT_PIANO_SONGS,
];
