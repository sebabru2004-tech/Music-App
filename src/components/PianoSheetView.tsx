import React, { useMemo } from 'react';
import type { HandFilter, PianoNoteEvent } from '../types/music';
import { midiToDiatonicStepFromC4, midiToNoteName } from '../types/music';

interface PianoSheetViewProps {
  notes: PianoNoteEvent[];
  beatsPerMeasure: number;
  totalBeats: number;
  currentBeat: number;
  hitNoteIds: Set<string>;
  activeMidiNotes: Set<number>;
  expectedMidis: Set<number>;
  handFilter: HandFilter;
  keySignatureFifths?: number;
  compact?: boolean;
}

const STEP_HALF_SPACE = 5.3; // ~10.6px between adjacent staff lines
const TREBLE_BOTTOM_E4_Y = 90; // E4 = step +2
const BASS_TOP_A3_Y = 138; // A3 = step -2
const PLAYHEAD_X = 148;
const PIXELS_PER_BEAT = 70;

function getNoteY(step: number, hand: 'right' | 'left'): number {
  if (hand === 'right') {
    return TREBLE_BOTTOM_E4_Y - (step - 2) * STEP_HALF_SPACE;
  }
  return BASS_TOP_A3_Y - (step - -2) * STEP_HALF_SPACE;
}

function getLedgerLineYs(step: number, hand: 'right' | 'left'): number[] {
  const ys: number[] = [];
  if (hand === 'right') {
    if (step <= 0) {
      for (let s = 0; s >= step; s -= 2) {
        ys.push(getNoteY(s, 'right'));
      }
    } else if (step >= 12) {
      for (let s = 12; s <= step; s += 2) {
        ys.push(getNoteY(s, 'right'));
      }
    }
  } else {
    if (step >= 0) {
      for (let s = 0; s <= step; s += 2) {
        ys.push(getNoteY(s, 'left'));
      }
    } else if (step <= -12) {
      for (let s = -12; s >= step; s -= 2) {
        ys.push(getNoteY(s, 'left'));
      }
    }
  }
  return ys;
}

export const PianoSheetView: React.FC<PianoSheetViewProps> = ({
  notes,
  beatsPerMeasure,
  totalBeats,
  currentBeat,
  hitNoteIds,
  activeMidiNotes,
  expectedMidis,
  handFilter,
  keySignatureFifths = 0,
  compact = false,
}) => {
  const measuresCount = Math.max(1, Math.ceil(totalBeats / beatsPerMeasure));
  const preferFlats = keySignatureFifths < 0;
  const timeSigBottom = beatsPerMeasure === 6 || beatsPerMeasure === 9 || beatsPerMeasure === 12 ? 8 : 4;

  // Detect live pressed wrong notes so we can show red ghost noteheads right on the staff
  const wrongPressedMidis = useMemo(() => {
    const wrong: number[] = [];
    activeMidiNotes.forEach((m) => {
      if (!expectedMidis.has(m)) wrong.push(m);
    });
    return wrong;
  }, [activeMidiNotes, expectedMidis]);

  // Visible measure window for 60fps performance on 150+ measure full-length pieces
  const firstVisibleMeasure = Math.max(0, Math.floor((currentBeat - 6) / beatsPerMeasure));
  const lastVisibleMeasure = Math.min(measuresCount, Math.ceil((currentBeat + 24) / beatsPerMeasure));

  const svgHeight = 232;
  const viewWidth = 1480;

  return (
    <div
      className="sheet-paper-container"
      style={{ height: compact ? 174 : 236 }}
      aria-label="Klassische Klavier-Notenansicht"
    >
      <svg
        viewBox={`0 0 ${viewWidth} ${svgHeight}`}
        width="100%"
        height={compact ? '172' : '232'}
        preserveAspectRatio="xMinYMid meet"
      >
        {/* Continuous Staff Lines across viewport */}
        {[0, 1, 2, 3, 4].map((idx) => {
          const yTreble = TREBLE_BOTTOM_E4_Y - idx * (STEP_HALF_SPACE * 2);
          const yBass = BASS_TOP_A3_Y + idx * (STEP_HALF_SPACE * 2);
          return (
            <g key={`staff-lines-${idx}`}>
              <line x1={22} y1={yTreble} x2={3200} y2={yTreble} stroke="#c8c1b4" strokeWidth={1.15} />
              <line x1={22} y1={yBass} x2={3200} y2={yBass} stroke="#c8c1b4" strokeWidth={1.15} />
            </g>
          );
        })}

        {/* Scrolling Music Layer */}
        <g transform={`translate(${PLAYHEAD_X - currentBeat * PIXELS_PER_BEAT}, 0)`}>
          {/* Culled Measure Barlines & Measure Numbers */}
          {Array.from({ length: Math.max(0, lastVisibleMeasure - firstVisibleMeasure + 1) }).map((_, offset) => {
            const mIdx = firstVisibleMeasure + offset;
            const x = mIdx * beatsPerMeasure * PIXELS_PER_BEAT;
            const topY = TREBLE_BOTTOM_E4_Y - 8 * STEP_HALF_SPACE;
            const botY = BASS_TOP_A3_Y + 8 * STEP_HALF_SPACE;
            const isEnd = mIdx === measuresCount;
            return (
              <g key={`bar-${mIdx}`}>
                <line
                  x1={x}
                  y1={topY}
                  x2={x}
                  y2={botY}
                  stroke="#7b756b"
                  strokeWidth={isEnd ? 2.6 : 1.2}
                />
                {isEnd && (
                  <line x1={x - 5} y1={topY} x2={x - 5} y2={botY} stroke="#7b756b" strokeWidth={1.1} />
                )}
                {mIdx < measuresCount && (
                  <text x={x + 6} y={topY - 9} fontSize={10.5} fill="#7d776d" fontWeight={600}>
                    {mIdx + 1}
                  </text>
                )}
              </g>
            );
          })}

          {/* Engraved Notes (culled to visible beat window for instant rendering on 2,500+ note pieces) */}
          {notes.map((note) => {
            if (note.startBeat < currentBeat - 4 || note.startBeat > currentBeat + 21) return null;
            const { step, accidental } = midiToDiatonicStepFromC4(note.midi, preferFlats);
            const x = note.startBeat * PIXELS_PER_BEAT + 16;
            const y = getNoteY(step, note.hand);
            const ledgers = getLedgerLineYs(step, note.hand);

            const isHit = hitNoteIds.has(note.id);
            const isCurrentTarget = Math.abs(note.startBeat - currentBeat) < 0.22 && !isHit;
            const isMutedHand =
              (handFilter === 'right' && note.hand === 'left') ||
              (handFilter === 'left' && note.hand === 'right');

            let fill = '#1c1e21';
            if (isMutedHand) fill = '#a9a398';
            else if (isHit) fill = '#1e9e5e';
            else if (isCurrentTarget) fill = note.hand === 'right' ? '#d97714' : '#1b9485';

            const isHollow = note.durationBeats >= 1.75;
            const isWhole = note.durationBeats >= 3.5;
            const isEighthOrShorter = note.durationBeats <= 0.62;
            const isSixteenthOrShorter = note.durationBeats <= 0.32;
            const isDotted =
              Math.abs(note.durationBeats - 0.75) < 0.08 ||
              Math.abs(note.durationBeats - 1.5) < 0.12 ||
              Math.abs(note.durationBeats - 3) < 0.12;

            const stemUp = note.hand === 'right' ? step < 6 : step < -6;
            const stemX = stemUp ? x + 6 : x - 6;
            const stemY2 = stemUp ? y - 30 : y + 30;

            return (
              <g key={note.id}>
                {/* Chord Symbol above Treble Staff */}
                {note.chordLabel && (
                  <text x={x - 6} y={20} fontSize={12.5} fontWeight={700} fill="#2b2926">
                    {note.chordLabel}
                  </text>
                )}

                {/* Ledger Lines */}
                {ledgers.map((ly, i) => (
                  <line
                    key={i}
                    x1={x - 11}
                    y1={ly}
                    x2={x + 11}
                    y2={ly}
                    stroke="#6e685f"
                    strokeWidth={1.3}
                  />
                ))}

                {/* Accidental (♯ or ♭) */}
                {accidental && (
                  <text x={x - 18} y={y + 4.5} fontSize={14} fontWeight={700} fill={fill}>
                    {accidental === 'flat' ? '♭' : '♯'}
                  </text>
                )}

                {/* Stem */}
                {!isWhole && (
                  <line x1={stemX} y1={y} x2={stemX} y2={stemY2} stroke={fill} strokeWidth={1.65} />
                )}

                {/* Eighth Flag */}
                {isEighthOrShorter && !isWhole && (
                  <path
                    d={
                      stemUp
                        ? `M ${stemX} ${stemY2} C ${stemX + 9} ${stemY2 + 6}, ${stemX + 10} ${stemY2 + 14}, ${stemX + 3} ${stemY2 + 20}`
                        : `M ${stemX} ${stemY2} C ${stemX + 9} ${stemY2 - 6}, ${stemX + 10} ${stemY2 - 14}, ${stemX + 3} ${stemY2 - 20}`
                    }
                    fill="none"
                    stroke={fill}
                    strokeWidth={1.8}
                  />
                )}

                {/* Second Sixteenth Flag */}
                {isSixteenthOrShorter && !isWhole && (
                  <path
                    d={
                      stemUp
                        ? `M ${stemX} ${stemY2 + 7} C ${stemX + 9} ${stemY2 + 13}, ${stemX + 10} ${stemY2 + 20}, ${stemX + 3} ${stemY2 + 26}`
                        : `M ${stemX} ${stemY2 - 7} C ${stemX + 9} ${stemY2 - 13}, ${stemX + 10} ${stemY2 - 20}, ${stemX + 3} ${stemY2 - 26}`
                    }
                    fill="none"
                    stroke={fill}
                    strokeWidth={1.7}
                  />
                )}

                {/* Notehead */}
                <ellipse
                  cx={x}
                  cy={y}
                  rx={6.4}
                  ry={4.7}
                  transform={`rotate(-18 ${x} ${y})`}
                  fill={isHollow ? '#faf7f0' : fill}
                  stroke={fill}
                  strokeWidth={isHollow ? 2.1 : 1}
                />

                {/* Augmentation Dot */}
                {isDotted && <circle cx={x + 11} cy={y - 2} r={2.1} fill={fill} />}

                {/* Fingering Number */}
                {note.finger && !isMutedHand && (
                  <text
                    x={x - 3.5}
                    y={note.hand === 'right' ? y - 11 : y + 18}
                    fontSize={10}
                    fontWeight={700}
                    fill="#6b655c"
                  >
                    {note.finger}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* Playhead Cursor Line */}
        <line
          x1={PLAYHEAD_X + 16}
          y1={24}
          x2={PLAYHEAD_X + 16}
          y2={198}
          stroke="#e88c2c"
          strokeWidth={2.4}
          strokeDasharray="4 2"
        />

        {/* Live Wrong-Note Indicator on the Staff */}
        {wrongPressedMidis.map((midi) => {
          const hand: 'right' | 'left' = midi >= 60 ? 'right' : 'left';
          const { step, accidental } = midiToDiatonicStepFromC4(midi, preferFlats);
          const y = getNoteY(step, hand);
          const x = PLAYHEAD_X + 16;
          return (
            <g key={`wrong-${midi}`}>
              <ellipse cx={x} cy={y} rx={7} ry={5} fill="#d93829" opacity={0.9} />
              <text x={x + 11} y={y + 4} fontSize={11} fontWeight={700} fill="#c82819">
                {accidental === 'sharp' ? '♯ ' : accidental === 'flat' ? '♭ ' : ''}
                {midiToNoteName(midi, preferFlats)}?
              </text>
            </g>
          );
        })}

        {/* Fixed Left Margin Mask with Grand Staff Brace, Treble & Bass Clefs, and Time Signature */}
        <rect x={0} y={0} width={110} height={svgHeight} fill="#faf7f0" />
        {[0, 1, 2, 3, 4].map((idx) => {
          const yTreble = TREBLE_BOTTOM_E4_Y - idx * (STEP_HALF_SPACE * 2);
          const yBass = BASS_TOP_A3_Y + idx * (STEP_HALF_SPACE * 2);
          return (
            <g key={`left-lines-${idx}`}>
              <line x1={18} y1={yTreble} x2={110} y2={yTreble} stroke="#c8c1b4" strokeWidth={1.15} />
              <line x1={18} y1={yBass} x2={110} y2={yBass} stroke="#c8c1b4" strokeWidth={1.15} />
            </g>
          );
        })}
        {/* Grand Staff Left Connecting Bar */}
        <line
          x1={18}
          y1={TREBLE_BOTTOM_E4_Y - 8 * STEP_HALF_SPACE}
          x2={18}
          y2={BASS_TOP_A3_Y + 8 * STEP_HALF_SPACE}
          stroke="#2c2a27"
          strokeWidth={2.4}
        />

        {/* Treble Clef (𝄞) & Bass Clef (𝄢) */}
        <text x={24} y={88} fontSize={52} fill="#1f1d1a" fontFamily="serif">
          𝄞
        </text>
        <text x={25} y={170} fontSize={39} fill="#1f1d1a" fontFamily="serif">
          𝄢
        </text>

        {/* Time Signature */}
        <text x={74} y={67} fontSize={19} fontWeight={800} fill="#252320" fontFamily="serif">
          {beatsPerMeasure}
        </text>
        <text x={74} y={88} fontSize={19} fontWeight={800} fill="#252320" fontFamily="serif">
          {timeSigBottom}
        </text>
        <text x={74} y={157} fontSize={19} fontWeight={800} fill="#252320" fontFamily="serif">
          {beatsPerMeasure}
        </text>
        <text x={74} y={178} fontSize={19} fontWeight={800} fill="#252320" fontFamily="serif">
          {timeSigBottom}
        </text>
      </svg>
    </div>
  );
};
