import { Midi } from '@tonejs/midi';
import JSZip from 'jszip';
import type {
  DrumHitEvent,
  DrumMidiMap,
  DrumPadId,
  Exercise,
  InstrumentMode,
  PianoNoteEvent,
} from '../types/music';
import { DEFAULT_YAMAHA_DTX_MAP } from '../types/music';

function mapMidiNoteToDrumPad(midiNote: number, dtxMap: DrumMidiMap = DEFAULT_YAMAHA_DTX_MAP): DrumPadId {
  for (const [padId, notes] of Object.entries(dtxMap) as [DrumPadId, number[]][]) {
    if (notes.includes(midiNote)) {
      return padId;
    }
  }
  if (midiNote <= 36) return 'kick';
  if (midiNote <= 40) return 'snare';
  if (midiNote === 42 || midiNote === 44) return 'hihat_closed';
  if (midiNote === 46) return 'hihat_open';
  if (midiNote >= 49) return 'crash';
  return 'snare';
}

const KEY_TO_FIFTHS_MAJOR: Record<string, number> = {
  Cb: -7,
  Gb: -6,
  Db: -5,
  Ab: -4,
  Eb: -3,
  Bb: -2,
  F: -1,
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5,
  'F#': 6,
  'C#': 7,
};

const KEY_TO_FIFTHS_MINOR: Record<string, number> = {
  Ab: -7,
  Eb: -6,
  Bb: -5,
  F: -4,
  C: -3,
  G: -2,
  D: -1,
  A: 0,
  E: 1,
  B: 2,
  'F#': 3,
  'C#': 4,
  'G#': 5,
  'D#': 6,
  'A#': 7,
};

function extractKeyFifths(midi: Midi): number | undefined {
  const ks = midi.header.keySignatures[0];
  if (!ks || !ks.key) return undefined;
  if (ks.scale === 'minor') {
    return KEY_TO_FIFTHS_MINOR[ks.key] ?? 0;
  }
  return KEY_TO_FIFTHS_MAJOR[ks.key] ?? 0;
}

function classifyTrackHand(
  trackName: string,
  trackAvgMidi: number,
  allTrackAvgs: number[],
  trackIndex: number,
): 'right' | 'left' {
  const lower = (trackName || '').toLowerCase();
  if (/\b(lh|left|lower|down|bass|links|bassschl)\b|^two\b|^lower|^down|^lh|^bass/.test(lower)) {
    return 'left';
  }
  if (/\b(rh|right|upper|up|treble|rechts|violinschl)\b|^one\b|^upper|^up|^rh|^treble/.test(lower)) {
    return 'right';
  }
  if (allTrackAvgs.length >= 2) {
    const sorted = [...allTrackAvgs].sort((a, b) => b - a);
    const maxAvg = sorted[0];
    const minAvg = sorted[sorted.length - 1];
    if (maxAvg - minAvg >= 4) {
      const midPoint = (maxAvg + minAvg) / 2;
      return trackAvgMidi >= midPoint ? 'right' : 'left';
    }
    return trackIndex === 0 ? 'right' : 'left';
  }
  return trackAvgMidi >= 60 ? 'right' : 'left';
}

export interface MidiParseOverrides {
  id?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  category?: Exercise['category'];
  bpm?: number;
  keySignatureFifths?: number;
}

/**
 * Tick-accurate MIDI buffer parser.
 * Uses exact score ticks (n.ticks / ppq) when available so mid-piece tempo fluctuations
 * or ritardandos never desynchronize measure barlines on full-length scores.
 */
export function parseMidiBufferToExercise(
  buffer: ArrayBuffer,
  fileName: string,
  targetInstrument: InstrumentMode,
  dtxMap?: DrumMidiMap,
  overrides?: MidiParseOverrides,
): Exercise {
  const midi = new Midi(buffer);
  const ppq = midi.header.ppq || 480;

  const rawQuarterBpm = midi.header.tempos[0]?.bpm || 100;
  const timeSig = midi.header.timeSignatures[0]?.timeSignature || [4, 4];
  const tsNum = timeSig[0] || 4;
  const tsDen = timeSig[1] || 4;

  // Map score time signatures cleanly onto integer measure beats
  let ticksPerBeat = ppq;
  let beatsPerMeasure = tsNum;
  let defaultBpm = Math.round(rawQuarterBpm);

  if (tsDen === 8) {
    // 3/8, 6/8, 9/8, 12/8: 1 eighth-note = 1 beat -> exact integer measures & comfortable notation spacing
    ticksPerBeat = ppq * 0.5;
    beatsPerMeasure = tsNum;
    defaultBpm = Math.min(184, Math.max(48, Math.round(rawQuarterBpm * 2)));
  } else if (tsDen === 2) {
    // 2/2 Alla Breve -> 4 quarter-note beats per measure
    ticksPerBeat = ppq;
    beatsPerMeasure = tsNum * 2;
    defaultBpm = Math.min(184, Math.max(44, Math.round(rawQuarterBpm)));
  } else {
    ticksPerBeat = ppq * (4 / tsDen);
    beatsPerMeasure = tsNum;
    defaultBpm = Math.min(188, Math.max(44, Math.round(rawQuarterBpm)));
  }

  const bpm = overrides?.bpm ?? defaultBpm;
  const cleanTitle = overrides?.title || fileName.replace(/\.(mid|midi)$/i, '');

  const drumTracks = midi.tracks.filter((t) => t.channel === 9 || t.instrument.percussion);
  const nonDrumTracks = midi.tracks.filter(
    (t) => t.channel !== 9 && !t.instrument.percussion && t.notes.length > 0,
  );

  if (targetInstrument === 'drums' || (drumTracks.length > 0 && nonDrumTracks.length === 0)) {
    const sourceTracks = drumTracks.length > 0 ? drumTracks : midi.tracks;
    const rawHits: DrumHitEvent[] = [];
    let maxBeat = beatsPerMeasure;

    sourceTracks.forEach((track) => {
      track.notes.forEach((n, idx) => {
        const startBeat = Number((n.ticks / ticksPerBeat).toFixed(3));
        const pad = mapMidiNoteToDrumPad(n.midi, dtxMap);
        rawHits.push({
          id: `imp_dh_${idx}_${n.midi}`,
          pad,
          startBeat,
          accent: n.velocity > 0.82,
          ghost: n.velocity < 0.38,
        });
        if (startBeat + 0.5 > maxBeat) maxBeat = startBeat + 0.5;
      });
    });

    rawHits.sort((a, b) => a.startBeat - b.startBeat);
    const totalBeats = Math.max(beatsPerMeasure, Math.ceil(maxBeat / beatsPerMeasure) * beatsPerMeasure);

    return {
      id: overrides?.id || `imported-midi-${Date.now()}`,
      title: cleanTitle,
      subtitle: overrides?.subtitle || `Importierte MIDI-Datei · ${rawHits.length} Schläge`,
      category: overrides?.category || 'imported',
      instrument: 'drums',
      bpm,
      beatsPerMeasure,
      totalBeats,
      measuresCount: Math.round(totalBeats / beatsPerMeasure),
      description: overrides?.description || `Aus "${fileName}" importiertes Schlagzeug-Arrangement.`,
      drumHits: rawHits,
    };
  }

  // Full-length Piano Score Import (supports 1, 2, or multi-voice tracks!)
  const tracksWithNotes =
    nonDrumTracks.length > 0 ? nonDrumTracks : midi.tracks.filter((t) => t.notes.length > 0);

  const trackAvgs = tracksWithNotes.map((t) => {
    const sum = t.notes.reduce((acc, n) => acc + n.midi, 0);
    return sum / Math.max(1, t.notes.length);
  });

  const pianoNotes: PianoNoteEvent[] = [];
  let maxBeat = beatsPerMeasure;

  tracksWithNotes.forEach((track, trackIdx) => {
    const trackHand =
      tracksWithNotes.length >= 2
        ? classifyTrackHand(track.name, trackAvgs[trackIdx], trackAvgs, trackIdx)
        : null;

    track.notes.forEach((n, idx) => {
      const startBeat = Number((n.ticks / ticksPerBeat).toFixed(3));
      const rawDur = n.durationTicks > 0 ? n.durationTicks / ticksPerBeat : 0.5;
      const durationBeats = Math.max(0.125, Number(rawDur.toFixed(3)));
      const hand: 'right' | 'left' = trackHand ?? (n.midi >= 60 ? 'right' : 'left');

      pianoNotes.push({
        id: `pn_${trackIdx}_${idx}`,
        midi: n.midi,
        startBeat,
        durationBeats,
        hand,
      });

      if (startBeat + durationBeats > maxBeat) {
        maxBeat = startBeat + durationBeats;
      }
    });
  });

  pianoNotes.sort((a, b) => a.startBeat - b.startBeat || b.midi - a.midi);
  const totalBeats = Math.max(beatsPerMeasure, Math.ceil((maxBeat - 0.02) / beatsPerMeasure) * beatsPerMeasure);
  const measuresCount = Math.max(1, Math.round(totalBeats / beatsPerMeasure));
  const detectedFifths = overrides?.keySignatureFifths ?? extractKeyFifths(midi);

  return {
    id: overrides?.id || `imported-midi-${Date.now()}`,
    title: cleanTitle,
    subtitle:
      overrides?.subtitle ||
      `Importierte MIDI-Partitur · ${measuresCount} Takte · ${pianoNotes.length} Noten`,
    category: overrides?.category || 'imported',
    instrument: 'piano',
    bpm,
    beatsPerMeasure,
    totalBeats,
    measuresCount,
    keySignatureFifths: detectedFifths,
    description:
      overrides?.description ||
      `Aus "${fileName}" importiertes vollständiges Klavierstück (${measuresCount} Takte). Nutze Warte-Modus, A–B Loop oder Easy-Piano!`,
    pianoNotes,
  };
}

/**
 * Parses a standard .mid / .midi binary file into a playable TaktWerk Exercise
 */
export async function importMidiFile(
  file: File,
  targetInstrument: InstrumentMode,
  dtxMap?: DrumMidiMap,
): Promise<Exercise> {
  const buffer = await file.arrayBuffer();
  return parseMidiBufferToExercise(buffer, file.name, targetInstrument, dtxMap);
}

const STEP_TO_SEMITONE: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

async function extractMusicXmlString(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.mxl')) {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    // Standard MXL container points to rootfile in META-INF/container.xml
    const containerFile = zip.file('META-INF/container.xml');
    if (containerFile) {
      const containerXml = await containerFile.async('string');
      const m = containerXml.match(/full-path="([^"]+)"/);
      if (m && m[1] && zip.file(m[1])) {
        return zip.file(m[1])!.async('string');
      }
    }
    // Fallback: pick first .xml / .musicxml outside META-INF
    const xmlEntry = Object.keys(zip.files).find(
      (name) =>
        !name.startsWith('META-INF') &&
        (name.toLowerCase().endsWith('.xml') || name.toLowerCase().endsWith('.musicxml')),
    );
    if (!xmlEntry) {
      throw new Error('Keine gültige MusicXML-Partitur im .mxl Archiv gefunden.');
    }
    return zip.file(xmlEntry)!.async('string');
  }
  return file.text();
}

/**
 * Parses uncompressed MusicXML (.musicxml / .xml) AND compressed MusicXML (.mxl) directly in the browser.
 * Includes full tie-merging, key signature extraction, and multi-staff Right/Left hand assignment.
 */
export async function importMusicXmlFile(file: File): Promise<Exercise> {
  const xmlText = await extractMusicXmlString(file);
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');

  const parserErr = doc.querySelector('parsererror');
  if (parserErr) {
    throw new Error('Ungültige MusicXML-Datei. Bitte eine gültige .musicxml, .mxl oder .xml Datei wählen.');
  }

  const workTitle =
    doc.querySelector('work-title')?.textContent?.trim() ||
    doc.querySelector('movement-title')?.textContent?.trim() ||
    file.name.replace(/\.(musicxml|mxl|xml)$/i, '');

  const soundTempo = Number(doc.querySelector('sound[tempo]')?.getAttribute('tempo'));
  const metronomePerMin = Number(doc.querySelector('direction-type > metronome > per-minute')?.textContent);
  const rawBpm =
    Number.isFinite(soundTempo) && soundTempo > 20
      ? soundTempo
      : Number.isFinite(metronomePerMin) && metronomePerMin > 20
        ? metronomePerMin
        : 92;

  const initialBeatsAttr = Number(doc.querySelector('time > beats')?.textContent);
  const initialBeatTypeAttr = Number(doc.querySelector('time > beat-type')?.textContent) || 4;
  const beatScale = initialBeatTypeAttr === 8 ? 2 : 1;
  const beatsPerMeasure =
    Number.isFinite(initialBeatsAttr) && initialBeatsAttr > 0
      ? initialBeatTypeAttr === 2
        ? initialBeatsAttr * 2
        : initialBeatsAttr
      : 4;

  const bpm = Math.min(188, Math.max(44, Math.round(rawBpm * (initialBeatTypeAttr === 8 ? 1.5 : 1))));
  const fifthsEl = doc.querySelector('attributes > key > fifths');
  const keySignatureFifths = fifthsEl ? Number(fifthsEl.textContent || 0) : undefined;

  const pianoNotes: PianoNoteEvent[] = [];
  let globalMaxBeat = beatsPerMeasure;

  const parts = Array.from(doc.querySelectorAll('part'));
  const totalParts = parts.length;

  parts.slice(0, 2).forEach((part, partIdx) => {
    let divisions = 1;
    let measureStartBeat = 0;
    let currentMeasureBeats = beatsPerMeasure;
    // Active tied notes keyed by `${hand}_${midi}` -> index in pianoNotes
    const openTies = new Map<string, number>();

    const measures = Array.from(part.querySelectorAll('measure'));
    measures.forEach((measure) => {
      const divEl = measure.querySelector('attributes > divisions');
      if (divEl && Number(divEl.textContent) > 0) {
        divisions = Number(divEl.textContent);
      }
      const mBeats = Number(measure.querySelector('attributes > time > beats')?.textContent);
      const mBeatType = Number(measure.querySelector('attributes > time > beat-type')?.textContent);
      if (Number.isFinite(mBeats) && mBeats > 0) {
        if (mBeatType === 8) {
          currentMeasureBeats = mBeats;
        } else if (mBeatType === 2) {
          currentMeasureBeats = mBeats * 2;
        } else if (Number.isFinite(mBeatType) && mBeatType > 0) {
          currentMeasureBeats = mBeats * (4 / mBeatType) * beatScale;
        } else {
          currentMeasureBeats = mBeats;
        }
      }

      let cursorDivs = 0;
      let lastNoteStartDivs = 0;
      let maxCursorDivs = 0;

      Array.from(measure.children).forEach((child) => {
        if (child.tagName === 'backup') {
          const dur = Number(child.querySelector('duration')?.textContent || 0);
          cursorDivs = Math.max(0, cursorDivs - dur);
          return;
        }
        if (child.tagName === 'forward') {
          const dur = Number(child.querySelector('duration')?.textContent || 0);
          cursorDivs += dur;
          if (cursorDivs > maxCursorDivs) maxCursorDivs = cursorDivs;
          return;
        }
        if (child.tagName !== 'note') return;

        const isRest = child.querySelector('rest') !== null;
        const isChord = child.querySelector('chord') !== null;
        const isGrace = child.querySelector('grace') !== null;
        if (isGrace) return;

        const durDivs = Number(child.querySelector('duration')?.textContent || divisions);
        const noteStartDivs = isChord ? lastNoteStartDivs : cursorDivs;

        if (!isRest) {
          const step = child.querySelector('pitch > step')?.textContent?.trim() || 'C';
          const octave = Number(child.querySelector('pitch > octave')?.textContent ?? 4);
          const alter = Number(child.querySelector('pitch > alter')?.textContent ?? 0);
          const staffText = child.querySelector('staff')?.textContent;
          const staffNum = staffText ? Number(staffText) : totalParts >= 2 && partIdx === 1 ? 2 : undefined;
          const fingerNum = Number(child.querySelector('notations > technical > fingering')?.textContent);

          const midi = (octave + 1) * 12 + (STEP_TO_SEMITONE[step] ?? 0) + alter;
          const startBeat = Number((measureStartBeat + (noteStartDivs / divisions) * beatScale).toFixed(3));
          const durationBeats = Math.max(0.125, Number(((durDivs / divisions) * beatScale).toFixed(3)));

          const hand: 'right' | 'left' =
            staffNum === 2 ? 'left' : staffNum === 1 ? 'right' : midi >= 60 ? 'right' : 'left';

          const tieEls = Array.from(child.querySelectorAll('tie'));
          const isTieStop = tieEls.some((el) => el.getAttribute('type') === 'stop');
          const isTieStart = tieEls.some((el) => el.getAttribute('type') === 'start');
          const tieKey = `${hand}_${midi}`;

          if (isTieStop && openTies.has(tieKey)) {
            const prevIdx = openTies.get(tieKey)!;
            pianoNotes[prevIdx].durationBeats = Number(
              (pianoNotes[prevIdx].durationBeats + durationBeats).toFixed(3),
            );
            const updatedEnd = pianoNotes[prevIdx].startBeat + pianoNotes[prevIdx].durationBeats;
            if (updatedEnd > globalMaxBeat) globalMaxBeat = updatedEnd;
            if (!isTieStart) {
              openTies.delete(tieKey);
            }
          } else {
            const nextIdx = pianoNotes.length;
            pianoNotes.push({
              id: `xml_${partIdx}_${nextIdx}`,
              midi,
              startBeat,
              durationBeats,
              hand,
              finger: Number.isFinite(fingerNum) && fingerNum >= 1 && fingerNum <= 5 ? fingerNum : undefined,
            });
            if (isTieStart) {
              openTies.set(tieKey, nextIdx);
            }
            if (startBeat + durationBeats > globalMaxBeat) {
              globalMaxBeat = startBeat + durationBeats;
            }
          }
        }

        if (!isChord) {
          lastNoteStartDivs = cursorDivs;
          cursorDivs += durDivs;
          if (cursorDivs > maxCursorDivs) maxCursorDivs = cursorDivs;
        }
      });

      const actualMeasureBeats =
        maxCursorDivs > 0 ? Math.min(currentMeasureBeats, (maxCursorDivs / divisions) * beatScale) : currentMeasureBeats;
      // Handle short pickup (anacrusis) first measure accurately!
      measureStartBeat += measures.indexOf(measure) === 0 && actualMeasureBeats < currentMeasureBeats * 0.9
        ? actualMeasureBeats
        : currentMeasureBeats;
    });
  });

  if (pianoNotes.length === 0) {
    throw new Error('Keine spielbaren Klaviernoten in dieser MusicXML-Datei gefunden.');
  }

  pianoNotes.sort((a, b) => a.startBeat - b.startBeat || b.midi - a.midi);
  const totalBeats = Math.max(beatsPerMeasure, Math.ceil((globalMaxBeat - 0.02) / beatsPerMeasure) * beatsPerMeasure);
  const measuresCount = Math.max(1, Math.round(totalBeats / beatsPerMeasure));

  return {
    id: `imported-xml-${Date.now()}`,
    title: workTitle,
    subtitle: `MusicXML Partitur · ${measuresCount} Takte · ${pianoNotes.length} Noten`,
    category: 'imported',
    instrument: 'piano',
    bpm,
    beatsPerMeasure,
    totalBeats,
    measuresCount,
    keySignatureFifths,
    description: `Importierte MusicXML-Partitur ("${file.name}", ${measuresCount} Takte). Direkt spielbar mit Warte-Modus, A–B Loop und Easy-Piano!`,
    pianoNotes,
  };
}
