import React from 'react';
import { CheckCircle2, Radio, RotateCcw, Sliders, Volume2, VolumeX, X } from 'lucide-react';
import type { DrumMidiMap, DrumPadId, MidiDeviceSummary } from '../types/music';
import { DEFAULT_YAMAHA_DTX_MAP, DRUM_PADS, midiToNoteName } from '../types/music';

interface MidiSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  midiSupported: boolean;
  midiError?: string;
  devices: MidiDeviceSummary[];
  lastMidiMessage: string;
  muteSynth: boolean;
  onToggleMuteSynth: (mute: boolean) => void;
  dtxMap: DrumMidiMap;
  learningPad: DrumPadId | null;
  onStartLearnPad: (pad: DrumPadId | null) => void;
  onResetDtxMap: () => void;
  onRetryMidi: () => void;
}

export const MidiSetupModal: React.FC<MidiSetupModalProps> = ({
  isOpen,
  onClose,
  midiSupported,
  midiError,
  devices,
  lastMidiMessage,
  muteSynth,
  onToggleMuteSynth,
  dtxMap,
  learningPad,
  onStartLearnPad,
  onResetDtxMap,
  onRetryMidi,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">MIDI-Verbindung &amp; Instrumenten-Setup</h2>
            <span className="brand-subtitle">
              Roland F107 Digital Piano &amp; Yamaha DTX6K3-X (DTX-PRO Modul)
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Schließen">
            <X size={18} />
          </button>
        </div>

        {/* Connected MIDI Devices */}
        <div className="modal-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <h3>1. Erkannte MIDI-Eingänge</h3>
            <button type="button" className="learn-btn" onClick={onRetryMidi}>
              Neu suchen
            </button>
          </div>

          {!midiSupported && (
            <div className="guide-box" style={{ borderColor: 'hsla(33, 84%, 55%, 0.45)' }}>
              <strong>Hinweis für Safari / iPad:</strong> Apples Standard-Safari blockiert die Web-MIDI-Schnittstelle.
              Nutze auf dem <strong>MacBook Google Chrome</strong> (oder Edge/Brave) und auf dem{' '}
              <strong>iPad die kostenlose App „WebMIDI Browser“ oder „Bluefy“</strong> aus dem App Store – damit
              funktionieren Roland F107 und Yamaha DTX6K3-X sofort!
            </div>
          )}

          {midiError && (
            <div className="guide-box" style={{ borderColor: 'hsla(4, 76%, 58%, 0.5)' }}>
              <strong>MIDI-Zugriffsfehler:</strong> {midiError}
            </div>
          )}

          {devices.length === 0 ? (
            <div className="midi-device-row">
              <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                Aktuell kein physisches USB-/Bluetooth-MIDI-Instrument verbunden. Der virtuelle Touch- &amp;
                Tastatur-Simulator ist aktiv.
              </span>
            </div>
          ) : (
            devices.map((dev) => {
              const isRolandOrYamaha = /roland|f107|yamaha|dtx/i.test(`${dev.name} ${dev.manufacturer}`);
              return (
                <div key={dev.id} className="midi-device-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <CheckCircle2 size={17} color="#29bc73" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{dev.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {dev.manufacturer || 'USB / BLE MIDI'} · Status: {dev.state}
                      </div>
                    </div>
                  </div>
                  {isRolandOrYamaha && (
                    <span className="feedback-badge perfect" style={{ minWidth: 'auto' }}>
                      Verifiziertes Instrument
                    </span>
                  )}
                </div>
              );
            })
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              paddingTop: 4,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontFamily: 'var(--font-mono)' }}>
              <Radio size={15} color="#e88c2c" />
              <span>MIDI-Monitor: {lastMidiMessage || 'Warte auf Tastendruck oder Pad-Schlag…'}</span>
            </div>

            <button
              type="button"
              className={`action-btn ${muteSynth ? 'active-toggle' : ''}`}
              onClick={() => onToggleMuteSynth(!muteSynth)}
            >
              {muteSynth ? <VolumeX size={15} /> : <Volume2 size={15} />}
              {muteSynth
                ? 'App-Instrumentensound: AUS (Echter Roland/Yamaha Ton)'
                : 'App-Instrumentensound: AN'}
            </button>
          </div>
        </div>

        {/* Yamaha DTX6K3-X Pad Calibration (MIDI Learn) */}
        <div className="modal-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Sliders size={15} color="#2bb5a4" />
              2. Yamaha DTX6K3-X Pad-Kalibrierung (MIDI-Learn)
            </h3>
            <button
              type="button"
              className="learn-btn"
              onClick={onResetDtxMap}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <RotateCcw size={12} />
              DTX-PRO Standardwerte
            </button>
          </div>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Klicke bei einem Pad auf <strong>„Lernen“</strong> und schlage dann auf das entsprechende Pad deines
            Yamaha DTX6K3-X, um die exakte MIDI-Note dauerhaft zu speichern:
          </span>

          <div className="dtx-map-grid">
            {DRUM_PADS.map((pad) => {
              const notes = dtxMap[pad.id] || DEFAULT_YAMAHA_DTX_MAP[pad.id];
              const isListening = learningPad === pad.id;
              return (
                <div key={pad.id} className="dtx-map-item">
                  <div>
                    <div style={{ fontWeight: 700 }}>{pad.shortLabel}</div>
                    <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                      Noten: {notes.slice(0, 3).join(', ')} ({midiToNoteName(notes[0])})
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`learn-btn ${isListening ? 'listening' : ''}`}
                    onClick={() => onStartLearnPad(isListening ? null : pad.id)}
                  >
                    {isListening ? 'Schlage Pad…' : 'Lernen'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* MacBook & iPad Quick Setup Guide */}
        <div className="modal-section">
          <h3>3. Schnellstart für dein MacBook &amp; iPad</h3>
          <div className="guide-columns">
            <div className="guide-box">
              <strong>MacBook (USB &amp; Bluetooth-MIDI)</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                <li>Öffne TaktWerk in <strong>Google Chrome</strong>.</li>
                <li>
                  <strong>USB-Kabel:</strong> Verbinde den <em>USB Computer / TO HOST</em> Anschluss des Roland F107
                  oder Yamaha DTX-PRO per USB-B-auf-USB-C-Kabel mit dem MacBook – sofort spielbereit!
                </li>
                <li>
                  <strong>Bluetooth (Roland F107):</strong> Öffne auf dem Mac <em>Audio-MIDI-Setup → Fenster → MIDI-Studio → Bluetooth</em> und verbinde das F107.
                </li>
              </ul>
            </div>
            <div className="guide-box">
              <strong>iPad (USB-C / Camera Adapter &amp; Bluetooth)</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                <li>
                  Lade im App Store den kostenlosen <strong>„WebMIDI Browser“</strong> (für USB-MIDI am Yamaha DTX &amp; Roland) oder <strong>„Bluefy“</strong> (für Bluetooth-MIDI am Roland F107).
                </li>
                <li>Öffne dort die TaktWerk-Adresse – alle Touch-Regler sind für das iPad-Display optimiert.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
