import React, { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, X } from 'lucide-react';
import type { PianoDifficulty } from '../data/famousSongs';
import type {
  DrumMidiMap,
  DrumPadId,
  DrumViewMode,
  HandFilter,
  InstrumentMode,
  MidiDeviceSummary,
  PianoViewMode,
  PracticeMode,
} from '../types/music';
import { DEFAULT_YAMAHA_DTX_MAP, DRUM_PADS } from '../types/music';

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  instrument: InstrumentMode;
  pianoView: PianoViewMode;
  onChangePianoView: (v: PianoViewMode) => void;
  drumView: DrumViewMode;
  onChangeDrumView: (v: DrumViewMode) => void;
  showKeyHints: boolean;
  onToggleKeyHints: (show: boolean) => void;
  practiceMode: PracticeMode;
  onChangePracticeMode: (m: PracticeMode) => void;
  demoAutoPlay: boolean;
  onToggleDemo: () => void;
  handFilter: HandFilter;
  onChangeHandFilter: (h: HandFilter) => void;
  difficulty: PianoDifficulty;
  onChangeDifficulty: (d: PianoDifficulty) => void;
  easyKeyWhiteOnly: boolean;
  onToggleEasyKey: (v: boolean) => void;
  bpm: number;
  baseBpm: number;
  onChangeBpm: (bpm: number) => void;
  metronomeOn: boolean;
  onToggleMetronome: () => void;
  loopEnabled: boolean;
  onToggleLoop: () => void;
  autoSpeedUp: boolean;
  onToggleAutoSpeedUp: () => void;
  midiDevices: MidiDeviceSummary[];
  midiSupported: boolean;
  lastMidiMsg: string;
  muteSynth: boolean;
  onToggleMuteSynth: (mute: boolean) => void;
  dtxMap: DrumMidiMap;
  learningPad: DrumPadId | null;
  onStartLearnPad: (pad: DrumPadId | null) => void;
  onResetDtxMap: () => void;
  onRetryMidi: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  isOpen,
  onClose,
  instrument,
  pianoView,
  onChangePianoView,
  drumView,
  onChangeDrumView,
  showKeyHints,
  onToggleKeyHints,
  practiceMode,
  onChangePracticeMode,
  demoAutoPlay,
  onToggleDemo,
  handFilter,
  onChangeHandFilter,
  difficulty,
  onChangeDifficulty,
  easyKeyWhiteOnly,
  onToggleEasyKey,
  bpm,
  baseBpm,
  onChangeBpm,
  metronomeOn,
  onToggleMetronome,
  loopEnabled,
  onToggleLoop,
  autoSpeedUp,
  onToggleAutoSpeedUp,
  midiDevices,
  midiSupported,
  lastMidiMsg,
  muteSynth,
  onToggleMuteSynth,
  dtxMap,
  learningPad,
  onStartLearnPad,
  onResetDtxMap,
  onRetryMidi,
}) => {
  const [showDtxCalibration, setShowDtxCalibration] = useState(false);

  if (!isOpen) return null;

  const selClass = instrument === 'piano' ? 'selected-piano' : 'selected-drums';

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="settings-drawer"
        onClick={(e) => e.stopPropagation()}
        aria-label="Einstellungen & Individualisierung"
      >
        <div className="drawer-header">
          <div>
            <h2 className="drawer-title">
              {instrument === 'piano' ? 'Klavier-Einstellungen' : 'Schlagzeug-Einstellungen'}
            </h2>
            <span className="drawer-subtitle">
              Anzeige, Übungsmodus, Hände &amp; MIDI-Gerät
            </span>
          </div>
          <button type="button" className="drawer-close-btn" onClick={onClose} aria-label="Menü schließen">
            <X size={18} />
          </button>
        </div>

        {/* 1. DARSTELLUNG & NOTENANZEIGE */}
        <section className="settings-group">
          <h3 className="settings-group-title">1. Anzeige &amp; Notenblatt</h3>
          {instrument === 'piano' ? (
            <div className="option-pills">
              <button
                type="button"
                className={`opt-pill ${pianoView === 'both' ? selClass : ''}`}
                onClick={() => onChangePianoView('both')}
              >
                Noten + Balken
              </button>
              <button
                type="button"
                className={`opt-pill ${pianoView === 'sheet' ? selClass : ''}`}
                onClick={() => onChangePianoView('sheet')}
              >
                Nur Notenblatt
              </button>
              <button
                type="button"
                className={`opt-pill ${pianoView === 'waterfall' ? selClass : ''}`}
                onClick={() => onChangePianoView('waterfall')}
              >
                Nur Balken
              </button>
            </div>
          ) : (
            <div className="option-pills">
              <button
                type="button"
                className={`opt-pill ${drumView === 'notation' ? selClass : ''}`}
                onClick={() => onChangeDrumView('notation')}
              >
                Drum-Notation (R/L)
              </button>
              <button
                type="button"
                className={`opt-pill ${drumView === 'lanes' ? selClass : ''}`}
                onClick={() => onChangeDrumView('lanes')}
              >
                DTX Pad-Bahnen
              </button>
            </div>
          )}

          {instrument === 'piano' && (
            <div className="setting-row" style={{ marginTop: 4 }}>
              <span>Fingersätze &amp; Tastennamen zeigen</span>
              <button
                type="button"
                className={`toggle-btn ${showKeyHints ? 'on' : ''}`}
                onClick={() => onToggleKeyHints(!showKeyHints)}
              >
                {showKeyHints ? 'An' : 'Aus'}
              </button>
            </div>
          )}
        </section>

        {/* 2. ÜBUNGS-MODUS, HÄNDE & VEREINFACHUNG */}
        <section className="settings-group">
          <h3 className="settings-group-title">2. Übungs-Modus &amp; Individualisierung</h3>

          <div className="settings-helper-text">Wie soll die App dich begleiten?</div>
          <div className="option-pills">
            <button
              type="button"
              className={`opt-pill ${practiceMode === 'wait' && !demoAutoPlay ? selClass : ''}`}
              onClick={() => {
                if (demoAutoPlay) onToggleDemo();
                onChangePracticeMode('wait');
              }}
            >
              Warte-Modus
            </button>
            <button
              type="button"
              className={`opt-pill ${practiceMode === 'rhythm' && !demoAutoPlay ? selClass : ''}`}
              onClick={() => {
                if (demoAutoPlay) onToggleDemo();
                onChangePracticeMode('rhythm');
              }}
            >
              Im Takt
            </button>
            <button
              type="button"
              className={`opt-pill ${demoAutoPlay ? selClass : ''}`}
              onClick={onToggleDemo}
            >
              Vorspielen
            </button>
          </div>

          {instrument === 'piano' && (
            <>
              <div className="settings-helper-text" style={{ marginTop: 6 }}>
                Hände auswählen (andere Hand spielt leise mit)
              </div>
              <div className="option-pills">
                <button
                  type="button"
                  className={`opt-pill ${handFilter === 'both' ? selClass : ''}`}
                  onClick={() => onChangeHandFilter('both')}
                >
                  Beide Hände
                </button>
                <button
                  type="button"
                  className={`opt-pill ${handFilter === 'right' ? selClass : ''}`}
                  onClick={() => onChangeHandFilter('right')}
                >
                  Rechte Hand
                </button>
                <button
                  type="button"
                  className={`opt-pill ${handFilter === 'left' ? selClass : ''}`}
                  onClick={() => onChangeHandFilter('left')}
                >
                  Linke Hand
                </button>
              </div>

              <div className="settings-helper-text" style={{ marginTop: 6 }}>
                Easy-Piano Vereinfachung (für jedes Stück)
              </div>
              <div className="option-pills">
                <button
                  type="button"
                  className={`opt-pill ${difficulty === 'very_easy' ? selClass : ''}`}
                  onClick={() => onChangeDifficulty('very_easy')}
                >
                  Sehr leicht
                </button>
                <button
                  type="button"
                  className={`opt-pill ${difficulty === 'easy' ? selClass : ''}`}
                  onClick={() => onChangeDifficulty('easy')}
                >
                  Leicht
                </button>
                <button
                  type="button"
                  className={`opt-pill ${difficulty === 'original' ? selClass : ''}`}
                  onClick={() => onChangeDifficulty('original')}
                >
                  Original
                </button>
              </div>

              <div className="setting-row" style={{ marginTop: 4 }}>
                <span>Auf weiße Tasten vereinfachen (Easy-Key)</span>
                <button
                  type="button"
                  className={`toggle-btn ${easyKeyWhiteOnly ? 'on' : ''}`}
                  onClick={() => onToggleEasyKey(!easyKeyWhiteOnly)}
                >
                  {easyKeyWhiteOnly ? 'An' : 'Aus'}
                </button>
              </div>
            </>
          )}
        </section>

        {/* 3. TEMPO & METRONOM */}
        <section className="settings-group">
          <h3 className="settings-group-title">3. Tempo &amp; Metronom</h3>

          <div className="setting-row">
            <span>Geschwindigkeit</span>
            <strong style={{ fontFamily: 'var(--font-mono)' }}>{bpm} BPM</strong>
          </div>
          <input
            type="range"
            min={40}
            max={190}
            value={bpm}
            onChange={(e) => onChangeBpm(Number(e.target.value))}
            style={{ width: '100%', accentColor: instrument === 'piano' ? '#c96a12' : '#0f8275' }}
          />
          <div className="option-pills">
            <button
              type="button"
              className="opt-pill"
              onClick={() => onChangeBpm(Math.max(40, Math.round(baseBpm * 0.7)))}
            >
              Langsam (70%)
            </button>
            <button type="button" className="opt-pill" onClick={() => onChangeBpm(baseBpm)}>
              Original ({baseBpm})
            </button>
          </div>

          <div className="setting-row" style={{ marginTop: 4 }}>
            <span>Metronom-Klick</span>
            <button
              type="button"
              className={`toggle-btn ${metronomeOn ? 'on' : ''}`}
              onClick={onToggleMetronome}
            >
              {metronomeOn ? 'An' : 'Aus'}
            </button>
          </div>

          <div className="setting-row">
            <span>Stück wiederholen (Loop)</span>
            <button
              type="button"
              className={`toggle-btn ${loopEnabled ? 'on' : ''}`}
              onClick={onToggleLoop}
            >
              {loopEnabled ? 'An' : 'Aus'}
            </button>
          </div>

          {instrument === 'drums' && (
            <div className="setting-row">
              <span>Tempo-Trainer (+4 BPM pro Runde)</span>
              <button
                type="button"
                className={`toggle-btn ${autoSpeedUp ? 'on' : ''}`}
                onClick={onToggleAutoSpeedUp}
              >
                {autoSpeedUp ? 'An' : 'Aus'}
              </button>
            </div>
          )}
        </section>

        {/* 4. MIDI & HARDWARE (Roland F107 / Yamaha DTX6K3-X) */}
        <section className="settings-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="settings-group-title">
              4. MIDI ({instrument === 'piano' ? 'Roland F107' : 'Yamaha DTX6K3-X'})
            </h3>
            <button type="button" className="opt-pill" style={{ minHeight: 28, padding: '2px 10px' }} onClick={onRetryMidi}>
              Suchen
            </button>
          </div>

          <div className="settings-helper-text">
            {midiDevices.length > 0
              ? `Verbunden: ${midiDevices.map((d) => d.name).join(', ')}`
              : midiSupported
                ? 'Kein USB/Bluetooth-MIDI erkannt (Touch & Tastatur aktiv).'
                : 'Hinweis: Für echtes MIDI am MacBook Chrome nutzen, am iPad „WebMIDI Browser“.'}
          </div>

          {lastMidiMsg && (
            <div style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: '#363d4a' }}>
              Signal: {lastMidiMsg}
            </div>
          )}

          <div className="setting-row">
            <span>App-Klang stumm (Instrumenten-Ton nutzen)</span>
            <button
              type="button"
              className={`toggle-btn ${muteSynth ? 'on' : ''}`}
              onClick={() => onToggleMuteSynth(!muteSynth)}
            >
              {muteSynth ? 'Stumm' : 'Aktiv'}
            </button>
          </div>

          {instrument === 'drums' && (
            <div style={{ marginTop: 4 }}>
              <button
                type="button"
                className="opt-pill"
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                onClick={() => setShowDtxCalibration((v) => !v)}
              >
                <span>Yamaha DTX6K3-X Pads kalibrieren</span>
                {showDtxCalibration ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {showDtxCalibration && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="opt-pill"
                      style={{ minHeight: 28, fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      onClick={onResetDtxMap}
                    >
                      <RotateCcw size={11} /> DTX-Standard
                    </button>
                  </div>
                  <div className="dtx-map-grid">
                    {DRUM_PADS.map((pad) => {
                      const notes = dtxMap[pad.id] || DEFAULT_YAMAHA_DTX_MAP[pad.id];
                      const listening = learningPad === pad.id;
                      return (
                        <div key={pad.id} className="dtx-map-item">
                          <div>
                            <strong>{pad.shortLabel}</strong>{' '}
                            <span style={{ color: '#5a6270', fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                              (MIDI {notes[0]})
                            </span>
                          </div>
                          <button
                            type="button"
                            className={`opt-pill ${listening ? 'selected-drums' : ''}`}
                            style={{ minHeight: 28, padding: '2px 10px', fontSize: 11.5 }}
                            onClick={() => onStartLearnPad(listening ? null : pad.id)}
                          >
                            {listening ? 'Pad schlagen…' : 'Lernen'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
};
