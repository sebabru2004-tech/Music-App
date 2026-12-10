import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Drum, Pause, Piano, Play, RotateCcw, ScanLine, SlidersHorizontal } from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { DrumKitPads } from './components/DrumKitPads';
import { DrumStageView } from './components/DrumStageView';
import { LibraryAndScanModal } from './components/LibraryAndScanModal';
import { PianoKeyboard } from './components/PianoKeyboard';
import { PianoSheetView } from './components/PianoSheetView';
import { PianoWaterfallView } from './components/PianoWaterfallView';
import { PracticeTimelineBar } from './components/PracticeTimelineBar';
import { SettingsDrawer } from './components/SettingsDrawer';
import { BUILT_IN_EXERCISES } from './data/exercises';
import { FAMOUS_PIANO_SONGS, type PianoDifficulty, simplifyPianoNotes } from './data/famousSongs';
import { loadFullCatalogExercise } from './data/songCatalog';
import { midiManager } from './midi/midiManager';
import type {
  DrumMidiMap,
  DrumPadId,
  DrumViewMode,
  Exercise,
  HandFilter,
  HitEvaluation,
  InstrumentMode,
  MidiDeviceSummary,
  PianoViewMode,
  PracticeMode,
} from './types/music';
import { DEFAULT_YAMAHA_DTX_MAP, DRUM_PADS, midiToNoteName } from './types/music';

const DTX_STORAGE_KEY = 'taktwerk_yamaha_dtx_map_v1';
const FAVORITES_STORAGE_KEY = 'taktwerk_favorites_v1';
const RECENT_STORAGE_KEY = 'taktwerk_recent_v1';

// Merge full-length Famous Piano Songs + Drum & Piano Workouts without duplicates
const INITIAL_EXERCISES: Exercise[] = [
  ...FAMOUS_PIANO_SONGS,
  ...BUILT_IN_EXERCISES.filter((ex) => !FAMOUS_PIANO_SONGS.some((f) => f.id === ex.id)),
];

const PIANO_KEY_SHORTCUTS: Record<string, number> = {
  a: 60,
  w: 61,
  s: 62,
  e: 63,
  d: 64,
  f: 65,
  t: 66,
  g: 67,
  z: 68,
  y: 68,
  h: 69,
  u: 70,
  j: 71,
  k: 72,
  o: 73,
  l: 74,
};

const DRUM_KEY_SHORTCUTS: Record<string, DrumPadId> = {
  ' ': 'kick',
  v: 'kick',
  f: 'snare',
  d: 'snare',
  j: 'hihat_closed',
  u: 'hihat_open',
  r: 'tom_high',
  t: 'tom_mid',
  g: 'tom_floor',
  y: 'crash',
  z: 'crash',
  i: 'ride',
};

function loadSavedDtxMap(): DrumMidiMap {
  try {
    const raw = localStorage.getItem(DTX_STORAGE_KEY);
    if (!raw) return DEFAULT_YAMAHA_DTX_MAP;
    const parsed = JSON.parse(raw) as Partial<DrumMidiMap>;
    return { ...DEFAULT_YAMAHA_DTX_MAP, ...parsed };
  } catch {
    return DEFAULT_YAMAHA_DTX_MAP;
  }
}

function loadSavedFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return new Set(['piano-fuer-elise', 'piano-bach-prelude-c', 'piano-gymnopedie']);
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function loadSavedRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return ['piano-fuer-elise'];
    return JSON.parse(raw) as string[];
  } catch {
    return ['piano-fuer-elise'];
  }
}

export function App() {
  const [exercises, setExercises] = useState<Exercise[]>(INITIAL_EXERCISES);
  const [instrument, setInstrument] = useState<InstrumentMode>('piano');
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>('piano-fuer-elise');
  const [isLoadingScore, setIsLoadingScore] = useState<boolean>(false);

  // Discovery Persistence (Favorites & Recently Practised)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(loadSavedFavorites);
  const [recentIds, setRecentIds] = useState<string[]>(loadSavedRecent);

  // Calm Display & Practice Personalization (managed inside SettingsDrawer)
  const [pianoView, setPianoView] = useState<PianoViewMode>('both');
  const [drumView, setDrumView] = useState<DrumViewMode>('notation');
  const [showKeyHints, setShowKeyHints] = useState<boolean>(false);
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('wait');
  const [handFilter, setHandFilter] = useState<HandFilter>('both');
  const [difficulty, setDifficulty] = useState<PianoDifficulty>('very_easy');
  const [easyKeyWhiteOnly, setEasyKeyWhiteOnly] = useState<boolean>(false);

  // Transport, Tempo & Section Practice (A-B Loop)
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [demoAutoPlay, setDemoAutoPlay] = useState<boolean>(false);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(true);
  const [metronomeOn, setMetronomeOn] = useState<boolean>(true);
  const [autoSpeedUp, setAutoSpeedUp] = useState<boolean>(false);
  const [bpm, setBpm] = useState<number>(126);
  const [currentBeat, setCurrentBeat] = useState<number>(0);
  const [loopRangeMeasures, setLoopRangeMeasures] = useState<{
    startMeasure: number;
    endMeasure: number;
  } | null>(null);
  const [pendingLoopStartMeasure, setPendingLoopStartMeasure] = useState<number | null>(null);

  // Hit & MIDI Tracking
  const [hitIds, setHitIds] = useState<Set<string>>(new Set());
  const [activeMidiNotes, setActiveMidiNotes] = useState<Set<number>>(new Set());
  const [activeDrumPads, setActiveDrumPads] = useState<Set<DrumPadId>>(new Set());
  const [evaluation, setEvaluation] = useState<HitEvaluation | null>(null);
  const [stats, setStats] = useState<{ hits: number; total: number }>({ hits: 0, total: 0 });

  // Menus & Modals
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [libraryModalState, setLibraryModalState] = useState<{
    open: boolean;
    tab: 'library' | 'wish' | 'scan';
  }>({ open: false, tab: 'library' });

  // Hardware MIDI
  const [midiDevices, setMidiDevices] = useState<MidiDeviceSummary[]>([]);
  const [midiSupported, setMidiSupported] = useState<boolean>(midiManager.supported);
  const [lastMidiMsg, setLastMidiMsg] = useState<string>('');
  const [muteSynth, setMuteSynth] = useState<boolean>(false);
  const [dtxMap, setDtxMap] = useState<DrumMidiMap>(loadSavedDtxMap);
  const [learningPad, setLearningPad] = useState<DrumPadId | null>(null);

  // Animation & Seek Refs
  const beatRef = useRef<number>(0);
  const seekFloorBeatRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(0);
  const hitIdsRef = useRef<Set<string>>(new Set());
  const missedIdsRef = useRef<Set<string>>(new Set());
  const playedAutoIdsRef = useRef<Set<string>>(new Set());
  const playedBackingIdsRef = useRef<Set<number>>(new Set());
  const lastMetronomeBeatRef = useRef<number>(-1);

  const rawExercise = useMemo(() => {
    const found = exercises.find((e) => e.id === selectedExerciseId);
    if (found && found.instrument === instrument) return found;
    return exercises.find((e) => e.instrument === instrument) || exercises[0];
  }, [exercises, selectedExerciseId, instrument]);

  // Lazily load full-length public-domain MIDI scores from ./songs/*.mid on demand
  useEffect(() => {
    if (!rawExercise.midiUrl || (rawExercise.pianoNotes && rawExercise.pianoNotes.length > 0)) {
      return;
    }
    let cancelled = false;
    setIsLoadingScore(true);

    loadFullCatalogExercise(rawExercise)
      .then((loaded) => {
        if (cancelled) return;
        setExercises((prev) => prev.map((item) => (item.id === loaded.id ? loaded : item)));
      })
      .catch((err) => {
        console.error('Fehler beim Laden der Partitur:', err);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingScore(false);
      });

    return () => {
      cancelled = true;
    };
  }, [rawExercise]);

  // Apply Easy-Piano Simplifier dynamically across any full-length Piano piece
  const activePianoNotes = useMemo(() => {
    if (rawExercise.instrument !== 'piano' || !rawExercise.pianoNotes) return [];
    return simplifyPianoNotes(
      rawExercise.pianoNotes,
      difficulty,
      rawExercise.beatsPerMeasure,
      easyKeyWhiteOnly,
    );
  }, [rawExercise, difficulty, easyKeyWhiteOnly]);

  const preferFlats = useMemo(
    () => !easyKeyWhiteOnly && (rawExercise.keySignatureFifths ?? 0) < 0,
    [easyKeyWhiteOnly, rawExercise.keySignatureFifths],
  );

  const { minMidi, maxMidi } = useMemo(() => {
    if (activePianoNotes.length === 0) return { minMidi: 36, maxMidi: 84 };
    let lo = 48;
    let hi = 76;
    activePianoNotes.forEach((n) => {
      if (n.midi < lo) lo = n.midi;
      if (n.midi > hi) hi = n.midi;
    });
    const snappedLo = Math.max(21, Math.floor((lo - 2) / 12) * 12);
    const snappedHi = Math.min(108, Math.ceil((hi + 3) / 12) * 12);
    return { minMidi: Math.min(36, snappedLo), maxMidi: Math.max(84, snappedHi) };
  }, [activePianoNotes]);

  const seekToBeat = useCallback((targetBeat: number) => {
    const safeBeat = Math.max(0, targetBeat);
    beatRef.current = safeBeat;
    seekFloorBeatRef.current = safeBeat;
    setCurrentBeat(safeBeat);
    hitIdsRef.current = new Set();
    missedIdsRef.current = new Set();
    playedAutoIdsRef.current = new Set();
    playedBackingIdsRef.current = new Set();
    lastMetronomeBeatRef.current = Math.floor(safeBeat) - 1;
    setHitIds(new Set());
    setEvaluation(null);
  }, []);

  const resetSession = useCallback(
    (targetBpm?: number) => {
      const startBeat = loopRangeMeasures
        ? (loopRangeMeasures.startMeasure - 1) * rawExercise.beatsPerMeasure
        : 0;
      seekToBeat(startBeat);
      setStats({ hits: 0, total: 0 });
      if (targetBpm !== undefined) setBpm(targetBpm);
    },
    [loopRangeMeasures, rawExercise.beatsPerMeasure, seekToBeat],
  );

  // Reset hit tracking whenever difficulty or Easy-Key changes so simplified notes align cleanly
  useEffect(() => {
    seekToBeat(beatRef.current);
  }, [difficulty, easyKeyWhiteOnly, seekToBeat]);

  const recordRecentPiece = useCallback((id: string) => {
    setRecentIds((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, 14);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setFavoriteIds((prev) => {
      const copy = new Set(prev);
      if (copy.has(id)) copy.delete(id);
      else copy.add(id);
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(Array.from(copy)));
      } catch {
        // ignore
      }
      return copy;
    });
  }, []);

  const selectExercise = useCallback(
    (ex: Exercise) => {
      setIsPlaying(false);
      setDemoAutoPlay(false);
      setLoopRangeMeasures(null);
      setPendingLoopStartMeasure(null);
      setInstrument(ex.instrument);
      setSelectedExerciseId(ex.id);
      recordRecentPiece(ex.id);
      if (ex.instrument === 'drums') {
        setPracticeMode('rhythm');
      } else {
        setPracticeMode('wait');
      }
      seekToBeat(0);
      setStats({ hits: 0, total: 0 });
      setBpm(ex.bpm);
    },
    [recordRecentPiece, seekToBeat],
  );

  const switchInstrument = (next: InstrumentMode) => {
    if (next === instrument) return;
    const first = exercises.find((e) => e.instrument === next);
    if (first) selectExercise(first);
  };

  const handleSeekToMeasure = useCallback(
    (measure1Indexed: number) => {
      const targetBeat = Math.max(0, (measure1Indexed - 1) * rawExercise.beatsPerMeasure);
      seekToBeat(targetBeat);
    },
    [rawExercise.beatsPerMeasure, seekToBeat],
  );

  const handleSetOrClearABLoop = useCallback(
    (explicitRange?: { startMeasure: number; endMeasure: number } | null) => {
      const measuresCount = Math.max(1, Math.ceil(rawExercise.totalBeats / rawExercise.beatsPerMeasure));
      if (explicitRange === null) {
        setLoopRangeMeasures(null);
        setPendingLoopStartMeasure(null);
        return;
      }
      if (explicitRange) {
        setLoopRangeMeasures(explicitRange);
        setPendingLoopStartMeasure(null);
        seekToBeat((explicitRange.startMeasure - 1) * rawExercise.beatsPerMeasure);
        return;
      }

      const curMeasure = Math.min(
        measuresCount,
        Math.max(1, Math.floor(beatRef.current / rawExercise.beatsPerMeasure) + 1),
      );
      if (pendingLoopStartMeasure === null) {
        setPendingLoopStartMeasure(curMeasure);
      } else {
        const startM = Math.min(pendingLoopStartMeasure, curMeasure);
        const endM =
          curMeasure === pendingLoopStartMeasure
            ? Math.min(measuresCount, startM + 3)
            : Math.max(pendingLoopStartMeasure, curMeasure);
        setLoopRangeMeasures({ startMeasure: startM, endMeasure: endM });
        setPendingLoopStartMeasure(null);
        seekToBeat((startM - 1) * rawExercise.beatsPerMeasure);
      }
    },
    [pendingLoopStartMeasure, rawExercise.beatsPerMeasure, rawExercise.totalBeats, seekToBeat],
  );

  useEffect(() => {
    const unsub = midiManager.onDevicesChange((devs, supported) => {
      setMidiDevices(devs);
      setMidiSupported(supported);
    });
    void midiManager.init();
    return unsub;
  }, []);

  const isPianoNoteRequiredByUser = useCallback(
    (hand: 'right' | 'left') => handFilter === 'both' || handFilter === hand,
    [handFilter],
  );

  const { expectedRightMidis, expectedLeftMidis, allExpectedMidis, expectedDrumPads } = useMemo(() => {
    const rh = new Set<number>();
    const lh = new Set<number>();
    const allM = new Set<number>();
    const pads = new Set<DrumPadId>();
    const floorBeat = seekFloorBeatRef.current - 0.04;

    if (rawExercise.instrument === 'piano') {
      const win = practiceMode === 'wait' ? 0.14 : 0.28;
      activePianoNotes.forEach((n) => {
        if (n.startBeat < floorBeat || hitIds.has(n.id) || !isPianoNoteRequiredByUser(n.hand)) return;
        if (Math.abs(n.startBeat - currentBeat) <= win) {
          allM.add(n.midi);
          if (n.hand === 'right') rh.add(n.midi);
          else lh.add(n.midi);
        }
      });
    } else if (rawExercise.drumHits) {
      const win = practiceMode === 'wait' ? 0.12 : 0.24;
      rawExercise.drumHits.forEach((h) => {
        if (h.startBeat >= floorBeat && !hitIds.has(h.id) && Math.abs(h.startBeat - currentBeat) <= win) {
          pads.add(h.pad);
        }
      });
    }

    return {
      expectedRightMidis: rh,
      expectedLeftMidis: lh,
      allExpectedMidis: allM,
      expectedDrumPads: pads,
    };
  }, [rawExercise, activePianoNotes, currentBeat, hitIds, practiceMode, isPianoNoteRequiredByUser]);

  const handleUserPianoPress = useCallback(
    (midi: number, velocity = 0.8, playAudio = true) => {
      if (playAudio) soundEngine.playPianoNote(midi, velocity);
      setActiveMidiNotes((prev) => new Set(prev).add(midi));

      if (rawExercise.instrument !== 'piano') return;
      const bNow = beatRef.current;
      const floorBeat = seekFloorBeatRef.current - 0.04;

      if (practiceMode === 'wait' && !demoAutoPlay) {
        const pending = activePianoNotes.filter(
          (n) =>
            n.startBeat >= floorBeat &&
            !hitIdsRef.current.has(n.id) &&
            isPianoNoteRequiredByUser(n.hand),
        );
        if (pending.length === 0) return;
        const nextBeat = pending[0].startBeat;

        if (Math.abs(bNow - nextBeat) <= 0.38 || !isPlaying) {
          const chordNotes = pending.filter((n) => Math.abs(n.startBeat - nextBeat) < 0.06);
          const match = chordNotes.find((n) => n.midi === midi);

          if (match) {
            hitIdsRef.current.add(match.id);
            setHitIds(new Set(hitIdsRef.current));
            setStats((s) => ({ hits: s.hits + 1, total: s.total + 1 }));
            setEvaluation({
              judgement: 'perfect',
              label: `Richtig · ${midiToNoteName(midi, preferFlats)}`,
              timestamp: performance.now(),
            });
            if (!isPlaying) {
              beatRef.current = nextBeat;
              setCurrentBeat(nextBeat);
              setIsPlaying(true);
            }
          } else {
            const exp = chordNotes.map((c) => midiToNoteName(c.midi, preferFlats)).join(', ');
            setStats((s) => ({ ...s, total: s.total + 1 }));
            setEvaluation({
              judgement: 'wrong',
              label: `${midiToNoteName(midi, preferFlats)} statt ${exp}`,
              timestamp: performance.now(),
            });
          }
        }
        return;
      }

      if (!isPlaying || demoAutoPlay) return;
      const secPerBeat = 60 / bpm;
      const maxWin = 0.165 / secPerBeat;
      let best: (typeof activePianoNotes)[number] | null = null;
      let bestDiff = Infinity;

      for (const n of activePianoNotes) {
        if (
          n.startBeat < floorBeat ||
          hitIdsRef.current.has(n.id) ||
          !isPianoNoteRequiredByUser(n.hand) ||
          n.midi !== midi
        ) {
          continue;
        }
        const diff = Math.abs(n.startBeat - bNow);
        if (diff <= maxWin && diff < bestDiff) {
          bestDiff = diff;
          best = n;
        }
      }

      if (best) {
        const deltaMs = Math.round((bNow - best.startBeat) * secPerBeat * 1000);
        hitIdsRef.current.add(best.id);
        setHitIds(new Set(hitIdsRef.current));
        setStats((s) => ({ hits: s.hits + 1, total: s.total + 1 }));
        setEvaluation({
          judgement: Math.abs(deltaMs) <= 45 ? 'perfect' : 'good',
          deltaMs,
          label: `${Math.abs(deltaMs) <= 45 ? 'Perfekt' : 'Gut'} · ${midiToNoteName(midi, preferFlats)}`,
          timestamp: performance.now(),
        });
      } else {
        setStats((s) => ({ ...s, total: s.total + 1 }));
        setEvaluation({
          judgement: 'wrong',
          label: `Daneben · ${midiToNoteName(midi, preferFlats)}`,
          timestamp: performance.now(),
        });
      }
    },
    [
      rawExercise,
      activePianoNotes,
      practiceMode,
      demoAutoPlay,
      isPianoNoteRequiredByUser,
      isPlaying,
      bpm,
      preferFlats,
    ],
  );

  const handleUserPianoRelease = useCallback((midi: number) => {
    soundEngine.stopPianoNote(midi);
    setActiveMidiNotes((prev) => {
      if (!prev.has(midi)) return prev;
      const copy = new Set(prev);
      copy.delete(midi);
      return copy;
    });
  }, []);

  const handleUserDrumHit = useCallback(
    (pad: DrumPadId, velocity = 0.88, playAudio = true) => {
      if (playAudio) soundEngine.playDrumPad(pad, velocity);
      setActiveDrumPads((prev) => new Set(prev).add(pad));
      window.setTimeout(() => {
        setActiveDrumPads((prev) => {
          const copy = new Set(prev);
          copy.delete(pad);
          return copy;
        });
      }, 110);

      if (rawExercise.instrument !== 'drums' || !rawExercise.drumHits) return;
      const hits = rawExercise.drumHits;
      const bNow = beatRef.current;
      const floorBeat = seekFloorBeatRef.current - 0.04;
      const padLabel = DRUM_PADS.find((p) => p.id === pad)?.shortLabel || pad;

      if (practiceMode === 'wait' && !demoAutoPlay) {
        const pending = hits.filter((h) => h.startBeat >= floorBeat && !hitIdsRef.current.has(h.id));
        if (pending.length === 0) return;
        const nextBeat = pending[0].startBeat;

        if (Math.abs(bNow - nextBeat) <= 0.35 || !isPlaying) {
          const simul = pending.filter((h) => Math.abs(h.startBeat - nextBeat) < 0.05);
          const match = simul.find((h) => h.pad === pad);
          if (match) {
            hitIdsRef.current.add(match.id);
            setHitIds(new Set(hitIdsRef.current));
            setStats((s) => ({ hits: s.hits + 1, total: s.total + 1 }));
            setEvaluation({
              judgement: 'perfect',
              label: `Treffer · ${padLabel}`,
              timestamp: performance.now(),
            });
            if (!isPlaying) {
              beatRef.current = nextBeat;
              setCurrentBeat(nextBeat);
              setIsPlaying(true);
            }
          } else {
            setStats((s) => ({ ...s, total: s.total + 1 }));
            setEvaluation({
              judgement: 'wrong',
              label: `Falsches Pad (${padLabel})`,
              timestamp: performance.now(),
            });
          }
        }
        return;
      }

      if (!isPlaying || demoAutoPlay) return;
      const secPerBeat = 60 / bpm;
      const maxWin = 0.145 / secPerBeat;
      let best: (typeof hits)[number] | null = null;
      let bestDiff = Infinity;

      for (const h of hits) {
        if (h.startBeat < floorBeat || hitIdsRef.current.has(h.id) || h.pad !== pad) continue;
        const diff = Math.abs(h.startBeat - bNow);
        if (diff <= maxWin && diff < bestDiff) {
          bestDiff = diff;
          best = h;
        }
      }

      if (best) {
        const deltaMs = Math.round((bNow - best.startBeat) * secPerBeat * 1000);
        hitIdsRef.current.add(best.id);
        setHitIds(new Set(hitIdsRef.current));
        setStats((s) => ({ hits: s.hits + 1, total: s.total + 1 }));
        setEvaluation({
          judgement: Math.abs(deltaMs) <= 35 ? 'perfect' : 'good',
          deltaMs,
          label: `${Math.abs(deltaMs) <= 35 ? 'Perfekt' : 'Gut'} · ${padLabel}`,
          timestamp: performance.now(),
        });
      } else {
        setStats((s) => ({ ...s, total: s.total + 1 }));
        setEvaluation({
          judgement: 'wrong',
          label: `Daneben · ${padLabel}`,
          timestamp: performance.now(),
        });
      }
    },
    [rawExercise, practiceMode, demoAutoPlay, isPlaying, bpm],
  );

  // Web MIDI Listener (Roland F107 & Yamaha DTX6K3-X)
  useEffect(() => {
    return midiManager.onMidiNote((evt) => {
      if (evt.type === 'noteon') {
        setLastMidiMsg(`Note ${evt.note} (${midiToNoteName(evt.note, preferFlats)}) · Vel ${evt.rawVelocity}`);
        if (learningPad) {
          setDtxMap((prev) => {
            const existing = prev[learningPad] || [];
            const nextMap = { ...prev, [learningPad]: [evt.note, ...existing.filter((n) => n !== evt.note)] };
            try {
              localStorage.setItem(DTX_STORAGE_KEY, JSON.stringify(nextMap));
            } catch {
              // ignore
            }
            return nextMap;
          });
          setLearningPad(null);
          return;
        }
        if (instrument === 'piano') {
          handleUserPianoPress(evt.note, evt.velocity, true);
        } else {
          for (const [padId, mapped] of Object.entries(dtxMap) as [DrumPadId, number[]][]) {
            if (mapped.includes(evt.note)) {
              handleUserDrumHit(padId, evt.velocity, true);
              break;
            }
          }
        }
      } else if (evt.type === 'noteoff' && instrument === 'piano') {
        handleUserPianoRelease(evt.note);
      }
    });
  }, [instrument, learningPad, dtxMap, preferFlats, handleUserPianoPress, handleUserPianoRelease, handleUserDrumHit]);

  // Computer Keyboard Support
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat || isSettingsOpen || libraryModalState.open) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      const k = e.key.toLowerCase();
      if (instrument === 'piano') {
        if (k === ' ') {
          e.preventDefault();
          soundEngine.unlock();
          setIsPlaying((p) => !p);
          return;
        }
        const m = PIANO_KEY_SHORTCUTS[k];
        if (m !== undefined) {
          e.preventDefault();
          handleUserPianoPress(m, 0.82, true);
        }
      } else {
        const pad = DRUM_KEY_SHORTCUTS[k];
        if (pad) {
          e.preventDefault();
          handleUserDrumHit(pad, 0.88, true);
        }
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (instrument !== 'piano') return;
      const m = PIANO_KEY_SHORTCUTS[e.key.toLowerCase()];
      if (m !== undefined) handleUserPianoRelease(m);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [
    instrument,
    isSettingsOpen,
    libraryModalState.open,
    handleUserPianoPress,
    handleUserPianoRelease,
    handleUserDrumHit,
  ]);

  // 60fps Musical Transport Engine (supports full-length pieces, seek & A-B Section Loop)
  useEffect(() => {
    if (!isPlaying) return;
    lastFrameTimeRef.current = performance.now();
    let raf = 0;

    const loopStartBeat = loopRangeMeasures
      ? (loopRangeMeasures.startMeasure - 1) * rawExercise.beatsPerMeasure
      : 0;
    const loopEndBeat = loopRangeMeasures
      ? Math.min(rawExercise.totalBeats, loopRangeMeasures.endMeasure * rawExercise.beatsPerMeasure)
      : rawExercise.totalBeats;

    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = now;
      const secPerBeat = 60 / bpm;
      const prevBeat = beatRef.current;
      const floorBeat = seekFloorBeatRef.current - 0.04;
      let nextBeat = prevBeat + dt / secPerBeat;

      // Wait-Mode freeze gate (respecting current seek position & A-B loop!)
      if (practiceMode === 'wait' && !demoAutoPlay) {
        if (rawExercise.instrument === 'piano') {
          const unhit = activePianoNotes.find(
            (n) =>
              n.startBeat >= floorBeat &&
              n.startBeat < loopEndBeat &&
              !hitIdsRef.current.has(n.id) &&
              isPianoNoteRequiredByUser(n.hand),
          );
          if (unhit && nextBeat >= unhit.startBeat) nextBeat = unhit.startBeat;
        } else if (rawExercise.drumHits) {
          const unhit = rawExercise.drumHits.find(
            (h) => h.startBeat >= floorBeat && h.startBeat < loopEndBeat && !hitIdsRef.current.has(h.id),
          );
          if (unhit && nextBeat >= unhit.startBeat) nextBeat = unhit.startBeat;
        }
      }

      if (metronomeOn && (practiceMode === 'rhythm' || demoAutoPlay)) {
        const wb = Math.floor(nextBeat);
        if (wb !== lastMetronomeBeatRef.current && wb < loopEndBeat) {
          lastMetronomeBeatRef.current = wb;
          soundEngine.playMetronomeClick(wb % rawExercise.beatsPerMeasure === 0);
        }
      }

      if (rawExercise.backingNotes && (practiceMode === 'rhythm' || demoAutoPlay)) {
        rawExercise.backingNotes.forEach((bn, idx) => {
          if (
            bn.startBeat >= floorBeat &&
            !playedBackingIdsRef.current.has(idx) &&
            nextBeat >= bn.startBeat &&
            prevBeat <= bn.startBeat + 0.25
          ) {
            playedBackingIdsRef.current.add(idx);
            soundEngine.playBackingNote(bn.midi, bn.durationBeats * secPerBeat, bn.voice);
          }
        });
      }

      if (rawExercise.instrument === 'piano') {
        for (const n of activePianoNotes) {
          if (n.startBeat < floorBeat) continue;
          if (n.startBeat > nextBeat + 0.05) break; // activePianoNotes is sorted by startBeat!
          const auto = demoAutoPlay || !isPianoNoteRequiredByUser(n.hand);
          if (auto && !playedAutoIdsRef.current.has(n.id) && nextBeat >= n.startBeat) {
            playedAutoIdsRef.current.add(n.id);
            soundEngine.playPianoNote(n.midi, 0.72, n.durationBeats * secPerBeat, true);
            if (demoAutoPlay) {
              hitIdsRef.current.add(n.id);
              setHitIds(new Set(hitIdsRef.current));
              setActiveMidiNotes((s) => new Set(s).add(n.midi));
              window.setTimeout(
                () => handleUserPianoRelease(n.midi),
                Math.max(105, n.durationBeats * secPerBeat * 900),
              );
            }
          }
        }
      } else if (demoAutoPlay && rawExercise.drumHits) {
        rawExercise.drumHits.forEach((h) => {
          if (h.startBeat >= floorBeat && !playedAutoIdsRef.current.has(h.id) && nextBeat >= h.startBeat) {
            playedAutoIdsRef.current.add(h.id);
            soundEngine.playDrumPad(h.pad, h.accent ? 0.96 : h.ghost ? 0.36 : 0.78, true);
            hitIdsRef.current.add(h.id);
            setHitIds(new Set(hitIdsRef.current));
            setActiveDrumPads((s) => new Set(s).add(h.pad));
            window.setTimeout(() => {
              setActiveDrumPads((s) => {
                const copy = new Set(s);
                copy.delete(h.pad);
                return copy;
              });
            }, 105);
          }
        });
      }

      if (nextBeat >= loopEndBeat) {
        if (loopRangeMeasures || loopEnabled) {
          beatRef.current = loopStartBeat;
          seekFloorBeatRef.current = loopStartBeat;
          setCurrentBeat(loopStartBeat);
          hitIdsRef.current = new Set();
          missedIdsRef.current = new Set();
          playedAutoIdsRef.current = new Set();
          playedBackingIdsRef.current = new Set();
          lastMetronomeBeatRef.current = Math.floor(loopStartBeat) - 1;
          setHitIds(new Set());
          if (autoSpeedUp && !demoAutoPlay && instrument === 'drums') {
            setBpm((prev) => Math.min(210, prev + (rawExercise.autoSpeedUpBpm || 4)));
          }
        } else {
          beatRef.current = loopEndBeat;
          setCurrentBeat(loopEndBeat);
          setIsPlaying(false);
          setDemoAutoPlay(false);
          return;
        }
      } else {
        beatRef.current = nextBeat;
        setCurrentBeat(nextBeat);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [
    isPlaying,
    bpm,
    practiceMode,
    demoAutoPlay,
    metronomeOn,
    loopEnabled,
    loopRangeMeasures,
    autoSpeedUp,
    instrument,
    rawExercise,
    activePianoNotes,
    isPianoNoteRequiredByUser,
    handleUserPianoRelease,
  ]);

  const difficultyLabel =
    difficulty === 'very_easy' ? 'Sehr leicht' : difficulty === 'easy' ? 'Leicht' : 'Original';
  const accuracy = stats.total > 0 ? Math.round((stats.hits / stats.total) * 100) : 100;

  return (
    <div className="zen-shell">
      {/* SINGLE MINIMALIST TOP BAR */}
      <header className="zen-topbar">
        {/* Left: Clear Separation of Piano vs Drum Studio + Piece Picker */}
        <div className="topbar-left">
          <div className="world-switcher" role="tablist" aria-label="Instrumenten-Bereich">
            <button
              id="switch-instrument-piano"
              type="button"
              role="tab"
              aria-selected={instrument === 'piano'}
              className={`world-tab ${instrument === 'piano' ? 'active-piano' : ''}`}
              onClick={() => switchInstrument('piano')}
            >
              <Piano size={16} />
              Klavier
            </button>
            <button
              id="switch-instrument-drums"
              type="button"
              role="tab"
              aria-selected={instrument === 'drums'}
              className={`world-tab ${instrument === 'drums' ? 'active-drums' : ''}`}
              onClick={() => switchInstrument('drums')}
            >
              <Drum size={16} />
              Schlagzeug
            </button>
          </div>

          <button
            id="open-library-btn"
            type="button"
            className="piece-selector-btn"
            onClick={() => setLibraryModalState({ open: true, tab: 'library' })}
            title="Stück wechseln oder neue Werke in Originallänge entdecken"
          >
            <span className="piece-title-text">{rawExercise.title}</span>
            {instrument === 'piano' && <span className="piece-badge">{difficultyLabel}</span>}
            <ChevronDown size={15} style={{ color: 'var(--text-soft)', flexShrink: 0 }} />
          </button>
        </div>

        {/* Center: Calm Transport & Tempo */}
        <div className="topbar-center">
          <button
            id="transport-reset-btn"
            type="button"
            className="quiet-icon-btn"
            title="Zum Anfang (bzw. Loop-Start)"
            onClick={() => {
              setIsPlaying(false);
              setDemoAutoPlay(false);
              resetSession();
            }}
          >
            <RotateCcw size={15} />
          </button>

          <button
            id="transport-play-btn"
            type="button"
            className={`play-pill-btn ${instrument === 'piano' ? 'piano-theme' : 'drums-theme'} ${
              isPlaying ? 'is-playing' : ''
            }`}
            onClick={() => {
              soundEngine.unlock();
              if (currentBeat >= rawExercise.totalBeats) resetSession();
              setIsPlaying((p) => !p);
            }}
          >
            {isPlaying ? <Pause size={15} /> : <Play size={15} />}
            {isPlaying ? 'Pause' : demoAutoPlay ? 'Vorspielen' : 'Üben'}
          </button>

          <div className="tempo-stepper" aria-label="Tempo einstellen">
            <button
              type="button"
              className="tempo-step-btn"
              onClick={() => setBpm((b) => Math.max(30, b - 4))}
              aria-label="Langsamer"
            >
              −
            </button>
            <span className="tempo-label">{bpm} BPM</span>
            <button
              type="button"
              className="tempo-step-btn"
              onClick={() => setBpm((b) => Math.min(200, b + 4))}
              aria-label="Schneller"
            >
              +
            </button>
          </div>
        </div>

        {/* Right: Quiet Feedback, Sheet Scanner & Organized Settings Menu */}
        <div className="topbar-right">
          <span
            className={`quiet-status ${
              evaluation?.judgement === 'perfect' || evaluation?.judgement === 'good'
                ? 'ok'
                : evaluation?.judgement === 'wrong'
                  ? 'err'
                  : ''
            }`}
          >
            {isLoadingScore
              ? 'Lade Partitur…'
              : evaluation
                ? `${evaluation.label} (${accuracy}%)`
                : practiceMode === 'wait'
                  ? 'Warte-Modus bereit'
                  : 'Im Takt bereit'}
          </span>

          <button
            id="open-scan-btn"
            type="button"
            className="menu-trigger-btn"
            onClick={() => setLibraryModalState({ open: true, tab: 'scan' })}
          >
            <ScanLine size={15} />
            Noten einlesen
          </button>

          <button
            id="open-settings-btn"
            type="button"
            className="menu-trigger-btn"
            onClick={() => setIsSettingsOpen(true)}
          >
            <SlidersHorizontal size={15} />
            Menü
          </button>
        </div>
      </header>

      {/* FULL-FOCUS MUSICAL STAGE (ZERO CLUTTER) */}
      <main className="focus-stage">
        <PracticeTimelineBar
          instrument={instrument}
          currentBeat={currentBeat}
          totalBeats={rawExercise.totalBeats}
          beatsPerMeasure={rawExercise.beatsPerMeasure}
          sections={rawExercise.sections}
          loopRangeMeasures={loopRangeMeasures}
          pendingLoopStartMeasure={pendingLoopStartMeasure}
          onSeekToMeasure={handleSeekToMeasure}
          onSetOrClearABLoop={handleSetOrClearABLoop}
        />

        {instrument === 'piano' ? (
          <>
            {(pianoView === 'sheet' || pianoView === 'both') && (
              <PianoSheetView
                notes={activePianoNotes}
                beatsPerMeasure={rawExercise.beatsPerMeasure}
                totalBeats={rawExercise.totalBeats}
                currentBeat={currentBeat}
                hitNoteIds={hitIds}
                activeMidiNotes={activeMidiNotes}
                expectedMidis={allExpectedMidis}
                handFilter={handFilter}
                keySignatureFifths={easyKeyWhiteOnly ? 0 : rawExercise.keySignatureFifths}
                compact={pianoView === 'both'}
              />
            )}

            {(pianoView === 'waterfall' || pianoView === 'both') && (
              <PianoWaterfallView
                notes={activePianoNotes}
                beatsPerMeasure={rawExercise.beatsPerMeasure}
                totalBeats={rawExercise.totalBeats}
                currentBeat={currentBeat}
                hitNoteIds={hitIds}
                handFilter={handFilter}
                minMidi={minMidi}
                maxMidi={maxMidi}
                compact={pianoView === 'both'}
              />
            )}

            <PianoKeyboard
              minMidi={minMidi}
              maxMidi={maxMidi}
              activeMidiNotes={activeMidiNotes}
              expectedRightMidis={expectedRightMidis}
              expectedLeftMidis={expectedLeftMidis}
              showKeyHints={showKeyHints}
              onPressNote={(m) => {
                soundEngine.unlock();
                handleUserPianoPress(m, 0.82, true);
              }}
              onReleaseNote={handleUserPianoRelease}
            />
          </>
        ) : (
          <>
            <DrumStageView
              hits={rawExercise.drumHits || []}
              beatsPerMeasure={rawExercise.beatsPerMeasure}
              totalBeats={rawExercise.totalBeats}
              currentBeat={currentBeat}
              hitIds={hitIds}
              viewMode={drumView}
            />

            <DrumKitPads
              activePads={activeDrumPads}
              expectedPads={expectedDrumPads}
              dtxMap={dtxMap}
              onTriggerPad={(pad) => {
                soundEngine.unlock();
                handleUserDrumHit(pad, 0.88, true);
              }}
            />
          </>
        )}
      </main>

      {/* ORGANIZED SLIDE-OVER SETTINGS MENU */}
      <SettingsDrawer
        isOpen={isSettingsOpen}
        onClose={() => {
          setLearningPad(null);
          setIsSettingsOpen(false);
        }}
        instrument={instrument}
        pianoView={pianoView}
        onChangePianoView={setPianoView}
        drumView={drumView}
        onChangeDrumView={setDrumView}
        showKeyHints={showKeyHints}
        onToggleKeyHints={setShowKeyHints}
        practiceMode={practiceMode}
        onChangePracticeMode={setPracticeMode}
        demoAutoPlay={demoAutoPlay}
        onToggleDemo={() => {
          soundEngine.unlock();
          if (demoAutoPlay) {
            setDemoAutoPlay(false);
            setIsPlaying(false);
          } else {
            resetSession();
            setDemoAutoPlay(true);
            setIsPlaying(true);
          }
        }}
        handFilter={handFilter}
        onChangeHandFilter={setHandFilter}
        difficulty={difficulty}
        onChangeDifficulty={setDifficulty}
        easyKeyWhiteOnly={easyKeyWhiteOnly}
        onToggleEasyKey={setEasyKeyWhiteOnly}
        bpm={bpm}
        baseBpm={rawExercise.bpm}
        onChangeBpm={setBpm}
        metronomeOn={metronomeOn}
        onToggleMetronome={() => setMetronomeOn((m) => !m)}
        loopEnabled={loopEnabled}
        onToggleLoop={() => setLoopEnabled((l) => !l)}
        autoSpeedUp={autoSpeedUp}
        onToggleAutoSpeedUp={() => setAutoSpeedUp((a) => !a)}
        midiDevices={midiDevices}
        midiSupported={midiSupported}
        lastMidiMsg={lastMidiMsg}
        muteSynth={muteSynth}
        onToggleMuteSynth={(mute) => {
          setMuteSynth(mute);
          soundEngine.muteInstrumentSynth = mute;
        }}
        dtxMap={dtxMap}
        learningPad={learningPad}
        onStartLearnPad={setLearningPad}
        onResetDtxMap={() => {
          setDtxMap(DEFAULT_YAMAHA_DTX_MAP);
          try {
            localStorage.removeItem(DTX_STORAGE_KEY);
          } catch {
            // ignore
          }
        }}
        onRetryMidi={() => void midiManager.init()}
      />

      {/* FULL-LENGTH SONG LIBRARY, DISCOVERY, WISH-SONG GENERATOR & OMR SHEET SCANNER MODAL */}
      <LibraryAndScanModal
        isOpen={libraryModalState.open}
        initialTab={libraryModalState.tab}
        onClose={() => setLibraryModalState((s) => ({ ...s, open: false }))}
        instrument={instrument}
        exercises={exercises}
        currentExerciseId={rawExercise.id}
        favoriteIds={favoriteIds}
        recentIds={recentIds}
        onToggleFavorite={toggleFavorite}
        difficulty={difficulty}
        onChangeDifficulty={setDifficulty}
        dtxMap={dtxMap}
        onSelectExercise={selectExercise}
        onAddAndSelectExercise={(newEx) => {
          setExercises((prev) => [newEx, ...prev]);
          selectExercise(newEx);
        }}
      />
    </div>
  );
}

export default App;
