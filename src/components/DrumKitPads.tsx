import React from 'react';
import type { DrumMidiMap, DrumPadId } from '../types/music';
import { DRUM_PADS } from '../types/music';

interface DrumKitPadsProps {
  activePads: Set<DrumPadId>;
  expectedPads: Set<DrumPadId>;
  dtxMap: DrumMidiMap;
  onTriggerPad: (pad: DrumPadId) => void;
}

export const DrumKitPads: React.FC<DrumKitPadsProps> = ({
  activePads,
  expectedPads,
  dtxMap,
  onTriggerPad,
}) => {
  return (
    <div className="drum-kit-grid" aria-label="Yamaha DTX6K3-X Pad-Visualizer & Touch-Pads">
      {DRUM_PADS.map((pad) => {
        const isHit = activePads.has(pad.id);
        const isExpected = expectedPads.has(pad.id);
        const primaryMidi = dtxMap[pad.id]?.[0];

        const classes = [
          'drum-pad-btn',
          pad.isCymbal ? 'cymbal' : '',
          pad.id === 'kick' ? 'kick-pad' : '',
          isExpected ? 'expected' : '',
          isHit ? 'hit-active' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return (
          <button
            key={pad.id}
            id={`drum-pad-${pad.id}`}
            type="button"
            className={classes}
            onPointerDown={(e) => {
              e.preventDefault();
              onTriggerPad(pad.id);
            }}
          >
            <span className="pad-name">{pad.label}</span>
            <span className="pad-meta">
              MIDI {primaryMidi} · Taste [{pad.keyShortcut}]
            </span>
          </button>
        );
      })}
    </div>
  );
};
