import React, { useEffect, useMemo, useRef } from 'react';
import type { HandFilter, PianoNoteEvent } from '../types/music';
import { midiToNoteName } from '../types/music';
import { computePianoKeyLayout } from '../utils/pianoLayout';

interface PianoWaterfallViewProps {
  notes: PianoNoteEvent[];
  beatsPerMeasure: number;
  totalBeats: number;
  currentBeat: number;
  hitNoteIds: Set<string>;
  handFilter: HandFilter;
  minMidi: number;
  maxMidi: number;
  compact?: boolean;
}

const DEFAULT_LOOKAHEAD_BEATS = 6.5;

export const PianoWaterfallView: React.FC<PianoWaterfallViewProps> = ({
  notes,
  beatsPerMeasure,
  totalBeats,
  currentBeat,
  hitNoteIds,
  handFilter,
  minMidi,
  maxMidi,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layout = useMemo(() => computePianoKeyLayout(minMidi, maxMidi), [minMidi, maxMidi]);
  const lookaheadBeats = compact ? 5.2 : DEFAULT_LOOKAHEAD_BEATS;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(300, Math.floor(rect.width));
    const height = Math.max(120, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);

    // Clear Studio Dark Surface
    ctx.fillStyle = '#101316';
    ctx.fillRect(0, 0, width, height);

    // Subtle Octave Lane Guides (at every C key)
    layout.keys.forEach((k) => {
      if (!k.isBlack && k.midi % 12 === 0) {
        const x = Math.round(k.xNorm * width);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillText(midiToNoteName(k.midi), x + 4, 14);
      }
    });

    // Horizontal Beat & Measure Lines
    const pxPerBeat = height / lookaheadBeats;
    const firstBeat = Math.max(0, Math.floor(currentBeat));
    const lastBeat = Math.min(totalBeats, Math.ceil(currentBeat + lookaheadBeats));

    for (let b = firstBeat; b <= lastBeat; b++) {
      const y = height - (b - currentBeat) * pxPerBeat;
      const isMeasure = b % beatsPerMeasure === 0;
      ctx.strokeStyle = isMeasure ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.045)';
      ctx.lineWidth = isMeasure ? 1.4 : 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();

      if (isMeasure && b < totalBeats) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText(`Takt ${Math.floor(b / beatsPerMeasure) + 1}`, 8, y - 5);
      }
    }

    // Falling Note Bars
    notes.forEach((note) => {
      const noteEnd = note.startBeat + note.durationBeats;
      if (noteEnd < currentBeat - 0.15 || note.startBeat > currentBeat + lookaheadBeats) {
        return;
      }

      const keyRect = layout.byMidi.get(note.midi);
      if (!keyRect) return;

      const x = keyRect.xNorm * width + 1.5;
      const w = Math.max(6, keyRect.widthNorm * width - 3);
      const bottomY = Math.min(height, height - (note.startBeat - currentBeat) * pxPerBeat);
      const topY = height - (noteEnd - currentBeat) * pxPerBeat;
      const barH = Math.max(10, bottomY - topY - 2);

      const isHit = hitNoteIds.has(note.id);
      const isMuted =
        (handFilter === 'right' && note.hand === 'left') ||
        (handFilter === 'left' && note.hand === 'right');

      if (isMuted) {
        ctx.fillStyle = 'rgba(130, 140, 150, 0.28)';
      } else if (isHit) {
        ctx.fillStyle = '#29bc73';
      } else if (note.hand === 'right') {
        ctx.fillStyle = keyRect.isBlack ? '#cf7317' : '#e88c2c';
      } else {
        ctx.fillStyle = keyRect.isBlack ? '#209485' : '#2bb5a4';
      }

      // Rounded bar rectangle
      const r = Math.min(5, w / 2, barH / 2);
      ctx.beginPath();
      ctx.roundRect(x, topY, w, barH, r);
      ctx.fill();

      // Subtle inner highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Note label inside bar only if wide enough (prevents clipping on narrow black keys)
      if (barH >= 20 && w >= 24) {
        ctx.fillStyle = '#101214';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillText(midiToNoteName(note.midi), x + 3, topY + barH - 6);
      }
    });

    // Strike Line at Bottom (where bars touch the Piano Keys)
    ctx.fillStyle = 'rgba(232, 140, 44, 0.55)';
    ctx.fillRect(0, height - 3, width, 3);

    ctx.restore();
  }, [notes, beatsPerMeasure, totalBeats, currentBeat, hitNoteIds, handFilter, layout, lookaheadBeats]);

  return (
    <div
      className="waterfall-container"
      aria-label="Fallende Balken Ansicht (Synthesia-Stil)"
    >
      <canvas ref={canvasRef} className="waterfall-canvas" />
    </div>
  );
};
