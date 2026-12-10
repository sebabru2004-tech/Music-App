import React, { useRef, useState } from 'react';
import { FileMusic, FileText, Sparkles, Upload, X } from 'lucide-react';
import type { DrumMidiMap, Exercise, InstrumentMode } from '../types/music';
import { importMidiFile, importMusicXmlFile } from '../utils/fileImporter';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentInstrument: InstrumentMode;
  dtxMap: DrumMidiMap;
  onExerciseImported: (exercise: Exercise) => void;
}

const SAMPLE_MUSICXML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work><work-title>Für Elise (Intro – MusicXML Demo)</work-title></work>
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>2</divisions>
        <time><beats>3</beats><beat-type>4</beat-type></time>
      </attributes>
      <sound tempo="92"/>
      <note><pitch><step>E</step><octave>5</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>D</step><alter>1</alter><octave>5</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>E</step><octave>5</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>D</step><alter>1</alter><octave>5</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>E</step><octave>5</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>B</step><octave>4</octave></pitch><duration>1</duration><staff>1</staff></note>
    </measure>
    <measure number="2">
      <note><pitch><step>D</step><octave>5</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>A</step><octave>4</octave></pitch><duration>4</duration><staff>1</staff></note>
      <backup><duration>6</duration></backup>
      <note><pitch><step>A</step><octave>2</octave></pitch><duration>2</duration><staff>2</staff></note>
      <note><pitch><step>E</step><octave>3</octave></pitch><duration>2</duration><staff>2</staff></note>
      <note><pitch><step>A</step><octave>3</octave></pitch><duration>2</duration><staff>2</staff></note>
    </measure>
    <measure number="3">
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>A</step><octave>4</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>B</step><octave>4</octave></pitch><duration>3</duration><staff>1</staff></note>
      <backup><duration>6</duration></backup>
      <note><pitch><step>E</step><octave>2</octave></pitch><duration>2</duration><staff>2</staff></note>
      <note><pitch><step>E</step><octave>3</octave></pitch><duration>2</duration><staff>2</staff></note>
      <note><pitch><step>G</step><alter>1</alter><octave>3</octave></pitch><duration>2</duration><staff>2</staff></note>
    </measure>
    <measure number="4">
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>B</step><octave>4</octave></pitch><duration>1</duration><staff>1</staff></note>
      <note><pitch><step>A</step><octave>4</octave></pitch><duration>3</duration><staff>1</staff></note>
      <backup><duration>6</duration></backup>
      <note><pitch><step>A</step><octave>2</octave></pitch><duration>6</duration><staff>2</staff></note>
    </measure>
  </part>
</score-partwise>`;

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  currentInstrument,
  dtxMap,
  onExerciseImported,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  if (!isOpen) return null;

  const handleFile = async (file: File) => {
    setErrorMsg('');
    setStatusMsg(`Lese "${file.name}" ein…`);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
        const ex = await importMidiFile(file, currentInstrument, dtxMap);
        onExerciseImported(ex);
        onClose();
        return;
      }
      if (lower.endsWith('.musicxml') || lower.endsWith('.xml')) {
        const ex = await importMusicXmlFile(file);
        onExerciseImported(ex);
        onClose();
        return;
      }
      if (lower.endsWith('.pdf')) {
        setStatusMsg('');
        setErrorMsg(
          'PDF erkannt! Die direkte PDF-Notenerkennung (OMR-Backend mit Audiveris / Python) folgt in Schritt 2. Aktuell kannst du bereits jede .musicxml/.xml (das Ausgabeformat der PDF-Erkennung) sowie .mid Dateien direkt laden!',
        );
        return;
      }
      setStatusMsg('');
      setErrorMsg('Bitte wähle eine .mid, .midi, .musicxml oder .xml Datei aus.');
    } catch (err) {
      setStatusMsg('');
      setErrorMsg(err instanceof Error ? err.message : 'Fehler beim Importieren der Datei.');
    }
  };

  const loadSampleMusicXml = async () => {
    const sampleFile = new File([SAMPLE_MUSICXML], 'Fuer_Elise_Intro.musicxml', {
      type: 'application/xml',
    });
    await handleFile(sampleFile);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Eigene Noten &amp; Songs importieren</h2>
            <span className="brand-subtitle">
              MusicXML (.musicxml / .xml), MIDI (.mid) &amp; Vorbereitung für PDF-Notenerkennung (Schritt 2)
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Schließen">
            <X size={18} />
          </button>
        </div>

        <div
          className="upload-dropzone"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFile(f);
          }}
        >
          <Upload size={28} color="#e88c2c" style={{ marginBottom: 8 }} />
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            Datei hierher ziehen oder antippen zum Auswählen
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
            Sofort spielbar: <strong>.mid / .midi</strong> (Klavier &amp; Drums) sowie{' '}
            <strong>.musicxml / .xml</strong> (Klavier-Notenblätter)
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mid,.midi,.musicxml,.xml,.pdf"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
            }}
          />
        </div>

        {statusMsg && (
          <div className="guide-box" style={{ color: '#29bc73', fontWeight: 600 }}>
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="guide-box" style={{ borderColor: 'hsla(33, 84%, 55%, 0.5)', color: 'var(--text-primary)' }}>
            {errorMsg}
          </div>
        )}

        <div className="modal-section">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileMusic size={18} color="#2bb5a4" />
              <div>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>MusicXML-Pipeline sofort testen</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Lädt Beethovens „Für Elise“ als echte MusicXML-Partitur in Notenblatt &amp; fallende Balken
                </div>
              </div>
            </div>
            <button type="button" className="action-btn primary" onClick={() => void loadSampleMusicXml()}>
              <Sparkles size={15} />
              „Für Elise“ (MusicXML) laden
            </button>
          </div>
        </div>

        <div className="modal-section">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <FileText size={16} color="#e88c2c" />
            Ausblick Schritt 2: PDF-zu-Noten Konverter (OMR)
          </h3>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Die interne MusicXML-Engine dieser App ist bereits komplett fertig! Im nächsten Ausbauschritt (Phase 2)
            hängen wir einen lokalen <strong>OMR-Server (Audiveris / KI-Notenerkennung)</strong> davor, der deine
            Klavier-PDFs automatisch in genau dieses MusicXML-Format übersetzt, sodass TaktWerk jede Note kennt und am
            Roland F107 live kontrolliert.
          </span>
        </div>
      </div>
    </div>
  );
};
