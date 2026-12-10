import type { Exercise, PianoNoteEvent } from '../types/music';

export type PianoDifficulty = 'very_easy' | 'easy' | 'original';

/**
 * Easy-Piano Simplifier Engine:
 * Automatically transforms ANY piano score (built-in famous song, imported MIDI, or MusicXML)
 * into a beginner-friendly version while preserving the recognizable melody and harmony.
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
      // Prefer 0 or smaller shifts on tie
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

  const rightNotes = notes.filter((n) => n.hand === 'right').sort((a, b) => a.startBeat - b.startBeat || b.midi - a.midi);
  const leftNotes = notes.filter((n) => n.hand === 'left').sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);

  // Simplify Right Hand: keep only the top melody voice when chords occur simultaneously
  const simplifiedRight: PianoNoteEvent[] = [];
  for (const n of rightNotes) {
    const sameTimeIdx = simplifiedRight.findIndex((existing) => Math.abs(existing.startBeat - n.startBeat) < 0.06);
    if (sameTimeIdx === -1) {
      simplifiedRight.push(n);
    } else if (n.midi > simplifiedRight[sameTimeIdx].midi) {
      simplifiedRight[sameTimeIdx] = {
        ...n,
        chordLabel: simplifiedRight[sameTimeIdx].chordLabel || n.chordLabel,
      };
    }
  }

  // Simplify Left Hand:
  // - 'very_easy': Only 1 sustained root bass note per measure (on beat 0 of the measure)
  // - 'easy': Root/accompaniment max every half-measure (2 notes per 4/4 measure), single finger (no dense LH chords)
  const simplifiedLeft: PianoNoteEvent[] = [];
  if (difficulty === 'very_easy') {
    const seenMeasures = new Set<number>();
    for (const n of leftNotes) {
      const mIdx = Math.floor((n.startBeat + 0.05) / beatsPerMeasure);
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
    // 'easy': single bass note, at most every 2 beats (in 4/4) or once per bar (in 3/4)
    const grid = beatsPerMeasure === 3 ? 3 : 2;
    const seenSlots = new Set<number>();
    for (const n of leftNotes) {
      const slot = Math.floor((n.startBeat + 0.08) / grid);
      if (!seenSlots.has(slot)) {
        seenSlots.add(slot);
        simplifiedLeft.push({
          ...n,
          durationBeats: Math.min(grid, Math.max(1, n.durationBeats)),
        });
      }
    }
  }

  return [...simplifiedRight, ...simplifiedLeft]
    .sort((a, b) => a.startBeat - b.startBeat || b.midi - a.midi)
    .map((n, idx) => ({ ...n, id: `sp_${idx}` }));
}

const p = (items: Omit<PianoNoteEvent, 'id'>[]): PianoNoteEvent[] =>
  items.map((item, idx) => ({ ...item, id: `fn_${idx}` }));

/**
 * Curated Library of Famous Pieces arranged for Piano Learners
 */
export const FAMOUS_PIANO_SONGS: Exercise[] = [
  {
    id: 'piano-fuer-elise',
    title: 'Für Elise',
    subtitle: 'Ludwig van Beethoven · Klassik-Hit',
    category: 'classic',
    instrument: 'piano',
    bpm: 88,
    beatsPerMeasure: 3,
    totalBeats: 24,
    description: 'Das berühmteste Klavierstück der Welt in einer klar strukturierten Lernfassung.',
    pianoNotes: p([
      // Takt 1
      { midi: 76, startBeat: 0, durationBeats: 0.5, hand: 'right', finger: 5 },
      { midi: 75, startBeat: 0.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 76, startBeat: 1, durationBeats: 0.5, hand: 'right', finger: 5 },
      { midi: 75, startBeat: 1.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 76, startBeat: 2, durationBeats: 0.5, hand: 'right', finger: 5 },
      { midi: 71, startBeat: 2.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      // Takt 2 (Am)
      { midi: 74, startBeat: 3, durationBeats: 0.5, hand: 'right', finger: 4, chordLabel: 'Am' },
      { midi: 72, startBeat: 3.5, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 69, startBeat: 4, durationBeats: 2, hand: 'right', finger: 1 },
      { midi: 45, startBeat: 3, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 4, durationBeats: 1, hand: 'left', finger: 2 },
      { midi: 57, startBeat: 5, durationBeats: 1, hand: 'left', finger: 1 },
      // Takt 3 (E7)
      { midi: 60, startBeat: 6, durationBeats: 0.5, hand: 'right', finger: 1, chordLabel: 'E7' },
      { midi: 64, startBeat: 6.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 69, startBeat: 7, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 71, startBeat: 7.5, durationBeats: 1.5, hand: 'right', finger: 5 },
      { midi: 40, startBeat: 6, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 7, durationBeats: 1, hand: 'left', finger: 2 },
      { midi: 56, startBeat: 8, durationBeats: 1, hand: 'left', finger: 1 },
      // Takt 4 (Am)
      { midi: 64, startBeat: 9, durationBeats: 0.5, hand: 'right', finger: 1, chordLabel: 'Am' },
      { midi: 68, startBeat: 9.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 71, startBeat: 10, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 72, startBeat: 10.5, durationBeats: 1.5, hand: 'right', finger: 4 },
      { midi: 45, startBeat: 9, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 10, durationBeats: 1, hand: 'left', finger: 2 },
      { midi: 57, startBeat: 11, durationBeats: 1, hand: 'left', finger: 1 },
      // Takt 5
      { midi: 76, startBeat: 12, durationBeats: 0.5, hand: 'right', finger: 5 },
      { midi: 75, startBeat: 12.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 76, startBeat: 13, durationBeats: 0.5, hand: 'right', finger: 5 },
      { midi: 75, startBeat: 13.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 76, startBeat: 14, durationBeats: 0.5, hand: 'right', finger: 5 },
      { midi: 71, startBeat: 14.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      // Takt 6
      { midi: 74, startBeat: 15, durationBeats: 0.5, hand: 'right', finger: 4, chordLabel: 'Am' },
      { midi: 72, startBeat: 15.5, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 69, startBeat: 16, durationBeats: 2, hand: 'right', finger: 1 },
      { midi: 45, startBeat: 15, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 16, durationBeats: 1, hand: 'left', finger: 2 },
      { midi: 57, startBeat: 17, durationBeats: 1, hand: 'left', finger: 1 },
      // Takt 7
      { midi: 60, startBeat: 18, durationBeats: 0.5, hand: 'right', finger: 1, chordLabel: 'E7' },
      { midi: 64, startBeat: 18.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 69, startBeat: 19, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 71, startBeat: 19.5, durationBeats: 1.5, hand: 'right', finger: 5 },
      { midi: 40, startBeat: 18, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 19, durationBeats: 1, hand: 'left', finger: 2 },
      { midi: 56, startBeat: 20, durationBeats: 1, hand: 'left', finger: 1 },
      // Takt 8 (Schluss Am)
      { midi: 64, startBeat: 21, durationBeats: 0.5, hand: 'right', finger: 1, chordLabel: 'Am' },
      { midi: 72, startBeat: 21.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 71, startBeat: 22, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 69, startBeat: 22.5, durationBeats: 1.5, hand: 'right', finger: 1 },
      { midi: 45, startBeat: 21, durationBeats: 3, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 21, durationBeats: 3, hand: 'left', finger: 2 },
    ]),
  },
  {
    id: 'piano-ode-to-joy',
    title: 'Ode an die Freude',
    subtitle: 'Ludwig van Beethoven · Einsteiger-Klassiker',
    category: 'classic',
    instrument: 'piano',
    bpm: 96,
    beatsPerMeasure: 4,
    totalBeats: 32,
    description: 'Perfekt für die ersten Erfolgserlebnisse – komplett auf weißen Tasten spielbar.',
    pianoNotes: p([
      { midi: 64, startBeat: 0, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'C' },
      { midi: 64, startBeat: 1, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 65, startBeat: 2, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 67, startBeat: 3, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 48, startBeat: 0, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 55, startBeat: 2, durationBeats: 2, hand: 'left', finger: 1 },

      { midi: 67, startBeat: 4, durationBeats: 1, hand: 'right', finger: 5, chordLabel: 'G' },
      { midi: 65, startBeat: 5, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 64, startBeat: 6, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 62, startBeat: 7, durationBeats: 1, hand: 'right', finger: 2 },
      { midi: 43, startBeat: 4, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 55, startBeat: 6, durationBeats: 2, hand: 'left', finger: 1 },

      { midi: 60, startBeat: 8, durationBeats: 1, hand: 'right', finger: 1, chordLabel: 'C' },
      { midi: 60, startBeat: 9, durationBeats: 1, hand: 'right', finger: 1 },
      { midi: 62, startBeat: 10, durationBeats: 1, hand: 'right', finger: 2 },
      { midi: 64, startBeat: 11, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 48, startBeat: 8, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 10, durationBeats: 2, hand: 'left', finger: 3 },

      { midi: 64, startBeat: 12, durationBeats: 1.5, hand: 'right', finger: 3, chordLabel: 'G' },
      { midi: 62, startBeat: 13.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 62, startBeat: 14, durationBeats: 2, hand: 'right', finger: 2 },
      { midi: 43, startBeat: 12, durationBeats: 4, hand: 'left', finger: 5 },

      { midi: 64, startBeat: 16, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'C' },
      { midi: 64, startBeat: 17, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 65, startBeat: 18, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 67, startBeat: 19, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 48, startBeat: 16, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 55, startBeat: 18, durationBeats: 2, hand: 'left', finger: 1 },

      { midi: 67, startBeat: 20, durationBeats: 1, hand: 'right', finger: 5, chordLabel: 'G' },
      { midi: 65, startBeat: 21, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 64, startBeat: 22, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 62, startBeat: 23, durationBeats: 1, hand: 'right', finger: 2 },
      { midi: 43, startBeat: 20, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 55, startBeat: 22, durationBeats: 2, hand: 'left', finger: 1 },

      { midi: 60, startBeat: 24, durationBeats: 1, hand: 'right', finger: 1, chordLabel: 'C' },
      { midi: 60, startBeat: 25, durationBeats: 1, hand: 'right', finger: 1 },
      { midi: 62, startBeat: 26, durationBeats: 1, hand: 'right', finger: 2, chordLabel: 'G' },
      { midi: 64, startBeat: 27, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 48, startBeat: 24, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 43, startBeat: 26, durationBeats: 2, hand: 'left', finger: 5 },

      { midi: 62, startBeat: 28, durationBeats: 1.5, hand: 'right', finger: 2, chordLabel: 'C' },
      { midi: 60, startBeat: 29.5, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 60, startBeat: 30, durationBeats: 2, hand: 'right', finger: 1 },
      { midi: 48, startBeat: 28, durationBeats: 4, hand: 'left', finger: 5 },
      { midi: 55, startBeat: 30, durationBeats: 2, hand: 'left', finger: 1 },
    ]),
  },
  {
    id: 'piano-canon-in-c',
    title: 'Canon in D (Easy C-Dur Version)',
    subtitle: 'Johann Pachelbel · Beliebte Hochzeit- & Pop-Harmonie',
    category: 'classic',
    instrument: 'piano',
    bpm: 76,
    beatsPerMeasure: 4,
    totalBeats: 16,
    description: 'Auf C-Dur vereinfacht (nur weiße Tasten!): Fließende linke Hand mit singender Melodie.',
    pianoNotes: p([
      // C -> G
      { midi: 76, startBeat: 0, durationBeats: 2, hand: 'right', finger: 5, chordLabel: 'C' },
      { midi: 48, startBeat: 0, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 55, startBeat: 1, durationBeats: 1, hand: 'left', finger: 1 },
      { midi: 74, startBeat: 2, durationBeats: 2, hand: 'right', finger: 4, chordLabel: 'G' },
      { midi: 43, startBeat: 2, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 50, startBeat: 3, durationBeats: 1, hand: 'left', finger: 1 },
      // Am -> Em
      { midi: 72, startBeat: 4, durationBeats: 2, hand: 'right', finger: 3, chordLabel: 'Am' },
      { midi: 45, startBeat: 4, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 5, durationBeats: 1, hand: 'left', finger: 1 },
      { midi: 71, startBeat: 6, durationBeats: 2, hand: 'right', finger: 2, chordLabel: 'Em' },
      { midi: 40, startBeat: 6, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 47, startBeat: 7, durationBeats: 1, hand: 'left', finger: 1 },
      // F -> C
      { midi: 69, startBeat: 8, durationBeats: 2, hand: 'right', finger: 1, chordLabel: 'F' },
      { midi: 41, startBeat: 8, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 48, startBeat: 9, durationBeats: 1, hand: 'left', finger: 1 },
      { midi: 67, startBeat: 10, durationBeats: 2, hand: 'right', finger: 1, chordLabel: 'C' },
      { midi: 48, startBeat: 10, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 55, startBeat: 11, durationBeats: 1, hand: 'left', finger: 1 },
      // F -> G (Melodic lift)
      { midi: 69, startBeat: 12, durationBeats: 1, hand: 'right', finger: 2, chordLabel: 'F' },
      { midi: 72, startBeat: 13, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 41, startBeat: 12, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 71, startBeat: 14, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'G' },
      { midi: 74, startBeat: 15, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 43, startBeat: 14, durationBeats: 2, hand: 'left', finger: 5 },
    ]),
  },
  {
    id: 'piano-moonlight-easy',
    title: 'Mondscheinsonate (Easy a-Moll)',
    subtitle: 'Ludwig van Beethoven · Romantisch & Ruhig',
    category: 'classic',
    instrument: 'piano',
    bpm: 66,
    beatsPerMeasure: 4,
    totalBeats: 16,
    description: 'Der berühmte 1. Satz in einer leicht greifbaren a-Moll-Fassung ohne schwere Vorzeichen.',
    pianoNotes: p([
      // Takt 1 (Am)
      { midi: 45, startBeat: 0, durationBeats: 4, hand: 'left', finger: 5, chordLabel: 'Am' },
      { midi: 60, startBeat: 0, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 64, startBeat: 0.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 69, startBeat: 1, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 60, startBeat: 2, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 64, startBeat: 2.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 69, startBeat: 3, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 76, startBeat: 3.5, durationBeats: 0.5, hand: 'right', finger: 5 },
      // Takt 2 (Am/G)
      { midi: 43, startBeat: 4, durationBeats: 4, hand: 'left', finger: 5, chordLabel: 'Am/G' },
      { midi: 76, startBeat: 4, durationBeats: 1.5, hand: 'right', finger: 5 },
      { midi: 64, startBeat: 5.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 76, startBeat: 6, durationBeats: 1.5, hand: 'right', finger: 5 },
      { midi: 76, startBeat: 7.5, durationBeats: 0.5, hand: 'right', finger: 5 },
      // Takt 3 (Fmaj7 -> Dm)
      { midi: 41, startBeat: 8, durationBeats: 2, hand: 'left', finger: 5, chordLabel: 'F' },
      { midi: 76, startBeat: 8, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 69, startBeat: 9, durationBeats: 1, hand: 'right', finger: 2 },
      { midi: 50, startBeat: 10, durationBeats: 2, hand: 'left', finger: 2, chordLabel: 'Dm' },
      { midi: 77, startBeat: 10, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 74, startBeat: 11, durationBeats: 1, hand: 'right', finger: 4 },
      // Takt 4 (E7 -> Am)
      { midi: 40, startBeat: 12, durationBeats: 2, hand: 'left', finger: 5, chordLabel: 'E7' },
      { midi: 76, startBeat: 12, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 71, startBeat: 13, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 45, startBeat: 14, durationBeats: 2, hand: 'left', finger: 4, chordLabel: 'Am' },
      { midi: 72, startBeat: 14, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 69, startBeat: 15, durationBeats: 1, hand: 'right', finger: 2 },
    ]),
  },
  {
    id: 'piano-swan-lake',
    title: 'Schwanensee (Hauptthema)',
    subtitle: 'Pjotr I. Tschaikowsky · Ballett-Klassiker',
    category: 'classic',
    instrument: 'piano',
    bpm: 82,
    beatsPerMeasure: 4,
    totalBeats: 16,
    description: 'Wunderschöne, dramatische Melodie in a-Moll mit klarer Begleitung.',
    pianoNotes: p([
      { midi: 76, startBeat: 0, durationBeats: 2, hand: 'right', finger: 5, chordLabel: 'Am' },
      { midi: 69, startBeat: 2, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 71, startBeat: 2.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 72, startBeat: 3, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 74, startBeat: 3.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 45, startBeat: 0, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 2, durationBeats: 2, hand: 'left', finger: 1 },

      { midi: 76, startBeat: 4, durationBeats: 1.5, hand: 'right', finger: 5, chordLabel: 'Dm/A' },
      { midi: 72, startBeat: 5.5, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 76, startBeat: 6, durationBeats: 2, hand: 'right', finger: 5 },
      { midi: 45, startBeat: 4, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 53, startBeat: 6, durationBeats: 2, hand: 'left', finger: 1 },

      { midi: 76, startBeat: 8, durationBeats: 1.5, hand: 'right', finger: 5, chordLabel: 'Am' },
      { midi: 69, startBeat: 9.5, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 72, startBeat: 10, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'F' },
      { midi: 69, startBeat: 11, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 65, startBeat: 11.5, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 45, startBeat: 8, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 41, startBeat: 10, durationBeats: 2, hand: 'left', finger: 5 },

      { midi: 72, startBeat: 12, durationBeats: 2, hand: 'right', finger: 4, chordLabel: 'E7' },
      { midi: 69, startBeat: 14, durationBeats: 2, hand: 'right', finger: 2, chordLabel: 'Am' },
      { midi: 40, startBeat: 12, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 45, startBeat: 14, durationBeats: 2, hand: 'left', finger: 4 },
    ]),
  },
  {
    id: 'piano-bella-ciao',
    title: 'Bella Ciao',
    subtitle: 'Weltbekannte Melodie · Mitreißend & Leicht',
    category: 'playalong',
    instrument: 'piano',
    bpm: 108,
    beatsPerMeasure: 4,
    totalBeats: 16,
    description: 'Bekannter Ohrwurm in a-Moll mit rhythmischem Marsch-Puls in der linken Hand.',
    pianoNotes: p([
      // Takt 1
      { midi: 64, startBeat: 0, durationBeats: 0.5, hand: 'right', finger: 1, chordLabel: 'Am' },
      { midi: 69, startBeat: 0.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 71, startBeat: 1, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 72, startBeat: 1.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 69, startBeat: 2, durationBeats: 2, hand: 'right', finger: 2 },
      { midi: 45, startBeat: 0, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 2, durationBeats: 2, hand: 'left', finger: 1 },
      // Takt 2
      { midi: 64, startBeat: 4, durationBeats: 0.5, hand: 'right', finger: 1, chordLabel: 'Am' },
      { midi: 69, startBeat: 4.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 71, startBeat: 5, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 72, startBeat: 5.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 69, startBeat: 6, durationBeats: 2, hand: 'right', finger: 2 },
      { midi: 45, startBeat: 4, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 6, durationBeats: 2, hand: 'left', finger: 1 },
      // Takt 3
      { midi: 64, startBeat: 8, durationBeats: 0.5, hand: 'right', finger: 1, chordLabel: 'Am' },
      { midi: 69, startBeat: 8.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 71, startBeat: 9, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 72, startBeat: 9.5, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 71, startBeat: 10.5, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 69, startBeat: 11, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 72, startBeat: 11.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 45, startBeat: 8, durationBeats: 4, hand: 'left', finger: 5 },
      // Takt 4
      { midi: 71, startBeat: 12, durationBeats: 0.5, hand: 'right', finger: 3, chordLabel: 'E7' },
      { midi: 69, startBeat: 12.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 76, startBeat: 13, durationBeats: 1, hand: 'right', finger: 5, chordLabel: 'Am' },
      { midi: 76, startBeat: 14, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 76, startBeat: 15, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 40, startBeat: 12, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 45, startBeat: 13, durationBeats: 3, hand: 'left', finger: 3 },
    ]),
  },
  {
    id: 'piano-clair-de-lune',
    title: 'Clair de Lune (Easy C-Dur)',
    subtitle: 'Claude Debussy · Verträumt & Ruhig',
    category: 'classic',
    instrument: 'piano',
    bpm: 68,
    beatsPerMeasure: 3,
    totalBeats: 18,
    description: 'Debussys berühmtes Hauptthema von Des-Dur nach C-Dur übertragen – wunderbar entspannt zu üben.',
    pianoNotes: p([
      { midi: 48, startBeat: 0, durationBeats: 3, hand: 'left', finger: 5, chordLabel: 'C' },
      { midi: 55, startBeat: 0, durationBeats: 3, hand: 'left', finger: 1 },
      { midi: 76, startBeat: 0.5, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 74, startBeat: 1.5, durationBeats: 1.5, hand: 'right', finger: 4 },

      { midi: 41, startBeat: 3, durationBeats: 3, hand: 'left', finger: 5, chordLabel: 'Fmaj7' },
      { midi: 48, startBeat: 3, durationBeats: 3, hand: 'left', finger: 2 },
      { midi: 72, startBeat: 3, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 74, startBeat: 3.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 76, startBeat: 4, durationBeats: 2, hand: 'right', finger: 5 },

      { midi: 50, startBeat: 6, durationBeats: 3, hand: 'left', finger: 4, chordLabel: 'Dm' },
      { midi: 74, startBeat: 6, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 72, startBeat: 6.5, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 74, startBeat: 7, durationBeats: 2, hand: 'right', finger: 4 },

      { midi: 40, startBeat: 9, durationBeats: 3, hand: 'left', finger: 5, chordLabel: 'Em' },
      { midi: 72, startBeat: 9, durationBeats: 1.5, hand: 'right', finger: 4 },
      { midi: 71, startBeat: 10.5, durationBeats: 1.5, hand: 'right', finger: 3 },

      { midi: 45, startBeat: 12, durationBeats: 3, hand: 'left', finger: 3, chordLabel: 'Am' },
      { midi: 69, startBeat: 12, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 71, startBeat: 12.5, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 72, startBeat: 13, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 67, startBeat: 14, durationBeats: 1, hand: 'right', finger: 1 },

      { midi: 43, startBeat: 15, durationBeats: 3, hand: 'left', finger: 4, chordLabel: 'G' },
      { midi: 69, startBeat: 15, durationBeats: 1.5, hand: 'right', finger: 3 },
      { midi: 67, startBeat: 16.5, durationBeats: 1.5, hand: 'right', finger: 2 },
    ]),
  },
  {
    id: 'piano-gymnopedie',
    title: 'Gymnopédie Nr. 1 (Easy Piano)',
    subtitle: 'Erik Satie · Meditativ & Minimalistisch',
    category: 'classic',
    instrument: 'piano',
    bpm: 70,
    beatsPerMeasure: 3,
    totalBeats: 18,
    description: 'Ruhiger 3/4-Puls ohne Hektik – ideal für entspanntes Spielen am Abend.',
    pianoNotes: p([
      // Intro / Theme (Gmaj7 - Dmaj7 simplified to Fmaj7 - Cmaj7 Easy Key!)
      { midi: 41, startBeat: 0, durationBeats: 3, hand: 'left', finger: 5, chordLabel: 'Fmaj7' },
      { midi: 57, startBeat: 1, durationBeats: 2, hand: 'left', finger: 1 },
      { midi: 48, startBeat: 3, durationBeats: 3, hand: 'left', finger: 3, chordLabel: 'Cmaj7' },
      { midi: 55, startBeat: 4, durationBeats: 2, hand: 'left', finger: 1 },

      { midi: 41, startBeat: 6, durationBeats: 3, hand: 'left', finger: 5, chordLabel: 'Fmaj7' },
      { midi: 76, startBeat: 7, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 79, startBeat: 8, durationBeats: 1, hand: 'right', finger: 5 },

      { midi: 48, startBeat: 9, durationBeats: 3, hand: 'left', finger: 3, chordLabel: 'Cmaj7' },
      { midi: 77, startBeat: 9, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 76, startBeat: 10, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 72, startBeat: 11, durationBeats: 1, hand: 'right', finger: 2 },

      { midi: 41, startBeat: 12, durationBeats: 3, hand: 'left', finger: 5, chordLabel: 'Dm7' },
      { midi: 71, startBeat: 12, durationBeats: 1, hand: 'right', finger: 1 },
      { midi: 72, startBeat: 13, durationBeats: 1, hand: 'right', finger: 2 },
      { midi: 74, startBeat: 14, durationBeats: 1, hand: 'right', finger: 3 },

      { midi: 45, startBeat: 15, durationBeats: 3, hand: 'left', finger: 4, chordLabel: 'Am' },
      { midi: 69, startBeat: 15, durationBeats: 3, hand: 'right', finger: 1 },
    ]),
  },
  {
    id: 'piano-bach-prelude-c',
    title: 'Präludium in C-Dur (BWV 846)',
    subtitle: 'Johann Sebastian Bach · Wohltemperiertes Klavier',
    category: 'classic',
    instrument: 'piano',
    bpm: 78,
    beatsPerMeasure: 4,
    totalBeats: 16,
    description: 'Bachs berühmtestes Arpeggio-Stück – fließt natürlich von der linken in die rechte Hand.',
    pianoNotes: p([
      // Takt 1: C-Dur
      { midi: 48, startBeat: 0, durationBeats: 4, hand: 'left', finger: 5, chordLabel: 'C' },
      { midi: 52, startBeat: 0.5, durationBeats: 3.5, hand: 'left', finger: 3 },
      { midi: 55, startBeat: 1, durationBeats: 1, hand: 'right', finger: 1 },
      { midi: 60, startBeat: 1.5, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 64, startBeat: 2, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 55, startBeat: 2.5, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 60, startBeat: 3, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 64, startBeat: 3.5, durationBeats: 0.5, hand: 'right', finger: 5 },
      // Takt 2: Dm7/C
      { midi: 48, startBeat: 4, durationBeats: 4, hand: 'left', finger: 5, chordLabel: 'Dm7/C' },
      { midi: 50, startBeat: 4.5, durationBeats: 3.5, hand: 'left', finger: 4 },
      { midi: 57, startBeat: 5, durationBeats: 1, hand: 'right', finger: 1 },
      { midi: 62, startBeat: 5.5, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 65, startBeat: 6, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 57, startBeat: 6.5, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 62, startBeat: 7, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 65, startBeat: 7.5, durationBeats: 0.5, hand: 'right', finger: 5 },
      // Takt 3: G7/B
      { midi: 47, startBeat: 8, durationBeats: 4, hand: 'left', finger: 5, chordLabel: 'G7/B' },
      { midi: 50, startBeat: 8.5, durationBeats: 3.5, hand: 'left', finger: 4 },
      { midi: 55, startBeat: 9, durationBeats: 1, hand: 'right', finger: 1 },
      { midi: 62, startBeat: 9.5, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 65, startBeat: 10, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 55, startBeat: 10.5, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 62, startBeat: 11, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 65, startBeat: 11.5, durationBeats: 0.5, hand: 'right', finger: 5 },
      // Takt 4: C-Dur
      { midi: 48, startBeat: 12, durationBeats: 4, hand: 'left', finger: 5, chordLabel: 'C' },
      { midi: 52, startBeat: 12.5, durationBeats: 3.5, hand: 'left', finger: 3 },
      { midi: 55, startBeat: 13, durationBeats: 1, hand: 'right', finger: 1 },
      { midi: 60, startBeat: 13.5, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 64, startBeat: 14, durationBeats: 2, hand: 'right', finger: 5 },
    ]),
  },
  {
    id: 'piano-turkish-march',
    title: 'Türkischer Marsch (Alla Turca)',
    subtitle: 'Wolfgang Amadeus Mozart · Virtuoser Klassiker (Easy)',
    category: 'classic',
    instrument: 'piano',
    bpm: 94,
    beatsPerMeasure: 4,
    totalBeats: 16,
    description: 'Mozarts berühmtes Rondo in einer griffigen, einsteigerfreundlichen Fassung.',
    pianoNotes: p([
      { midi: 71, startBeat: 0, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 69, startBeat: 0.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 68, startBeat: 1, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 69, startBeat: 1.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 72, startBeat: 2, durationBeats: 2, hand: 'right', finger: 3, chordLabel: 'Am' },
      { midi: 45, startBeat: 2, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 3, durationBeats: 1, hand: 'left', finger: 1 },

      { midi: 74, startBeat: 4, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 72, startBeat: 4.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 71, startBeat: 5, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 72, startBeat: 5.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 76, startBeat: 6, durationBeats: 2, hand: 'right', finger: 4, chordLabel: 'Am' },
      { midi: 45, startBeat: 6, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 52, startBeat: 7, durationBeats: 1, hand: 'left', finger: 1 },

      { midi: 77, startBeat: 8, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 76, startBeat: 8.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 75, startBeat: 9, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 76, startBeat: 9.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 83, startBeat: 10, durationBeats: 0.5, hand: 'right', finger: 5 },
      { midi: 81, startBeat: 10.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 80, startBeat: 11, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 81, startBeat: 11.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 45, startBeat: 10, durationBeats: 2, hand: 'left', finger: 5 },

      { midi: 84, startBeat: 12, durationBeats: 1, hand: 'right', finger: 5, chordLabel: 'Am' },
      { midi: 81, startBeat: 13, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'E7' },
      { midi: 84, startBeat: 14, durationBeats: 2, hand: 'right', finger: 5, chordLabel: 'Am' },
      { midi: 45, startBeat: 12, durationBeats: 1, hand: 'left', finger: 4 },
      { midi: 40, startBeat: 13, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 45, startBeat: 14, durationBeats: 2, hand: 'left', finger: 4 },
    ]),
  },
  {
    id: 'piano-entertainer',
    title: 'The Entertainer',
    subtitle: 'Scott Joplin · Ragtime-Klassiker (Easy)',
    category: 'classic',
    instrument: 'piano',
    bpm: 88,
    beatsPerMeasure: 4,
    totalBeats: 16,
    description: 'Fröhlicher Ragtime-Schwung in C-Dur – trainiert synkopierte Rhythmen spielerisch.',
    pianoNotes: p([
      { midi: 62, startBeat: 0, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 63, startBeat: 0.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 64, startBeat: 1, durationBeats: 0.5, hand: 'right', finger: 1, chordLabel: 'C' },
      { midi: 72, startBeat: 1.5, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 64, startBeat: 2.5, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 72, startBeat: 3, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 48, startBeat: 1, durationBeats: 3, hand: 'left', finger: 5 },

      { midi: 64, startBeat: 4, durationBeats: 0.5, hand: 'right', finger: 1, chordLabel: 'F' },
      { midi: 72, startBeat: 4.5, durationBeats: 2, hand: 'right', finger: 5 },
      { midi: 72, startBeat: 6.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 74, startBeat: 7, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 75, startBeat: 7.5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 41, startBeat: 4, durationBeats: 4, hand: 'left', finger: 5 },

      { midi: 76, startBeat: 8, durationBeats: 0.5, hand: 'right', finger: 5, chordLabel: 'C' },
      { midi: 72, startBeat: 8.5, durationBeats: 0.5, hand: 'right', finger: 3 },
      { midi: 74, startBeat: 9, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 76, startBeat: 9.5, durationBeats: 1, hand: 'right', finger: 5 },
      { midi: 71, startBeat: 10.5, durationBeats: 0.5, hand: 'right', finger: 2, chordLabel: 'G7' },
      { midi: 74, startBeat: 11, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 48, startBeat: 8, durationBeats: 2, hand: 'left', finger: 5 },
      { midi: 43, startBeat: 10, durationBeats: 2, hand: 'left', finger: 5 },

      { midi: 72, startBeat: 12, durationBeats: 4, hand: 'right', finger: 3, chordLabel: 'C' },
      { midi: 48, startBeat: 12, durationBeats: 4, hand: 'left', finger: 5 },
      { midi: 55, startBeat: 14, durationBeats: 2, hand: 'left', finger: 1 },
    ]),
  },
  {
    id: 'piano-greensleeves',
    title: 'Greensleeves',
    subtitle: 'Traditionell · Englische Ballade (3/4)',
    category: 'classic',
    instrument: 'piano',
    bpm: 84,
    beatsPerMeasure: 3,
    totalBeats: 24,
    description: 'Zeitlose Melodie im sanften 3/4-Walzertakt.',
    pianoNotes: p([
      { midi: 69, startBeat: 0, durationBeats: 1, hand: 'right', finger: 1, chordLabel: 'Am' },
      { midi: 72, startBeat: 1, durationBeats: 2, hand: 'right', finger: 2 },
      { midi: 45, startBeat: 0, durationBeats: 3, hand: 'left', finger: 5 },

      { midi: 74, startBeat: 3, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'C' },
      { midi: 76, startBeat: 4, durationBeats: 1.5, hand: 'right', finger: 4 },
      { midi: 77, startBeat: 5.5, durationBeats: 0.5, hand: 'right', finger: 5 },
      { midi: 48, startBeat: 3, durationBeats: 3, hand: 'left', finger: 4 },

      { midi: 76, startBeat: 6, durationBeats: 1, hand: 'right', finger: 4, chordLabel: 'G' },
      { midi: 74, startBeat: 7, durationBeats: 2, hand: 'right', finger: 3 },
      { midi: 43, startBeat: 6, durationBeats: 3, hand: 'left', finger: 5 },

      { midi: 71, startBeat: 9, durationBeats: 1, hand: 'right', finger: 2 },
      { midi: 67, startBeat: 10, durationBeats: 1.5, hand: 'right', finger: 1 },
      { midi: 69, startBeat: 11.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 43, startBeat: 9, durationBeats: 3, hand: 'left', finger: 5 },

      { midi: 71, startBeat: 12, durationBeats: 1, hand: 'right', finger: 3, chordLabel: 'Am' },
      { midi: 72, startBeat: 13, durationBeats: 2, hand: 'right', finger: 4 },
      { midi: 45, startBeat: 12, durationBeats: 3, hand: 'left', finger: 4 },

      { midi: 69, startBeat: 15, durationBeats: 1, hand: 'right', finger: 2 },
      { midi: 69, startBeat: 16, durationBeats: 1.5, hand: 'right', finger: 2 },
      { midi: 68, startBeat: 17.5, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 45, startBeat: 15, durationBeats: 3, hand: 'left', finger: 4 },

      { midi: 69, startBeat: 18, durationBeats: 1, hand: 'right', finger: 2, chordLabel: 'E7' },
      { midi: 71, startBeat: 19, durationBeats: 2, hand: 'right', finger: 3 },
      { midi: 40, startBeat: 18, durationBeats: 3, hand: 'left', finger: 5 },

      { midi: 68, startBeat: 21, durationBeats: 1, hand: 'right', finger: 2 },
      { midi: 64, startBeat: 22, durationBeats: 2, hand: 'right', finger: 1 },
      { midi: 40, startBeat: 21, durationBeats: 3, hand: 'left', finger: 5 },
    ]),
  },
  {
    id: 'piano-rising-sun',
    title: 'House of the Rising Sun',
    subtitle: 'Folk- & Rock-Ballade · Easy Arpeggio',
    category: 'playalong',
    instrument: 'piano',
    bpm: 80,
    beatsPerMeasure: 3,
    totalBeats: 18,
    description: 'Legendäre Akkordfolge (Am – C – D – F – Am – E7) mit kraftvoller Melodie.',
    pianoNotes: p([
      { midi: 45, startBeat: 0, durationBeats: 3, hand: 'left', finger: 5, chordLabel: 'Am' },
      { midi: 69, startBeat: 0, durationBeats: 2, hand: 'right', finger: 1 },
      { midi: 69, startBeat: 2, durationBeats: 1, hand: 'right', finger: 1 },

      { midi: 48, startBeat: 3, durationBeats: 3, hand: 'left', finger: 4, chordLabel: 'C' },
      { midi: 72, startBeat: 3, durationBeats: 2, hand: 'right', finger: 2 },
      { midi: 74, startBeat: 5, durationBeats: 1, hand: 'right', finger: 3 },

      { midi: 50, startBeat: 6, durationBeats: 3, hand: 'left', finger: 3, chordLabel: 'D' },
      { midi: 76, startBeat: 6, durationBeats: 2, hand: 'right', finger: 4 },
      { midi: 79, startBeat: 8, durationBeats: 1, hand: 'right', finger: 5 },

      { midi: 41, startBeat: 9, durationBeats: 3, hand: 'left', finger: 5, chordLabel: 'F' },
      { midi: 76, startBeat: 9, durationBeats: 2, hand: 'right', finger: 4 },
      { midi: 72, startBeat: 11, durationBeats: 1, hand: 'right', finger: 2 },

      { midi: 45, startBeat: 12, durationBeats: 3, hand: 'left', finger: 4, chordLabel: 'Am' },
      { midi: 69, startBeat: 12, durationBeats: 3, hand: 'right', finger: 1 },

      { midi: 40, startBeat: 15, durationBeats: 3, hand: 'left', finger: 5, chordLabel: 'E7' },
      { midi: 76, startBeat: 15, durationBeats: 2, hand: 'right', finger: 5 },
      { midi: 71, startBeat: 17, durationBeats: 1, hand: 'right', finger: 2 },
    ]),
  },
  {
    id: 'piano-amazing-grace',
    title: 'Amazing Grace',
    subtitle: 'Traditionell · Soul & Gospel Easy Piano',
    category: 'playalong',
    instrument: 'piano',
    bpm: 74,
    beatsPerMeasure: 3,
    totalBeats: 24,
    description: 'Ruhige, ausdrucksstarke Melodie in C-Dur – nur 5 Töne der Pentatonik!',
    pianoNotes: p([
      { midi: 67, startBeat: 2, durationBeats: 1, hand: 'right', finger: 1 },

      { midi: 72, startBeat: 3, durationBeats: 2, hand: 'right', finger: 2, chordLabel: 'C' },
      { midi: 76, startBeat: 5, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 72, startBeat: 5.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 48, startBeat: 3, durationBeats: 3, hand: 'left', finger: 5 },

      { midi: 76, startBeat: 6, durationBeats: 2, hand: 'right', finger: 4, chordLabel: 'C7' },
      { midi: 74, startBeat: 8, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 48, startBeat: 6, durationBeats: 3, hand: 'left', finger: 5 },

      { midi: 72, startBeat: 9, durationBeats: 2, hand: 'right', finger: 2, chordLabel: 'F' },
      { midi: 69, startBeat: 11, durationBeats: 1, hand: 'right', finger: 1 },
      { midi: 41, startBeat: 9, durationBeats: 3, hand: 'left', finger: 5 },

      { midi: 67, startBeat: 12, durationBeats: 2, hand: 'right', finger: 1, chordLabel: 'C' },
      { midi: 67, startBeat: 14, durationBeats: 1, hand: 'right', finger: 1 },
      { midi: 48, startBeat: 12, durationBeats: 3, hand: 'left', finger: 5 },

      { midi: 72, startBeat: 15, durationBeats: 2, hand: 'right', finger: 2, chordLabel: 'Am' },
      { midi: 76, startBeat: 17, durationBeats: 0.5, hand: 'right', finger: 4 },
      { midi: 72, startBeat: 17.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 45, startBeat: 15, durationBeats: 3, hand: 'left', finger: 4 },

      { midi: 76, startBeat: 18, durationBeats: 2, hand: 'right', finger: 4, chordLabel: 'G' },
      { midi: 74, startBeat: 20, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 43, startBeat: 18, durationBeats: 3, hand: 'left', finger: 5 },

      { midi: 79, startBeat: 21, durationBeats: 3, hand: 'right', finger: 5, chordLabel: 'C' },
      { midi: 48, startBeat: 21, durationBeats: 3, hand: 'left', finger: 4 },
    ]),
  },
  {
    id: 'piano-nocturne-easy',
    title: 'Nocturne Op. 9 Nr. 2 (Easy C-Dur)',
    subtitle: 'Frédéric Chopin · Romantische Klaviermusik',
    category: 'classic',
    instrument: 'piano',
    bpm: 66,
    beatsPerMeasure: 3,
    totalBeats: 12,
    description: 'Chopins berühmtes Nachtstück nach C-Dur übertragen – ohne Es-Dur-Vorzeichen leicht spielbar.',
    pianoNotes: p([
      { midi: 67, startBeat: 0, durationBeats: 0.5, hand: 'right', finger: 1, chordLabel: 'C' },
      { midi: 76, startBeat: 0.5, durationBeats: 2.5, hand: 'right', finger: 5 },
      { midi: 48, startBeat: 0, durationBeats: 1, hand: 'left', finger: 5 },
      { midi: 55, startBeat: 1, durationBeats: 2, hand: 'left', finger: 1 },

      { midi: 74, startBeat: 3, durationBeats: 0.5, hand: 'right', finger: 4, chordLabel: 'Dm' },
      { midi: 76, startBeat: 3.5, durationBeats: 0.5, hand: 'right', finger: 5 },
      { midi: 74, startBeat: 4, durationBeats: 1, hand: 'right', finger: 4 },
      { midi: 72, startBeat: 5, durationBeats: 1, hand: 'right', finger: 3 },
      { midi: 50, startBeat: 3, durationBeats: 3, hand: 'left', finger: 4 },

      { midi: 67, startBeat: 6, durationBeats: 0.5, hand: 'right', finger: 1, chordLabel: 'G7' },
      { midi: 72, startBeat: 6.5, durationBeats: 2, hand: 'right', finger: 4 },
      { midi: 67, startBeat: 8.5, durationBeats: 0.5, hand: 'right', finger: 1 },
      { midi: 43, startBeat: 6, durationBeats: 3, hand: 'left', finger: 5 },

      { midi: 71, startBeat: 9, durationBeats: 0.5, hand: 'right', finger: 3, chordLabel: 'C' },
      { midi: 69, startBeat: 9.5, durationBeats: 0.5, hand: 'right', finger: 2 },
      { midi: 67, startBeat: 10, durationBeats: 2, hand: 'right', finger: 1 },
      { midi: 48, startBeat: 9, durationBeats: 3, hand: 'left', finger: 4 },
    ]),
  },
];
