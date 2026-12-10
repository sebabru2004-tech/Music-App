import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  FileUp,
  Heart,
  Music,
  Play,
  ScanLine,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { PianoDifficulty } from '../data/famousSongs';
import type { DrumMidiMap, Exercise, InstrumentMode, PianoEra } from '../types/music';
import { midiToNoteName } from '../types/music';
import { importMidiFile, importMusicXmlFile } from '../utils/fileImporter';
import {
  type OmrDetectedNote,
  type ScanClefMode,
  type SheetScanResult,
  buildExerciseFromOmrNotes,
  computeMidiFromDiatonicStep,
  generateCustomSongArrangement,
  parseQuickNoteText,
  renderPdfPageToDataUrl,
  scanSheetDataUrl,
  scanSheetImageToNoteText,
} from '../utils/sheetScanner';

interface LibraryAndScanModalProps {
  isOpen: boolean;
  initialTab?: 'library' | 'wish' | 'scan';
  onClose: () => void;
  instrument: InstrumentMode;
  exercises: Exercise[];
  currentExerciseId: string;
  favoriteIds: Set<string>;
  recentIds: string[];
  onToggleFavorite: (id: string) => void;
  difficulty: PianoDifficulty;
  onChangeDifficulty: (d: PianoDifficulty) => void;
  dtxMap: DrumMidiMap;
  onSelectExercise: (ex: Exercise) => void;
  onAddAndSelectExercise: (ex: Exercise) => void;
}

const QUICK_NOTE_KEYS = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5'];

type PianoFilterCategory =
  | 'all'
  | 'favorites'
  | 'recent'
  | 'beginner'
  | PianoEra;

const PIANO_FILTERS: { id: PianoFilterCategory; label: string }[] = [
  { id: 'all', label: 'Alle Werke' },
  { id: 'favorites', label: 'Merkliste ♥' },
  { id: 'recent', label: 'Zuletzt geübt' },
  { id: 'beginner', label: 'Einsteiger ★' },
  { id: 'Barock', label: 'Barock' },
  { id: 'Klassik', label: 'Klassik' },
  { id: 'Romantik', label: 'Romantik' },
  { id: 'Impressionismus', label: 'Impressionismus' },
  { id: 'Ragtime', label: 'Ragtime' },
  { id: 'Traditionell', label: 'Traditionell' },
];

const KEY_SIGNATURE_OPTIONS: { fifths: number; label: string }[] = [
  { fifths: 0, label: 'C-Dur / a-Moll (0 Vorzeichen)' },
  { fifths: 1, label: 'G-Dur / e-Moll (1♯: F♯)' },
  { fifths: 2, label: 'D-Dur / h-Moll (2♯: F♯, C♯)' },
  { fifths: 3, label: 'A-Dur / fis-Moll (3♯)' },
  { fifths: 4, label: 'E-Dur / cis-Moll (4♯)' },
  { fifths: -1, label: 'F-Dur / d-Moll (1♭: B♭)' },
  { fifths: -2, label: 'B-Dur / g-Moll (2♭: B♭, E♭)' },
  { fifths: -3, label: 'Es-Dur / c-Moll (3♭)' },
  { fifths: -4, label: 'As-Dur / f-Moll (4♭)' },
];

function renderDifficultyStars(level?: 1 | 2 | 3): string {
  if (level === 1) return '★☆☆ Einsteiger';
  if (level === 2) return '★★☆ Mittel';
  if (level === 3) return '★★★ Original virtuos';
  return '★☆☆ Lernfassung';
}

export const LibraryAndScanModal: React.FC<LibraryAndScanModalProps> = ({
  isOpen,
  initialTab = 'library',
  onClose,
  instrument,
  exercises,
  currentExerciseId,
  favoriteIds,
  recentIds,
  onToggleFavorite,
  difficulty,
  onChangeDifficulty,
  dtxMap,
  onSelectExercise,
  onAddAndSelectExercise,
}) => {
  const [tab, setTab] = useState<'library' | 'wish' | 'scan'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [pianoFilter, setPianoFilter] = useState<PianoFilterCategory>('all');
  const [drumCategory, setDrumCategory] = useState<'all' | 'rudiment' | 'rhythm' | 'playalong'>('all');

  // Sync tab whenever modal opens with a specific requested tab
  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Wish-Song Generator State
  const [wishTitle, setWishTitle] = useState('');
  const [wishStyle, setWishStyle] = useState<'pop_ballad' | 'film_epic' | 'waltz_3_4' | 'classic_arpeggio'>(
    'pop_ballad',
  );

  // Sheet Music OMR Scanner & File Import State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedPdfFile, setUploadedPdfFile] = useState<File | null>(null);
  const [scanResult, setScanResult] = useState<SheetScanResult | null>(null);
  const [scanNotes, setScanNotes] = useState<OmrDetectedNote[]>([]);
  const [scanClefMode, setScanClefMode] = useState<ScanClefMode>('auto');
  const [scanKeyFifths, setScanKeyFifths] = useState<number>(0);
  const [scanBeatsPerMeasure, setScanBeatsPerMeasure] = useState<number>(4);
  const [startNoteId, setStartNoteId] = useState<string | null>(null);
  const [selectedOmrNoteId, setSelectedOmrNoteId] = useState<string | null>(null);

  const [noteTextTitle, setNoteTextTitle] = useState<string>('Eingelesenes Notenblatt');
  const [noteTextBody, setNoteTextBody] = useState<string>('E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const byInstrument = useMemo(
    () => exercises.filter((e) => e.instrument === instrument),
    [exercises, instrument],
  );

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = byInstrument.filter((ex) => {
      if (instrument === 'drums') {
        if (drumCategory !== 'all' && ex.category !== drumCategory) return false;
      } else {
        if (pianoFilter === 'favorites' && !favoriteIds.has(ex.id)) return false;
        if (pianoFilter === 'recent' && !recentIds.includes(ex.id)) return false;
        if (pianoFilter === 'beginner' && (ex.difficultyLevel ?? 1) > 1) return false;
        if (
          pianoFilter !== 'all' &&
          pianoFilter !== 'favorites' &&
          pianoFilter !== 'recent' &&
          pianoFilter !== 'beginner' &&
          ex.era !== pianoFilter
        ) {
          return false;
        }
      }
      if (!q) return true;
      return (
        ex.title.toLowerCase().includes(q) ||
        ex.subtitle.toLowerCase().includes(q) ||
        (ex.composer && ex.composer.toLowerCase().includes(q)) ||
        (ex.era && ex.era.toLowerCase().includes(q)) ||
        ex.description.toLowerCase().includes(q)
      );
    });

    if (instrument === 'piano' && pianoFilter === 'recent') {
      list = [...list].sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id));
    }
    return list;
  }, [byInstrument, instrument, searchQuery, drumCategory, pianoFilter, favoriteIds, recentIds]);

  const selectedOmrNote = useMemo(
    () => scanNotes.find((n) => n.id === selectedOmrNoteId) ?? null,
    [scanNotes, selectedOmrNoteId],
  );

  const effectiveStartBeat = useMemo(() => {
    if (!startNoteId) return 0;
    const found = scanNotes.find((n) => n.id === startNoteId);
    return found ? found.startBeat : 0;
  }, [scanNotes, startNoteId]);

  const activeOmrCount = useMemo(
    () => scanNotes.filter((n) => n.startBeat >= effectiveStartBeat - 0.02).length,
    [scanNotes, effectiveStartBeat],
  );

  if (!isOpen) return null;

  const applyNewScanResult = (res: SheetScanResult, cleanTitle?: string) => {
    setScanResult(res);
    setScanNotes(res.detectedNotes);
    setScanKeyFifths(res.detectedKeyFifths);
    setScanBeatsPerMeasure(res.detectedBeatsPerMeasure);
    setStartNoteId(null);
    setSelectedOmrNoteId(null);
    if (cleanTitle) setNoteTextTitle(cleanTitle);
    if (res.detectedNotesText) setNoteTextBody(res.detectedNotesText);

    if (res.detectedNotes.length > 0) {
      const sysLabel = res.isGrandStaff
        ? `Klavier-Akkolade (Violinschlüssel + Bassschlüssel, ${res.systemCount} Zeile(n))`
        : `${res.staffCount} Notenzeile(n)`;
      setStatusMsg(
        `${res.detectedNotes.length} Noten erkannt (${sysLabel})! Schlüssel & Taktangabe am Zeilenanfang wurden automatisch übersprungen (grüne Startlinie). Du kannst unten jede erkannte Note im Bild anklicken oder direkt starten.`,
      );
    } else if (res.staffCount > 0) {
      setStatusMsg(
        `${res.staffCount} Notenzeile(n) gefunden, aber zu wenig Kontrast bei den Notenköpfen. Nutze einen schärferen Screenshot oder den Schnell-Editor unten.`,
      );
    } else {
      setStatusMsg(
        'Keine 5-Linien-Notenzeile erkannt. Bitte achte auf ein gerades, gut lesbares Foto/Screenshot oder lade eine .mxl / .musicxml / .mid Datei hoch.',
      );
    }
  };

  const handleUploadedFile = async (file: File) => {
    setErrorMsg('');
    setStatusMsg(`Analysiere "${file.name}"…`);
    const lower = file.name.toLowerCase();

    try {
      if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
        const imported = await importMidiFile(file, instrument, dtxMap);
        setStatusMsg('');
        onAddAndSelectExercise(imported);
        onClose();
        return;
      }
      if (lower.endsWith('.musicxml') || lower.endsWith('.xml') || lower.endsWith('.mxl')) {
        const imported = await importMusicXmlFile(file);
        setStatusMsg('');
        onAddAndSelectExercise(imported);
        onClose();
        return;
      }
      if (
        lower.endsWith('.png') ||
        lower.endsWith('.jpg') ||
        lower.endsWith('.jpeg') ||
        lower.endsWith('.webp') ||
        lower.endsWith('.pdf')
      ) {
        setUploadedPdfFile(lower.endsWith('.pdf') ? file : null);
        const result = await scanSheetImageToNoteText(file, { clefMode: scanClefMode, pdfPage: 1 });
        applyNewScanResult(result, file.name.replace(/\.[^.]+$/, ''));
        return;
      }
      setStatusMsg('');
      setErrorMsg('Unterstützte Formate: .musicxml, .mxl, .xml, .mid, .midi, .pdf, .png oder .jpg');
    } catch (err) {
      setStatusMsg('');
      setErrorMsg(err instanceof Error ? err.message : 'Datei konnte nicht eingelesen werden.');
    }
  };

  const handleChangeClefMode = async (nextMode: ScanClefMode) => {
    setScanClefMode(nextMode);
    if (!scanResult?.previewDataUrl) return;
    setStatusMsg('Aktualisiere Schlüssel-Zuordnung…');
    try {
      const updated = await scanSheetDataUrl(scanResult.previewDataUrl, nextMode);
      applyNewScanResult({
        ...updated,
        pdfPageCount: scanResult.pdfPageCount,
        currentPdfPage: scanResult.currentPdfPage,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Fehler bei der Neuberechnung.');
    }
  };

  const handleChangePdfPage = async (nextPage: number) => {
    if (!uploadedPdfFile || !scanResult?.pdfPageCount) return;
    const clamped = Math.max(1, Math.min(scanResult.pdfPageCount, nextPage));
    setStatusMsg(`Lese PDF-Seite ${clamped} von ${scanResult.pdfPageCount}…`);
    try {
      const pdfRes = await renderPdfPageToDataUrl(uploadedPdfFile, clamped);
      const updated = await scanSheetDataUrl(pdfRes.dataUrl, scanClefMode);
      applyNewScanResult({
        ...updated,
        pdfPageCount: pdfRes.pageCount,
        currentPdfPage: pdfRes.currentPage,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF-Seite konnte nicht gerendert werden.');
    }
  };

  const handleDiscoverPiece = () => {
    const candidates = byInstrument.filter((e) => e.id !== currentExerciseId);
    if (candidates.length === 0) return;
    // Prefer unplayed pieces first for genuine discovery!
    const unplayed = candidates.filter((e) => !recentIds.includes(e.id));
    const pool = unplayed.length > 0 ? unplayed : candidates;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    onSelectExercise(pick);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="library-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#12151a' }}>
              {instrument === 'piano'
                ? 'Vollständige Klavierwerke, Entdecken & Noten-Scanner'
                : 'Schlagzeug-Übungen, Rudiments & Playalongs'}
            </h2>
            <span className="drawer-subtitle">
              {instrument === 'piano'
                ? 'Alle Stücke in voller Originallänge – wähle deine Schwierigkeit oder lies eigene Notenblätter ein'
                : 'Übungen speziell für dein Yamaha DTX6K3-X'}
            </span>
          </div>
          <button type="button" className="drawer-close-btn" onClick={onClose} aria-label="Schließen">
            <X size={18} />
          </button>
        </div>

        {/* Clean Mode Tabs */}
        <div className="tab-strip">
          <button
            type="button"
            className={`tab-btn ${tab === 'library' ? 'active' : ''}`}
            onClick={() => setTab('library')}
          >
            <Music size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            {instrument === 'piano' ? `Stücke & Entdecken (${byInstrument.length})` : 'Drums Bibliothek'}
          </button>

          {instrument === 'piano' && (
            <button
              type="button"
              className={`tab-btn ${tab === 'wish' ? 'active' : ''}`}
              onClick={() => setTab('wish')}
            >
              <Sparkles size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
              Wunsch-Stück arrangieren
            </button>
          )}

          <button
            type="button"
            className={`tab-btn ${tab === 'scan' ? 'active' : ''}`}
            onClick={() => setTab('scan')}
          >
            <ScanLine size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            {instrument === 'piano' ? 'Noten einlesen (Screenshot / PDF / Datei)' : 'MIDI-Groove laden'}
          </button>
        </div>

        {/* TAB 1: FULL-LENGTH CURATED LIBRARY & DISCOVERY */}
        {tab === 'library' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 210 }}>
                <Search size={15} style={{ position: 'absolute', left: 12, top: 13, color: '#646c7a' }} />
                <input
                  type="text"
                  className="search-input"
                  style={{ paddingLeft: 36 }}
                  placeholder={
                    instrument === 'piano'
                      ? 'Stück, Komponist oder Epoche suchen (z. B. Für Elise, Chopin, Satie, Ragtime…)'
                      : 'Rudiment oder Playalong suchen…'
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {instrument === 'piano' && (
                <button
                  type="button"
                  className="discover-pill-btn"
                  onClick={handleDiscoverPiece}
                  title="Schlägt dir ein neues, vollständiges Klavierstück zum Kennenlernen vor"
                >
                  <Compass size={15} />
                  Neues entdecken
                </button>
              )}

              {instrument === 'piano' ? (
                <div className="modal-seg-switcher" title="Schwierigkeitsgrad für alle Klavierstücke">
                  <button
                    type="button"
                    className={`modal-seg-btn ${difficulty === 'very_easy' ? 'active-piano' : ''}`}
                    onClick={() => onChangeDifficulty('very_easy')}
                  >
                    Sehr leicht
                  </button>
                  <button
                    type="button"
                    className={`modal-seg-btn ${difficulty === 'easy' ? 'active-piano' : ''}`}
                    onClick={() => onChangeDifficulty('easy')}
                  >
                    Leicht
                  </button>
                  <button
                    type="button"
                    className={`modal-seg-btn ${difficulty === 'original' ? 'active-piano' : ''}`}
                    onClick={() => onChangeDifficulty('original')}
                  >
                    Original
                  </button>
                </div>
              ) : (
                <div className="modal-seg-switcher">
                  {(['all', 'rudiment', 'rhythm', 'playalong'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`modal-seg-btn ${drumCategory === cat ? 'active-drums' : ''}`}
                      onClick={() => setDrumCategory(cat)}
                    >
                      {cat === 'all'
                        ? 'Alle'
                        : cat === 'rudiment'
                          ? 'Rudiments'
                          : cat === 'rhythm'
                            ? 'Rhythmus'
                            : 'Playalongs'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Era & Practice Filter Strip for Piano Discovery */}
            {instrument === 'piano' && (
              <div className="era-filter-row" role="tablist" aria-label="Epochen und Sammlungen">
                {PIANO_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`era-chip ${pianoFilter === f.id ? 'active' : ''}`}
                    onClick={() => setPianoFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {filteredList.length === 0 ? (
              <div className="settings-group" style={{ textAlign: 'center', padding: 24 }}>
                <div style={{ fontWeight: 600 }}>
                  {pianoFilter === 'favorites'
                    ? 'Noch keine Favoriten markiert – klicke auf das Herz ♥ bei deinen Lieblingsstücken.'
                    : pianoFilter === 'recent'
                      ? 'Noch keine zuletzt geübten Stücke vorhanden.'
                      : `Keine Treffer für „${searchQuery}“.`}
                </div>
                {instrument === 'piano' && searchQuery.trim() && (
                  <div style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className="play-pill-btn piano-theme"
                      onClick={() => {
                        setWishTitle(searchQuery);
                        setTab('wish');
                      }}
                    >
                      „{searchQuery}“ als 24-Takt Wunsch-Arrangement erstellen
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="song-grid">
                {filteredList.map((ex) => {
                  const measures = ex.measuresCount || Math.max(1, Math.round(ex.totalBeats / ex.beatsPerMeasure));
                  const isFav = favoriteIds.has(ex.id);
                  return (
                    <div
                      key={ex.id}
                      className={`song-card ${
                        ex.id === currentExerciseId
                          ? instrument === 'drums'
                            ? 'current-drums'
                            : 'current'
                          : ''
                      }`}
                      onClick={() => {
                        onSelectExercise(ex);
                        onClose();
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectExercise(ex);
                          onClose();
                        }
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                          <div style={{ fontWeight: 700, fontSize: 14, color: '#14171c' }}>{ex.title}</div>
                          {instrument === 'piano' && (
                            <button
                              type="button"
                              className={`fav-icon-btn ${isFav ? 'active' : ''}`}
                              aria-label={isFav ? 'Aus Merkliste entfernen' : 'Zur Merkliste hinzufügen'}
                              title={isFav ? 'In deiner Merkliste' : 'Auf die Merkliste setzen'}
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleFavorite(ex.id);
                              }}
                            >
                              <Heart size={14} fill={isFav ? '#d9534f' : 'none'} />
                            </button>
                          )}
                        </div>
                        <div className="song-card-sub">{ex.subtitle}</div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {instrument === 'piano' && (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                            {ex.era && <span className="song-era-badge">{ex.era}</span>}
                            <span style={{ fontSize: 11, color: '#5c6472', fontWeight: 600 }}>
                              {renderDifficultyStars(ex.difficultyLevel)}
                            </span>
                          </div>
                        )}
                        <div className="song-card-meta">
                          <span>
                            {measures} Takte{ex.durationLabel ? ` · ${ex.durationLabel}` : ''}
                          </span>
                          <span>{ex.bpm} BPM</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: WUNSCH-STÜCK EINGEBEN (24-MEASURE MULTI-SECTION EASY PIANO GENERATOR) */}
        {tab === 'wish' && instrument === 'piano' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="settings-group">
              <h3 className="settings-group-title">Wunsch-Stück als vollständiges Easy-Piano-Arrangement (24 Takte)</h3>
              <p className="settings-helper-text" style={{ margin: 0 }}>
                Moderne Pop- und Filmsongs sind urheberrechtlich geschützt – TaktWerk erzeugt dir hier ein komplettes,
                24-taktiges Begleit-Arrangement (Intro, Strophe, Oktav-Refrain &amp; Ausklang) im passenden Stil. Wenn
                du eine eigene <strong>.mid</strong> oder <strong>.mxl / .musicxml</strong> Datei des Songs besitzt,
                lade sie einfach im Reiter <em>Noten einlesen</em> hoch – TaktWerk vereinfacht sie Note für Note!
              </p>

              <input
                type="text"
                className="search-input"
                placeholder="Name des Stücks (z. B. Let It Be, River Flows in You, Hallelujah…)"
                value={wishTitle}
                onChange={(e) => setWishTitle(e.target.value)}
              />

              <div className="option-pills">
                <button
                  type="button"
                  className={`opt-pill ${wishStyle === 'pop_ballad' ? 'selected-piano' : ''}`}
                  onClick={() => setWishStyle('pop_ballad')}
                >
                  Pop-Ballade (24 Takte)
                </button>
                <button
                  type="button"
                  className={`opt-pill ${wishStyle === 'film_epic' ? 'selected-piano' : ''}`}
                  onClick={() => setWishStyle('film_epic')}
                >
                  Film &amp; Romantik (24 Takte)
                </button>
                <button
                  type="button"
                  className={`opt-pill ${wishStyle === 'waltz_3_4' ? 'selected-piano' : ''}`}
                  onClick={() => setWishStyle('waltz_3_4')}
                >
                  Sanfter 3/4-Walzer (24 Takte)
                </button>
                <button
                  type="button"
                  className={`opt-pill ${wishStyle === 'classic_arpeggio' ? 'selected-piano' : ''}`}
                  onClick={() => setWishStyle('classic_arpeggio')}
                >
                  Klassik-Arpeggio (24 Takte)
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                <button
                  type="button"
                  className="play-pill-btn piano-theme"
                  onClick={() => {
                    const ex = generateCustomSongArrangement(wishTitle, wishStyle);
                    onAddAndSelectExercise(ex);
                    onClose();
                  }}
                >
                  Vollständige Übungsfassung öffnen
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PRECISION OMR SHEET SCANNER (IMAGE / PDF / MXL / MIDI) */}
        {tab === 'scan' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              className="upload-dropzone"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) void handleUploadedFile(f);
              }}
            >
              <FileUp size={26} color="#c96a12" style={{ marginBottom: 6 }} />
              <div style={{ fontWeight: 700, fontSize: 14.5, color: '#14171c' }}>
                Screenshot vom Notenblatt, PDF, MusicXML (.mxl) oder MIDI auswählen
              </div>
              <div className="settings-helper-text" style={{ marginTop: 4 }}>
                <strong>.png / .jpg / .pdf</strong> (Mehrzeilige Notenerkennung mit Violinschlüssel + Bassschlüssel &amp;
                Startpunkt-Wahl) · <strong>.mxl / .musicxml / .mid</strong> (100% verlustfreier Direkt-Import)
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".mid,.midi,.musicxml,.mxl,.xml,.png,.jpg,.jpeg,.webp,.pdf"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadedFile(f);
                  e.target.value = '';
                }}
              />
            </div>

            {statusMsg && (
              <div
                className="settings-group"
                style={{ borderColor: '#17854a', backgroundColor: '#eaf8f0', fontSize: 12.5 }}
              >
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div
                className="settings-group"
                style={{ borderColor: '#d03e33', backgroundColor: '#fdf0ef', fontSize: 12.5 }}
              >
                {errorMsg}
              </div>
            )}

            {/* INTERACTIVE VISUAL OMR PREVIEW & CORRECTION OVERLAY */}
            {scanResult && scanResult.previewDataUrl && (
              <div className="settings-group">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <h3 className="settings-group-title">
                    Erkannte Noten auf deinem Screenshot ({activeOmrCount} Noten aktiv)
                  </h3>

                  {/* Multi-Page PDF Paginator */}
                  {scanResult.pdfPageCount && scanResult.pdfPageCount > 1 && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className="opt-pill"
                        style={{ minHeight: 28, padding: '2px 8px' }}
                        disabled={(scanResult.currentPdfPage ?? 1) <= 1}
                        onClick={() => void handleChangePdfPage((scanResult.currentPdfPage ?? 1) - 1)}
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <span style={{ fontSize: 12, fontWeight: 700 }}>
                        PDF Seite {scanResult.currentPdfPage} / {scanResult.pdfPageCount}
                      </span>
                      <button
                        type="button"
                        className="opt-pill"
                        style={{ minHeight: 28, padding: '2px 8px' }}
                        disabled={(scanResult.currentPdfPage ?? 1) >= scanResult.pdfPageCount}
                        onClick={() => void handleChangePdfPage((scanResult.currentPdfPage ?? 1) + 1)}
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Clef, Key Signature & Meter Controls */}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select
                    className="scan-select"
                    aria-label="Notenschlüssel-Modus"
                    value={scanClefMode}
                    onChange={(e) => void handleChangeClefMode(e.target.value as ScanClefMode)}
                  >
                    <option value="auto">
                      System: Automatisch ({scanResult.isGrandStaff ? 'Violin + Bass erkannt' : 'Einzelsystem'})
                    </option>
                    <option value="grand">Klavier-Akkolade (Violinschlüssel + Bassschlüssel)</option>
                    <option value="treble">Alle Zeilen Violinschlüssel (Rechte Hand)</option>
                    <option value="bass">Alle Zeilen Bassschlüssel (Linke Hand)</option>
                  </select>

                  <select
                    className="scan-select"
                    aria-label="Tonart / Vorzeichen"
                    value={String(scanKeyFifths)}
                    onChange={(e) => setScanKeyFifths(Number(e.target.value))}
                  >
                    {KEY_SIGNATURE_OPTIONS.map((k) => (
                      <option key={k.fifths} value={String(k.fifths)}>
                        Tonart: {k.label}
                      </option>
                    ))}
                  </select>

                  <select
                    className="scan-select"
                    aria-label="Taktart"
                    value={String(scanBeatsPerMeasure)}
                    onChange={(e) => setScanBeatsPerMeasure(Number(e.target.value))}
                  >
                    <option value="4">4/4 Takt</option>
                    <option value="3">3/4 Takt</option>
                    <option value="2">2/4 Takt</option>
                    <option value="6">6/8 Takt</option>
                  </select>

                  {startNoteId && (
                    <button
                      type="button"
                      className="opt-pill"
                      style={{ minHeight: 32, padding: '2px 10px', fontSize: 12 }}
                      onClick={() => setStartNoteId(null)}
                    >
                      Startpunkt zurücksetzen (Ab Takt 1)
                    </button>
                  )}
                </div>

                {/* Annotated Sheet Image with Start Marker & Clickable Noteheads */}
                <div className="omr-preview-box">
                  <div style={{ position: 'relative', display: 'inline-block', width: '100%' }}>
                    <img
                      src={scanResult.previewDataUrl}
                      alt="Analysiertes Notenblatt"
                      style={{ display: 'block', width: '100%', height: 'auto', borderRadius: 6 }}
                    />

                    <svg
                      viewBox="0 0 1000 1000"
                      preserveAspectRatio="none"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        pointerEvents: 'none',
                      }}
                    >
                      {/* System Start Lines (after skipped Clef, Key Signature & Time Signature) */}
                      {scanResult.systems.map((sys) => (
                        <g key={`sys-ov-${sys.systemIdx}`}>
                          <line
                            x1={sys.musicStartNorm * 1000}
                            y1={Math.max(0, sys.topNorm * 1000 - 22)}
                            x2={sys.musicStartNorm * 1000}
                            y2={Math.min(1000, sys.bottomNorm * 1000 + 22)}
                            stroke="#16a34a"
                            strokeWidth={3}
                            strokeDasharray="8 5"
                          />
                          {sys.barlineNorms.map((bx, bi) => (
                            <line
                              key={bi}
                              x1={bx * 1000}
                              y1={sys.topNorm * 1000}
                              x2={bx * 1000}
                              y2={sys.bottomNorm * 1000}
                              stroke="rgba(37, 99, 235, 0.35)"
                              strokeWidth={2}
                            />
                          ))}
                        </g>
                      ))}
                    </svg>

                    {/* Clickable Detected Note Markers */}
                    {scanNotes.map((n) => {
                      const isSkipped = n.startBeat < effectiveStartBeat - 0.02;
                      const isSelected = n.id === selectedOmrNoteId;
                      const isStartAnchor = n.id === startNoteId;
                      const liveMidi = computeMidiFromDiatonicStep(
                        n.diatonicStepFromC4,
                        scanKeyFifths,
                        n.localAlter,
                      );
                      const bg = isSkipped
                        ? 'rgba(120, 125, 135, 0.35)'
                        : n.hand === 'right'
                          ? 'rgba(217, 119, 20, 0.88)'
                          : 'rgba(15, 130, 117, 0.88)';

                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => setSelectedOmrNoteId(isSelected ? null : n.id)}
                          title={`${midiToNoteName(liveMidi, scanKeyFifths < 0)} (${
                            n.hand === 'right' ? 'Rechte Hand' : 'Linke Hand'
                          }, ${n.durationBeats} Schl.) – Klicken zum Anpassen oder als Startpunkt setzen`}
                          style={{
                            position: 'absolute',
                            left: `${n.xNorm * 100}%`,
                            top: `${n.yNorm * 100}%`,
                            transform: 'translate(-50%, -50%)',
                            width: isSelected || isStartAnchor ? 18 : 13,
                            height: isSelected || isStartAnchor ? 18 : 13,
                            borderRadius: '50%',
                            border: isStartAnchor
                              ? '2.5px solid #15803d'
                              : isSelected
                                ? '2.5px solid #111827'
                                : '1.5px solid #ffffff',
                            backgroundColor: bg,
                            padding: 0,
                            cursor: 'pointer',
                            boxShadow: '0 1px 3px rgba(0,0,0,0.35)',
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Inspector Bar when user clicks any detected note on the screenshot */}
                {selectedOmrNote ? (
                  <div className="omr-note-inspector">
                    <span style={{ fontWeight: 700, fontSize: 12.5 }}>
                      Ausgewählte Note:{' '}
                      {midiToNoteName(
                        computeMidiFromDiatonicStep(
                          selectedOmrNote.diatonicStepFromC4,
                          scanKeyFifths,
                          selectedOmrNote.localAlter,
                        ),
                        scanKeyFifths < 0,
                      )}{' '}
                      ({selectedOmrNote.hand === 'right' ? 'Violinschlüssel / RH' : 'Bassschlüssel / LH'})
                    </span>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="opt-pill selected-piano"
                        style={{ minHeight: 28, padding: '2px 10px', fontSize: 12 }}
                        onClick={() => setStartNoteId(selectedOmrNote.id)}
                      >
                        <Play size={11} style={{ marginRight: 4, verticalAlign: -1 }} />
                        Genau ab dieser Note starten
                      </button>

                      <button
                        type="button"
                        className="opt-pill"
                        style={{ minHeight: 28, padding: '2px 9px', fontSize: 12 }}
                        onClick={() =>
                          setScanNotes((prev) =>
                            prev.map((item) =>
                              item.id === selectedOmrNote.id
                                ? { ...item, diatonicStepFromC4: item.diatonicStepFromC4 + 1 }
                                : item,
                            ),
                          )
                        }
                      >
                        Ton höher ↑
                      </button>

                      <button
                        type="button"
                        className="opt-pill"
                        style={{ minHeight: 28, padding: '2px 9px', fontSize: 12 }}
                        onClick={() =>
                          setScanNotes((prev) =>
                            prev.map((item) =>
                              item.id === selectedOmrNote.id
                                ? { ...item, diatonicStepFromC4: item.diatonicStepFromC4 - 1 }
                                : item,
                            ),
                          )
                        }
                      >
                        Ton tiefer ↓
                      </button>

                      <button
                        type="button"
                        className="opt-pill"
                        style={{ minHeight: 28, padding: '2px 9px', fontSize: 12 }}
                        onClick={() =>
                          setScanNotes((prev) =>
                            prev.map((item) => {
                              if (item.id !== selectedOmrNote.id) return item;
                              const nextAlter =
                                item.localAlter === 1 ? 0 : item.localAlter === 0 ? -1 : 1;
                              return { ...item, localAlter: nextAlter };
                            }),
                          )
                        }
                      >
                        ♯ / ♮ / ♭
                      </button>

                      <button
                        type="button"
                        className="opt-pill"
                        style={{ minHeight: 28, padding: '2px 9px', fontSize: 12, color: '#b91c1c' }}
                        onClick={() => {
                          setScanNotes((prev) => prev.filter((item) => item.id !== selectedOmrNote.id));
                          setSelectedOmrNoteId(null);
                        }}
                      >
                        <Trash2 size={12} style={{ marginRight: 3, verticalAlign: -1 }} />
                        Entfernen
                      </button>
                    </div>
                  </div>
                ) : (
                  <span className="settings-helper-text" style={{ fontSize: 12 }}>
                    <strong>Legende:</strong> Orange = Rechte Hand · Türkis = Linke Hand · Grüne Linie = Automatischer
                    Start nach Schlüssel &amp; Taktart. Klicke auf einen Punkt im Bild, um den Startpunkt zu verschieben
                    oder Töne anzupassen.
                  </span>
                )}

                {activeOmrCount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <input
                      type="text"
                      className="search-input"
                      style={{ maxWidth: 320, minHeight: 38 }}
                      placeholder="Titel des gescannten Stücks"
                      value={noteTextTitle}
                      onChange={(e) => setNoteTextTitle(e.target.value)}
                    />

                    <button
                      type="button"
                      className="play-pill-btn piano-theme"
                      onClick={() => {
                        try {
                          const { exercise } = buildExerciseFromOmrNotes(noteTextTitle, scanNotes, {
                            keyFifths: scanKeyFifths,
                            beatsPerMeasure: scanBeatsPerMeasure,
                            startNoteId,
                          });
                          onAddAndSelectExercise(exercise);
                          onClose();
                        } catch (err) {
                          setErrorMsg(err instanceof Error ? err.message : 'Scan konnte nicht übernommen werden.');
                        }
                      }}
                    >
                      Erkannte Partitur jetzt üben ({activeOmrCount} Noten)
                    </button>
                  </div>
                )}
              </div>
            )}

            {instrument === 'piano' && (
              <div className="settings-group">
                <h3 className="settings-group-title">Manuelle Noten-Schnelleingabe (Text-Editor)</h3>
                <span className="settings-helper-text">
                  Optional kannst du hier auch eigene Notenfolgen eintippen (z. B. <code>E4 F#4 G4:2</code>, Akkorde{' '}
                  <code>C4+E4+G4</code> oder linke Hand <code>L:A2:3</code>):
                </span>

                {!scanResult && (
                  <input
                    type="text"
                    className="search-input"
                    placeholder="Titel des eigenen Stücks"
                    value={noteTextTitle}
                    onChange={(e) => setNoteTextTitle(e.target.value)}
                  />
                )}

                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {QUICK_NOTE_KEYS.map((nk) => (
                    <button
                      key={nk}
                      type="button"
                      className="opt-pill"
                      style={{ minHeight: 30, padding: '2px 8px', fontFamily: 'var(--font-mono)', fontSize: 11.5 }}
                      onClick={() => setNoteTextBody((prev) => `${prev.trim()} ${nk}`.trim())}
                    >
                      +{nk}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  className="search-input"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5 }}
                  value={noteTextBody}
                  onChange={(e) => setNoteTextBody(e.target.value)}
                />

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span className="settings-helper-text" style={{ fontSize: 11.5 }}>
                    Profi-Tipp für komplexe vielseitige PDFs: In <em>MuseScore</em> oder <em>Audiveris</em> als{' '}
                    <strong>.mxl / .musicxml</strong> exportieren und oben hineinziehen = 100% Urtext-Präzision!
                  </span>

                  <button
                    type="button"
                    className="opt-pill"
                    onClick={() => {
                      try {
                        const ex = parseQuickNoteText(noteTextTitle, noteTextBody, 88, scanBeatsPerMeasure);
                        onAddAndSelectExercise(ex);
                        onClose();
                      } catch (err) {
                        setErrorMsg(err instanceof Error ? err.message : 'Ungültige Noteneingabe.');
                      }
                    }}
                  >
                    Text-Noten öffnen
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
