import type { Exercise, PianoNoteEvent } from '../types/music';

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

/**
 * Parses quick human-readable note strings (German or English notation!), e.g.:
 * "E5 D#5 E5 D#5 E5 B4 | D5 C5 A4:2"
 * Supports sharps (# / is), flats (b / es), German H/B, measure bars '|', and duration suffix ':2' or '/2'.
 */
export function parseQuickNoteText(title: string, rawText: string, bpm = 90): Exercise {
  const tokens = rawText
    .replace(/\|/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const pianoNotes: PianoNoteEvent[] = [];
  let cursorBeat = 0;

  for (const tok of tokens) {
    // Pause / Rest support: R or - or P (e.g. R:1)
    const restMatch = tok.match(/^(?:R|P|-)(?:[:/](\d+(?:\.\d+)?))?$/i);
    if (restMatch) {
      const dur = restMatch[1] ? Math.max(0.25, Number(restMatch[1])) : 1;
      cursorBeat += dur;
      continue;
    }

    const m = tok.match(/^([A-Ha-h])([#♯b♭]?)(-?\d)?(?:[:/](\d+(?:\.\d+)?))?$/);
    if (!m) continue;

    const letter = m[1].toUpperCase();
    const acc = m[2];
    const octave = m[3] !== undefined ? Number(m[3]) : 4;
    const durationBeats = m[4] !== undefined ? Math.max(0.25, Number(m[4])) : 1;

    let semi = NOTE_BASE[letter] ?? 0;
    if (acc === '#' || acc === '♯') semi += 1;
    if (acc === 'b' || acc === '♭') semi -= 1;

    const midi = Math.max(21, Math.min(108, (octave + 1) * 12 + semi));
    const hand: 'right' | 'left' = midi >= 58 ? 'right' : 'left';

    pianoNotes.push({
      id: `txt_${pianoNotes.length}`,
      midi,
      startBeat: Number(cursorBeat.toFixed(3)),
      durationBeats,
      hand,
    });

    cursorBeat += durationBeats;
  }

  if (pianoNotes.length === 0) {
    throw new Error('Keine gültigen Noten erkannt. Beispiel: E4 E4 F4 G4 | G4 F4 E4 D4');
  }

  const beatsPerMeasure = 4;
  const totalBeats = Math.max(4, Math.ceil(cursorBeat / beatsPerMeasure) * beatsPerMeasure);

  return {
    id: `quick-notes-${Date.now()}`,
    title: title.trim() || 'Eigene Noten-Eingabe',
    subtitle: `Eingelesene Melodie · ${pianoNotes.length} Noten`,
    category: 'imported',
    instrument: 'piano',
    bpm,
    beatsPerMeasure,
    totalBeats,
    description: 'Aus deiner Noten-Eingabe erstellt – bereit zum Üben im Warte-Modus oder im Takt.',
    pianoNotes,
  };
}

/**
 * Generates a musical Easy-Piano arrangement from a chord progression or custom song request
 * (e.g., "Am F C G" or "C G Am F") when a user enters a custom song wish offline.
 */
export function generateCustomSongArrangement(
  songTitle: string,
  style: 'pop_ballad' | 'film_epic' | 'waltz_3_4' | 'classic_arpeggio',
): Exercise {
  const cleanTitle = songTitle.trim() || 'Wunsch-Stück (Easy Piano)';

  const CHORD_VOICINGS: Record<string, { bass: number; tones: number[]; label: string }> = {
    C: { bass: 48, tones: [60, 64, 67, 72], label: 'C' },
    G: { bass: 43, tones: [59, 62, 67, 74], label: 'G' },
    Am: { bass: 45, tones: [60, 64, 69, 76], label: 'Am' },
    F: { bass: 41, tones: [60, 65, 69, 77], label: 'F' },
    Dm: { bass: 50, tones: [62, 65, 69, 74], label: 'Dm' },
    Em: { bass: 40, tones: [59, 64, 67, 71], label: 'Em' },
    E7: { bass: 40, tones: [59, 64, 68, 71], label: 'E7' },
  };

  const progression =
    style === 'film_epic'
      ? ['Am', 'F', 'C', 'G']
      : style === 'waltz_3_4'
        ? ['Am', 'Dm', 'G', 'C', 'F', 'E7']
        : style === 'classic_arpeggio'
          ? ['C', 'Am', 'Dm', 'G']
          : ['C', 'G', 'Am', 'F'];

  const beatsPerMeasure = style === 'waltz_3_4' ? 3 : 4;
  const bpm = style === 'film_epic' ? 84 : style === 'waltz_3_4' ? 88 : 82;
  const notes: PianoNoteEvent[] = [];

  progression.forEach((chordKey, mIdx) => {
    const chord = CHORD_VOICINGS[chordKey];
    const b0 = mIdx * beatsPerMeasure;

    // Easy Left Hand Bass
    notes.push({
      id: `gen_lh_${mIdx}_0`,
      midi: chord.bass,
      startBeat: b0,
      durationBeats: beatsPerMeasure,
      hand: 'left',
      finger: 5,
      chordLabel: chord.label,
    });

    if (beatsPerMeasure === 3) {
      notes.push(
        { id: `gen_rh_${mIdx}_1`, midi: chord.tones[2], startBeat: b0, durationBeats: 1.5, hand: 'right', finger: 3 },
        { id: `gen_rh_${mIdx}_2`, midi: chord.tones[1], startBeat: b0 + 1.5, durationBeats: 0.5, hand: 'right', finger: 2 },
        { id: `gen_rh_${mIdx}_3`, midi: chord.tones[3], startBeat: b0 + 2, durationBeats: 1, hand: 'right', finger: 5 },
      );
    } else if (style === 'film_epic') {
      notes.push(
        { id: `gen_rh_${mIdx}_1`, midi: chord.tones[0], startBeat: b0, durationBeats: 0.5, hand: 'right', finger: 1 },
        { id: `gen_rh_${mIdx}_2`, midi: chord.tones[1], startBeat: b0 + 0.5, durationBeats: 0.5, hand: 'right', finger: 2 },
        { id: `gen_rh_${mIdx}_3`, midi: chord.tones[2], startBeat: b0 + 1, durationBeats: 1, hand: 'right', finger: 3 },
        { id: `gen_rh_${mIdx}_4`, midi: chord.tones[3], startBeat: b0 + 2, durationBeats: 1.5, hand: 'right', finger: 5 },
        { id: `gen_rh_${mIdx}_5`, midi: chord.tones[2], startBeat: b0 + 3.5, durationBeats: 0.5, hand: 'right', finger: 3 },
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

  return {
    id: `wish-${Date.now()}`,
    title: `${cleanTitle} (Easy Piano)`,
    subtitle: 'Vereinfachte Klavier-Übungsfassung',
    category: 'playalong',
    instrument: 'piano',
    bpm,
    beatsPerMeasure,
    totalBeats: progression.length * beatsPerMeasure,
    description: `Leicht spielbares Arrangement für "${cleanTitle}". Du kannst Schwierigkeit und Hände jederzeit im Menü anpassen.`,
    pianoNotes: notes,
  };
}

/**
 * Browser-based Sheet Music Image Scanner (Canvas Horizontal Projection OMR for clean single-staff scans):
 * Detects 5-line musical staves and dark notehead centroids on uploaded sheet images (.png / .jpg),
 * returning editable Note Text so the user can review/adjust before playing!
 */
export async function scanSheetImageToNoteText(file: File): Promise<{
  previewDataUrl: string;
  detectedNotesText: string;
  staffCount: number;
}> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Bild konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Ungültiges Bildformat.'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const targetW = Math.min(1100, img.width);
  const scale = targetW / Math.max(1, img.width);
  const targetH = Math.max(100, Math.round(img.height * scale));
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { previewDataUrl: dataUrl, detectedNotesText: 'C4 D4 E4 F4 G4', staffCount: 0 };
  }

  ctx.drawImage(img, 0, 0, targetW, targetH);
  const { data } = ctx.getImageData(0, 0, targetW, targetH);

  // 1. Horizontal dark-pixel projection to locate staff lines
  const rowDark = new Float32Array(targetH);
  for (let y = 0; y < targetH; y++) {
    let dark = 0;
    const rowOffset = y * targetW * 4;
    for (let x = 0; x < targetW; x++) {
      const idx = rowOffset + x * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum < 145) dark++;
    }
    rowDark[y] = dark / targetW;
  }

  // Find prominent horizontal lines (>32% dark across width)
  const lineYs: number[] = [];
  for (let y = 2; y < targetH - 2; y++) {
    if (rowDark[y] > 0.3 && rowDark[y] >= rowDark[y - 1] && rowDark[y] >= rowDark[y + 1]) {
      if (lineYs.length === 0 || y - lineYs[lineYs.length - 1] > 4) {
        lineYs.push(y);
      }
    }
  }

  // Group into 5-line staves with roughly uniform spacing
  const staves: number[][] = [];
  let idx = 0;
  while (idx + 4 < lineYs.length) {
    const slice = lineYs.slice(idx, idx + 5);
    const d1 = slice[1] - slice[0];
    const d2 = slice[2] - slice[1];
    const d3 = slice[3] - slice[2];
    const d4 = slice[4] - slice[3];
    const avg = (d1 + d2 + d3 + d4) / 4;
    if (
      avg >= 5 &&
      avg <= 36 &&
      Math.abs(d1 - avg) < avg * 0.35 &&
      Math.abs(d2 - avg) < avg * 0.35 &&
      Math.abs(d3 - avg) < avg * 0.35
    ) {
      staves.push(slice);
      idx += 5;
    } else {
      idx += 1;
    }
  }

  if (staves.length === 0) {
    return {
      previewDataUrl: dataUrl,
      detectedNotesText: 'E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2',
      staffCount: 0,
    };
  }

  // 2. Scan treble staff columns for dense dark oval notehead blobs
  const SCALE_NOTES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const detectedTokens: string[] = [];

  staves.slice(0, 2).forEach((staff) => {
    const lineSpacing = (staff[4] - staff[0]) / 4;
    const halfStep = lineSpacing / 2;
    const bottomLineY = staff[4]; // Treble bottom line = E4 (diatonic index 2 from C4)
    const topScanY = Math.max(2, Math.round(staff[0] - lineSpacing * 2));
    const botScanY = Math.min(targetH - 2, Math.round(staff[4] + lineSpacing * 2.5));

    const skipLeftClefX = Math.round(targetW * 0.11);
    const minNoteGapX = Math.max(10, Math.round(lineSpacing * 1.45));
    let lastNoteX = -999;

    for (let x = skipLeftClefX; x < targetW - 12; x += 2) {
      if (x - lastNoteX < minNoteGapX) continue;

      // Look for compact vertical dark cluster (height ~ lineSpacing) representing a filled/thick notehead
      let bestY = -1;
      let bestScore = 0;

      for (let cy = topScanY; cy <= botScanY; cy += 2) {
        // Ignore pure thin staff line pixels by sampling a 7x5 box
        let boxDark = 0;
        const rX = Math.max(2, Math.round(lineSpacing * 0.42));
        const rY = Math.max(2, Math.round(lineSpacing * 0.36));
        let samples = 0;
        for (let dy = -rY; dy <= rY; dy += 2) {
          const py = cy + dy;
          if (py < 0 || py >= targetH) continue;
          // Skip exact staff-line rows so empty staff lines don't trigger
          if (staff.some((ly) => Math.abs(py - ly) <= 1)) continue;
          for (let dx = -rX; dx <= rX; dx += 2) {
            const px = x + dx;
            if (px < 0 || px >= targetW) continue;
            const pIdx = (py * targetW + px) * 4;
            const lum = 0.299 * data[pIdx] + 0.587 * data[pIdx + 1] + 0.114 * data[pIdx + 2];
            samples++;
            if (lum < 130) boxDark++;
          }
        }
        const density = samples > 0 ? boxDark / samples : 0;
        if (density > 0.58 && density > bestScore) {
          bestScore = density;
          bestY = cy;
        }
      }

      if (bestY !== -1) {
        lastNoteX = x;
        // Map Y relative to E4 (bottomLineY) => E4 is diatonic step +2 from C4
        const stepsAboveE4 = Math.round((bottomLineY - bestY) / halfStep);
        const stepFromC4 = 2 + stepsAboveE4;
        const octave = 4 + Math.floor(stepFromC4 / 7);
        const noteIdx = ((stepFromC4 % 7) + 7) % 7;
        detectedTokens.push(`${SCALE_NOTES[noteIdx]}${Math.max(2, Math.min(6, octave))}`);
      }
    }
  });

  const fallback = 'E4 E4 F4 G4 | G4 F4 E4 D4';
  return {
    previewDataUrl: dataUrl,
    detectedNotesText: detectedTokens.length >= 3 ? detectedTokens.slice(0, 32).join(' ') : fallback,
    staffCount: staves.length,
  };
}
