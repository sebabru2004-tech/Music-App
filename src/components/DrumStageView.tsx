import React, { useEffect, useMemo, useRef } from 'react';
import type { DrumHitEvent, DrumPadConfig, DrumPadId, DrumViewMode } from '../types/music';
import { DRUM_PADS } from '../types/music';

interface DrumStageViewProps {
  hits: DrumHitEvent[];
  beatsPerMeasure: number;
  totalBeats: number;
  currentBeat: number;
  hitIds: Set<string>;
  viewMode: DrumViewMode;
}

const PAD_BY_ID = new Map<DrumPadId, DrumPadConfig>(DRUM_PADS.map((p) => [p.id, p]));
const STAFF_BOTTOM_Y = 148; // Step 0
const STEP_PX = 9.5; // Distance per diatonic percussion step
const PLAYHEAD_X = 118;
const PX_PER_BEAT = 92;

export const DrumStageView: React.FC<DrumStageViewProps> = ({
  hits,
  beatsPerMeasure,
  totalBeats,
  currentBeat,
  hitIds,
  viewMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const measuresCount = Math.ceil(totalBeats / beatsPerMeasure);

  // Active lanes for DTX Highway view
  const lanePads = useMemo(
    () =>
      [
        'hihat_closed',
        'hihat_open',
        'snare',
        'kick',
        'tom_high',
        'tom_mid',
        'tom_floor',
        'crash',
        'ride',
      ].map((id) => PAD_BY_ID.get(id as DrumPadId)!),
    [],
  );

  // Canvas Renderer for "DTX Pad-Lanes" mode
  useEffect(() => {
    if (viewMode !== 'lanes') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(320, Math.floor(rect.width));
    const height = Math.max(210, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#101316';
    ctx.fillRect(0, 0, width, height);

    const laneW = width / lanePads.length;
    const strikeY = height - 34;
    const lookaheadBeats = 4.5;
    const pxPerBeat = (strikeY - 18) / lookaheadBeats;

    // Draw Lane Columns & Labels
    lanePads.forEach((pad, idx) => {
      const x = idx * laneW;
      if (idx % 2 === 1) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
        ctx.fillRect(x, 0, laneW, height);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();

      // Bottom Lane Label
      ctx.fillStyle = pad.color;
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pad.shortLabel, x + laneW / 2, height - 11);
    });

    // Horizontal Beat & Subdivision Lines
    const startB = Math.max(0, Math.floor(currentBeat));
    const endB = Math.min(totalBeats, Math.ceil(currentBeat + lookaheadBeats));
    ctx.textAlign = 'left';

    for (let b = startB; b <= endB; b += 0.5) {
      const y = strikeY - (b - currentBeat) * pxPerBeat;
      if (y < 0 || y > strikeY + 8) continue;
      const isMeasure = b % beatsPerMeasure === 0;
      const isWholeBeat = Number.isInteger(b);
      ctx.strokeStyle = isMeasure
        ? 'rgba(255, 255, 255, 0.22)'
        : isWholeBeat
          ? 'rgba(255, 255, 255, 0.09)'
          : 'rgba(255, 255, 255, 0.03)';
      ctx.lineWidth = isMeasure ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();

      if (isMeasure && b < totalBeats) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.font = '600 10.5px "JetBrains Mono", monospace';
        ctx.fillText(`Takt ${Math.floor(b / beatsPerMeasure) + 1}`, 6, y - 4);
      }
    }

    // Strike Zone Bar
    ctx.fillStyle = 'rgba(232, 140, 44, 0.22)';
    ctx.fillRect(0, strikeY - 4, width, 8);
    ctx.strokeStyle = '#e88c2c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, strikeY);
    ctx.lineTo(width, strikeY);
    ctx.stroke();

    // Draw Falling Drum Gems
    const laneIndexMap = new Map<DrumPadId, number>(lanePads.map((p, i) => [p.id, i]));

    hits.forEach((hit) => {
      if (hit.startBeat < currentBeat - 0.25 || hit.startBeat > currentBeat + lookaheadBeats) return;
      const col = laneIndexMap.get(hit.pad);
      if (col === undefined) return;
      const pad = lanePads[col];

      const cx = col * laneW + laneW / 2;
      const cy = strikeY - (hit.startBeat - currentBeat) * pxPerBeat;
      const gemW = Math.min(54, laneW * 0.76);
      const gemH = hit.accent ? 18 : hit.ghost ? 11 : 15;

      const isHit = hitIds.has(hit.id);
      ctx.fillStyle = isHit ? '#29bc73' : pad.color;
      ctx.globalAlpha = hit.ghost && !isHit ? 0.62 : 1;

      // Flam pre-grace shadow
      if (hit.flam) {
        ctx.beginPath();
        ctx.roundRect(cx - gemW / 2 - 5, cy - gemH / 2 + 5, gemW * 0.45, gemH * 0.7, 4);
        ctx.fill();
      }

      ctx.beginPath();
      ctx.roundRect(cx - gemW / 2, cy - gemH / 2, gemW, gemH, 5);
      ctx.fill();

      ctx.strokeStyle = hit.accent ? '#ffffff' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = hit.accent ? 1.8 : 1;
      ctx.stroke();
      ctx.globalAlpha = 1;

      if (hit.sticking) {
        ctx.fillStyle = '#0d1013';
        ctx.font = '800 10.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(hit.sticking, cx, cy + 3.8);
      }
    });

    ctx.restore();
  }, [hits, beatsPerMeasure, totalBeats, currentBeat, hitIds, viewMode, lanePads]);

  if (viewMode === 'lanes') {
    return (
      <div className="waterfall-container" style={{ height: 244 }} aria-label="Yamaha DTX Pad-Lanes Ansicht">
        <canvas ref={canvasRef} className="waterfall-canvas" />
      </div>
    );
  }

  // Classic 5-Line Percussion Notation + Rudiment Sticking (R / L)
  const svgW = 1400;
  const svgH = 232;

  return (
    <div className="sheet-paper-container" style={{ height: 244 }} aria-label="Klassische Schlagzeug-Notation">
      <div className="sheet-header-bar">
        <span>Schlagzeug-Notation · 5-Linien Standard &amp; Rudiment-Handsatz (R / L)</span>
        <span>
          Takt {Math.min(measuresCount, Math.floor(currentBeat / beatsPerMeasure) + 1)} / {measuresCount}
        </span>
      </div>

      <svg viewBox={`0 0 ${svgW} ${svgH}`} width="100%" height="218" preserveAspectRatio="xMinYMid meet">
        {/* 5 Percussion Staff Lines */}
        {[0, 2, 4, 6, 8].map((step) => {
          const y = STAFF_BOTTOM_Y - step * STEP_PX;
          return (
            <line key={step} x1={20} y1={y} x2={3200} y2={y} stroke="#c8c1b4" strokeWidth={1.25} />
          );
        })}

        {/* Scrolling Hits & Measure Bars */}
        <g transform={`translate(${PLAYHEAD_X - currentBeat * PX_PER_BEAT}, 0)`}>
          {Array.from({ length: measuresCount + 1 }).map((_, mIdx) => {
            const x = mIdx * beatsPerMeasure * PX_PER_BEAT;
            const topY = STAFF_BOTTOM_Y - 8 * STEP_PX;
            const botY = STAFF_BOTTOM_Y;
            return (
              <g key={`dbar-${mIdx}`}>
                <line
                  x1={x}
                  y1={topY}
                  x2={x}
                  y2={botY}
                  stroke="#7b756b"
                  strokeWidth={mIdx === measuresCount ? 2.6 : 1.25}
                />
                {mIdx < measuresCount && (
                  <text x={x + 28} y={topY - 24} fontSize={11} fontWeight={700} fill="#7d776d">
                    Takt {mIdx + 1}
                  </text>
                )}
              </g>
            );
          })}

          {/* Beat Subdivision Guides */}
          {Array.from({ length: totalBeats }).map((_, b) => {
            const x = b * PX_PER_BEAT + 16;
            return (
              <text
                key={`bnum-${b}`}
                x={x - 3}
                y={STAFF_BOTTOM_Y + 22}
                fontSize={10}
                fill="#9e978c"
                fontFamily="JetBrains Mono, monospace"
              >
                {(b % beatsPerMeasure) + 1}
              </text>
            );
          })}

          {/* Drum Noteheads + Stems + Accents + R/L Sticking */}
          {hits.map((hit) => {
            if (Math.abs(hit.startBeat - currentBeat) > 10.5) return null;
            const pad = PAD_BY_ID.get(hit.pad);
            if (!pad) return null;

            const x = hit.startBeat * PX_PER_BEAT + 16;
            const y = STAFF_BOTTOM_Y - pad.staffStep * STEP_PX;
            const isHit = hitIds.has(hit.id);
            const isTarget = Math.abs(hit.startBeat - currentBeat) < 0.16 && !isHit;

            let color = '#1d1f22';
            if (isHit) color = '#1e9e5e';
            else if (isTarget) color = '#d97714';

            const isKick = hit.pad === 'kick';
            const stemY2 = isKick ? y + 26 : y - 30;
            const stemX = isKick ? x - 5.5 : x + 5.5;

            return (
              <g key={hit.id}>
                {/* Crash ledger line if above staff */}
                {pad.staffStep >= 10 && (
                  <line x1={x - 10} y1={y} x2={x + 10} y2={y} stroke="#7d776d" strokeWidth={1.2} />
                )}

                {/* Accent Mark (>) */}
                {hit.accent && (
                  <text x={x - 5} y={Math.min(y - 34, 42)} fontSize={14} fontWeight={800} fill={color}>
                    &gt;
                  </text>
                )}

                {/* Flam Grace Note */}
                {hit.flam && (
                  <g>
                    <circle cx={x - 11} cy={y + 2} r={3.2} fill={color} />
                    <line x1={x - 8} y1={y + 2} x2={x - 8} y2={y - 13} stroke={color} strokeWidth={1.2} />
                  </g>
                )}

                {/* Stem */}
                <line x1={stemX} y1={y} x2={stemX} y2={stemY2} stroke={color} strokeWidth={1.6} />

                {/* Cymbal X Notehead vs Drum Oval Notehead */}
                {pad.isCymbal ? (
                  <g>
                    <line x1={x - 5.5} y1={y - 5} x2={x + 5.5} y2={y + 5} stroke={color} strokeWidth={2} />
                    <line x1={x - 5.5} y1={y + 5} x2={x + 5.5} y2={y - 5} stroke={color} strokeWidth={2} />
                    {hit.pad === 'hihat_open' && (
                      <circle cx={x} cy={y - 11} r={3.6} fill="none" stroke={color} strokeWidth={1.5} />
                    )}
                  </g>
                ) : (
                  <ellipse
                    cx={x}
                    cy={y}
                    rx={hit.ghost ? 4.8 : 6.2}
                    ry={hit.ghost ? 3.5 : 4.5}
                    transform={`rotate(-18 ${x} ${y})`}
                    fill={color}
                    opacity={hit.ghost ? 0.65 : 1}
                  />
                )}

                {/* Ghost Note Parentheses */}
                {hit.ghost && (
                  <text x={x - 12} y={y + 3.5} fontSize={11} fill="#6b655c" fontWeight={600}>
                    ( &nbsp; )
                  </text>
                )}

                {/* Rudiment Sticking Badge (R / L) */}
                {hit.sticking && (
                  <g transform={`translate(${x}, ${STAFF_BOTTOM_Y + 42})`}>
                    <rect
                      x={-9}
                      y={-11}
                      width={18}
                      height={18}
                      rx={4}
                      fill={hit.sticking === 'R' ? '#f3dfc8' : '#d2ece8'}
                      stroke={hit.sticking === 'R' ? '#d9822b' : '#259687'}
                      strokeWidth={1.2}
                    />
                    <text
                      x={0}
                      y={2.5}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={800}
                      fill="#1b1d20"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {hit.sticking}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Playhead */}
        <line
          x1={PLAYHEAD_X + 16}
          y1={36}
          x2={PLAYHEAD_X + 16}
          y2={206}
          stroke="#e88c2c"
          strokeWidth={2.4}
          strokeDasharray="4 2"
        />

        {/* Fixed Left Percussion Clef & Time Signature */}
        <rect x={0} y={0} width={92} height={svgH} fill="#faf7f0" />
        {[0, 2, 4, 6, 8].map((step) => {
          const y = STAFF_BOTTOM_Y - step * STEP_PX;
          return <line key={`l-${step}`} x1={18} y1={y} x2={92} y2={y} stroke="#c8c1b4" strokeWidth={1.25} />;
        })}
        {/* Neutral Percussion Clef (two vertical rectangles) */}
        <rect x={30} y={STAFF_BOTTOM_Y - 6 * STEP_PX} width={4.5} height={4 * STEP_PX} fill="#252320" />
        <rect x={39} y={STAFF_BOTTOM_Y - 6 * STEP_PX} width={4.5} height={4 * STEP_PX} fill="#252320" />

        <text x={58} y={STAFF_BOTTOM_Y - 4.4 * STEP_PX} fontSize={21} fontWeight={800} fill="#252320" fontFamily="serif">
          {beatsPerMeasure}
        </text>
        <text x={58} y={STAFF_BOTTOM_Y - 0.6 * STEP_PX} fontSize={21} fontWeight={800} fill="#252320" fontFamily="serif">
          4
        </text>
      </svg>
    </div>
  );
};
