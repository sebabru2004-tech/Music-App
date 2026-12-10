import React, { useMemo, useRef, useState } from 'react';
import { FileUp, Music, ScanLine, Search, Sparkles, X } from 'lucide-react';
import type { PianoDifficulty } from '../data/famousSongs';
import type { DrumMidiMap, Exercise, InstrumentMode } from '../types/music';
import { importMidiFile, importMusicXmlFile } from '../utils/fileImporter';
import {
  generateCustomSongArrangement,
  parseQuickNoteText,
  scanSheetImageToNoteText,
} from '../utils/sheetScanner';

interface LibraryAndScanModalProps {
  isOpen: boolean;
  initialTab?: 'library' | 'wish' | 'scan';
  onClose: () => void;
  instrument: InstrumentMode;
  exercises: Exercise[];
  currentExerciseId: string;
  difficulty: PianoDifficulty;
  onChangeDifficulty: (d: PianoDifficulty) => void;
  dtxMap: DrumMidiMap;
  onSelectExercise: (ex: Exercise) => void;
  onAddAndSelectExercise: (ex: Exercise) => void;
}

const QUICK_NOTE_KEYS = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5'];

export const LibraryAndScanModal: React.FC<LibraryAndScanModalProps> = ({
  isOpen,
  initialTab = 'library',
  onClose,
  instrument,
  exercises,
  currentExerciseId,
  difficulty,
  onChangeDifficulty,
  dtxMap,
  onSelectExercise,
  onAddAndSelectExercise,
}) => {
  const [tab, setTab] = useState<'library' | 'wish' | 'scan'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [drumCategory, setDrumCategory] = useState<'all' | 'rudiment' | 'rhythm' | 'playalong'>('all');

  // Wish-Song Generator State
  const [wishTitle, setWishTitle] = useState('');
  const [wishStyle, setWishStyle] = useState<'pop_ballad' | 'film_epic' | 'waltz_3_4' | 'classic_arpeggio'>(
    'pop_ballad',
  );

  // Sheet Music Scanner & File Import State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string>('');
  const [noteTextTitle, setNoteTextTitle] = useState<string>('Eingelesenes Notenblatt');
  const [noteTextBody, setNoteTextBody] = useState<string>('E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const filteredList = useMemo(() => {
    const byInst = exercises.filter((e) => e.instrument === instrument);
    const q = searchQuery.trim().toLowerCase();
    return byInst.filter((ex) => {
      if (instrument === 'drums' && drumCategory !== 'all' && ex.category !== drumCategory) {
        return false;
      }
      if (!q) return true;
      return (
        ex.title.toLowerCase().includes(q) ||
        ex.subtitle.toLowerCase().includes(q) ||
        ex.description.toLowerCase().includes(q)
      );
    });
  }, [exercises, instrument, searchQuery, drumCategory]);

  if (!isOpen) return null;

  const handleUploadedFile = async (file: File) => {
    setErrorMsg('');
    setStatusMsg(`Verarbeite "${file.name}"…`);
    const lower = file.name.toLowerCase();

    try {
      if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
        const imported = await importMidiFile(file, instrument, dtxMap);
        setStatusMsg('');
        onAddAndSelectExercise(imported);
        onClose();
        return;
      }
      if (lower.endsWith('.musicxml') || lower.endsWith('.xml')) {
        const imported = await importMusicXmlFile(file);
        setStatusMsg('');
        onAddAndSelectExercise(imported);
        onClose();
        return;
      }
      if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.webp')) {
        const result = await scanSheetImageToNoteText(file);
        setScanPreviewUrl(result.previewDataUrl);
        setNoteTextTitle(file.name.replace(/\.[^.]+$/, ''));
        setNoteTextBody(result.detectedNotesText);
        setStatusMsg(
          result.staffCount > 0
            ? `Notensystem erkannt (${result.staffCount} System(e))! Prüfe unten kurz die erkannten Töne und klicke auf „Jetzt am Klavier üben“.`
            : 'Bild geladen! Du kannst die Noten direkt vom Bild ablesen oder unten per Klick anpassen und starten.',
        );
        return;
      }
      if (lower.endsWith('.pdf')) {
        setNoteTextTitle(file.name.replace(/\.pdf$/i, ''));
        setStatusMsg(
          `PDF "${file.name}" ausgewählt. Tipp: Für 100% verlustfreien Mehrstimmen-Import exportiere aus MuseScore/Scanner als .musicxml oder .mid – oder trage die Hauptmelodie unten per Klick ein und TaktWerk erzeugt sofort deine Easy-Piano-Version!`,
        );
        return;
      }
      setStatusMsg('');
      setErrorMsg('Unterstützte Formate: .musicxml, .xml, .mid, .midi, .png, .jpg oder .pdf');
    } catch (err) {
      setStatusMsg('');
      setErrorMsg(err instanceof Error ? err.message : 'Datei konnte nicht eingelesen werden.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="library-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#12151a' }}>
              {instrument === 'piano'
                ? 'Klavier-Stücke & Noten einlesen'
                : 'Schlagzeug-Übungen, Rudiments & Playalongs'}
            </h2>
            <span className="drawer-subtitle">
              {instrument === 'piano'
                ? 'Wähle ein bekanntes Stück als einfache Version oder lies eigene Noten ein'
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
            {instrument === 'piano' ? 'Bekannte Stücke' : 'Drums Bibliothek'}
          </button>

          {instrument === 'piano' && (
            <button
              type="button"
              className={`tab-btn ${tab === 'wish' ? 'active' : ''}`}
              onClick={() => setTab('wish')}
            >
              <Sparkles size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
              Wunsch-Stück eingeben
            </button>
          )}

          <button
            type="button"
            className={`tab-btn ${tab === 'scan' ? 'active' : ''}`}
            onClick={() => setTab('scan')}
          >
            <ScanLine size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            {instrument === 'piano' ? 'Noten einlesen (Scan / Datei)' : 'MIDI-Groove laden'}
          </button>
        </div>

        {/* TAB 1: CURATED LIBRARY */}
        {tab === 'library' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
                <Search
                  size={15}
                  style={{ position: 'absolute', left: 12, top: 13, color: '#646c7a' }}
                />
                <input
                  type="text"
                  className="search-input"
                  style={{ paddingLeft: 36 }}
                  placeholder={
                    instrument === 'piano'
                      ? 'Bekanntes Stück suchen (z. B. Für Elise, Canon, Bella Ciao, Bach…)'
                      : 'Rudiment oder Playalong suchen…'
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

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

            {filteredList.length === 0 ? (
              <div className="settings-group" style={{ textAlign: 'center', padding: 24 }}>
                <div style={{ fontWeight: 600 }}>„{searchQuery}“ ist noch nicht in der Liste.</div>
                {instrument === 'piano' && (
                  <div style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className="play-pill-btn piano-theme"
                      onClick={() => {
                        setWishTitle(searchQuery);
                        setTab('wish');
                      }}
                    >
                      „{searchQuery}“ als einfaches Wunsch-Stück erstellen
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="song-grid">
                {filteredList.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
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
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14, color: '#14171c' }}>{ex.title}</div>
                      <div className="song-card-sub">{ex.subtitle}</div>
                    </div>
                    <div className="song-card-meta">
                      <span>{ex.bpm} BPM</span>
                      <span>{ex.beatsPerMeasure}/4 Takt</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: WUNSCH-STÜCK EINGEBEN (EASY PIANO GENERATOR) */}
        {tab === 'wish' && instrument === 'piano' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="settings-group">
              <h3 className="settings-group-title">Bekanntes Wunsch-Stück als Easy-Piano erstellen</h3>
              <p className="settings-helper-text" style={{ margin: 0 }}>
                Gib den Namen eines Liedes ein und wähle den passenden musikalischen Stil für eine sofort spielbare
                Einsteiger-Begleitung – oder lade im Reiter <em>Noten einlesen</em> eine beliebige MIDI/MusicXML-Datei
                des Songs hoch (TaktWerk vereinfacht sie automatisch!).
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
                  Pop-Ballade (C–G–Am–F)
                </button>
                <button
                  type="button"
                  className={`opt-pill ${wishStyle === 'film_epic' ? 'selected-piano' : ''}`}
                  onClick={() => setWishStyle('film_epic')}
                >
                  Film &amp; Romantik (Am–F–C–G)
                </button>
                <button
                  type="button"
                  className={`opt-pill ${wishStyle === 'waltz_3_4' ? 'selected-piano' : ''}`}
                  onClick={() => setWishStyle('waltz_3_4')}
                >
                  Sanfter 3/4-Takt
                </button>
                <button
                  type="button"
                  className={`opt-pill ${wishStyle === 'classic_arpeggio' ? 'selected-piano' : ''}`}
                  onClick={() => setWishStyle('classic_arpeggio')}
                >
                  Klassik-Arpeggio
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
                  Einfache Version öffnen
                </button>
              </div>
            </div>

            <div className="settings-group">
              <h3 className="settings-group-title">Tipp: Exakte Originalmelodie von mir arrangieren lassen</h3>
              <span className="settings-helper-text">
                Schreibe mir hier im Antigravity-Chat einfach jederzeit deine Wunsch-Lieder (z. B.{' '}
                <em>„Füge mir bitte noch Song X und Y als einfache Klavierversion hinzu“</em>) – ich setze dir die
                exakte Melodie mit leichter linker Hand direkt in deine Bibliothek!
              </span>
            </div>
          </div>
        )}

        {/* TAB 3: NOTEN EINLESEN (SCAN / DATEI / SCHNELL-EINGABE) */}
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
                Notendatei, MIDI oder Foto vom Notenblatt auswählen
              </div>
              <div className="settings-helper-text" style={{ marginTop: 4 }}>
                <strong>.musicxml / .xml</strong> &amp; <strong>.mid / .midi</strong> (100% präzise + automatische
                Easy-Piano-Vereinfachung) · <strong>.png / .jpg / .pdf</strong> (Notenblatt-Scan &amp; Vorschau)
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".mid,.midi,.musicxml,.xml,.png,.jpg,.jpeg,.webp,.pdf"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadedFile(f);
                }}
              />
            </div>

            {statusMsg && (
              <div className="settings-group" style={{ borderColor: '#17854a', backgroundColor: '#eaf8f0', fontSize: 12.5 }}>
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div className="settings-group" style={{ borderColor: '#d03e33', backgroundColor: '#fdf0ef', fontSize: 12.5 }}>
                {errorMsg}
              </div>
            )}

            {scanPreviewUrl && (
              <div className="settings-group">
                <h3 className="settings-group-title">Eingelesenes Notenblatt (Vorschau)</h3>
                <img
                  src={scanPreviewUrl}
                  alt="Hochgeladenes Notenblatt"
                  style={{ maxHeight: 190, objectFit: 'contain', borderRadius: 8, background: '#fff' }}
                />
              </div>
            )}

            {instrument === 'piano' && (
              <div className="settings-group">
                <h3 className="settings-group-title">Noten-Schnelleingabe &amp; Scan-Editor</h3>
                <span className="settings-helper-text">
                  Tippe Töne an oder schreibe Notennamen (z. B. <code>E4 F#4 G4:2</code> für 2 Schläge, <code>|</code>{' '}
                  als Taktstrich):
                </span>

                <input
                  type="text"
                  className="search-input"
                  placeholder="Titel des eigenen Stücks"
                  value={noteTextTitle}
                  onChange={(e) => setNoteTextTitle(e.target.value)}
                />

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
                  rows={3}
                  className="search-input"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}
                  value={noteTextBody}
                  onChange={(e) => setNoteTextBody(e.target.value)}
                />

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="play-pill-btn piano-theme"
                    onClick={() => {
                      try {
                        const ex = parseQuickNoteText(noteTextTitle, noteTextBody);
                        onAddAndSelectExercise(ex);
                        onClose();
                      } catch (err) {
                        setErrorMsg(err instanceof Error ? err.message : 'Ungültige Noteneingabe.');
                      }
                    }}
                  >
                    Jetzt am Klavier üben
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
