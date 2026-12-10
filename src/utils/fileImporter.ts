import { Midi } from '@tonejs/midi';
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

/**
 * Parses a standard .mid / .midi binary file into a playable TaktWerk Exercise
 */
export async function importMidiFile(
  file: File,
  targetInstrument: InstrumentMode,
  dtxMap?: DrumMidiMap,
): Promise<Exercise> {
  const buffer = await file.arrayBuffer();
  const midi = new Midi(buffer);

  const bpm = Math.round(midi.header.tempos[0]?.bpm || 100);
  const timeSig = midi.header.timeSignatures[0]?.timeSignature || [4, 4];
  const beatsPerMeasure = timeSig[0] || 4;
  const secPerBeat = 60 / bpm;

  const cleanTitle = file.name.replace(/\.(mid|midi)$/i, '');

  // Check if user wants drum track or if MIDI file only contains Channel 10 percussion
  const drumTracks = midi.tracks.filter((t) => t.channel === 9 || t.instrument.percussion);
  const nonDrumTracks = midi.tracks.filter((t) => t.channel !== 9 && !t.instrument.percussion && t.notes.length > 0);

  if (targetInstrument === 'drums' || (drumTracks.length > 0 && nonDrumTracks.length === 0)) {
    const sourceTracks = drumTracks.length > 0 ? drumTracks : midi.tracks;
    const rawHits: DrumHitEvent[] = [];
    let maxBeat = beatsPerMeasure;

    sourceTracks.forEach((track) => {
      track.notes.forEach((n, idx) => {
        const startBeat = Number((n.time / secPerBeat).toFixed(3));
        const pad = mapMidiNoteToDrumPad(n.midi, dtxMap);
        rawHits.push({
          id: `imp_dh_${idx}_${n.midi}`,
          pad,
          startBeat,
          accent: n.velocity > 0.82,
          ghost: n.velocity < 0.38,
        });
        if (startBeat + 1 > maxBeat) maxBeat = startBeat + 1;
      });
    });

    rawHits.sort((a, b) => a.startBeat - b.startBeat);
    const totalBeats = Math.ceil(maxBeat / beatsPerMeasure) * beatsPerMeasure;

    return {
      id: `imported-midi-${Date.now()}`,
      title: cleanTitle,
      subtitle: `Importierte MIDI-Datei · ${rawHits.length} Schläge`,
      category: 'imported',
      instrument: 'drums',
      bpm,
      beatsPerMeasure,
      totalBeats: Math.max(beatsPerMeasure, totalBeats),
      description: `Aus "${file.name}" importiertes Schlagzeug-Arrangement.`,
      drumHits: rawHits,
    };
  }

  // Piano Track Import (auto-split Right Hand / Left Hand by track or Middle C split)
  const tracksWithNotes = nonDrumTracks.length > 0 ? nonDrumTracks : midi.tracks.filter((t) => t.notes.length > 0);
  const pianoNotes: PianoNoteEvent[] = [];
  let maxBeat = beatsPerMeasure;

  tracksWithNotes.slice(0, 2).forEach((track, trackIdx) => {
    track.notes.forEach((n, idx) => {
      const startBeat = Number((n.time / secPerBeat).toFixed(3));
      const durationBeats = Math.max(0.25, Number((n.duration / secPerBeat).toFixed(3)));
      const hand: 'right' | 'left' =
        tracksWithNotes.length >= 2 ? (trackIdx === 0 ? 'right' : 'left') : n.midi >= 60 ? 'right' : 'left';

      pianoNotes.push({
        id: `imp_pn_${trackIdx}_${idx}`,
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

  pianoNotes.sort((a, b) => a.startBeat - b.startBeat);
  const totalBeats = Math.ceil(maxBeat / beatsPerMeasure) * beatsPerMeasure;

  return {
    id: `imported-midi-${Date.now()}`,
    title: cleanTitle,
    subtitle: `Importierte MIDI-Datei · ${pianoNotes.length} Noten`,
    category: 'imported',
    instrument: 'piano',
    bpm,
    beatsPerMeasure,
    totalBeats: Math.max(beatsPerMeasure, totalBeats),
    description: `Aus "${file.name}" importiertes Klavierstück. Nutze den Warte-Modus zum Note-für-Note Üben!`,
    pianoNotes,
  };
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

/**
 * Parses uncompressed MusicXML (.musicxml / .xml) directly in the browser.
 * This is the exact format produced by OMR (PDF-zu-Noten) engines like Audiveris & MuseScore!
 */
export async function importMusicXmlFile(file: File): Promise<Exercise> {
  const xmlText = await file.text();
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');

  const parserErr = doc.querySelector('parsererror');
  if (parserErr) {
    throw new Error('Ungültige MusicXML-Datei. Bitte eine unkomprimierte .musicxml oder .xml Datei wählen.');
  }

  const workTitle =
    doc.querySelector('work-title')?.textContent?.trim() ||
    doc.querySelector('movement-title')?.textContent?.trim() ||
    file.name.replace(/\.(musicxml|xml)$/i, '');

  const soundTempo = Number(doc.querySelector('sound[tempo]')?.getAttribute('tempo'));
  const bpm = Number.isFinite(soundTempo) && soundTempo > 20 ? Math.round(soundTempo) : 96;
  const beatsAttr = Number(doc.querySelector('time > beats')?.textContent);
  const beatsPerMeasure = Number.isFinite(beatsAttr) && beatsAttr > 0 ? beatsAttr : 4;

  const pianoNotes: PianoNoteEvent[] = [];
  let divisions = 1;
  let globalMaxBeat = beatsPerMeasure;

  const parts = Array.from(doc.querySelectorAll('part'));
  parts.slice(0, 2).forEach((part, partIdx) => {
    let measureStartBeat = 0;

    const measures = Array.from(part.querySelectorAll('measure'));
    measures.forEach((measure) => {
      const divEl = measure.querySelector('attributes > divisions');
      if (divEl && Number(divEl.textContent) > 0) {
        divisions = Number(divEl.textContent);
      }

      let cursorDivs = 0;
      let lastNoteStartDivs = 0;

      Array.from(measure.children).forEach((child) => {
        if (child.tagName === 'backup') {
          const dur = Number(child.querySelector('duration')?.textContent || 0);
          cursorDivs = Math.max(0, cursorDivs - dur);
          return;
        }
        if (child.tagName === 'forward') {
          const dur = Number(child.querySelector('duration')?.textContent || 0);
          cursorDivs += dur;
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
          const staffNum = Number(child.querySelector('staff')?.textContent ?? (partIdx === 1 ? 2 : 1));
          const fingerNum = Number(child.querySelector('notations > technical > fingering')?.textContent);

          const midi = (octave + 1) * 12 + (STEP_TO_SEMITONE[step] ?? 0) + alter;
          const startBeat = Number((measureStartBeat + noteStartDivs / divisions).toFixed(3));
          const durationBeats = Math.max(0.25, Number((durDivs / divisions).toFixed(3)));
          const hand: 'right' | 'left' = staffNum === 2 || (staffNum !== 1 && midi < 60) ? 'left' : midi < 58 && staffNum !== 1 ? 'left' : staffNum === 2 ? 'left' : midi < 55 ? 'left' : 'right';

          pianoNotes.push({
            id: `xml_${partIdx}_${pianoNotes.length}`,
            midi,
            startBeat,
            durationBeats,
            hand,
            finger: Number.isFinite(fingerNum) && fingerNum >= 1 && fingerNum <= 5 ? fingerNum : undefined,
          });

          if (startBeat + durationBeats > globalMaxBeat) {
            globalMaxBeat = startBeat + durationBeats;
          }
        }

        if (!isChord) {
          lastNoteStartDivs = cursorDivs;
          cursorDivs += durDivs;
        }
      });

      measureStartBeat += beatsPerMeasure;
    });
  });

  if (pianoNotes.length === 0) {
    throw new Error('Keine spielbaren Klaviernoten in dieser MusicXML-Datei gefunden.');
  }

  pianoNotes.sort((a, b) => a.startBeat - b.startBeat);
  const totalBeats = Math.ceil(globalMaxBeat / beatsPerMeasure) * beatsPerMeasure;

  return {
    id: `imported-xml-${Date.now()}`,
    title: workTitle,
    subtitle: `MusicXML Import · ${pianoNotes.length} Noten`,
    category: 'imported',
    instrument: 'piano',
    bpm,
    beatsPerMeasure,
    totalBeats,
    description: `Importierte MusicXML-Partitur ("${file.name}"). Direkt kompatibel mit Notenblatt- und Balken-Ansicht.`,
    pianoNotes,
  };
}
