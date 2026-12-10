import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, Repeat, X } from 'lucide-react';
import type { ExerciseSection, InstrumentMode } from '../types/music';

interface PracticeTimelineBarProps {
  instrument: InstrumentMode;
  currentBeat: number;
  totalBeats: number;
  beatsPerMeasure: number;
  sections?: ExerciseSection[];
  loopRangeMeasures: { startMeasure: number; endMeasure: number } | null;
  pendingLoopStartMeasure: number | null;
  onSeekToMeasure: (measureNumber1Indexed: number) => void;
  onSetOrClearABLoop: (explicitRange?: { startMeasure: number; endMeasure: number } | null) => void;
}

export const PracticeTimelineBar: React.FC<PracticeTimelineBarProps> = ({
  instrument,
  currentBeat,
  totalBeats,
  beatsPerMeasure,
  sections,
  loopRangeMeasures,
  pendingLoopStartMeasure,
  onSeekToMeasure,
  onSetOrClearABLoop,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const measuresCount = Math.max(1, Math.ceil(totalBeats / beatsPerMeasure));
  const currentMeasure = Math.min(measuresCount, Math.max(1, Math.floor(currentBeat / beatsPerMeasure) + 1));
  const progressPct = Math.min(100, Math.max(0, (currentBeat / Math.max(1, totalBeats)) * 100));

  const activeSection = sections?.find(
    (s) =>
      currentMeasure >= s.startMeasure &&
      currentMeasure <= (s.endMeasure ?? measuresCount),
  );

  const seekFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const targetMeasure = Math.min(measuresCount, Math.max(1, Math.floor(ratio * measuresCount) + 1));
    onSeekToMeasure(targetMeasure);
  };

  const isPiano = instrument === 'piano';
  const accentColor = isPiano ? 'var(--piano-accent)' : 'var(--drum-accent)';

  const loopStartPct = loopRangeMeasures
    ? ((loopRangeMeasures.startMeasure - 1) / measuresCount) * 100
    : 0;
  const loopWidthPct = loopRangeMeasures
    ? ((loopRangeMeasures.endMeasure - loopRangeMeasures.startMeasure + 1) / measuresCount) * 100
    : 0;

  return (
    <div className="timeline-strip" aria-label="Takt-Navigation und Abschnitts-Schleife">
      {/* Left: Measure Stepper & Optional Section Jump */}
      <div className="timeline-left">
        <button
          type="button"
          className="timeline-step-btn"
          title="Vorheriger Takt"
          onClick={() => onSeekToMeasure(Math.max(1, currentMeasure - 1))}
          aria-label="Vorheriger Takt"
        >
          <ChevronLeft size={14} />
        </button>

        <span className="timeline-measure-readout">
          Takt {currentMeasure} / {measuresCount}
        </span>

        <button
          type="button"
          className="timeline-step-btn"
          title="Nächster Takt"
          onClick={() => onSeekToMeasure(Math.min(measuresCount, currentMeasure + 1))}
          aria-label="Nächster Takt"
        >
          <ChevronRight size={14} />
        </button>

        {sections && sections.length > 0 && (
          <select
            className="timeline-section-select"
            aria-label="Stück-Abschnitt wählen"
            value={activeSection ? String(activeSection.startMeasure) : ''}
            onChange={(e) => {
              const startM = Number(e.target.value);
              if (!Number.isFinite(startM) || startM < 1) return;
              onSeekToMeasure(startM);
            }}
          >
            {sections.map((sec) => (
              <option key={`${sec.label}-${sec.startMeasure}`} value={String(sec.startMeasure)}>
                {sec.label} (T. {sec.startMeasure}
                {sec.endMeasure ? `–${sec.endMeasure}` : ''})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Center: Interactive Full-Piece Scrubber */}
      <div
        ref={trackRef}
        className="timeline-track-hitarea"
        role="slider"
        aria-label="Position im Stück (Takt wählen)"
        aria-valuemin={1}
        aria-valuemax={measuresCount}
        aria-valuenow={currentMeasure}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          seekFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) {
            seekFromClientX(e.clientX);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') onSeekToMeasure(Math.max(1, currentMeasure - 1));
          if (e.key === 'ArrowRight') onSeekToMeasure(Math.min(measuresCount, currentMeasure + 1));
        }}
      >
        <div className="timeline-track-bg">
          {/* Section Landmark Dividers */}
          {sections?.map((sec) => {
            if (sec.startMeasure <= 1) return null;
            const pct = ((sec.startMeasure - 1) / measuresCount) * 100;
            return (
              <div
                key={`mark-${sec.startMeasure}`}
                className="timeline-section-tick"
                style={{ left: `${pct}%` }}
                title={sec.label}
              />
            );
          })}

          {/* Active A-B Loop Highlight */}
          {loopRangeMeasures && (
            <div
              className={`timeline-ab-region ${isPiano ? 'piano' : 'drums'}`}
              style={{ left: `${loopStartPct}%`, width: `${loopWidthPct}%` }}
            />
          )}

          {/* Progress Fill */}
          <div
            className="timeline-progress-fill"
            style={{ width: `${progressPct}%`, background: accentColor }}
          />

          {/* Playhead Thumb */}
          <div
            className="timeline-thumb"
            style={{ left: `${progressPct}%`, borderColor: accentColor }}
          />
        </div>
      </div>

      {/* Right: Quiet A-B Section Loop Control */}
      <div className="timeline-right">
        {sections && activeSection && !loopRangeMeasures && pendingLoopStartMeasure === null && (
          <button
            type="button"
            className="timeline-ab-btn subtle"
            title={`Aktuellen Abschnitt „${activeSection.label}“ als Übungsschleife wiederholen`}
            onClick={() =>
              onSetOrClearABLoop({
                startMeasure: activeSection.startMeasure,
                endMeasure: activeSection.endMeasure ?? measuresCount,
              })
            }
          >
            Abschnitt loopen
          </button>
        )}

        {loopRangeMeasures ? (
          <button
            type="button"
            className={`timeline-ab-btn active ${isPiano ? 'piano' : 'drums'}`}
            onClick={() => onSetOrClearABLoop(null)}
            title="A–B Übungsschleife beenden"
          >
            <Repeat size={12} />
            Loop T. {loopRangeMeasures.startMeasure}–{loopRangeMeasures.endMeasure}
            <X size={12} />
          </button>
        ) : (
          <button
            type="button"
            className={`timeline-ab-btn ${pendingLoopStartMeasure !== null ? 'arming' : ''}`}
            onClick={() => onSetOrClearABLoop()}
            title="Start- und Endtakt zum gezielten Üben einer Stelle festlegen"
          >
            <Repeat size={12} />
            {pendingLoopStartMeasure !== null
              ? `B setzen (ab T. ${pendingLoopStartMeasure})`
              : 'A–B Loop'}
          </button>
        )}
      </div>
    </div>
  );
};
