import type { Exercise, PianoNoteEvent } from '../types/music';
import { midiToNoteName } from '../types/music';

const NOTE_BASE: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
  H: 11, // German 'H' = B natural!
};

const DIATONIC_SEMITONES = [0, 2, 4, 5, 7, 9, 11]; // C, D, E, F, G, A, B
const SHARP_ORDER_DIATONIC = [3, 0, 4, 1, 5, 2, 6]; // F, C, G, D, A, E, B
const FLAT_ORDER_DIATONIC = [6, 2, 5, 1, 4, 0, 3]; // B, E, A, D, G, C, F

export type ScanClefMode = 'auto' | 'grand' | 'treble' | 'bass';

export interface OmrDetectedNote {
  id: string;
  systemIdx: number;
  staffRole: 'treble' | 'bass';
  hand: 'right' | 'left';
  xNorm: number; // 0..1 relative to image width
  yNorm: number; // 0..1 relative to image height
  diatonicStepFromC4: number; // Before key signature / local accidental
  localAlter: -1 | 0 | 1 | null; // Explicit sharp/flat/natural detected before notehead
  midi: number;
  startBeat: number;
  durationBeats: number;
  measureIdx: number;
  hollow: boolean;
}

export interface OmrSystemOverlay {
  systemIdx: number;
  topNorm: number;
  bottomNorm: number;
  leftNorm: number;
  rightNorm: number;
  musicStartNorm: number;
  isGrandStaff: boolean;
  barlineNorms: number[];
}

export interface SheetScanResult {
  previewDataUrl: string;
  imageWidth: number;
  imageHeight: number;
  staffCount: number;
  systemCount: number;
  isGrandStaff: boolean;
  detectedKeyFifths: number;
  detectedBeatsPerMeasure: number;
  systems: OmrSystemOverlay[];
  detectedNotes: OmrDetectedNote[];
  detectedNotesText: string;
  pdfPageCount?: number;
  currentPdfPage?: number;
}

/**
 * Computes MIDI pitch from a diatonic step relative to Middle C (C4 = 0)
 * applying the active key signature (fifths: -7..+7) and optional local accidental.
 */
export function computeMidiFromDiatonicStep(
  stepFromC4: number,
  keyFifths: number,
  localAlter: -1 | 0 | 1 | null = null,
): number {
  const octave = 4 + Math.floor(stepFromC4 / 7);
  const diatonicIdx = ((stepFromC4 % 7) + 7) % 7;
  let alter = 0;

  if (localAlter !== null) {
    alter = localAlter;
  } else if (keyFifths > 0) {
    for (let i = 0; i < Math.min(7, keyFifths); i++) {
      if (SHARP_ORDER_DIATONIC[i] === diatonicIdx) {
        alter = 1;
        break;
      }
    }
  } else if (keyFifths < 0) {
    for (let i = 0; i < Math.min(7, -keyFifths); i++) {
      if (FLAT_ORDER_DIATONIC[i] === diatonicIdx) {
        alter = -1;
        break;
      }
    }
  }

  const midi = (octave + 1) * 12 + DIATONIC_SEMITONES[diatonicIdx] + alter;
  return Math.max(21, Math.min(108, midi));
}

/**
 * Converts OMR-detected notes (with optional key signature override & custom start index)
 * into both a full polyphonic two-hand Exercise AND a readable summary string.
 */
export function buildExerciseFromOmrNotes(
  title: string,
  omrNotes: OmrDetectedNote[],
  options: {
    keyFifths: number;
    beatsPerMeasure: number;
    bpm?: number;
    startNoteId?: string | null;
  },
): { exercise: Exercise; summaryText: string } {
  const { keyFifths, beatsPerMeasure, bpm = 86, startNoteId } = options;
  if (omrNotes.length === 0) {
    throw new Error('Keine Noten im ausgewählten Bereich gefunden.');
  }

  let startBeatOffset = 0;
  if (startNoteId) {
    const startTarget = omrNotes.find((n) => n.id === startNoteId);
    if (startTarget) {
      startBeatOffset = startTarget.startBeat;
    }
  }

  const active = omrNotes.filter((n) => n.startBeat >= startBeatOffset - 0.02);
  if (active.length === 0) {
    throw new Error('Keine Noten nach dem gewählten Startpunkt vorhanden.');
  }

  const pianoNotes: PianoNoteEvent[] = active.map((n, idx) => {
    const midi = computeMidiFromDiatonicStep(n.diatonicStepFromC4, keyFifths, n.localAlter);
    return {
      id: `omr_pn_${idx}`,
      midi,
      startBeat: Number(Math.max(0, n.startBeat - startBeatOffset).toFixed(3)),
      durationBeats: n.durationBeats,
      hand: n.hand,
    };
  });

  pianoNotes.sort((a, b) => a.startBeat - b.startBeat || b.midi - a.midi);

  let maxBeat = beatsPerMeasure;
  for (const n of pianoNotes) {
    if (n.startBeat + n.durationBeats > maxBeat) {
      maxBeat = n.startBeat + n.durationBeats;
    }
  }
  const totalBeats = Math.max(beatsPerMeasure, Math.ceil((maxBeat - 0.02) / beatsPerMeasure) * beatsPerMeasure);
  const measuresCount = Math.max(1, Math.round(totalBeats / beatsPerMeasure));
  const preferFlats = keyFifths < 0;

  // Build readable summary text (grouping measures with '|')
  const rhNotes = pianoNotes.filter((n) => n.hand === 'right');
  const displaySource = rhNotes.length > 0 ? rhNotes : pianoNotes;
  const tokens: string[] = [];
  let lastMeas = 0;
  for (const n of displaySource.slice(0, 96)) {
    const m = Math.floor((n.startBeat + 0.02) / beatsPerMeasure);
    if (m > lastMeas) {
      tokens.push('|');
      lastMeas = m;
    }
    const name = midiToNoteName(n.midi, preferFlats).replace('♯', '#').replace('♭', 'b');
    const durSuffix = Math.abs(n.durationBeats - 1) > 0.05 ? `:${n.durationBeats}` : '';
    tokens.push(`${name}${durSuffix}`);
  }

  return {
    summaryText: tokens.join(' '),
    exercise: {
      id: `omr-scan-${Date.now()}`,
      title: title.trim() || 'Eingelesenes Notenblatt',
      subtitle: `Noten-Scan · ${measuresCount} Takte · ${pianoNotes.length} Noten`,
      category: 'imported',
      instrument: 'piano',
      bpm,
      beatsPerMeasure,
      totalBeats,
      measuresCount,
      keySignatureFifths: keyFifths,
      description:
        'Aus deinem Notenblatt-Screenshot/PDF erkannt (inklusive Violinschlüssel/Bassschlüssel & Taktstruktur).',
      pianoNotes,
    },
  };
}

/**
 * Parses quick human-readable note strings (German or English notation!), e.g.:
 * "E5 D#5 E5 D#5 E5 B4 | D5 C5 A4:2"
 * Also supports LH prefix "L:A2:3" and chords "C4+E4+G4:2".
 */
export function parseQuickNoteText(title: string, rawText: string, bpm = 88, beatsPerMeasure = 4): Exercise {
  const tokens = rawText
    .replace(/\|/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const pianoNotes: PianoNoteEvent[] = [];
  let cursorBeat = 0;

  for (const tok of tokens) {
    const restMatch = tok.match(/^(?:R|P|-)(?:[:/](\d+(?:\.\d+)?))?$/i);
    if (restMatch) {
      const dur = restMatch[1] ? Math.max(0.125, Number(restMatch[1])) : 1;
      cursorBeat += dur;
      continue;
    }

    // Optional explicit hand prefix R: or L:
    let explicitHand: 'right' | 'left' | null = null;
    let body = tok;
    if (/^[RL]:/i.test(body)) {
      explicitHand = body[0].toUpperCase() === 'L' ? 'left' : 'right';
      body = body.slice(2);
    }

    // Duration suffix at the end (e.g. C4+E4:2 or G4:1.5)
    let durationBeats = 1;
    const durMatch = body.match(/[:/](\d+(?:\.\d+)?)$/);
    if (durMatch) {
      durationBeats = Math.max(0.125, Number(durMatch[1]));
      body = body.slice(0, body.length - durMatch[0].length);
    }

    const chordParts = body.split('+').filter(Boolean);
    let addedInToken = 0;

    for (const part of chordParts) {
      const m = part.match(/^([A-Ha-h])([#♯b♭]?)(-?\d)?$/);
      if (!m) continue;

      const letter = m[1].toUpperCase();
      const acc = m[2];
      const octave = m[3] !== undefined ? Number(m[3]) : 4;

      let semi = NOTE_BASE[letter] ?? 0;
      if (acc === '#' || acc === '♯') semi += 1;
      if (acc === 'b' || acc === '♭') semi -= 1;

      const midi = Math.max(21, Math.min(108, (octave + 1) * 12 + semi));
      const hand: 'right' | 'left' = explicitHand ?? (midi >= 58 ? 'right' : 'left');

      pianoNotes.push({
        id: `txt_${pianoNotes.length}`,
        midi,
        startBeat: Number(cursorBeat.toFixed(3)),
        durationBeats,
        hand,
      });
      addedInToken++;
    }

    if (addedInToken > 0) {
      cursorBeat += durationBeats;
    }
  }

  if (pianoNotes.length === 0) {
    throw new Error('Keine gültigen Noten erkannt. Beispiel: E4 E4 F4 G4 | G4 F4 E4 D4');
  }

  const totalBeats = Math.max(beatsPerMeasure, Math.ceil((cursorBeat - 0.02) / beatsPerMeasure) * beatsPerMeasure);
  const measuresCount = Math.max(1, Math.round(totalBeats / beatsPerMeasure));

  return {
    id: `quick-notes-${Date.now()}`,
    title: title.trim() || 'Eigene Noten-Eingabe',
    subtitle: `Eingelesene Melodie · ${measuresCount} Takte · ${pianoNotes.length} Noten`,
    category: 'imported',
    instrument: 'piano',
    bpm,
    beatsPerMeasure,
    totalBeats,
    measuresCount,
    description: 'Aus deiner Noten-Eingabe erstellt – bereit zum Üben im Warte-Modus oder im Takt.',
    pianoNotes,
  };
}

/**
 * Generates a full-length 24-measure multi-section Easy-Piano arrangement (Intro, Strophe, Refrain, Steigerung, Finale)
 * when a user requests a modern song offline (respecting copyright by creating an original harmonic arrangement).
 */
export function generateCustomSongArrangement(
  songTitle: string,
  style: 'pop_ballad' | 'film_epic' | 'waltz_3_4' | 'classic_arpeggio',
): Exercise {
  const cleanTitle = songTitle.trim() || 'Wunsch-Stück';

  const CHORD_VOICINGS: Record<string, { bass: number; fifth: number; tones: number[]; label: string }> = {
    C: { bass: 48, fifth: 55, tones: [60, 64, 67, 72], label: 'C' },
    G: { bass: 43, fifth: 50, tones: [59, 62, 67, 74], label: 'G' },
    Am: { bass: 45, fifth: 52, tones: [60, 64, 69, 76], label: 'Am' },
    F: { bass: 41, fifth: 48, tones: [60, 65, 69, 77], label: 'F' },
    Dm: { bass: 50, fifth: 57, tones: [62, 65, 69, 74], label: 'Dm' },
    Em: { bass: 40, fifth: 47, tones: [59, 64, 67, 71], label: 'Em' },
    E7: { bass: 40, fifth: 47, tones: [59, 64, 68, 71], label: 'E7' },
  };

  // Full 24-measure song structure: Intro (4) + Strophe (8) + Refrain (8) + Finale (4) = 24 measures!
  const verseCycle =
    style === 'film_epic'
      ? ['Am', 'F', 'C', 'G', 'Am', 'F', 'Dm', 'E7']
      : style === 'waltz_3_4'
        ? ['Am', 'Dm', 'G', 'C', 'F', 'Dm', 'E7', 'Am']
        : style === 'classic_arpeggio'
          ? ['C', 'Am', 'F', 'G', 'Em', 'Am', 'Dm', 'G']
          : ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'];

  const chorusCycle =
    style === 'film_epic'
      ? ['F', 'G', 'Am', 'C', 'F', 'G', 'E7', 'Am']
      : style === 'waltz_3_4'
        ? ['C', 'G', 'Am', 'Em', 'F', 'C', 'E7', 'Am']
        : ['F', 'C', 'G', 'Am', 'F', 'C', 'Dm', 'G'];

  const introCycle = verseCycle.slice(0, 4);
  const outroCycle = style === 'film_epic' || style === 'waltz_3_4' ? ['Dm', 'F', 'E7', 'Am'] : ['F', 'G', 'Am', 'C'];

  const fullProgression = [...introCycle, ...verseCycle, ...chorusCycle, ...outroCycle];
  const beatsPerMeasure = style === 'waltz_3_4' ? 3 : 4;
  const bpm = style === 'film_epic' ? 84 : style === 'waltz_3_4' ? 90 : 84;
  const notes: PianoNoteEvent[] = [];

  fullProgression.forEach((chordKey, mIdx) => {
    const chord = CHORD_VOICINGS[chordKey];
    const b0 = mIdx * beatsPerMeasure;
    const isIntro = mIdx < 4;
    const isChorus = mIdx >= 12 && mIdx < 20;
    const isLastBar = mIdx === fullProgression.length - 1;
    const octShift = isChorus ? 12 : 0;

    // Left Hand Accompaniment (richer in Chorus, calm in Intro/Outro)
    if (isIntro || isLastBar) {
      notes.push({
        id: `gen_lh_${mIdx}_0`,
        midi: chord.bass,
        startBeat: b0,
        durationBeats: beatsPerMeasure,
        hand: 'left',
        finger: 5,
        chordLabel: chord.label,
      });
    } else if (beatsPerMeasure === 3) {
      notes.push(
        { id: `gen_lh_${mIdx}_0`, midi: chord.bass, startBeat: b0, durationBeats: 1, hand: 'left', chordLabel: chord.label },
        { id: `gen_lh_${mIdx}_1`, midi: chord.fifth, startBeat: b0 + 1, durationBeats: 2, hand: 'left' },
      );
    } else {
      notes.push(
        { id: `gen_lh_${mIdx}_0`, midi: chord.bass, startBeat: b0, durationBeats: 2, hand: 'left', chordLabel: chord.label },
        { id: `gen_lh_${mIdx}_1`, midi: chord.fifth, startBeat: b0 + 2, durationBeats: 2, hand: 'left' },
      );
    }

    // Right Hand Melodic Pattern
    if (isLastBar) {
      notes.push({
        id: `gen_rh_${mIdx}_end`,
        midi: chord.tones[3],
        startBeat: b0,
        durationBeats: beatsPerMeasure,
        hand: 'right',
        finger: 5,
      });
    } else if (beatsPerMeasure === 3) {
      notes.push(
        { id: `gen_rh_${mIdx}_1`, midi: chord.tones[2] + octShift, startBeat: b0, durationBeats: 1.5, hand: 'right', finger: 3 },
        { id: `gen_rh_${mIdx}_2`, midi: chord.tones[1] + octShift, startBeat: b0 + 1.5, durationBeats: 0.5, hand: 'right', finger: 2 },
        { id: `gen_rh_${mIdx}_3`, midi: chord.tones[3] + octShift, startBeat: b0 + 2, durationBeats: 1, hand: 'right', finger: 5 },
      );
    } else if (style === 'film_epic' || isChorus) {
      notes.push(
        { id: `gen_rh_${mIdx}_1`, midi: chord.tones[0] + octShift, startBeat: b0, durationBeats: 0.5, hand: 'right', finger: 1 },
        { id: `gen_rh_${mIdx}_2`, midi: chord.tones[1] + octShift, startBeat: b0 + 0.5, durationBeats: 0.5, hand: 'right', finger: 2 },
        { id: `gen_rh_${mIdx}_3`, midi: chord.tones[2] + octShift, startBeat: b0 + 1, durationBeats: 1, hand: 'right', finger: 3 },
        { id: `gen_rh_${mIdx}_4`, midi: chord.tones[3] + octShift, startBeat: b0 + 2, durationBeats: 1.5, hand: 'right', finger: 5 },
        { id: `gen_rh_${mIdx}_5`, midi: chord.tones[2] + octShift, startBeat: b0 + 3.5, durationBeats: 0.5, hand: 'right', finger: 3 },
      );
    } else {
      notes.push(
        { id: `gen_rh_${mIdx}_1`, midi: chord.tones[2], startBeat: b0, durationBeats: 1, hand: 'right', finger: 3 },
        { id: `gen_rh_${mIdx}_2`, midi: chord.tones[1], startBeat: b0 + 1, durationBeats: 1, hand: 'right', finger: 2 },
        { id: `gen_rh_${mIdx}_3`, midi: chord.tones[3], startBeat: b0 + 2, durationBeats: 1.5, hand: 'right', finger: 5 },
        { id: `gen_rh_${mIdx}_4`, midi: chord.tones[2], startBeat: b0 + 3.5, durationBeats: 0.5, hand: 'right', finger: 3 },
      );
    }
  });

  const measuresCount = fullProgression.length;
  return {
    id: `wish-${Date.now()}`,
    title: `${cleanTitle} (Easy-Piano Arrangement)`,
    composer: 'TaktWerk Wunsch-Arrangement',
    subtitle: `Vollständige Übungsfassung · ${measuresCount} Takte (Intro, Strophe, Refrain & Finale)`,
    era: 'Modern',
    difficultyLevel: 1,
    category: 'playalong',
    instrument: 'piano',
    bpm,
    beatsPerMeasure,
    totalBeats: measuresCount * beatsPerMeasure,
    measuresCount,
    durationLabel: '1:15 Min.',
    description: `Vollständiges 24-Takt-Übungsarrangement für „${cleanTitle}“ mit Intro, Strophe, Oktav-Refrain und Schluss.`,
    sections: [
      { label: 'Intro', startMeasure: 1, endMeasure: 4 },
      { label: 'Strophe', startMeasure: 5, endMeasure: 12 },
      { label: 'Refrain (Steigerung)', startMeasure: 13, endMeasure: 20 },
      { label: 'Ausklang', startMeasure: 21, endMeasure: 24 },
    ],
    pianoNotes: notes,
  };
}

/* =========================================================================
   PDF PAGE RENDERING ENGINE (pdf.js)
   ========================================================================= */

export async function renderPdfPageToDataUrl(
  file: File,
  pageNumber = 1,
): Promise<{ dataUrl: string; pageCount: number; currentPage: number }> {
  const [{ GlobalWorkerOptions, getDocument }, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  GlobalWorkerOptions.workerSrc = workerMod.default;

  const buffer = await file.arrayBuffer();
  const loadingTask = getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const safePage = Math.max(1, Math.min(pageCount, pageNumber));
  const page = await pdf.getPage(safePage);

  const baseViewport = page.getViewport({ scale: 1 });
  const targetScale = Math.min(3.0, Math.max(1.8, 1650 / Math.max(400, baseViewport.width)));
  const viewport = page.getViewport({ scale: targetScale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas konnte für die PDF-Vorschau nicht initialisiert werden.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, canvas, viewport }).promise;
  return {
    dataUrl: canvas.toDataURL('image/png'),
    pageCount,
    currentPage: safePage,
  };
}

/* =========================================================================
   PRECISION MULTI-STAGE CLIENT-SIDE OMR (OPTICAL MUSIC RECOGNITION)
   ========================================================================= */

interface DetectedStaff {
  lines: [number, number, number, number, number]; // y0 (top) .. y4 (bottom)
  spacing: number; // average distance between adjacent staff lines
  lineThickness: number;
  leftX: number;
  rightX: number;
}

interface StaffSystem {
  staves: { staff: DetectedStaff; role: 'treble' | 'bass' }[];
  isGrandStaff: boolean;
  leftX: number;
  rightX: number;
  musicStartX: number;
  detectedFifths: number;
  hasTimeSig: boolean;
  barlines: number[];
}

function buildIntegralImage(arr: Uint8Array | Float32Array, w: number, h: number): Float64Array {
  const sat = new Float64Array((w + 1) * (h + 1));
  const stride = w + 1;
  for (let y = 1; y <= h; y++) {
    let rowSum = 0;
    const srcRow = (y - 1) * w;
    const dstRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 1; x <= w; x++) {
      rowSum += arr[srcRow + (x - 1)];
      sat[dstRow + x] = sat[prevRow + x] + rowSum;
    }
  }
  return sat;
}

function rectSum(sat: Float64Array, w: number, x1: number, y1: number, x2: number, y2: number, h: number): number {
  const ax1 = Math.max(0, Math.min(w, Math.round(x1)));
  const ay1 = Math.max(0, Math.min(h, Math.round(y1)));
  const ax2 = Math.max(ax1, Math.min(w, Math.round(x2)));
  const ay2 = Math.max(ay1, Math.min(h, Math.round(y2)));
  if (ax2 <= ax1 || ay2 <= ay1) return 0;
  const stride = w + 1;
  return sat[ay2 * stride + ax2] - sat[ay1 * stride + ax2] - sat[ay2 * stride + ax1] + sat[ay1 * stride + ax1];
}

function rectDensity(sat: Float64Array, w: number, h: number, x1: number, y1: number, x2: number, y2: number): number {
  const ax1 = Math.max(0, Math.min(w, Math.round(x1)));
  const ay1 = Math.max(0, Math.min(h, Math.round(y1)));
  const ax2 = Math.max(ax1, Math.min(w, Math.round(x2)));
  const ay2 = Math.max(ay1, Math.min(h, Math.round(y2)));
  const area = (ax2 - ax1) * (ay2 - ay1);
  if (area <= 0) return 0;
  return rectSum(sat, w, ax1, ay1, ax2, ay2, h) / area;
}

/**
 * Multi-strip 5-line staff detector with minimum-variance tuple selection
 * (immune to extra beam lines, margins, and indented first systems).
 */
function detectStaves(bin: Uint8Array, sat: Float64Array, w: number, h: number): DetectedStaff[] {
  const numStrips = 10;
  const xStart = Math.round(w * 0.12);
  const xEnd = Math.round(w * 0.88);
  const stripW = Math.max(16, Math.floor((xEnd - xStart) / numStrips));

  const rowScore = new Float32Array(h);
  for (let y = 2; y < h - 2; y++) {
    let activeStrips = 0;
    let totalD = 0;
    for (let s = 0; s < numStrips; s++) {
      const sx1 = xStart + s * stripW;
      const d = rectDensity(sat, w, h, sx1, y, sx1 + stripW, y + 1);
      totalD += d;
      if (d > 0.52) activeStrips++;
    }
    if (activeStrips >= 4) {
      rowScore[y] = totalD / numStrips;
    }
  }

  // Extract thin horizontal peak rows
  const candidateYs: number[] = [];
  for (let y = 3; y < h - 3; y++) {
    if (rowScore[y] > 0.34 && rowScore[y] >= rowScore[y - 1] && rowScore[y] > rowScore[y + 1]) {
      // Refine center if line is 2-3px thick
      let weightedY = y * rowScore[y];
      let weightSum = rowScore[y];
      if (rowScore[y - 1] > rowScore[y] * 0.75) {
        weightedY += (y - 1) * rowScore[y - 1];
        weightSum += rowScore[y - 1];
      }
      if (rowScore[y + 1] > rowScore[y] * 0.75) {
        weightedY += (y + 1) * rowScore[y + 1];
        weightSum += rowScore[y + 1];
      }
      const center = weightedY / weightSum;
      if (candidateYs.length === 0 || center - candidateYs[candidateYs.length - 1] > 3.2) {
        candidateYs.push(center);
      } else if (rowScore[y] > rowScore[Math.round(candidateYs[candidateYs.length - 1])]) {
        candidateYs[candidateYs.length - 1] = center;
      }
    }
  }

  // Group candidate lines into lowest-variance 5-line staves
  const staves: DetectedStaff[] = [];
  let i = 0;
  while (i + 4 < candidateYs.length) {
    // Evaluate candidate 5-tuples starting near i (in case 1 stray line precedes a real staff)
    let bestOffset = -1;
    let bestVariance = Infinity;
    let bestAvg = 0;

    for (let off = 0; off <= 1 && i + off + 4 < candidateYs.length; off++) {
      const tuple = candidateYs.slice(i + off, i + off + 5);
      const d1 = tuple[1] - tuple[0];
      const d2 = tuple[2] - tuple[1];
      const d3 = tuple[3] - tuple[2];
      const d4 = tuple[4] - tuple[3];
      const avg = (d1 + d2 + d3 + d4) / 4;
      if (avg < 4.5 || avg > 52) continue;
      const maxDev = Math.max(Math.abs(d1 - avg), Math.abs(d2 - avg), Math.abs(d3 - avg), Math.abs(d4 - avg));
      if (maxDev > Math.max(2.2, avg * 0.26)) continue;
      const variance = ((d1 - avg) ** 2 + (d2 - avg) ** 2 + (d3 - avg) ** 2 + (d4 - avg) ** 2) / 4;
      if (variance < bestVariance) {
        bestVariance = variance;
        bestOffset = off;
        bestAvg = avg;
      }
    }

    if (bestOffset !== -1) {
      const lines = candidateYs.slice(i + bestOffset, i + bestOffset + 5) as [
        number,
        number,
        number,
        number,
        number,
      ];

      // Find exact horizontal span [leftX, rightX] where at least 4 of the 5 staff lines exist
      let leftX = Math.round(w * 0.04);
      let rightX = Math.round(w * 0.96);
      const winW = 10;

      for (let x = 2; x < w - winW - 2; x += 2) {
        let hitLines = 0;
        for (const ly of lines) {
          const rly = Math.round(ly);
          if (rectDensity(sat, w, h, x, rly - 1, x + winW, rly + 2) > 0.55) hitLines++;
        }
        if (hitLines >= 4) {
          leftX = x;
          break;
        }
      }

      for (let x = w - winW - 2; x > leftX + 20; x -= 2) {
        let hitLines = 0;
        for (const ly of lines) {
          const rly = Math.round(ly);
          if (rectDensity(sat, w, h, x, rly - 1, x + winW, rly + 2) > 0.55) hitLines++;
        }
        if (hitLines >= 4) {
          rightX = x + winW;
          break;
        }
      }

      // Measure median staff line thickness
      const thickSamples: number[] = [];
      for (let sx = Math.round(leftX + (rightX - leftX) * 0.25); sx < rightX - 20; sx += 25) {
        for (const ly of lines) {
          const rly = Math.round(ly);
          let t = 0;
          for (let dy = -3; dy <= 3; dy++) {
            const py = rly + dy;
            if (py >= 0 && py < h && bin[py * w + sx]) t++;
          }
          if (t >= 1 && t <= 5) thickSamples.push(t);
        }
      }
      thickSamples.sort((a, b) => a - b);
      const lineThickness = thickSamples.length > 0 ? thickSamples[Math.floor(thickSamples.length / 2)] : 2;

      staves.push({
        lines,
        spacing: bestAvg,
        lineThickness,
        leftX,
        rightX,
      });

      i += bestOffset + 5;
      // Skip any duplicate line right below y4 within 0.6 * spacing
      while (i < candidateYs.length && candidateYs[i] - lines[4] < bestAvg * 0.65) {
        i++;
      }
    } else {
      i += 1;
    }
  }

  return staves;
}

/**
 * Removes thin horizontal staff lines while keeping noteheads, stems, accidentals, and clefs completely intact.
 */
function removeStaffLines(bin: Uint8Array, w: number, h: number, staves: DetectedStaff[]): Uint8Array {
  const out = new Uint8Array(bin);

  for (const st of staves) {
    const maxEraseRun = Math.max(st.lineThickness + 2, Math.round(st.spacing * 0.36));
    const x0 = Math.max(0, st.leftX - 4);
    const x1 = Math.min(w - 1, st.rightX + 4);

    for (const ly of st.lines) {
      const rly = Math.round(ly);
      for (let x = x0; x <= x1; x++) {
        // Find dark pixel closest to rly within +-2px
        let seedY = -1;
        for (let dy = 0; dy <= 2; dy++) {
          if (rly - dy >= 0 && out[(rly - dy) * w + x]) {
            seedY = rly - dy;
            break;
          }
          if (rly + dy < h && out[(rly + dy) * w + x]) {
            seedY = rly + dy;
            break;
          }
        }
        if (seedY === -1) continue;

        let top = seedY;
        while (top > 0 && out[(top - 1) * w + x] && seedY - top < maxEraseRun + 3) top--;
        let bot = seedY;
        while (bot < h - 1 && out[(bot + 1) * w + x] && bot - seedY < maxEraseRun + 3) bot++;

        const runLen = bot - top + 1;
        if (runLen <= maxEraseRun) {
          for (let py = top; py <= bot; py++) {
            out[py * w + x] = 0;
          }
        }
      }
    }
  }

  return out;
}

interface HorizontalBlob {
  startX: number;
  endX: number;
  topY: number;
  botY: number;
  upperWidth: number;
  lowerWidth: number;
  pixelCount: number;
}

function extractStaffHeaderBlobs(
  noStaffBin: Uint8Array,
  w: number,
  h: number,
  staff: DetectedStaff,
  maxScanWidthSpaces = 15,
): HorizontalBlob[] {
  const S = staff.spacing;
  const y0 = staff.lines[0];
  const y2 = staff.lines[2];
  const y4 = staff.lines[4];

  const scanTop = Math.max(0, Math.round(y0 - 1.8 * S));
  const scanBot = Math.min(h - 1, Math.round(y4 + 1.8 * S));
  // Skip thin left system barline (~0.45 * S)
  const xStart = Math.min(w - 1, Math.round(staff.leftX + Math.max(3, 0.38 * S)));
  const xEnd = Math.min(w - 1, Math.round(staff.leftX + maxScanWidthSpaces * S));

  const colCount = new Int32Array(w);
  for (let x = xStart; x <= xEnd; x++) {
    let c = 0;
    for (let y = scanTop; y <= scanBot; y++) {
      if (noStaffBin[y * w + x]) c++;
    }
    colCount[x] = c;
  }

  const minColPixels = Math.max(2, Math.round(0.16 * S));
  const maxGapPx = Math.max(1, Math.round(0.18 * S));
  const blobs: HorizontalBlob[] = [];

  let x = xStart;
  while (x <= xEnd) {
    if (colCount[x] < minColPixels) {
      x++;
      continue;
    }
    const bStart = x;
    let bEnd = x;
    let gap = 0;
    x++;
    while (x <= xEnd) {
      if (colCount[x] >= minColPixels) {
        bEnd = x;
        gap = 0;
      } else {
        gap++;
        if (gap > maxGapPx) break;
      }
      x++;
    }

    if (bEnd - bStart + 1 >= Math.max(2, Math.round(0.32 * S))) {
      let topY = scanBot;
      let botY = scanTop;
      let upperMinX = bEnd;
      let upperMaxX = bStart;
      let lowerMinX = bEnd;
      let lowerMaxX = bStart;
      let pixels = 0;

      const upperY1 = Math.round(y0 + 0.15 * S);
      const upperY2 = Math.round(y2 - 0.15 * S);
      const lowerY1 = Math.round(y2 + 0.15 * S);
      const lowerY2 = Math.round(y4 - 0.15 * S);

      for (let bx = bStart; bx <= bEnd; bx++) {
        for (let by = scanTop; by <= scanBot; by++) {
          if (noStaffBin[by * w + bx]) {
            pixels++;
            if (by < topY) topY = by;
            if (by > botY) botY = by;
            if (by >= upperY1 && by <= upperY2) {
              if (bx < upperMinX) upperMinX = bx;
              if (bx > upperMaxX) upperMaxX = bx;
            }
            if (by >= lowerY1 && by <= lowerY2) {
              if (bx < lowerMinX) lowerMinX = bx;
              if (bx > lowerMaxX) lowerMaxX = bx;
            }
          }
        }
      }

      blobs.push({
        startX: bStart,
        endX: bEnd,
        topY,
        botY,
        upperWidth: upperMaxX >= upperMinX ? upperMaxX - upperMinX + 1 : 0,
        lowerWidth: lowerMaxX >= lowerMinX ? lowerMaxX - lowerMinX + 1 : 0,
        pixelCount: pixels,
      });
    }
  }

  return blobs;
}

function classifySingleStaffClef(noStaffBin: Uint8Array, w: number, h: number, staff: DetectedStaff): 'treble' | 'bass' {
  const blobs = extractStaffHeaderBlobs(noStaffBin, w, h, staff, 5.5);
  if (blobs.length === 0) return 'treble';
  const first = blobs[0];
  const S = staff.spacing;
  if (first.startX > staff.leftX + 3.2 * S) return 'treble';
  // Treble clef extends distinctly above y0 and below y4 (> 4.7 * S total height)
  const heightSpaces = (first.botY - first.topY) / S;
  const extendsAbove = staff.lines[0] - first.topY > 0.48 * S;
  const extendsBelow = first.botY - staff.lines[4] > 0.48 * S;
  if (heightSpaces >= 4.7 || (extendsAbove && extendsBelow)) {
    return 'treble';
  }
  if (heightSpaces >= 2.3 && heightSpaces <= 4.3 && !extendsBelow) {
    return 'bass';
  }
  return 'treble';
}

function isTimeSignatureBlob(blob: HorizontalBlob, staff: DetectedStaff): boolean {
  const S = staff.spacing;
  const widthS = (blob.endX - blob.startX + 1) / S;
  const heightS = (blob.botY - blob.topY + 1) / S;
  const midY = (blob.topY + blob.botY) / 2;
  const midDiffS = Math.abs(midY - staff.lines[2]) / S;

  // Time signatures (4/4, 3/4, 2/4, 6/8, C) span roughly [y0..y4] (2.4..4.5 spaces tall),
  // sit centered around the middle line y2, and have substantial width in BOTH halves (unlike a note+stem!)
  return (
    widthS >= 0.82 &&
    widthS <= 2.85 &&
    heightS >= 2.35 &&
    heightS <= 4.55 &&
    midDiffS <= 0.55 &&
    blob.upperWidth >= 0.72 * S &&
    blob.lowerWidth >= 0.72 * S
  );
}

/**
 * Pairs staves into Systems (Grand Staff Treble+Bass vs Single Staff) and locates the EXACT
 * start X of the musical notes (skipping Clef, Key Signature, and Time Signature accurately!).
 */
function buildSystemsAndHeaders(
  _bin: Uint8Array,
  sat: Float64Array,
  noStaffBin: Uint8Array,
  w: number,
  h: number,
  staves: DetectedStaff[],
  clefMode: ScanClefMode,
): { systems: StaffSystem[]; globalKeyFifths: number } {
  const rawSystems: { staves: { staff: DetectedStaff; role: 'treble' | 'bass' }[]; isGrandStaff: boolean }[] = [];

  if (clefMode === 'treble' || clefMode === 'bass') {
    for (const st of staves) {
      rawSystems.push({
        staves: [{ staff: st, role: clefMode }],
        isGrandStaff: false,
      });
    }
  } else if (clefMode === 'grand' && staves.length >= 2) {
    for (let i = 0; i < staves.length; i += 2) {
      if (i + 1 < staves.length) {
        rawSystems.push({
          staves: [
            { staff: staves[i], role: 'treble' },
            { staff: staves[i + 1], role: 'bass' },
          ],
          isGrandStaff: true,
        });
      } else {
        rawSystems.push({
          staves: [{ staff: staves[i], role: 'treble' }],
          isGrandStaff: false,
        });
      }
    }
  } else {
    // 'auto': Check left system connecting barline across inter-staff gap + clef geometry!
    let i = 0;
    while (i < staves.length) {
      if (i + 1 < staves.length) {
        const upper = staves[i];
        const lower = staves[i + 1];
        const S = (upper.spacing + lower.spacing) / 2;
        const gap = lower.lines[0] - upper.lines[4];
        const leftAligned = Math.abs(upper.leftX - lower.leftX) <= 2.6 * S;
        const reasonableGap = gap >= 1.5 * S && gap <= 11.5 * S;

        // Check for continuous vertical connecting barline across the gap at leftX
        let hasLeftConnector = false;
        if (leftAligned && reasonableGap) {
          const checkX0 = Math.max(0, Math.min(upper.leftX, lower.leftX) - 3);
          const checkX1 = Math.min(w - 1, Math.max(upper.leftX, lower.leftX) + Math.round(0.85 * S));
          const gapY1 = Math.round(upper.lines[4] + 2);
          const gapY2 = Math.round(lower.lines[0] - 2);
          if (gapY2 > gapY1 + 3) {
            for (let cx = checkX0; cx <= checkX1; cx++) {
              const colD = rectDensity(sat, w, h, cx, gapY1, cx + 2, gapY2);
              if (colD > 0.68) {
                hasLeftConnector = true;
                break;
              }
            }
          }
        }

        const upperClef = classifySingleStaffClef(noStaffBin, w, h, upper);
        const lowerClef = classifySingleStaffClef(noStaffBin, w, h, lower);
        const clefPairMatches = upperClef === 'treble' && lowerClef === 'bass';

        // Also check gap alternation when 4+ staves exist (intra-system gap < inter-system gap)
        let gapSmallerThanNext = false;
        if (i + 2 < staves.length) {
          const nextGap = staves[i + 2].lines[0] - lower.lines[4];
          if (gap < nextGap * 0.82) gapSmallerThanNext = true;
        } else if (staves.length === 2 && leftAligned && reasonableGap && clefPairMatches) {
          gapSmallerThanNext = true;
        }

        if ((hasLeftConnector || clefPairMatches || gapSmallerThanNext) && leftAligned && reasonableGap) {
          rawSystems.push({
            staves: [
              { staff: upper, role: 'treble' },
              { staff: lower, role: 'bass' },
            ],
            isGrandStaff: true,
          });
          i += 2;
          continue;
        }
      }

      const role = classifySingleStaffClef(noStaffBin, w, h, staves[i]);
      rawSystems.push({
        staves: [{ staff: staves[i], role }],
        isGrandStaff: false,
      });
      i += 1;
    }
  }

  // Analyze headers (Clef, Key Signature, Time Signature) for each system
  const systems: StaffSystem[] = [];
  let learnedKeyFifths: number | null = null;

  rawSystems.forEach((sys, sysIdx) => {
    const primary = sys.staves[0].staff;
    const S = primary.spacing;
    const sysLeftX = Math.min(...sys.staves.map((s) => s.staff.leftX));
    const sysRightX = Math.max(...sys.staves.map((s) => s.staff.rightX));

    const upperBlobs = extractStaffHeaderBlobs(noStaffBin, w, h, primary, 15);
    const lowerBlobs =
      sys.isGrandStaff && sys.staves[1]
        ? extractStaffHeaderBlobs(noStaffBin, w, h, sys.staves[1].staff, 15)
        : [];

    // 1) Detect Clef at the start of the staff (if present — do NOT skip if user cropped middle measures without a clef!)
    let clefEndX = sysLeftX + Math.round(0.35 * S);
    let clefBlobIdx = -1;

    if (upperBlobs.length > 0 && upperBlobs[0].startX <= sysLeftX + 3.4 * S) {
      const b0 = upperBlobs[0];
      const h0 = (b0.botY - b0.topY + 1) / S;
      const w0 = (b0.endX - b0.startX + 1) / S;
      // Treble clef is ~5.5-7.5S tall; Bass clef is ~2.8-3.8S tall and >= 1.2S wide
      if (h0 >= 4.5 || (h0 >= 2.4 && w0 >= 1.15)) {
        clefBlobIdx = 0;
        clefEndX = b0.endX;
        // Include bass-clef two dots right next to bass clef curl (~0.5S wide)
        if (
          sys.staves[0].role === 'bass' &&
          upperBlobs[1] &&
          upperBlobs[1].startX - b0.endX < 0.65 * S &&
          upperBlobs[1].endX - upperBlobs[1].startX < 0.65 * S
        ) {
          clefBlobIdx = 1;
          clefEndX = upperBlobs[1].endX;
        }
      }
    }

    if (sys.isGrandStaff && lowerBlobs.length > 0 && lowerBlobs[0].startX <= sysLeftX + 3.4 * S) {
      const lb0 = lowerBlobs[0];
      if ((lb0.botY - lb0.topY + 1) / S >= 2.3) {
        clefEndX = Math.max(clefEndX, lb0.endX);
      }
    }

    // 2) Search for Time Signature after Clef (especially on System 0, or mid-piece meter change)
    let timeSigBlob: HorizontalBlob | null = null;
    for (let bi = clefBlobIdx + 1; bi < upperBlobs.length; bi++) {
      const b = upperBlobs[bi];
      if (b.startX > clefEndX + 9.5 * S) break;
      if (b.endX <= clefEndX + 0.15 * S) continue;

      if (isTimeSignatureBlob(b, primary)) {
        if (sys.isGrandStaff && sys.staves[1]) {
          // Confirm matching Time Signature column on Bass staff!
          const matchingLower = lowerBlobs.find(
            (lb) =>
              Math.abs((lb.startX + lb.endX) / 2 - (b.startX + b.endX) / 2) <= 1.1 * S &&
              isTimeSignatureBlob(lb, sys.staves[1].staff),
          );
          if (matchingLower || sysIdx === 0) {
            timeSigBlob = b;
            break;
          }
        } else if (sysIdx === 0 || b.startX <= clefEndX + 5.5 * S) {
          timeSigBlob = b;
          break;
        }
      }
    }

    let sysFifths = learnedKeyFifths ?? 0;
    let musicStartX = clefEndX + Math.round(0.45 * S);

    if (timeSigBlob) {
      // Everything strictly between clefEndX and timeSigBlob.startX is 100% Key Signature!
      const keyBlobs = upperBlobs.filter(
        (b) => b.startX >= clefEndX + 0.1 * S && b.endX <= timeSigBlob!.startX - 0.1 * S,
      );
      let accCount = 0;
      for (const kb of keyBlobs) {
        const kw = (kb.endX - kb.startX + 1) / S;
        // Adjacent sharps/flats sometimes touch into a wider cluster (~0.95S per accidental)
        accCount += Math.max(1, Math.round(kw / 1.05));
      }
      accCount = Math.min(7, accCount);

      if (accCount > 0 && keyBlobs.length > 0) {
        // Determine Sharp vs Flat from vertical position of first accidental on Treble/Bass staff:
        // Treble 1st Sharp = F5 (y0), Treble 1st Flat = B4 (y2 = y0 + 2*S)!
        const firstKbMidY = (keyBlobs[0].topY + keyBlobs[0].botY) / 2;
        if (sys.staves[0].role === 'treble') {
          const distToF5 = Math.abs(firstKbMidY - primary.lines[0]);
          const distToB4 = Math.abs(firstKbMidY - primary.lines[2]);
          sysFifths = distToF5 <= distToB4 ? accCount : -accCount;
        } else {
          // Bass 1st Sharp = F3 (y1), Bass 1st Flat = Bb2 (y3)
          const distToF3 = Math.abs(firstKbMidY - primary.lines[1]);
          const distToBb2 = Math.abs(firstKbMidY - primary.lines[3]);
          sysFifths = distToF3 <= distToBb2 ? accCount : -accCount;
        }
      } else {
        sysFifths = 0;
      }

      if (learnedKeyFifths === null) {
        learnedKeyFifths = sysFifths;
      }
      musicStartX = timeSigBlob.endX + Math.round(0.5 * S);
    } else if (clefBlobIdx !== -1 && learnedKeyFifths !== null && Math.abs(learnedKeyFifths) > 0) {
      // Subsequent system (no Time Signature): skip the known |learnedKeyFifths| key-signature accidentals after the Clef!
      const expectedKeyWidth = Math.abs(learnedKeyFifths) * 1.15 * S;
      let keyEndX = clefEndX;
      let consumed = 0;
      for (let bi = clefBlobIdx + 1; bi < upperBlobs.length; bi++) {
        const b = upperBlobs[bi];
        if (b.startX > clefEndX + expectedKeyWidth + 1.4 * S) break;
        const bw = (b.endX - b.startX + 1) / S;
        const bh = (b.botY - b.topY + 1) / S;
        // Accidental height is ~1.5..3.0S (not a 3.8S tall stemmed note)
        if (bh <= 3.15 && consumed < Math.abs(learnedKeyFifths)) {
          keyEndX = b.endX;
          consumed += Math.max(1, Math.round(bw / 1.05));
        } else {
          break;
        }
      }
      musicStartX = keyEndX + Math.round(0.45 * S);
    } else if (clefBlobIdx === -1) {
      // Cropped measure snippet without any clef at left edge -> start right away!
      musicStartX = sysLeftX + 3;
    }

    // 3) Detect Measure Barlines from musicStartX to sysRightX
    const barCandidates: number[] = [];
    const barTop = Math.round(sys.staves[0].staff.lines[0] + 1);
    const barBot = Math.round(sys.staves[sys.staves.length - 1].staff.lines[4] - 1);

    for (let bx = Math.round(musicStartX + S); bx <= Math.round(sysRightX - 0.3 * S); bx++) {
      const lineD = rectDensity(sat, w, h, bx, barTop, bx + 2, barBot);
      if (lineD >= 0.84) {
        // Ensure it is a thin vertical barline, not a wide solid blob
        const leftEmpty = rectDensity(
          sat,
          w,
          h,
          bx - Math.max(3, Math.round(0.45 * S)),
          barTop + Math.round(0.3 * S),
          bx - 1,
          barBot - Math.round(0.3 * S),
        );
        const rightEmpty = rectDensity(
          sat,
          w,
          h,
          bx + 3,
          barTop + Math.round(0.3 * S),
          bx + Math.max(5, Math.round(0.5 * S)),
          barBot - Math.round(0.3 * S),
        );
        if (leftEmpty < 0.35 || rightEmpty < 0.35) {
          barCandidates.push(bx);
        }
      }
    }

    const barlines: number[] = [];
    for (const bc of barCandidates) {
      if (barlines.length === 0 || bc - barlines[barlines.length - 1] > 1.8 * S) {
        barlines.push(bc);
      }
    }

    // Mask detected barlines out of noStaffBin so barlines never trigger note/stem detection
    for (const bx of barlines) {
      for (let mx = Math.max(0, bx - 2); mx <= Math.min(w - 1, bx + 3); mx++) {
        for (let my = Math.max(0, barTop - 4); my <= Math.min(h - 1, barBot + 4); my++) {
          noStaffBin[my * w + mx] = 0;
        }
      }
    }

    systems.push({
      staves: sys.staves,
      isGrandStaff: sys.isGrandStaff,
      leftX: sysLeftX,
      rightX: sysRightX,
      musicStartX,
      detectedFifths: sysFifths,
      hasTimeSig: Boolean(timeSigBlob),
      barlines,
    });
  });

  return {
    systems,
    globalKeyFifths: learnedKeyFifths ?? 0,
  };
}

interface RawCandidateNotehead {
  x: number;
  y: number;
  stepFromC4: number;
  hollow: boolean;
  score: number;
  hasStemUp: boolean;
  hasStemDown: boolean;
  stemTipY: number;
  staffRole: 'treble' | 'bass';
}

function getYForHalfStepAboveBottomLine(staff: DetectedStaff, stepsAboveBottom: number): number {
  const halfS = staff.spacing / 2;
  if (stepsAboveBottom >= 0 && stepsAboveBottom <= 8) {
    // Exact piecewise interpolation across the 5 detected staff lines [y0..y4]
    const lineFloat = 4 - stepsAboveBottom / 2;
    const li = Math.max(0, Math.min(3, Math.floor(lineFloat)));
    const frac = lineFloat - li;
    return staff.lines[li] * (1 - frac) + staff.lines[li + 1] * frac;
  }
  if (stepsAboveBottom < 0) {
    return staff.lines[4] - stepsAboveBottom * halfS;
  }
  return staff.lines[0] - (stepsAboveBottom - 8) * halfS;
}

function hasRequiredLedgerLines(
  sat: Float64Array,
  w: number,
  h: number,
  staff: DetectedStaff,
  x: number,
  stepsAboveBottom: number,
): boolean {
  const S = staff.spacing;
  // Inside staff or immediately adjacent space (D4 below treble / G5 above treble): no ledger line required
  if (stepsAboveBottom >= -1 && stepsAboveBottom <= 9) return true;

  if (stepsAboveBottom <= -2) {
    for (let ls = -2; ls >= stepsAboveBottom; ls -= 2) {
      const ly = getYForHalfStepAboveBottomLine(staff, ls);
      const ledgerD = rectDensity(sat, w, h, x - 0.72 * S, ly - 2, x + 0.72 * S, ly + 3);
      if (ledgerD < 0.48) return false;
    }
    return true;
  }

  // stepsAboveBottom >= 10 (above top line)
  for (let ls = 10; ls <= stepsAboveBottom; ls += 2) {
    const ly = getYForHalfStepAboveBottomLine(staff, ls);
    const ledgerD = rectDensity(sat, w, h, x - 0.72 * S, ly - 2, x + 0.72 * S, ly + 3);
    if (ledgerD < 0.48) return false;
  }
  return true;
}

function detectStemAndTip(
  noStaffSat: Float64Array,
  w: number,
  h: number,
  x: number,
  y: number,
  S: number,
): { hasStemUp: boolean; hasStemDown: boolean; stemTipY: number } {
  // Check right-side stem going UP (x + 0.35*S .. x + 0.76*S, y - 2.3*S .. y - 0.3*S)
  let bestUpScore = 0;
  let bestUpX = x + Math.round(0.55 * S);
  for (let dx = Math.round(0.34 * S); dx <= Math.round(0.76 * S); dx += Math.max(1, Math.round(0.12 * S))) {
    const d = rectDensity(noStaffSat, w, h, x + dx - 1, y - 2.3 * S, x + dx + 2, y - 0.35 * S);
    if (d > bestUpScore) {
      bestUpScore = d;
      bestUpX = x + dx;
    }
  }

  // Check left-side stem going DOWN (x - 0.76*S .. x - 0.34*S, y + 0.35*S .. y + 2.3*S)
  let bestDownScore = 0;
  let bestDownX = x - Math.round(0.55 * S);
  for (let dx = Math.round(0.34 * S); dx <= Math.round(0.76 * S); dx += Math.max(1, Math.round(0.12 * S))) {
    const d = rectDensity(noStaffSat, w, h, x - dx - 1, y + 0.35 * S, x - dx + 2, y + 2.3 * S);
    if (d > bestDownScore) {
      bestDownScore = d;
      bestDownX = x - dx;
    }
  }

  const hasStemUp = bestUpScore >= 0.52;
  const hasStemDown = bestDownScore >= 0.52;

  if (hasStemUp && bestUpScore >= bestDownScore) {
    let tipY = Math.round(y - 2.1 * S);
    const minTipY = Math.max(2, Math.round(y - 4.6 * S));
    for (let sy = Math.round(y - 1.5 * S); sy >= minTipY; sy -= 2) {
      if (rectDensity(noStaffSat, w, h, bestUpX - 2, sy - 2, bestUpX + 3, sy + 2) > 0.25) {
        tipY = sy;
      } else {
        break;
      }
    }
    return { hasStemUp: true, hasStemDown: false, stemTipY: tipY };
  }

  if (hasStemDown) {
    let tipY = Math.round(y + 2.1 * S);
    const maxTipY = Math.min(h - 3, Math.round(y + 4.6 * S));
    for (let sy = Math.round(y + 1.5 * S); sy <= maxTipY; sy += 2) {
      if (rectDensity(noStaffSat, w, h, bestDownX - 2, sy - 2, bestDownX + 3, sy + 2) > 0.25) {
        tipY = sy;
      } else {
        break;
      }
    }
    return { hasStemUp: false, hasStemDown: true, stemTipY: tipY };
  }

  return { hasStemUp: false, hasStemDown: false, stemTipY: Math.round(y) };
}

function estimateNoteDuration(
  noStaffSat: Float64Array,
  w: number,
  h: number,
  cand: RawCandidateNotehead,
  S: number,
): number {
  let baseBeats = 1;

  if (cand.hollow) {
    baseBeats = cand.hasStemUp || cand.hasStemDown ? 2 : 4;
  } else if (cand.hasStemUp || cand.hasStemDown) {
    // Count horizontal beams or diagonal flags near the far stem tip!
    const stemX = cand.hasStemUp ? cand.x + 0.55 * S : cand.x - 0.55 * S;
    const dir = cand.hasStemUp ? 1 : -1; // scan inward from stemTipY toward notehead
    let bands = 0;
    let inBand = false;
    const maxScan = Math.round(1.65 * S);

    for (let step = 0; step <= maxScan; step += Math.max(1, Math.round(0.14 * S))) {
      const sy = cand.stemTipY + dir * step;
      // Sample left and right of the thin stem (excluding the 3px stem itself!)
      const leftBeam = rectDensity(noStaffSat, w, h, stemX - 1.15 * S, sy - 1, stemX - 0.22 * S, sy + 2);
      const rightBeam = rectDensity(noStaffSat, w, h, stemX + 0.22 * S, sy - 1, stemX + 1.15 * S, sy + 2);
      const hasWing = leftBeam > 0.42 || rightBeam > 0.42;
      if (hasWing && !inBand) {
        bands++;
        inBand = true;
      } else if (!hasWing) {
        inBand = false;
      }
    }

    if (bands >= 2) baseBeats = 0.25;
    else if (bands === 1) baseBeats = 0.5;
    else baseBeats = 1;
  }

  // Check for augmentation dot right after notehead (x + 0.85*S .. x + 1.42*S)
  const dotRegion = rectDensity(noStaffSat, w, h, cand.x + 0.85 * S, cand.y - 0.36 * S, cand.x + 1.38 * S, cand.y + 0.28 * S);
  const afterDotEmpty = rectDensity(
    noStaffSat,
    w,
    h,
    cand.x + 1.42 * S,
    cand.y - 0.36 * S,
    cand.x + 1.75 * S,
    cand.y + 0.28 * S,
  );
  if (dotRegion >= 0.16 && dotRegion <= 0.62 && afterDotEmpty < 0.18 && baseBeats >= 0.5) {
    baseBeats = Number((baseBeats * 1.5).toFixed(3));
  }

  return baseBeats;
}

function detectLocalAccidental(
  noStaffBin: Uint8Array,
  noStaffSat: Float64Array,
  w: number,
  h: number,
  x: number,
  y: number,
  S: number,
): -1 | 0 | 1 | null {
  const ax1 = Math.max(0, Math.round(x - 1.55 * S));
  const ax2 = Math.max(ax1, Math.round(x - 0.72 * S));
  const ay1 = Math.max(0, Math.round(y - 1.45 * S));
  const ay2 = Math.min(h - 1, Math.round(y + 1.45 * S));

  const d = rectDensity(noStaffSat, w, h, ax1, ay1, ax2, ay2);
  if (d < 0.18 || d > 0.65) return null;

  // Verify vertical bounds of the glyph immediately left of notehead
  let topY = ay2;
  let botY = ay1;
  for (let px = ax1; px <= ax2; px++) {
    for (let py = ay1; py <= ay2; py++) {
      if (noStaffBin[py * w + px]) {
        if (py < topY) topY = py;
        if (py > botY) botY = py;
      }
    }
  }
  const heightS = (botY - topY + 1) / S;
  if (heightS < 1.35 || heightS > 2.95) return null;

  const ascenderS = (y - topY) / S;
  const descenderS = (botY - y) / S;

  // Flat ('b') has a tall ascender above y (> 1.05*S) and small bottom loop (<= 0.58*S)
  if (ascenderS >= 1.05 && descenderS <= 0.62) {
    return -1;
  }
  // Sharp ('#') is symmetric above & below y and relatively dense (>= 0.28)
  if (ascenderS >= 0.72 && descenderS >= 0.72 && d >= 0.27) {
    return 1;
  }
  return null;
}

function detectStaffNoteheads(
  sat: Float64Array,
  _noStaffBin: Uint8Array,
  noStaffSat: Float64Array,
  w: number,
  h: number,
  staff: DetectedStaff,
  role: 'treble' | 'bass',
  musicStartX: number,
  rightX: number,
): RawCandidateNotehead[] {
  const S = staff.spacing;
  const stepX = Math.max(1, Math.round(S * 0.22));
  const baseStepC4 = role === 'treble' ? 2 : -10; // E4 = +2, G2 = -10

  const candidates: RawCandidateNotehead[] = [];
  const xEnd = Math.min(w - Math.round(S), Math.round(rightX - 0.35 * S));

  // Scan diatonic steps from -6 (3 ledger lines below) to +14 (3 ledger lines above)
  for (let x = Math.round(musicStartX); x <= xEnd; x += stepX) {
    for (let sAbove = -6; sAbove <= 14; sAbove++) {
      const cy = getYForHalfStepAboveBottomLine(staff, sAbove);
      if (cy < S || cy > h - S) continue;

      // Reject out-of-staff text/lyrics/chords immediately if required ledger line is absent!
      if (!hasRequiredLedgerLines(sat, w, h, staff, x, sAbove)) continue;

      // 1) Test FILLED notehead (quarter / eighth / sixteenth)
      const coreD = rectDensity(noStaffSat, w, h, x - 0.48 * S, cy - 0.34 * S, x + 0.48 * S, cy + 0.34 * S);
      const innerD = rectDensity(noStaffSat, w, h, x - 0.25 * S, cy - 0.2 * S, x + 0.25 * S, cy + 0.2 * S);

      if (coreD >= 0.62 && innerD >= 0.68) {
        // Horizontal isolation check: reject wide horizontal beams!
        const leftWing = rectDensity(noStaffSat, w, h, x - 1.15 * S, cy - 0.26 * S, x - 0.74 * S, cy + 0.26 * S);
        const rightWing = rectDensity(noStaffSat, w, h, x + 0.74 * S, cy - 0.26 * S, x + 1.15 * S, cy + 0.26 * S);
        if (leftWing > 0.44 || rightWing > 0.44) continue;

        // Vertical isolation across central column (stems sit on left/right edges, not middle!)
        const topGap = rectDensity(noStaffSat, w, h, x - 0.26 * S, cy - 0.76 * S, x + 0.26 * S, cy - 0.5 * S);
        const botGap = rectDensity(noStaffSat, w, h, x - 0.26 * S, cy + 0.5 * S, x + 0.26 * S, cy + 0.76 * S);
        if (topGap > 0.42 && botGap > 0.42) continue;
        if ((topGap + botGap) / 2 > 0.38) continue;

        const stem = detectStemAndTip(noStaffSat, w, h, x, cy, S);
        // Every genuine filled notehead (quarter, 8th, 16th) has an attached or shared chord stem!
        if (!stem.hasStemUp && !stem.hasStemDown) continue;

        const score = coreD * 0.6 + innerD * 0.4 - (topGap + botGap) * 0.25 + 0.15;
        candidates.push({
          x,
          y: cy,
          stepFromC4: baseStepC4 + sAbove,
          hollow: false,
          score,
          hasStemUp: stem.hasStemUp,
          hasStemDown: stem.hasStemDown,
          stemTipY: stem.stemTipY,
          staffRole: role,
        });
        continue;
      }

      // 2) Test HOLLOW notehead (half note / whole note)
      if (innerD <= 0.25) {
        const topRim = rectDensity(sat, w, h, x - 0.32 * S, cy - 0.48 * S, x + 0.32 * S, cy - 0.23 * S);
        const botRim = rectDensity(sat, w, h, x - 0.32 * S, cy + 0.23 * S, x + 0.32 * S, cy + 0.48 * S);
        const leftRim = rectDensity(noStaffSat, w, h, x - 0.66 * S, cy - 0.25 * S, x - 0.34 * S, cy + 0.25 * S);
        const rightRim = rectDensity(noStaffSat, w, h, x + 0.34 * S, cy - 0.25 * S, x + 0.66 * S, cy + 0.25 * S);

        if (topRim >= 0.4 && botRim >= 0.4 && leftRim >= 0.42 && rightRim >= 0.42) {
          const leftWing = rectDensity(noStaffSat, w, h, x - 1.15 * S, cy - 0.25 * S, x - 0.8 * S, cy + 0.25 * S);
          const rightWing = rectDensity(noStaffSat, w, h, x + 0.8 * S, cy - 0.25 * S, x + 1.15 * S, cy + 0.25 * S);
          const topGap = rectDensity(noStaffSat, w, h, x - 0.26 * S, cy - 0.8 * S, x + 0.26 * S, cy - 0.54 * S);
          const botGap = rectDensity(noStaffSat, w, h, x - 0.26 * S, cy + 0.54 * S, x + 0.26 * S, cy + 0.8 * S);

          if (leftWing < 0.32 && rightWing < 0.32 && topGap < 0.3 && botGap < 0.3) {
            const stem = detectStemAndTip(noStaffSat, w, h, x, cy, S);
            const rimMean = (topRim + botRim + leftRim + rightRim) / 4;
            const score = rimMean - innerD * 0.5 + (stem.hasStemUp || stem.hasStemDown ? 0.1 : 0);
            candidates.push({
              x,
              y: cy,
              stepFromC4: baseStepC4 + sAbove,
              hollow: true,
              score,
              hasStemUp: stem.hasStemUp,
              hasStemDown: stem.hasStemDown,
              stemTipY: stem.stemTipY,
              staffRole: role,
            });
          }
        }
      }
    }
  }

  // Non-Maximum Suppression (suppresses duplicate sub-steps of the SAME notehead while keeping Chords!)
  candidates.sort((a, b) => b.score - a.score);
  const accepted: RawCandidateNotehead[] = [];

  for (const c of candidates) {
    const tooClose = accepted.some(
      (a) => Math.abs(c.x - a.x) < 0.92 * S && Math.abs(c.y - a.y) < 0.44 * S,
    );
    if (!tooClose) {
      accepted.push(c);
    }
  }

  accepted.sort((a, b) => a.x - b.x || b.y - a.y);
  return accepted;
}

/**
 * Runs precision multi-stage OMR on a sheet music image DataURL (from PNG/JPG/WEBP or rendered PDF page).
 */
export async function scanSheetDataUrl(
  dataUrl: string,
  clefMode: ScanClefMode = 'auto',
): Promise<SheetScanResult> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Ungültiges Bildformat.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const targetW = Math.min(1800, Math.max(900, img.width));
  const scale = targetW / Math.max(1, img.width);
  const targetH = Math.max(120, Math.round(img.height * scale));
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas-Kontext für die Notenerkennung nicht verfügbar.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const { data } = ctx.getImageData(0, 0, targetW, targetH);

  // 1. Grayscale & dark-mode check
  const lum = new Float32Array(targetW * targetH);
  let lumSum = 0;
  for (let i = 0, pIdx = 0; i < lum.length; i++, pIdx += 4) {
    const alpha = data[pIdx + 3] / 255;
    const r = data[pIdx] * alpha + 255 * (1 - alpha);
    const g = data[pIdx + 1] * alpha + 255 * (1 - alpha);
    const b = data[pIdx + 2] * alpha + 255 * (1 - alpha);
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[i] = l;
    lumSum += l;
  }

  const meanLum = lumSum / Math.max(1, lum.length);
  if (meanLum < 105) {
    // Auto-invert dark-mode screenshot!
    for (let i = 0; i < lum.length; i++) {
      lum[i] = 255 - lum[i];
    }
  }

  // 2. Bradley-Roth Local Adaptive Binarization via Integral Image
  const lumSat = buildIntegralImage(lum, targetW, targetH);
  const bin = new Uint8Array(targetW * targetH);
  const winR = Math.max(14, Math.round(targetW / 46));

  for (let y = 0; y < targetH; y++) {
    const y1 = Math.max(0, y - winR);
    const y2 = Math.min(targetH, y + winR + 1);
    for (let x = 0; x < targetW; x++) {
      const x1 = Math.max(0, x - winR);
      const x2 = Math.min(targetW, x + winR + 1);
      const localMean = rectSum(lumSat, targetW, x1, y1, x2, y2, targetH) / ((x2 - x1) * (y2 - y1));
      const val = lum[y * targetW + x];
      if (val < localMean * 0.86 && localMean - val > 14) {
        bin[y * targetW + x] = 1;
      }
    }
  }

  const sat = buildIntegralImage(bin, targetW, targetH);

  // 3. Detect 5-line musical staves
  const staves = detectStaves(bin, sat, targetW, targetH);
  if (staves.length === 0) {
    return {
      previewDataUrl: dataUrl,
      imageWidth: targetW,
      imageHeight: targetH,
      staffCount: 0,
      systemCount: 0,
      isGrandStaff: false,
      detectedKeyFifths: 0,
      detectedBeatsPerMeasure: 4,
      systems: [],
      detectedNotes: [],
      detectedNotesText: '',
    };
  }

  // 4. Remove horizontal staff lines while keeping musical glyphs intact
  const noStaffBin = removeStaffLines(bin, targetW, targetH, staves);

  // 5. Pair Grand Staves, classify Clefs, detect Key Signature, and skip Clef + Key + Time Signature!
  const { systems, globalKeyFifths } = buildSystemsAndHeaders(
    bin,
    sat,
    noStaffBin,
    targetW,
    targetH,
    staves,
    clefMode,
  );

  // Rebuild noStaffSat after barlines were masked out
  const noStaffSat = buildIntegralImage(noStaffBin, targetW, targetH);

  // 6. Detect Noteheads, Stems, Beams/Flags, Dots, Local Accidentals, and synchronize RH+LH timeline!
  const detectedNotes: OmrDetectedNote[] = [];
  const systemOverlays: OmrSystemOverlay[] = [];
  let globalBeatCursor = 0;
  let globalMeasureIdx = 0;
  const measureBeatSums: number[] = [];

  systems.forEach((sys, sysIdx) => {
    const topY = sys.staves[0].staff.lines[0];
    const botY = sys.staves[sys.staves.length - 1].staff.lines[4];
    const S = sys.staves[0].staff.spacing;

    systemOverlays.push({
      systemIdx: sysIdx,
      topNorm: topY / targetH,
      bottomNorm: botY / targetH,
      leftNorm: sys.leftX / targetW,
      rightNorm: sys.rightX / targetW,
      musicStartNorm: sys.musicStartX / targetW,
      isGrandStaff: sys.isGrandStaff,
      barlineNorms: sys.barlines.map((bx) => bx / targetW),
    });

    // Collect noteheads from all staves in this system (Treble + Bass)
    const sysRawNotes: (RawCandidateNotehead & { dur: number; localAlter: -1 | 0 | 1 | null })[] = [];
    for (const entry of sys.staves) {
      const cands = detectStaffNoteheads(
        sat,
        noStaffBin,
        noStaffSat,
        targetW,
        targetH,
        entry.staff,
        entry.role,
        sys.musicStartX,
        sys.rightX,
      );
      for (const c of cands) {
        const dur = estimateNoteDuration(noStaffSat, targetW, targetH, c, entry.staff.spacing);
        const localAlter = detectLocalAccidental(
          noStaffBin,
          noStaffSat,
          targetW,
          targetH,
          c.x,
          c.y,
          entry.staff.spacing,
        );
        sysRawNotes.push({ ...c, dur, localAlter });
      }
    }

    if (sysRawNotes.length === 0) return;
    sysRawNotes.sort((a, b) => a.x - b.x || a.y - b.y);

    // Partition system horizontally by detected barlines into measures
    const bounds = [sys.musicStartX - 2, ...sys.barlines, sys.rightX + 4];

    for (let m = 0; m < bounds.length - 1; m++) {
      const mx1 = bounds[m];
      const mx2 = bounds[m + 1];
      const inMeas = sysRawNotes.filter((n) => n.x > mx1 && n.x <= mx2);
      if (inMeas.length === 0) continue;

      // Group simultaneous onset columns (|dx| <= 0.55 * S synchronizes RH + LH chords!)
      const columns: (typeof inMeas)[] = [];
      for (const n of inMeas) {
        const lastCol = columns[columns.length - 1];
        if (lastCol && Math.abs(n.x - lastCol[0].x) <= 0.58 * S) {
          lastCol.push(n);
        } else {
          columns.push([n]);
        }
      }

      let measureLocalBeat = 0;
      for (const col of columns) {
        // Column advance step is the shortest rhythmic value at this onset (e.g. moving 8ths over a sustained LH half note!)
        const minColDur = Math.min(...col.map((c) => c.dur));
        for (const c of col) {
          const hand: 'right' | 'left' = c.staffRole === 'bass' ? 'left' : 'right';
          const midi = computeMidiFromDiatonicStep(c.stepFromC4, globalKeyFifths, c.localAlter);
          detectedNotes.push({
            id: `omr_n_${detectedNotes.length}`,
            systemIdx: sysIdx,
            staffRole: c.staffRole,
            hand,
            xNorm: c.x / targetW,
            yNorm: c.y / targetH,
            diatonicStepFromC4: c.stepFromC4,
            localAlter: c.localAlter,
            midi,
            startBeat: Number((globalBeatCursor + measureLocalBeat).toFixed(3)),
            durationBeats: c.dur,
            measureIdx: globalMeasureIdx,
            hollow: c.hollow,
          });
        }
        measureLocalBeat += minColDur;
      }

      if (sys.barlines.length >= 1) {
        measureBeatSums.push(measureLocalBeat);
      }
      globalBeatCursor += measureLocalBeat;
      globalMeasureIdx++;
    }
  });

  // Infer 3/4 vs 4/4 from median detected measure beat sum if barlines exist
  let detectedBeatsPerMeasure = 4;
  if (measureBeatSums.length >= 2) {
    const sortedSums = [...measureBeatSums].sort((a, b) => a - b);
    const medianSum = sortedSums[Math.floor(sortedSums.length / 2)];
    if (Math.abs(medianSum - 3) < 0.45) detectedBeatsPerMeasure = 3;
    else if (Math.abs(medianSum - 2) < 0.35) detectedBeatsPerMeasure = 2;
  }

  let detectedNotesText = '';
  if (detectedNotes.length > 0) {
    const built = buildExerciseFromOmrNotes('Scan', detectedNotes, {
      keyFifths: globalKeyFifths,
      beatsPerMeasure: detectedBeatsPerMeasure,
    });
    detectedNotesText = built.summaryText;
  }

  return {
    previewDataUrl: dataUrl,
    imageWidth: targetW,
    imageHeight: targetH,
    staffCount: staves.length,
    systemCount: systems.length,
    isGrandStaff: systems.some((s) => s.isGrandStaff),
    detectedKeyFifths: globalKeyFifths,
    detectedBeatsPerMeasure,
    systems: systemOverlays,
    detectedNotes,
    detectedNotesText,
  };
}

/**
 * Main entry point for scanning an uploaded Image (.png/.jpg/.webp) or PDF (.pdf) sheet file.
 */
export async function scanSheetImageToNoteText(
  file: File,
  options?: { clefMode?: ScanClefMode; pdfPage?: number },
): Promise<SheetScanResult> {
  const lower = file.name.toLowerCase();
  const clefMode = options?.clefMode ?? 'auto';

  if (lower.endsWith('.pdf')) {
    const pdfRes = await renderPdfPageToDataUrl(file, options?.pdfPage ?? 1);
    const scanRes = await scanSheetDataUrl(pdfRes.dataUrl, clefMode);
    return {
      ...scanRes,
      pdfPageCount: pdfRes.pageCount,
      currentPdfPage: pdfRes.currentPage,
    };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Bild konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });

  return scanSheetDataUrl(dataUrl, clefMode);
}
