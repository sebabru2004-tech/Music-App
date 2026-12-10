import React, { useMemo, useRef } from 'react';
import { midiToNoteName } from '../types/music';
import { computePianoKeyLayout } from '../utils/pianoLayout';

interface PianoKeyboardProps {
  minMidi: number;
  maxMidi: number;
  activeMidiNotes: Set<number>;
  expectedRightMidis: Set<number>;
  expectedLeftMidis: Set<number>;
  showKeyHints?: boolean;
  onPressNote: (midi: number) => void;
  onReleaseNote: (midi: number) => void;
}

const KEYBOARD_SHORTCUT_LABELS: Record<number, string> = {
  60: 'A',
  61: 'W',
  62: 'S',
  63: 'E',
  64: 'D',
  65: 'F',
  66: 'T',
  67: 'G',
  68: 'Z',
  69: 'H',
  70: 'U',
  71: 'J',
  72: 'K',
};

export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({
  minMidi,
  maxMidi,
  activeMidiNotes,
  expectedRightMidis,
  expectedLeftMidis,
  showKeyHints = false,
  onPressNote,
  onReleaseNote,
}) => {
  const layout = useMemo(() => computePianoKeyLayout(minMidi, maxMidi), [minMidi, maxMidi]);
  const activePointers = useRef<Map<number, number>>(new Map());

  const whiteKeys = useMemo(() => layout.keys.filter((k) => !k.isBlack), [layout]);
  const blackKeys = useMemo(() => layout.keys.filter((k) => k.isBlack), [layout]);

  const VIEW_W = 1000;
  const VIEW_H = 132;
  const BLACK_H = 82;

  const getKeyFill = (midi: number, isBlack: boolean): string => {
    const isPressed = activeMidiNotes.has(midi);
    const isExpectedRH = expectedRightMidis.has(midi);
    const isExpectedLH = expectedLeftMidis.has(midi);
    const isExpected = isExpectedRH || isExpectedLH;

    if (isPressed && isExpected) return '#29bc73'; // Correct key pressed!
    if (isPressed && !isExpected) return '#e04f44'; // Wrong key pressed!
    if (isExpectedRH) return isBlack ? '#d4791c' : '#f4b266'; // Prompt Right Hand
    if (isExpectedLH) return isBlack ? '#219687' : '#6fd8ca'; // Prompt Left Hand

    return isBlack ? '#1a1d21' : '#f4f1ea';
  };

  return (
    <div className="piano-bed-wrapper" aria-label="Interaktive Klaviatur (Roland F107 Live-Spiegel & Touch)">
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="none"
        className="piano-keys-svg"
        onPointerLeave={() => {
          activePointers.current.forEach((midi) => onReleaseNote(midi));
          activePointers.current.clear();
        }}
      >
        {/* White Keys */}
        {whiteKeys.map((k) => {
          const x = k.xNorm * VIEW_W;
          const w = k.widthNorm * VIEW_W;
          const fill = getKeyFill(k.midi, false);
          const isC = k.midi % 12 === 0;
          const shortcut = KEYBOARD_SHORTCUT_LABELS[k.midi];

          return (
            <g
              key={k.midi}
              onPointerDown={(e) => {
                (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
                activePointers.current.set(e.pointerId, k.midi);
                onPressNote(k.midi);
              }}
              onPointerEnter={(e) => {
                if (e.buttons === 1) {
                  const prev = activePointers.current.get(e.pointerId);
                  if (prev !== undefined && prev !== k.midi) onReleaseNote(prev);
                  activePointers.current.set(e.pointerId, k.midi);
                  onPressNote(k.midi);
                }
              }}
              onPointerUp={(e) => {
                activePointers.current.delete(e.pointerId);
                onReleaseNote(k.midi);
              }}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x={x + 0.6}
                y={0}
                width={Math.max(1, w - 1.2)}
                height={VIEW_H - 2}
                rx={3.5}
                fill={fill}
                stroke="#25282c"
                strokeWidth={1}
              />
              {isC && (
                <text
                  x={x + w / 2}
                  y={VIEW_H - 10}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={600}
                  fill="#6c7078"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {midiToNoteName(k.midi)}
                </text>
              )}
              {showKeyHints && shortcut && !isC && (
                <text
                  x={x + w / 2}
                  y={VIEW_H - 10}
                  textAnchor="middle"
                  fontSize={9.5}
                  fontWeight={600}
                  fill="#8c8f96"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {shortcut}
                </text>
              )}
            </g>
          );
        })}

        {/* Black Keys */}
        {blackKeys.map((k) => {
          const x = k.xNorm * VIEW_W;
          const w = k.widthNorm * VIEW_W;
          const fill = getKeyFill(k.midi, true);
          const shortcut = KEYBOARD_SHORTCUT_LABELS[k.midi];

          return (
            <g
              key={k.midi}
              onPointerDown={(e) => {
                e.stopPropagation();
                (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
                activePointers.current.set(e.pointerId, k.midi);
                onPressNote(k.midi);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                activePointers.current.delete(e.pointerId);
                onReleaseNote(k.midi);
              }}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x={x}
                y={0}
                width={w}
                height={BLACK_H}
                rx={3}
                fill={fill}
                stroke="#0c0e10"
                strokeWidth={1.2}
              />
              {showKeyHints && shortcut && (
                <text
                  x={x + w / 2}
                  y={BLACK_H - 9}
                  textAnchor="middle"
                  fontSize={8.5}
                  fontWeight={600}
                  fill="#a6acb5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {shortcut}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
